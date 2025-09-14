import { transporter } from '../utils/mailTransporter';

export const ShareNoteMessage = async (to: string, senderName: string | null, noteTitle: string) => {
    const info = await transporter.sendMail({
        from: `"SellMeApp" <${process.env.SMTP_USER}>`,
        to,
        subject: `${senderName} has shared a note with you on SellMeApp`,
        html: `
            <h1>Note Shared with You</h1>
            <p>Hi,</p>
            <p><strong>${senderName}</strong> has shared a note titled <strong>${noteTitle}</strong> with you.</p>
            <p>You can view the note in your SellMeApp account.</p>
            <br/><br/>
            <p>Best regards,<br>SellMeApp Team</p>
        `,
    });

    return info;
};
