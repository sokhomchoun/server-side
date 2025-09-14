import { Request, Response } from "express";
import AdminController from "../AdminController";
import { TClient } from "../../types";
import prisma from "../../config/prismaClient";
import bcrypt from 'bcrypt'; 
import jwt from 'jsonwebtoken';
import Joi from "joi";
import { PAGINATION } from "../../enums/Pagination";
import { sendMessage } from "../../mail/sendMessage";
import { blockMessage, unblockMessage } from "../../mail/blockMessage";


class SuperAdminController extends AdminController {

    public index = async (req: Request, res: Response) => {
        try {
            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;
            const search = (req.query.search as string || '').toLowerCase();

            const whereCondition = search
                ? {
                    OR: [
                        { name: { contains: search } }, 
                        { company: { contains: search } }
                    ]
                }
                : {};

            const clients = await prisma.client.findMany({
                where: whereCondition,
                skip,
                take: limit,
                orderBy: { id: 'desc' },
                include: {
                    user: {
                        select: {
                            email: true,
                            last_login: true
                        }
                    },
                    client_usage: {
                        select: {
                            client_id: true,
                            user_usage: true,
                            pipeline_usage: true,
                            contact_usage: true,
                            deal_usage: true, 
                            library_usage: true,
                            storage_usage: true,
                            type_storage: true
                        }
                    },
                    sub_clients: {
                        select: {
                            client_id: true,
                            email: true,
                            role: true,
                        }
                    }
                },

            });

            const total = await prisma.client.count({ where: whereCondition });
            const totalPages = Math.ceil(total / limit);

            // totals 
            const totalClients = await prisma.client.count();
            const activeClients = await prisma.client.count({ where: { status: 'Active' }});
            const unpaidClients = await prisma.client.count({ where: { status: 'Unpaid' }});
            const monthlyRevenue = await prisma.client.aggregate({ _sum: { amount: true }  });

            this.sendResponse(res, {
                clients,
                paginations: {
                    currentPage: page,
                    total,
                    limit,
                    totalPages
                },
                totals: {
                    totalClients,
                    activeClients,
                    unpaidClients,
                    monthlyRevenue
                }
            });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public store = async (req: Request, res: Response) => {
        try {
            const clients: TClient = req.body;

            const signinSchema = Joi.object({
                email: Joi.string().email().required(),
                password: Joi.string().min(6).required(),
                name: Joi.string().optional(),
                company: Joi.string().optional(),
                location: Joi.string().optional(),
                phone_number: Joi.string().optional(),
            });

            const { error, value } = signinSchema.validate(clients);
            if (error) {
                this.sendError(res, { message: error.details[0].message });
                return;
            }

            const existingUser = await prisma.users.findFirst({
                where: { email: value.email }
            });

            if (existingUser) {
                this.sendError(res, { message: "Cannot create domain, email already exists" });
                return;
            }

            const hashedPassword = await bcrypt.hash(value.password, 10);
            const domain = `${Date.now()}`;

            const createdDomain = await prisma.client.create({
                data: {
                    domain: domain,
                    company: value.company,
                    location: value.location,
                    phone_number: value.phone_number,
                    name: value.name,
                    plan: 'Free',
                    limited_contact: '200',
                    amount: 0,
                    limited_storage: '0.5',
                    type_storage: 'GB',
                    revenue: 0,
                    status: 'Unpaid',
                    due_date: null,
                    limited_user: '1',
                    auto_block: false,
                    deal_tracking: '200',
                    limited_pipeline: '1',
                    library_storage: '0.5',
                    is_block: false,
                }
            });

            await prisma.client_Usage.create({
                data: {
                    client_id: createdDomain.id,
                    user_usage: '0',
                    pipeline_usage: '0',
                    contact_usage: '0',
                    deal_usage: '0',
                    library_usage: '0',
                    storage_usage: '0',
                    type_storage: 'GB'
                }
            });

            const createdUser = await prisma.users.create({
                data: {
                    email: value.email,
                    password_hash: hashedPassword,
                    name: value.name ?? null,
                    client: { connect: { id: createdDomain.id } },
                    status: 'active',
                    role: 'admin',
                    domain: createdDomain.domain,
                    company: value.company
                }
            });

            // CREATE DEFAULT PIPELINE STAGES
            const defaultStages = [
                {
                    domain: createdDomain.domain,
                    client_id: createdDomain.id,
                    user_id: createdUser.id,
                    role: "admin",
                    name: "Lost",
                    color: "bg-stage-green-light text-stage-green-text",
                    probability: 100,
                    is_permanent: true,
                },
                {
                    domain: createdDomain.domain,
                    client_id: createdDomain.id,
                    user_id: createdUser.id,
                    role: "admin",
                    name: "Won",
                    color: "bg-stage-red-light text-stage-red-text",
                    probability: 0,
                    is_permanent: true,
                },
            ];

            for (const stage of defaultStages) {
                await prisma.pipeline_Stages.create({ data: stage });
            }

            // SNED MESSAGE TO GMAIL
            // await sendMessage(createdUser.email, createdUser.name?.toString());
            try {
                void sendMessage(createdUser.email, createdUser.name ?? '');
            } catch (emailError) {
                console.error('Email sending failed:', emailError);
            }

            // === AUTO-LOGIN LOGIC ===
            const token = jwt.sign({ userId: createdUser.id }, process.env.JWT_SECRET as string, { expiresIn: '7d' });
            const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
            const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

            await prisma.sessions.create({
                data: {
                    token,
                    user_id: createdUser.id,
                    ip_address: Array.isArray(ipAddress) ? ipAddress[0] : ipAddress || null,
                    expiresAt,
                    updatedAt: new Date()
                }
            });

            this.sendResponse(res, {
                message: 'User created and logged in successfully.',
                access_token: token,
                auth: createdUser.id,
                avatarUrl: createdUser.avatar_url,
                name: createdUser.name,
                email: createdUser.email,
                role: createdUser.role,
                domainList: createdDomain.domain,
                client_id: createdDomain.id,
                company: createdUser.company,
                
            }, 201);

        } catch (err) {
            console.error(err);
            this.sendError(res, err);
        }
    };

    public blockAccess = async (req: Request, res: Response) => {
        try {
            const clientId = Number(req.params.id);
            if (isNaN(clientId)) {
                this.sendError(res, { message: 'Client Id not found.' });
                return;
            }

            const client = await prisma.client.findUnique({
                where: { id: clientId },
                select: {
                    id: true,
                    is_block: true,
                    name: true,
                    user: {
                        select: {
                            email: true,
                            name: true
                        }
                    },
                    sub_clients: {
                        select: {
                            id: true,
                            email: true
                        }
                    }
                }
            });

            if (!client) {
                this.sendError(res, { message: 'Client not found.' }, 404);
                return;
            }

            const newStatus = !client.is_block;

            await prisma.client.update({
                where: { id: clientId },
                data: {
                    status: newStatus ? "Unpaid" : "Active",
                    is_block: newStatus
                }
            });

            // IF BLOCKING THE CLIENT
            if (client.user.length > 0) {
                for (const u of client.user) {
                    if (newStatus) {
                        await blockMessage(u.email, u.name?.toString());
                    } else {
                        await unblockMessage(u.email, u.name?.toString());
                    }
                }
            }

            if (client.sub_clients.length > 0) {
                await prisma.sub_Clients.updateMany({
                    where: { client_id: clientId },
                    data: { is_block: newStatus }
                });

                for (const sub of client.sub_clients) {
                    if (sub.email) {
                        if (newStatus) {
                            await blockMessage(sub.email, client.name ?? '');
                        } else {
                            await unblockMessage(sub.email, client.name ?? '');
                        }
                    }
                }
            }

            await prisma.client.update({
                where: { id: clientId },
                data: {
                    is_block: !client.is_block
                }
            });
            this.sendResponse(res, { message: 'Block access update successful.' });

        } catch (err) { 
            this.sendError(res, err);
        }
    };

    public upgrade = async (req: Request, res: Response) => {
        try {
            const clientId = Number(req.params.id);
            if (isNaN(clientId)) {
                this.sendError(res, { message: 'Client Id not found.' }, 400);
                return;
            };

            const client = await prisma.client.findUnique({ where: { id: clientId } });
            if (!client) {
                this.sendError(res, { message: 'Client not found.' }, 401);
                return;
            };

            await prisma.client.update({
                where: { id: clientId },
                data: {
                    plan: 'Pro',
                    limited_contact: 'Unlimited',
                    amount: 6,
                    library_storage: '5',
                    revenue: 6,
                    status: 'Active',
                    due_date: new Date(new Date().setMonth(new Date().getMonth() + 1)).toISOString(),
                    limited_user: 'Unlimited',
                    limited_storage: '5',
                    deal_tracking: 'Unlimited',
                    limited_pipeline: 'Unlimited'
                }
            });
            this.sendResponse(res, { message: 'Upgrade to pro successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public custom = async (req: Request, res: Response) => {
        try {
            const storage: TClient = req.body;
            if (!storage.id) {
                this.sendError(res, { message: 'Storage Id not found.' }, 400);
                return;
            }

            const findStorage = await prisma.client.findUnique({ where: { id: storage.id }});
            if (!findStorage) {
                this.sendError(res, { message: 'Storage not found.' }, 400);
            }

            await prisma.client.update({ 
                where: { id: storage.id },
                data: {
                    limited_contact: storage.limited_contact,
                    limited_storage: storage.limited_storage?.toString(),
                    amount: Number(storage.amount),
                    revenue: Number(storage.amount),
                    plan: 'Custom'
                }
            });
            this.sendResponse(res, { message: 'Storage custom successfull.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };


}

export default new SuperAdminController();