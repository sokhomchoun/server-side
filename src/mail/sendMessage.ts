import { transporter } from '../utils/mailTransporter';

export const sendMessage = async (to: string, name?: string) => {
    const info = await transporter.sendMail({
        from: `"SellMeApp" <${process.env.SMTP_USER}>`,
        to,
        subject: 'Message from SellMeApp',
        html: `
            <h1>Welcome to SellMeApp</h1>
            <p>Hi ${name || ''},</p>
            <p>Your account has been created successfully!</p>
            <p>Thank you for joining us.</p>
            <br/>
            <p>Best regards,<br>SellMeApp Team</p>
        `,
    });

    return info;
};