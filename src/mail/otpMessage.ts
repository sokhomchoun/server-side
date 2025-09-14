export const otpMessage = (email: string, otpCode: string) => {
  return {
    from: `"SellMeApp Security" <${process.env.SMTP_USER}>`,
    to: email,
    subject: "🔐 Your SellMeApp Verification Code",
    text: `
      Hi there!

      Your verification code is: ${otpCode}

      This code will expire in 5 minutes for security reasons.

      If you didn't request this code, please ignore this email.

      Best regards,
      SellMeApp Team
    `,
    html: `
      <!DOCTYPE html>
      <html>
          <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <title>Your Verification Code</title>
          </head>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
              <div style="background: #f8f9fa; padding: 30px; border-radius: 10px; margin-bottom: 20px;">
                  <h2 style="color: #333; margin-top: 0;">Hi there!</h2>
                  <p style="font-size: 16px; margin-bottom: 20px;">Your verification code is:</p>
                  <div style="background: white; border: 2px solid #E53B2F; border-radius: 8px; padding: 20px; text-align: center; margin: 20px 0;">
                      <span style="font-size: 24px; font-weight: bold; color: #E53B2F; letter-spacing: 3px;">${otpCode}</span>
                  </div>
                  <p style="color: #666; font-size: 14px; margin-top: 20px;">
                  ⏰ This code will expire in <strong>5 minutes</strong> for security reasons.
                  </p>
              </div>

              <div style="border-top: 1px solid #eee; padding-top: 20px; color: #666; font-size: 12px;">
                  <p>If you didn't request this code, please ignore this email.</p>
                  <p>Best regards,<br><strong>SellMeApp Team</strong></p>
              </div>
          </body>
      </html>
    `,
  };
};
