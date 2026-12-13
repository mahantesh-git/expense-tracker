const nodemailer = require('nodemailer');

const sendEmail = async (options) => {
  if (!options || !options.email) {
    throw new Error('Recipient email is required');
  }

  // Use user-provided SMTP credentials from .env, or fallback to Ethereal Email for testing
  let transporter;

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  } else {
    // Generate test SMTP service account from ethereal.email if no real config provided
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
  }

  const message = {
    from: `${process.env.FROM_NAME || 'Expense Tracker'} <${process.env.FROM_EMAIL || 'noreply@expensetracker.local'}>`,
    to: options.email,
    subject: options.subject,
    text: options.message,
    html: options.html,
  };

  const info = await transporter.sendMail(message);

  if (!process.env.SMTP_HOST) {
    console.log("Preview URL: %s", nodemailer.getTestMessageUrl(info));
  }

  return info;
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Builds subject, plain-text fallback, and Gmail/mobile-friendly Crimson Dark HTML for OTP resets.
 */
const buildPasswordResetOtpEmail = ({ username, email, otp, expiresInMinutes = 10 }) => {
  const safeUser = escapeHtml(username || 'there');
  const safeEmail = email ? escapeHtml(email) : '';
  const safeOtp = escapeHtml(otp);
  const preheader = `Use code ${safeOtp} to reset your Expense Tracker password. Expires in ${expiresInMinutes} minutes.`;

  const subject = `${otp} is your Expense Tracker password reset code`;

  const message = [
    `Hi @${username || 'there'},`,
    '',
    'An administrator initiated a password reset for your Expense Tracker account.',
    `Verification code: ${otp}`,
    ...(email ? [`Account email: ${email}`] : []),
    `Valid for: ${expiresInMinutes} minutes (up to 5 attempts)`,
    '',
    'What happens next:',
    '1. Share this 6-digit code only with the administrator assisting your reset.',
    '2. Your new password takes effect immediately once verified.',
    '',
    'If you did not expect this reset, you can safely ignore this email — your current password has not changed.',
    '',
    '— Expense Tracker Security',
  ].join('\n');

  const emailSuffix = safeEmail ? ` <span style="color:#a1a1aa;">(${safeEmail})</span>` : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <title>Confirm Password Reset</title>
</head>
<body style="margin:0;padding:0;width:100%;background-color:#121216;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;margin:0;padding:0;background-color:#121216;">
    <tr>
      <td style="height:4px;background:linear-gradient(90deg,#9f1239,#e03d52,#fb7185);font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding:24px 20px 18px 20px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td valign="middle">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="width:34px;height:34px;line-height:34px;border-radius:9px;background-color:#e03d52;text-align:center;vertical-align:middle;font-weight:700;font-size:16px;color:#ffffff;">
                    &#8377;
                  </td>
                  <td style="padding-left:10px;font-size:16px;font-weight:700;letter-spacing:-0.2px;color:#ffffff;">
                    Expense Tracker
                  </td>
                </tr>
              </table>
            </td>
            <td align="right" valign="middle">
              <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:rgba(224,61,82,0.14);border:1px solid rgba(224,61,82,0.35);font-size:10px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#fda4af;">
                Security Check
              </span>
            </td>
          </tr>
        </table>

        <h1 style="margin:22px 0 8px 0;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.3px;color:#ffffff;">
          Confirm Password Reset
        </h1>
        <p style="margin:0;font-size:14px;line-height:1.65;color:#d4d4d8;">
          Hi <strong style="color:#ffffff;">@${safeUser}</strong>${emailSuffix}, an administrator initiated a password reset for your account. Use the verification code below to authorize the change.
        </p>
      </td>
    </tr>

    <tr>
      <td style="padding:2px 20px 18px 20px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#181318;border:1px solid rgba(224,61,82,0.42);border-radius:12px;">
          <tr>
            <td align="center" style="padding:22px 16px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#fda4af;margin-bottom:12px;">
                One-Time Verification Code
              </div>
              <div style="display:inline-block;padding:12px 24px;background-color:#09090b;border:1px dashed rgba(224,61,82,0.6);border-radius:10px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:7px;color:#ffffff;line-height:1.2;-webkit-user-select:all;user-select:all;">
                ${safeOtp}
              </div>
              <div style="margin-top:12px;font-size:12px;color:#a1a1aa;">
                Tap code to copy &middot; Expires in <strong style="color:#f4f4f5;">${expiresInMinutes} min</strong> &middot; 5 tries max
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <tr>
      <td style="padding:0 20px 24px 20px;">
        <div style="background-color:#18181b;border:1px solid #27272a;border-left:3px solid #e03d52;border-radius:8px;padding:12px 14px;">
          <p style="margin:0;font-size:12px;line-height:1.55;color:#d4d4d8;">
            <strong style="color:#ffffff;">Didn&rsquo;t expect this?</strong> Only share this code with a trusted Expense Tracker administrator. You can ignore this message to keep your current password unchanged.
          </p>
        </div>
      </td>
    </tr>

    <tr>
      <td style="padding:14px 20px;border-top:1px solid #27272a;background-color:#0f0f13;text-align:center;font-size:11px;color:#a1a1aa;">
        Automated security notification from Expense Tracker &middot; Do not reply
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, message, html };
};

const buildWelcomeInviteEmail = ({ username, email, otp, expiresInHours = 24 }) => {
  const safeUser = escapeHtml(username || 'there');
  const safeOtp = escapeHtml(otp);
  const subject = `Welcome to Expense Tracker — your setup code is ${otp}`;
  const message = [
    `Hi @${username || 'there'},`,
    '',
    'Your Expense Tracker account has been created.',
    `Username: ${username}`,
    `One-time setup code: ${otp}`,
    `Valid for: ${expiresInHours} hours`,
    '',
    'To set your password:',
    '1. Open Expense Tracker and tap "Forgot password?" on the Sign in screen.',
    `2. Enter your email (${email}), the code ${otp}, and choose your password.`,
    '',
    '— Expense Tracker',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#F6F4EF;font-family:'DM Sans',-apple-system,BlinkMacSystemFont,sans-serif;color:#1B1A17;">
  <div style="max-width:480px;margin:0 auto;padding:24px;border:1px solid #E4E0D6;border-radius:14px;background-color:#F6F4EF;">
    <h2 style="margin:0 0 8px 0;font-size:22px;color:#1B1A17;">Welcome, ${safeUser}</h2>
    <p style="margin:0 0 16px 0;font-size:14px;color:#6B665C;line-height:1.6;">
      Your Expense Tracker account is ready. Use this one-time setup code on the Sign in screen under <strong>Forgot password?</strong> to choose your password.
    </p>
    <div style="padding:16px;border:1px solid #CFCABD;border-radius:14px;text-align:center;font-size:28px;font-weight:600;letter-spacing:6px;color:#1B1A17;">
      ${safeOtp}
    </div>
    <p style="margin:16px 0 0 0;font-size:12px;color:#6B665C;">
      Username: <strong style="color:#1B1A17;">${safeUser}</strong> &middot; Expires in ${expiresInHours} hours
    </p>
  </div>
</body>
</html>`;

  return { subject, message, html };
};

module.exports = { sendEmail, buildPasswordResetOtpEmail, buildWelcomeInviteEmail };
