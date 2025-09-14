import { Request, Response } from "express";
import AdminController from "../AdminController";
import prisma from "../../config/prismaClient";
import { TRoles, TUsers } from "../../types";
import bcrypt from 'bcryptjs';
import { PAGINATION } from "../../enums/Pagination";

class RoleController extends AdminController {

    public index = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.query.auth_id);
            const user = await prisma.users.findUnique({ where: { id: userId } });
            const domain = req.query.domain?.toString();

            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;
            
            if (!user || user.role !== 'admin') {
                this.sendError(res, { message: "Forbidden: Only admins can view roles." });
                return;
            }

            const filter: any = {};
            if (domain) filter.domain = domain;

            const roles = await prisma.roles.findMany({
                skip, take: limit, 
                where: filter,
                include: { 
                    permissions: true, 
                    _count: { 
                        select: { 
                            permissions: true, 
                        } 
                    } 
                },
            });

            const totalRoles = await prisma.roles.count({where: filter});
            const totalPages = Math.ceil(totalRoles / limit);
            this.sendResponse(res, { roles, paginations: { currentPage: page, totalPages, totalRoles, limit }});

        } catch (err) {
            this.sendError(res, err);
        }
    };

    //create user roles and permissions
    public store = async (req: Request, res: Response) => {
        try {
            const roles: TRoles = req.body;
            const user = await prisma.users.findUnique({ where: { id: roles.user_id } });

            if (!user || user.role !== 'admin') {
                this.sendError(res, { message: "Forbidden: Only admins can create roles." });
                return;
            }
            const createRole = await prisma.roles.create({
                data: {
                    user_id: roles.user_id,
                    domain: roles.domain,
                    role_name: roles.name,
                    color: roles.color,
                    description: roles.description,
                    client_id: roles.client_id
                }
            });

            if (roles.permissions && roles.permissions.length > 0) {
                const permissionData = roles.permissions.map((perm) => ({
                    role_id: createRole.id,
                    user_id: roles.user_id,
                    domain: roles.domain,
                    name: perm.name,
                    url: perm.url,
                    category: perm.category,
                    client_id: roles.client_id
                })); 
                
                await prisma.permissions.createMany({
                    data: permissionData,
                });
            }
            this.sendResponse(res, { message: 'roles created successful' });

        } catch (err) {
            this.sendError(res, err)
        }
    };

    public update = async (req: Request, res: Response) => {
        try {
            const roleId = parseInt(req.params.id);
            const roles: TRoles = req.body;

            const user = await prisma.users.findUnique({ where: { id: Number(roles.user_id) } });
            if (!user || user.role !== 'admin') {
                this.sendError(res, { message: 'Forbidden: Only admins can update roles.' });
                return;
            }

            const findRoleId = await prisma.roles.findUnique({ where: { id: roleId } });
            if (!findRoleId) {
                this.sendError(res, { message: 'Role not found.' });
            }
            await prisma.roles.update({
                where: { id: roleId },
                data: {
                    role_name: roles.name,
                    description: roles.description,
                    color: roles.color,
                }
            });
            await prisma.permissions.deleteMany({
                where: { role_id: roleId }
            });

            if (roles.permissions && roles.permissions.length > 0) {
                await prisma.permissions.createMany({
                    data: roles.permissions.map(p => ({
                        name: p.name,
                        url: p.url,
                        category: p.category,
                        role_id: roleId,
                        user_id: roles.user_id,
                    }))
                });
            };
            this.sendResponse(res, { message: 'Role update successful.' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public delete = async (req: Request, res: Response) => {
        try {
            const roleId = parseInt(req.params.id);
            await prisma.permissions.deleteMany({
                where: { role_id: roleId }
            });

            await prisma.roles.delete({
                where: { id: roleId }
            });

            this.sendResponse(res, { message: 'Role deleted successfully.'});
        } catch (err) {
            this.sendError(res, err);
        }   
    };

    public getRoleUsers = async (req: Request, res: Response) => {
        try {
            const domain = req.query.domain?.toString(); 
            const filter: any = {};
            if (domain) filter.domain = domain;

            const roleUsers = await prisma.roles.findMany({
                where: filter,
                orderBy: { id: 'desc' },
                select: {
                    id: true,
                    role_name: true,
                    color: true
                },
            });
            this.sendResponse(res, roleUsers);
            
        } catch (err) {
            this.sendError(res, err);
        }
    };

    public createRoleUsers = async (req: Request, res: Response) => {
        try {
            const users: TUsers = req.body;
            const userId = Number(users.user_id);

            const user = await prisma.users.findUnique({ where: { id: userId } });
            if (!user || user.role !== 'admin') {
                this.sendError(res, { message: 'Unauthorized: Only admins can create users.' });
                return;
            }
            
            const findEmail = await prisma.users.findFirst({ where: { email: users.email }});
            if (findEmail) {
                this.sendError(res, { message: 'Email is already registered.'});
                return;
            }
            const hashedPassword = await bcrypt.hash(users.password_hash, 10); 

            await prisma.users.create({
                data: {
                    domain: user.domain,
                    email: users.email,
                    name: users.name,
                    password_hash: hashedPassword,
                    role: users.role,
                    status: 'pending',
                    client_id: user.client_id
                }
            });

            await prisma.sub_Clients.create({
                data: {
                    client_id: user.client_id,
                    domain: user.domain,
                    email: users.email,
                    role: users.role,
                    auto_block: false,
                    is_block: false, 
                    createdBy: Number(users.user_id)
                }
            })

            this.sendResponse(res, { message: 'User role created successful.' }, 201);

        } catch (err) {
            this.sendError(res, err);
        }
    };
       
    public getPermission = async (req: Request, res: Response) => {
        try {
            const authUserId = Number(req.query.auth_id);
            const domain = req.query.domain?.toString();

            const page = Number(req.query.page) || PAGINATION.DEFAULT_PAGE;
            const limit = Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT;
            const skip = (page - 1) * limit;

            const user = await prisma.users.findUnique({ where: { id: authUserId } });
            if (!user || user.role !== 'admin') {
                this.sendError(res, { message: "Forbidden: Only admins can view users." });
                return;
            }

            const filter: any = { role: { not: 'admin' }};
            if (domain) filter.domain = domain;

            const users = await prisma.users.findMany({
                skip,
                take: limit,
                where: filter,
                select: {
                    id: true,
                    email: true,
                    name: true,
                    avatar_url: true,
                    role: true,
                    status: true,
                    last_login: true,
                    joined: true,
                },
                orderBy: { id: 'desc' }
            });

            const count = await prisma.users.count({ where: filter });
            const totalPages = Math.ceil(count / limit);

            this.sendResponse(res, {
                users,
                count,
                paginations: {
                    currentPage: page,
                    totalPages,
                    totalUsers: count,
                    limit,
                }
            });
        } catch (err) {
            this.sendError(res, err);
        }
    };

    public updateUsers = async (req: Request, res: Response) => {
        try {
            const userId = parseInt(req.params.id);
            const user: TUsers = req.body;
            const authUserId = req.body.auth_id;
            // Find the user performing the update
            const authUser = await prisma.users.findUnique({ where: { id: Number(authUserId) } });

            if (!authUser || authUser.role !== 'admin') {
                this.sendError(res, { message: 'Forbidden: Only admins can update users.' });
                return;
            }

            if (!userId) {
                this.sendError(res, { message: 'User role not found.' });
            }
            await prisma.users.update({
                where: { id: userId },
                data: {
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    status: user.status
                }
            });
            this.sendResponse(res, { message: 'User updated successful.' });
        } catch (err) {
            this.sendError(res, err);
        }
    };

    public deleteUser = async (req: Request, res: Response) => {
        try {
            const userId = parseInt(req.params.id);
            const authIdParam = req.body.auth_id;

            if (!authIdParam || isNaN(Number(authIdParam))) {
                this.sendError(res, { message: "Invalid or missing auth_id" });
            }
            const authUserId = Number(authIdParam);
            const user = await prisma.users.findUnique({ where: { id: authUserId } });

            if (!user || user.role !== 'admin') {
                this.sendError(res, { message: "Forbidden: Only admins can delete roles." });
                return;
            }
            if (!userId) {
                this.sendError(res, { message: 'User role not found.' });
            }

            await prisma.deals.deleteMany({ where: { user_id: userId } });
            await prisma.pipelines.deleteMany({ where: { user_id: userId } });
            await prisma.contact.deleteMany({ where: { user_id: userId } });
            await prisma.notes.deleteMany({ where: { user_id: userId } });
            await prisma.product.deleteMany({ where: { user_id: userId } });
            await prisma.product_Categories.deleteMany({ where: { user_id: userId } });
            await prisma.contact_Categories.deleteMany({ where: { user_id: userId } });
            await prisma.share_Pipelines.deleteMany({ where: { invited_by: userId } });
            await prisma.pipeline_Stages.deleteMany({ where: { user_id: userId } });
            await prisma.permissions.deleteMany({ where: { user_id: userId } });
            await prisma.roles.deleteMany({ where: { user_id: userId } });
            await prisma.sessions.deleteMany({ where: { user_id: userId } });
            await prisma.user_Preferences.deleteMany({ where: { user_id: userId } });

            await prisma.users.delete({ where: { id: userId } });
            this.sendResponse(res, { message: 'User deleted successfully.' });
            
        } catch (err) {
            this.sendError(res, err);
        }
    };
}

export default new RoleController();