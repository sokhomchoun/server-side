import { Request, Response } from "express";
import AdminController from "../AdminController";
import prisma from "../../config/prismaClient";

class UrlController extends AdminController {

    public index = async (req: Request, res: Response) => {
        try {
            const auth_id = Number(req.params.id);

            if (isNaN(auth_id)) {
                return;
            }
            const user = await prisma.users.findUnique({ 
                where: { id: auth_id }, 
                select: { 
                    role: true, 
                    domain: true,
                    client:  {
                        select: {
                            domain: true
                        }
                    }},});

            if (!user || !user.role) {
                this.sendError(res, { message: 'User or role not found.' });
                return;
            }

            const domainList = user.client?.domain;

            let permissions;
            if (user.role === 'admin') {
                permissions = await prisma.permissions.findMany({ 
                    select: {
                        id: true,
                        user_id: true,
                        role_id: true,
                        url: true
                    }
                });
            } else {
                permissions = await prisma.permissions.findMany({ 
                    where: { role_id: Number(user.role)},
                    select: {
                        id: true,
                        user_id: true,
                        role_id: true,
                        url: true,
                    }
                });
            }
            this.sendResponse(res, { permissions, domain_list: domainList});

        } catch (err) {
            this.sendError(res, err);
        }
    };
}

export default new UrlController();