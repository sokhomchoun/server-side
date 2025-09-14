import { Request, Response } from "express";
import AdminController from "../AdminController";
import { TUsers, TRoles, TPermissions } from "../../types";
import prisma from "../../config/prismaClient";
import bcrypt from 'bcrypt'; 
import jwt from 'jsonwebtoken';
import Joi from "joi";

class AuthController extends AdminController {
    
    public signin = async (req: Request, res: Response) => {
        try {
            const users: TUsers = req.body;
            // Validate email and password_hash
            const signinSchema = Joi.object({
                email: Joi.string().email().required(),
                password_hash: Joi.string().min(6).required()
            });

            const { error } = signinSchema.validate(req.body);
            if (error) {
                this.sendError(res, { message: error.details[0].message.replace(/['"]/g, '') }, 400);
                return;
            }

            const findUser = await prisma.users.findFirst({
                where: { email: users.email },
                include: {  client: true }
            });

            if (!findUser) {
                this.sendError(res, { message: 'User not found' }, 404);
                return;
            }

            if (findUser.client?.is_block) {
                this.sendError(res, { message: 'Account has been blocked.' }, 423);
                return;
            }

            const isPasswordValid = await bcrypt.compare(users.password_hash, findUser.password_hash || '');
            if (!isPasswordValid) {
                this.sendError(res, { message: 'Invalid password' }, 401);
                return;
            }

            // Update user status and login timestamp
            await prisma.users.update({
                where: { id: findUser.id },
                data: {
                    status: 'active',
                    last_login: new Date().toISOString()
                }
            });

            // Generate JWT token
            const token = jwt.sign({ userId: findUser.id }, process.env.JWT_SECRET as string, { expiresIn: '7d' });
            const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
            const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

            // Clean up old sessions
            await prisma.sessions.deleteMany({
                where: {
                    user_id: findUser.id,
                    expiresAt: { lt: new Date() }
                }
            });

            // Handle session creation/update
            const existingSession = await prisma.sessions.findFirst({
                where: {
                    user_id: findUser.id
                }
            });

            const sessionData = {
                token,
                updatedAt: new Date(),
                expiresAt,
                ip_address: Array.isArray(ipAddress) ? ipAddress[0] : ipAddress || null
            };

            if (existingSession) {
                await prisma.sessions.update({
                    where: { id: existingSession.id },
                    data: sessionData
                });
            } else {
                await prisma.sessions.create({
                    data: {
                        ...sessionData,
                        user_id: findUser.id
                    }
                });
            }

            let displayRole: string | null = null;

            if (findUser.role) {
                const roleId = Number(findUser.role);
                if (!isNaN(roleId)) {
                    const role = await prisma.roles.findUnique({ where: { id: roleId }});

                    if (role?.role_name) {
                        displayRole = role.role_name.toLowerCase();
                    }
                } else if (typeof findUser.role === 'string') {
                    displayRole = findUser.role.toLowerCase();
                }
            }

            displayRole = displayRole || 'admin';

            this.sendResponse(res, {
                message: 'Login successful',
                access_token: token,
                auth: findUser.id,
                avatarUrl: findUser.avatar_url,
                name: findUser.name,
                email: findUser.email,
                role: displayRole,
                company: findUser.company,
                domainList: findUser.client?.domain,
                client_id: findUser.client?.id
            });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public validToken = async (req: Request, res: Response) => {
        try {
            const { payload: token } = req.body;
            const tokenRecord = await prisma.sessions.findUnique({ where: { token } });

            if (!tokenRecord) {
                this.sendError(res, { message: 'Token not found.' });
            }
            const user = await prisma.users.findUnique({ where: { id: tokenRecord?.user_id } });
            if (!user) {
                this.sendError(res, { message: 'User not found.' });
            }
            this.sendResponse(res, { token: tokenRecord?.token });
        } catch (err) {
            this.sendError(res, err);
        }
    }

}

export default new AuthController();