import { Request, Response } from "express";
import AdminController from "../AdminController";
import prisma from "../../config/prismaClient";
import { TDealAttachments, TDeals, TDealTeam, TUsers } from "../../types";
import z from "zod"; 
import { PAGINATION } from "../../enums/Pagination";
import { uploadFileToS3, deletedFileFromS3 } from "../../aws/file.service";
import path from 'path';
 
const dealSchema = z.object({ 
    user_id: z.number().min(1, "Invalid user Id."),
    pipelineId: z.number().min(1, "Please select a pipeline."),
    contactId: z.number().min(1, "Please select a contact."),
});

class DealsController extends AdminController {
    
    public index = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const email = req.query.email as string;
            const domain = req.query.domain;
            const pipelineId = req.query.pipeline_id;
            const search = (req.query.search as string || '').toLowerCase();
            const stageId = req.query.stage_id;

            if (isNaN(userId)) {
                this.sendError(res, { message: 'Invalid user Id.' }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({ where: { id: userId }, select: { id: true, role: true, email: true }});
            if (!findUser) {
                this.sendError(res, { message: 'User not found.' }, 404);
                return;
            };

            let whereClause: any = {};
            if (findUser.role !== 'admin') {
                whereClause = {
                    OR: [
                        { user_id: userId },
                        {
                            // shared pipelines with team
                            pipeline: {
                                is_shared: true,
                                share_pipelines: {
                                    some: {
                                        status_share: 'team',
                                        email: email
                                    }
                                }
                            }
                        },
                        {
                            // public shared pipelines (visible to all in the domain)
                            pipeline: {
                                is_shared: true,
                                share_pipelines: {
                                    some: {
                                        status_share: 'public'
                                    }
                                }
                            }
                        }
                    ]
                };
            }

            if (domain) { whereClause.domain = domain; };
            // search pipeline 
            if (pipelineId) { whereClause.pipeline_id = Number(pipelineId) };
            // search stage
            if (stageId && stageId !== "all") { whereClause.stage_id = Number(stageId); }

            if (search) {
                whereClause = {
                    AND: [
                        whereClause,
                        {
                            OR: [
                                { title: { contains: search }},
                            ]
                        }
                    ]
                };
            }

            // orderBy array
            const orderBy: any[] = [
                { pipeline_stage: { order_stage: 'asc' } },
                { id: 'desc' }
            ];

            const deal = await prisma.deals.findMany({
                where: whereClause,
                orderBy,
                include: {
                    pipeline_stage: { select: { id: true, name: true, color: true, probability: true, is_permanent: true, order_stage: true }},
                    product: { select: { id: true, name: true }},
                    contact: { select: { id: true, name: true, email: true, phone: true }},
                    pipeline: { select: { id: true, name: true }},
                    user: { select: { id: true, name: true }},
                    deal_teams: { select: { id: true, name: true, deal_id: true, createdAt: true, role: true, assign_by_id: true, email: true }},
                    deal_attachments: { select: { id: true, deal_id: true, file_name: true, file_url: true, file_size: true, file_type: true, extention: true, file_size_unit: true }}
                    
                }
            });

            const roles = await prisma.roles.findMany({ select: { id: true, role_name: true }});
            const dealsWithRoleNames = deal.map((d) => ({
                ...d,
                deal_teams: d.deal_teams.map((team) => {
                    let roleName: string | null = null;

                    if (team.role?.toLowerCase() === "admin") {
                        roleName = "admin";
                    } else {
                        const role = roles.find((r) => r.id.toString() === team.role);
                        roleName = role ? role.role_name : null;
                    }

                    return {
                        ...team,
                        role_name: roleName,
                    };
                }),
            }));
            
            const totalDeals = await prisma.deals.count({ where: whereClause });
            this.sendResponse(res, { deals: dealsWithRoleNames, totalDeals: totalDeals });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public store = async (req: Request, res: Response) => {
        try {
            const parsed = dealSchema.safeParse(req.body);
            const deals: TDeals = req.body; 

            if (!parsed.success) {
                const dealErrors = parsed.error.issues[0]?.message;
                this.sendError(res, { message: dealErrors }, 400);
                return;
            }

            const usage = await prisma.client_Usage.findFirst({ where: { client_id: deals.client_id }});
            const currentDealUsage = usage?.deal_usage ? parseInt(usage.deal_usage) : 0;

            if (usage) {
                await prisma.client_Usage.update({
                    where: { id: usage.id },
                    data: { deal_usage: String(currentDealUsage + 1) }
                });

            } else {
                await prisma.client_Usage.create({
                    data: { client_id: deals.client_id, deal_usage: "1" }
                });
            }

            await prisma.deals.create({
                data: {
                    user_id: deals.user_id,
                    client_id: deals.client_id,
                    contact_id: deals.contactId,
                    domain: deals.domain,
                    expected_close_date: deals.expectedCloseDate,
                    pipeline_id: deals.pipelineId,
                    product_id: deals.productId || null,
                    stage_id: deals.stageId,
                    title: deals.title,
                    value_khr: Number(deals.value_khr),
                    value_usd: Number(deals.value_usd),
                    status: deals.status
                }
            });
            this.sendResponse(res, { message: 'Deal created successfully.'}, 201);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public update = async (req: Request, res: Response) => {
        try {
            const dealId = Number(req.params.id);
            const stageId = Number(req.query.stage_id);
            const user_id = Number(req.query.user_id);

            if (isNaN(dealId)) {
                this.sendResponse(res, { message: 'Invalid deal Id.' });
                return;
            }

            if (!stageId) {
                this.sendResponse(res, { message: 'Stage not found.' });
                return;
            }
            const findUserDeal = await prisma.deals.findUnique({ where: { id: dealId }, select: { user_id: true }});

            if (user_id !== findUserDeal?.user_id) {
                this.sendResponse(res, { message: 'You are not authorized to move this deal.' });
                return;
            }

            await prisma.deals.update({ 
                where: { id: dealId }, 
                data: { stage_id: stageId } 
            });
            this.sendResponse(res, { message: 'Deal move successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public delete = async (req: Request, res: Response) => {
        try {
            const dealId = Number(req.params.id);
            if (isNaN(dealId)) {
                this.sendError(res, { message: 'Invalid deal Id.' });
                return;
            }

            const deal = await prisma.deals.findUnique({ where: { id: dealId }});
            if (!deal) {
                this.sendError(res, { message: 'Deal not found.' });
                return;
            }
            const attachments = await prisma.deal_Attachments.findMany({ where: { deal_id: dealId } });

            for (const attachment of attachments) {
                const { file_url, client_id, file_size } = attachment;
                // Try to remove file from S3 if exists
                if (file_url) {
                    try {
                        await deletedFileFromS3(file_url);
                    } catch (err) {
                        console.warn(`Failed to delete file from S3: ${file_url}`, err);
                    }
                }
                const clientUsage = await prisma.client_Usage.findFirst({ where: { client_id } });
                if (clientUsage && file_size) {
                    const currentUsage = parseFloat(clientUsage.storage_usage || "0");
                    const fileSizeGB = parseFloat(file_size);
                    const newUsage = Math.max(currentUsage - fileSizeGB, 0);

                    await prisma.client_Usage.update({
                        where: { id: clientUsage.id },
                        data: { storage_usage: newUsage.toFixed(4) },
                    });
                }
            }
            // sub deal usage
            if (deal.client_id) {
                const clientUsage = await prisma.client_Usage.findFirst({ where: { client_id: deal.client_id }});
                if (clientUsage) {
                    const currentDealUsage = parseInt(clientUsage.deal_usage || "0");
                    const newDealUsage = Math.max(currentDealUsage - 1, 0);

                    await prisma.client_Usage.update({
                        where: { id: clientUsage.id },
                        data: { deal_usage: String(newDealUsage)}
                    })
                }
            }

            await prisma.$transaction(async (tx) => {
                await tx.deal_Teams.deleteMany({ where: { deal_id: dealId }});
                await tx.deal_Attachments.deleteMany({ where: { deal_id: dealId }});
                await tx.deals.delete({ where: { id: dealId }});
            });
            this.sendResponse(res, { message: 'Deal deleted successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public editDeal = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const deals: TDeals = req.body;

            if (!deals.dealId) {
                this.sendResponse(res, { message: 'dealId is required' });
                return;
            }
            const findUser = await prisma.users.findUnique({
                where: { id: userId },
                select: { id: true, role: true }
            });

            if (!findUser) {
                this.sendError(res, { message: 'User not found.' }, 404);
            }

            if (findUser?.role !== 'admin') {
                const existing = await prisma.deals.findFirst({
                    where: {
                        id: deals.dealId,
                        user_id: userId,
                        domain: deals.domain
                    },
                });

                if (!existing) {
                    this.sendError(res, { message: 'You are not authorized to update this deal.' }, 403)
                    return;
                }
            }
            await prisma.$transaction(async (tx) => {
                await tx.deals.update({
                    where: { id: Number(deals.dealId) },
                    data: {
                        title: deals.title,
                        value_usd: deals.value_usd,
                        value_khr: deals.value_khr,
                        stage_id: deals.stageId,
                        product_id: deals.productId,
                        pipeline_id: deals.pipelineId,
                        expected_close_date: deals.expectedCloseDate,
                        notes: deals.notes
                    }
                });
                if (deals.stageId && typeof deals.probability === 'number') {
                    await tx.pipeline_Stages.update({
                        where: { id: deals.stageId },
                        data: {
                            probability: deals.probability
                        }
                    });
                }
            });
            this.sendResponse(res, { message: 'Deal updated successfully' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public copyDeal = async (req: Request, res: Response) => {
        try {
            const deals: TDeals = req.body;
            if (!deals.domain) {
                this.sendError(res, { message: 'Domain not found.' }, 404);
                return;
            }

            const newDeal = await prisma.deals.create({
                data: {
                    client_id: deals.client_id,
                    domain: deals.domain,
                    pipeline_id: deals.pipelineId,
                    user_id: deals.user_id,
                    contact_id: deals.contactId,
                    product_id: deals.productId,
                    stage_id: deals.stageId,
                    title: `${deals.title} Copy`,
                    value_usd: Number(deals.value_usd),
                    value_khr: Number(deals.value_khr),
                    expected_close_date: deals.expectedCloseDate,
                    notes: deals.notes,
                    status: deals.status,
                }
            });
            if (deals.deal_attachments && deals.deal_attachments.length > 0) {
                const attachmentData = deals.deal_attachments.map(att => ({
                    deal_id: newDeal.id,
                    file_name: att.file_name,
                    file_url: att.file_url,
                    file_size: att.file_size,
                    file_type: att.file_type,
                    extention: att.extention,
                    client_id: deals.client_id,
                    domain: deals.domain,
                    file_size_unit: att.file_size_unit
                }));
                await prisma.deal_Attachments.createMany({ data: attachmentData });
            };
            if (deals.deal_teams && deals.deal_teams.length > 0) {
                const dealTeamData = deals.deal_teams.map(team => ({
                    deal_id: Number(newDeal.id),
                    role: team.role?.toString(),
                    assign_by_id: Number(team.assign_by_id),
                    name: team.name,
                    email: team.email,
                    client_id: deals.client_id,
                    domain: deals.domain,
                    user_id: Number(deals.user_id)
                }));
                await prisma.deal_Teams.createMany({ data: dealTeamData });
            }
            this.sendResponse(res, { message: 'Deal copy successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public saveDeal = async (req: Request, res: Response) => {
        try {
            const dealId = Number(req.params.id);
            const deals: TDeals = req.body;

            if (isNaN(dealId)) {
                this.sendError(res, { message: 'Invalid deal Id.' });
                return;
            }

            await prisma.deals.update({
                where: { id: dealId },
                data: {
                    pipeline_id: deals.pipelineId,
                    contact_id: deals.contactId,
                    stage_id: deals.stageId,
                    title: deals.title,
                    value_usd: deals.value_usd,
                    value_khr: deals.value_khr,
                    expected_close_date: deals.expectedCloseDate,
                    notes: deals.notes,
                    status: deals.status
                }
            });
            this.sendResponse(res, { message: 'Deal save successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public getDealUsers = async (req: Request, res: Response) => {
        try {
            const domain = req.params.id;
            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;
            const search = (req.query.search as string || '').toLowerCase();

            if (!domain) {
                this.sendResponse(res, { message: 'Domain not found' }, 404);
                return;
            }

            let dealWhere: any = { domain: domain };

            if (domain) {
                dealWhere.domain = domain;
            }

            if (search) {
                dealWhere = {
                    AND: [
                        dealWhere,
                        {
                            OR: [
                                { name: { contains: search }},
                                { email: { contains: search }}
                            ]
                        }
                    ]
                };
            }

            const users = await prisma.users.findMany({
                where: dealWhere,
                skip,
                take: limit,
                orderBy: { id: 'desc' },
                select: {
                    id: true,
                    name: true,
                    email: true,
                    role: true,
                }
            });

            const roles = await prisma.roles.findMany({ select: { id: true, role_name: true }});

            const usersWithRoleName = users.map(user => {
                let roleName: string | null = null;
                if (user.role?.toLowerCase() === 'admin') {
                    roleName = 'admin';
                } else {
                    const role = roles.find(r => r.id.toString() === user.role);
                    roleName = role ? role.role_name : null;
                }
                return {
                    ...user,
                    role_name: roleName
                };
            });
            const total = await prisma.users.count({ where: dealWhere });
            const totalPages = Math.ceil(total / limit);

            this.sendResponse(res, {
                users: usersWithRoleName,
                paginations: {
                    currentPage: page,
                    total,
                    limit,
                    totalPages
                }
            });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public addDealUsers = async (req: Request, res: Response) => {
        try {
            const dealUsers: TDealTeam = req.body;
            if (!dealUsers.email) {
                this.sendError(res, { message: 'Invalid Email.' }, 400);
                return;
            }
            
            await prisma.deal_Teams.create({
                data: {
                    deal_id: Number(dealUsers.dealId),
                    user_id: Number(dealUsers.user_id),
                    role: dealUsers.role ?? '',
                    client_id: Number(dealUsers.client_id),
                    domain: dealUsers.domain,
                    email: dealUsers.email,
                    assign_by_id: Number(dealUsers.assign_by_id),
                    name: dealUsers.name
                }
            });
            this.sendResponse(res, { message: `${dealUsers.name} has been added to this deal.`})

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public updateAssignUser = async (req: Request, res: Response) => {
        try {
            const dealTeamId = Number(req.params.id);
            const teams: TDealTeam = req.body;
            if (isNaN(dealTeamId)) {
                this.sendError(res, { message: 'Deal team not found.' }, 404);
                return;
            }
            await prisma.deal_Teams.update({
                where: { id: dealTeamId },
                data: {
                    role: teams.role,
                    user_id: Number(teams.user_id),
                    email: teams.email,
                    assign_by_id: Number(teams.assign_by_id),
                    name: teams.name
                }
            });
            this.sendResponse(res, { message: `Assign to ${teams.name} successfully.` });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public deleteAssignUser = async (req: Request, res: Response) => {
        try {
            const dealTeamId = Number(req.params.id);
            if (isNaN(dealTeamId)) {
                this.sendError(res, { message: 'Deal team not found.' }, 404);
                return;
            }

            const findDealTeam = await prisma.deal_Teams.findUnique({ where : { id: dealTeamId }});
            if (!findDealTeam) {
                this.sendError(res, { message: "Deal team not found." }, 404);
                return;
            }

            await prisma.deal_Teams.delete({ where: { id: dealTeamId }});
            this.sendResponse(res, { message: 'Delete user assign successfully.' });
            
        } catch (err) {
            this.sendError(res, err);
        }
    };

    public updatedDate = async (req: Request, res: Response) => {
        try {
            const dealTeamId = Number(req.params.id);
            const teams: TDealTeam = req.body;

            if (isNaN(dealTeamId)) {
                this.sendError(res, { message: 'Deal team not found.' }, 404);
                return;
            }
            await prisma.deal_Teams.update({
                where: { id: dealTeamId },
                data: {
                    createdAt: teams.createdAt
                }
            });
            this.sendResponse(res, { message: `Date updated successfully.` });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public Attachments = async (req: Request, res: Response) => {
        try {
            const dealId = Number(req.params.id);
            const file = req.file;
            const attachment: TDealAttachments = req.body;
            const clientId = Number(attachment.client_id);

            if (isNaN(dealId)) {
                this.sendError(res, { message: 'Deal not found.' }, 404);
                return;
            }
            if (!file) {
                this.sendError(res, { message: 'File is required.' }, 400);
                return;
            }
            
            // --- Check client storage ---
            const client = await prisma.client.findUnique({ where: { id: clientId } });
            const isUnlimitedStorage = client?.limited_storage?.toLowerCase() === 'unlimited';
            const maxStorage = isUnlimitedStorage ? Infinity : parseFloat(client?.limited_storage || '0');

            const findClientUsage = await prisma.client_Usage.findFirst({ where: { client_id: clientId } });
            const currentStorageUsage = parseFloat(findClientUsage?.storage_usage || '0');
            const remainingStorage = maxStorage - currentStorageUsage;

            let fileSizeGB = 0;
            if (file) {
                fileSizeGB = parseFloat((file.size / (1024 ** 3)).toFixed(4));
                if (!isUnlimitedStorage && fileSizeGB > remainingStorage) {
                    this.sendError(res, { message: `Storage full. You can upload only ${remainingStorage.toFixed(2)} GB more.`}, 400);
                    return;
                }
            }

            // Upload file to S3 
            if (file) {
                const domainFolder = attachment.domain || "Unknow Domain";
                const s3Url = await uploadFileToS3(file, { folder: domainFolder });
                const ext = path.extname(file.originalname);

                // --- Create deal attachment record ---
                await prisma.deal_Attachments.create({
                    data: {
                        deal_id: dealId,
                        client_id: clientId,
                        domain: attachment.domain,
                        file_name: file.originalname,
                        file_url: s3Url,
                        file_size: fileSizeGB.toString(),
                        file_size_unit: 'GB',
                        file_type: file.mimetype,
                        extention: ext,
                    },
                });

                if (findClientUsage) {
                    await prisma.client_Usage.update({
                        where: { id: findClientUsage.id },
                        data: {
                            storage_usage: (currentStorageUsage + fileSizeGB).toFixed(4),
                            updatedAt: new Date(),
                        },
                    });
                } else {
                    await prisma.client_Usage.create({
                        data: {
                            client_id: clientId,
                            storage_usage: fileSizeGB.toString(),
                            type_storage: 'GB',
                        },
                    });
                }
            }
            this.sendResponse(res, { message: 'Attachment uploaded successfully.'});

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public deleteAttachments = async (req: Request, res: Response) => {
        try {
            const dealAttachmentId = Number(req.params.id);
            if (isNaN(dealAttachmentId)) {
                this.sendResponse(res, { message: "Invalid Deal ID." }, 400);
                return;
            }

            const findAttachment = await prisma.deal_Attachments.findUnique({ where: {  id: dealAttachmentId }});
            if (!findAttachment) {
                this.sendError(res, { message: 'Deal attachment not found.' }, 404);
                return;
            }

            // Delete file from AWS S3
            const { file_url, client_id, file_size } = findAttachment;
            if (file_url) {
                try {
                    await deletedFileFromS3(file_url);
                } catch (err) {
                    console.warn(`Failed to delete file from S3: ${file_url}`, err);
                }
            }
            // Delete the attachment record from DB
            await prisma.deal_Attachments.delete({ where: { id: dealAttachmentId }});

            const clientUsage = await prisma.client_Usage.findFirst({ where: { client_id } });
            if (clientUsage && file_size) {
                const currentUsage = parseFloat(clientUsage.storage_usage || "0");
                const fileSizeGB = parseFloat(file_size);
                const newUsage = Math.max(currentUsage - fileSizeGB, 0);

                await prisma.client_Usage.update({
                    where: { id: clientUsage.id },
                    data: { storage_usage: newUsage.toFixed(4) },
                });
            }
            this.sendResponse(res, { message: "The file has been removed." });
            
        } catch (err) {
            this.sendError(res, err);
        }
    };

}

export default new DealsController();