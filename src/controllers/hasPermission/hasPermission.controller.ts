import { Request, Response } from "express";
import AdminController from "../AdminController";
import prisma from "../../config/prismaClient";

class HasPermissionController extends AdminController {
    public index = async (req: Request, res: Response) => {
        try {
            const auth_id = Number(req.params.id);
            const user = await prisma.users.findUnique({ where: { id: auth_id }, select: { role: true }});

            if (!user || !user.role) {
                this.sendError(res, { message: 'User or role not found.' });
                return;
            }

            let permissions;
            if (user.role === 'admin') {
                permissions = await prisma.permissions.findMany({ 
                    select: {
                        user_id: true,
                        name: true,
                        url: true
                    }
                });
            } else {
                permissions = await prisma.permissions.findMany({ 
                    where: { role_id: Number(user.role)},
                    select: {
                        role_id: true,
                        name: true,
                        url: true,
                    }
                });
            }
            this.sendResponse(res, permissions);

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public getPermissionClient = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id); 
            const domain = req.query.domain as string; 

            if (isNaN(userId)) {
                this.sendError(res, { message: "User Id not valid." });
                return;
            }

            const clients = await prisma.client.findMany({
                where: { domain },
                include: {
                    client_usage: true,
                    pipeline: {
                        where: { user_id: userId },
                        select: { id: true },
                    },
                },
            });     

            const transformedClients = clients.map((client) => ({
                ...client,
                pipeline: client.pipeline.length > 0,
            }));
            this.sendResponse(res, transformedClients);

        } catch (err) {
            this.sendError(res, err);
        }
    };


}


export default new HasPermissionController();