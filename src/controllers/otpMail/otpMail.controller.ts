import { Request, Response } from "express";
import AdminController from "../AdminController";
import prisma from "../../config/prismaClient";
import { otpMessage } from "../../mail/otpMessage";
import { transporter } from "../../utils/mailTransporter";

// Temporary in-memory store for OTPs
const otpStore: { [email: string]: { otp: string; expiresAt: number } } = {};

class otpMailController extends AdminController {

    public send = async (req: Request, res: Response) => {
        try {
            const { email } = req.body;
            if (!email) {
                this.sendError(res, { message: 'Email is required.' });
                return;
            }

            const user = await prisma.users.findUnique({ where: { email }});
            if (!user) {
                this.sendError(res, { message: "No user found with this email." });
                return;
            }
            
            // Generate a 6-digit OTP
            const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
            // Save OTP with expiration (5 mins)
            otpStore[email] = { otp: otpCode, expiresAt: Date.now() + 5 * 60 * 1000 };

            const expiresAt = new Date(Date.now() + 5 * 60 * 1000); 
            await prisma.otp_Codes.upsert({
                where: { email },
                update: {
                    code: otpCode,
                    expiresAt,
                    attempts: 0,
                    createdAt: new Date()
                },
                create: {
                    email,
                    code: otpCode,
                    expiresAt,
                    attempts: 0
                }
            });

            await transporter.sendMail(otpMessage(email, otpCode));
            this.sendResponse(res, { message: 'OTP sent to your email' });

        } catch (err) {
            this.sendError(res, err);
        }
    };

    public verify = async (req: Request, res: Response) => {
        try {
            const { email, otp } = req.body;
            if (!email || !otp) {
                this.sendError(res, { message: 'Email and OTP are required,' }, 400);
                return;
            }

            const record = otpStore[email];
            if (!record) {
                this.sendError(res, { message: 'No OTP found for this email.' }, 400);
                return;
            }

            if (Date.now() > record.expiresAt) {
                delete otpStore[email];
                this.sendError(res, { message: 'OTP has expired.' });
                return;
            }

            delete otpStore[email];

            this.sendResponse(res, { message: 'OTP verified successfully' });

        } catch (err) {
            this.sendError(res, err);
        }
    };
}

export default new otpMailController();