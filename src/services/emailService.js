const nodemailer = require("nodemailer");
const logger = require("../config/logger");

// Module-level transporter used when no per-website email config is provided.
// Lazily initialised on first use.
let defaultTransporter;

/**
 * Build a nodemailer transporter from a config object.
 * Falls back to global env vars when a field is missing from config.
 *
 * @param {object} emailConfig  settings.email block from api_keys, or {}
 */
async function buildTransporter(emailConfig = {}) {
    const isProduction = process.env.NODE_ENV === "production";

    const host   = emailConfig.host || process.env.SMTP_HOST;
    const user   = emailConfig.user || process.env.SMTP_USER;
    const pass   = emailConfig.pass || process.env.SMTP_PASS;
    const port   = parseInt(emailConfig.port || process.env.SMTP_PORT, 10) || 587;
    const secure = (emailConfig.secure !== undefined)
        ? emailConfig.secure
        : process.env.SMTP_SECURE === "true";

    if (isProduction) {
        // Production requires real SMTP credentials
        if (!host || !user || !pass) {
            logger.error(
                "Email transporter not configured: SMTP host, user, and pass are required in production"
            );
            return null;
        }

        const t = nodemailer.createTransport({ host, port, secure, auth: { user, pass } });

        await new Promise((resolve, reject) => {
            t.verify((error, success) => {
                if (error) { logger.error("Email transporter verify failed:", error); reject(error instanceof Error ? error : new Error(String(error))); }
                else { logger.info("Email transporter ready"); resolve(success); }
            });
        });

        return t;
    } else {
        // Development: use Ethereal test account
        const testAccount = await nodemailer.createTestAccount();
        const t = nodemailer.createTransport({
            host: "smtp.ethereal.email",
            port: 587,
            secure: false, // NOSONAR — port 587 uses STARTTLS (encrypted); secure:false is correct here
            auth: { user: testAccount.user, pass: testAccount.pass }
        });
        logger.info(`Ethereal Email Ready | User: ${testAccount.user}`);
        return t;
    }
}

/**
 * Get (or lazily create) the default module-level transporter.
 * Used when no per-website email config is supplied.
 */
async function getDefaultTransporter() {
    if (defaultTransporter) return defaultTransporter;

    try {
        defaultTransporter = await buildTransporter({});
        return defaultTransporter;
    } catch (err) {
        logger.error("Failed to create default email transporter:", err);
        defaultTransporter = null;
        return null;
    }
}

/**
 * Send a welcome/subscription email.
 *
 * @param {string} toEmail
 * @param {string} source       newsletter source identifier
 * @param {string|null} token   unsubscribe token
 * @param {object} emailConfig  per-website settings.email block (optional)
 */
async function sendWelcomeEmail(toEmail, source = "newsletter", token = null, emailConfig = {}) {
    try {
        const hasPerWebsiteConfig = !!(emailConfig.host || emailConfig.user);

        let mailer;
        if (hasPerWebsiteConfig) {
            // Build a fresh transporter from per-website credentials
            mailer = await buildTransporter(emailConfig);
        } else {
            // Use shared default transporter (backed by global env vars)
            mailer = await getDefaultTransporter();
        }

        if (!mailer) return;

        const baseUrl     = process.env.CLIENT_URL || "http://127.0.0.1:5500";
        const fromName    = emailConfig.from_name    || process.env.EMAIL_FROM_NAME    || "Support";
        const fromAddress = emailConfig.from_address || process.env.EMAIL_FROM_ADDRESS || "support@getcamped.com";

        let unsubscribeUrl = "#";
        if (token) {
            unsubscribeUrl = `${baseUrl}/unsubscribe.html?token=${token}`;
        }

        let subject    = "Welcome to the Newsletter!";
        let text       = "Thank you for subscribing to our newsletter. Stay tuned for updates!";
        let htmlHeader = "Welcome to the Newsletter!";
        let htmlBody   = `
            <p>Hi there,</p>
            <p>Thank you for subscribing to our weekly newsletter.</p>
            <p>You'll receive the latest updates, tips, and insights directly in your inbox.</p>
        `;
        let senderName = fromName;

        if (source?.includes("community")) {
            subject    = "Welcome to the Community!";
            text       = "Welcome to our community! We are excited to have you on board.";
            htmlHeader = "Welcome to the Community!";
            htmlBody   = `
                <p>Hi there,</p>
                <p>We are thrilled to welcome you to our growing community of tech enthusiasts.</p>
                <p>Get ready for exclusive discussions, networking events, and more.</p>
            `;
        }

        const html = `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
                <h2>${htmlHeader}</h2>
                ${htmlBody}
                <br>
                <p>Cheers,<br>${senderName}</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 30px 0;">
                <p style="font-size: 12px; color: #999; text-align: center;">
                    You received this email because you signed up on our website.
                    <br>
                    <a href="${unsubscribeUrl}" style="color: #999; text-decoration: underline;">Unsubscribe</a>
                </p>
            </div>
        `;

        const info = await mailer.sendMail({
            from:    `"${senderName}" <${fromAddress}>`,
            to:      toEmail,
            subject: subject,
            text:    text,
            html:    html,
        });

        logger.info(`Email sent: ${info.messageId}`);

        // Preview URL only available with Ethereal (dev only)
        if (process.env.NODE_ENV !== "production") {
            logger.info(`Preview URL: ${nodemailer.getTestMessageUrl(info)}`);
        }

        return info;
    } catch (err) {
        logger.error("Error sending email:", err);
    }
}

module.exports = { sendWelcomeEmail };
