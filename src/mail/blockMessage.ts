import { transporter } from '../utils/mailTransporter';

export const blockMessage = async (to: string, name?: string) => {
    const info = await transporter.sendMail({
        from: `"SellMeApp" <${process.env.SMTP_USER}>`,
        to,
        subject: 'Your SellMeApp Account Has Been Blocked',
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px;">
            <h2 style="color: #e63946;">Account Blocked Notification</h2>
            <p>Hello ${name},</p>
            <p>We would like to inform you that your account on <strong>SellMeApp</strong> has been <strong>blocked</strong> due to policy violations or administrative reasons.</p>
            <p>If you believe this was a mistake or have questions, please contact our support team.</p>
            <br/>
            <p>Thank you,</p>
            <p>SellMeApp Team</p>
          </div>
        `,
    });

    return info;
};

export const unblockMessage = async (to: string, name?: string) => {
    return await transporter.sendMail({
        from: `"SellMeApp" <${process.env.SMTP_USER}>`,
        to,
        subject: 'Your SellMeApp Account Has Been Unblocked',
        html: `
            <div style="font-family: Arial, sans-serif;">
                <h2 style="color: #38b000;">Account Unblocked</h2>
                <p>Hello ${name},</p>
                <p>We’re happy to inform you that your account has been <strong>unblocked</strong> and you now have full access to the platform again.</p>
                <p>If you have any questions, feel free to contact our support team.</p>
                <br/>
                <p>Thank you,<br/>SellMeApp Team</p>
            </div>
        `
    });
};
