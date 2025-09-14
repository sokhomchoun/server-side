import { Request, Response } from "express";
import AdminController from "../AdminController";
import { uploadFileToS3, deletedFileFromS3 } from "../../aws/file.service";
import prisma from "../../config/prismaClient";
import { TUsers } from "../../types";
import path from "path";
import bcrypt from "bcryptjs";

class ProfileController extends AdminController {
    
    public profile = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const file = req.file; 
            const users: TUsers = req.body;

            if (isNaN(userId)) {
                this.sendError(res, { message: "Invalid user ID" });
                return;
            }

            const existingUser = await prisma.users.findUnique({ where: { id: userId } });
            if (!existingUser) {
                this.sendError(res, { message: "User not found" }, 404);
                return;
            }

            let avatarUrl: string | undefined;

            if (file) {
                const domainId = users.domain || "unknown";
                const timestamp = Date.now();
                const fileExtension = file.originalname;
                const safeFileName = `${timestamp}_${fileExtension}`;

                avatarUrl = await uploadFileToS3(file, { folder: domainId.toString(), filename: safeFileName });

                if (existingUser.avatar_url) {
                    try {
                        await deletedFileFromS3(existingUser.avatar_url);
                    } catch (deleteErr) {
                        console.warn("Failed to delete old avatar:", deleteErr);
                    }
                }

                await prisma.users.update({
                    where: { id: userId },
                    data: {
                        name: users.name,
                        email: users.email,
                        company: users.company,
                        avatar_url: avatarUrl,
                    },
                });

            } else {
                await prisma.users.update({
                    where: { id: userId },
                    data: {
                        name: users.name,
                        email: users.email,
                        company: users.company,
                    },
                });
            }
            this.sendResponse(res, { avatar_url: avatarUrl, message: 'Profile updated successfully'});

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public updatePassword = async (req: Request, res: Response) => {
        try {
            const userId = Number(req.params.id);
            const { current_password, new_password, confirm_password } = req.body;

            if (isNaN(userId)) {
                this.sendError(res, { message: 'Invalid user Id.' });
                return;
            }

            if (new_password !== confirm_password) {
                this.sendError(res, { message: "New passwords do not match" }, 400);
                return;
            }

            const findUser = await prisma.users.findUnique({ where: { id: userId }});
            if (!findUser) {
                this.sendError(res, { message: 'User not found.' }, 404);
                return;
            }

            const isMatch = await bcrypt.compare(current_password, findUser.password_hash);
            if (!isMatch) {
                this.sendError(res, { message: 'Current password is incorrect.' }, 401);
                return;
            }

            const hashedPassword = await bcrypt.hash(new_password, 10);
            await prisma.users.update({ where: { id: userId }, data: { password_hash: hashedPassword }});

            this.sendResponse(res, { message: 'Password updated successfully.' });

        } catch (err) {
            this.sendError(res, err);
        }
    }

}

export default new ProfileController();
