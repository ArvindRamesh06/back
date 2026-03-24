/**
 * Unified alerting service for internal operations monitoring.
 *
 * Source (sender) = our infrastructure, configured globally via env vars.
 * Destination     = also fixed globally (our ops team), not per-website.
 *
 * The website context is included in the alert body for debugging, but alerts
 * are always routed to OUR team — not to individual website owners.
 *
 * Supported channels:
 *   1. Email  — global SMTP → NOTIFY_TO_EMAIL (our ops inbox)
 *   2. Chat   — Zoho Cliq webhook → NOTIFY_CLIQ_WEBHOOK (our internal channel)
 *              (Future: WhatsApp, Telegram, Slack, etc. — add new channel fns here)
 *
 * All functions are non-blocking and never throw — notifications must never
 * interrupt the main request lifecycle.
 *
 * Required env vars:
 *   NOTIFY_SMTP_HOST, NOTIFY_SMTP_PORT, NOTIFY_SMTP_SECURE
 *   NOTIFY_SMTP_USER, NOTIFY_SMTP_PASS
 *   NOTIFY_FROM_EMAIL          — sender address (our email)
 *   NOTIFY_FROM_NAME           — sender display name (e.g. "Service Monitor")
 *   NOTIFY_TO_EMAIL            — recipient address (our ops team email)
 *   NOTIFY_CLIQ_WEBHOOK        — Zoho Cliq channel message API endpoint URL
 *   NOTIFY_CLIQ_CLIENT_ID      — Zoho OAuth client ID (for Cliq token refresh)
 *   NOTIFY_CLIQ_CLIENT_SECRET  — Zoho OAuth client secret
 *   NOTIFY_CLIQ_REFRESH_TOKEN  — Refresh token scoped for ZohoCliq.channels.message.ALL
 */

const nodemailer = require("nodemailer");
const axios = require("axios");
const logger = require("../config/logger");

// Lazy-initialised transporter — undefined until first use, null if misconfigured
let notifyTransporter;

// Cliq OAuth token cache — same pattern as zohoAdapter.js
let cliqAccessToken = null;
let cliqTokenExpiry = null;

async function buildNotifyTransporter() {
    const host   = process.env.NOTIFY_SMTP_HOST;
    const user   = process.env.NOTIFY_SMTP_USER;
    const pass   = process.env.NOTIFY_SMTP_PASS;
    const port   = parseInt(process.env.NOTIFY_SMTP_PORT, 10) || 587;
    const secure = process.env.NOTIFY_SMTP_SECURE === "true";

    if (!host || !user || !pass) return null;

    return nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
}

async function getNotifyTransporter() {
    if (notifyTransporter !== undefined) return notifyTransporter;
    try {
        notifyTransporter = await buildNotifyTransporter();
    } catch (err) {
        logger.error("[Notify] Failed to build SMTP transporter:", err.message);
        notifyTransporter = null;
    }
    return notifyTransporter;
}

// ─── Channel: Email ───────────────────────────────────────────────────────────

async function sendEmailAlert(subject, body) {
    const toEmail = process.env.NOTIFY_TO_EMAIL;
    if (!toEmail) return; // not configured — skip silently

    try {
        const mailer = await getNotifyTransporter();
        if (!mailer) return;

        const fromName = process.env.NOTIFY_FROM_NAME || "Service Monitor";
        const fromAddr = process.env.NOTIFY_FROM_EMAIL || process.env.NOTIFY_SMTP_USER;

        await mailer.sendMail({
            from: `"${fromName}" <${fromAddr}>`,
            to:   toEmail,
            subject,
            text: body
        });

        logger.info(`[Notify] Email alert sent to ${toEmail}`);
    } catch (err) {
        logger.error("[Notify] Failed to send email alert:", err.message);
    }
}

// ─── Channel: Zoho Cliq ───────────────────────────────────────────────────────

/**
 * Get (or refresh) a Zoho OAuth access token scoped for Cliq.
 * Tokens are cached for their lifetime minus a 5-minute safety buffer.
 * Returns null if the Cliq OAuth env vars are not configured.
 */
async function getCliqAccessToken() {
    // Return cached token if still valid (5-min buffer for clock drift)
    if (cliqAccessToken && cliqTokenExpiry && Date.now() < cliqTokenExpiry - 300_000) {
        return cliqAccessToken;
    }

    const clientId     = process.env.NOTIFY_CLIQ_CLIENT_ID;
    const clientSecret = process.env.NOTIFY_CLIQ_CLIENT_SECRET;
    const refreshToken = process.env.NOTIFY_CLIQ_REFRESH_TOKEN;

    if (!clientId || !clientSecret || !refreshToken) return null;

    const params = new URLSearchParams();
    params.append("refresh_token", refreshToken);
    params.append("client_id",     clientId);
    params.append("client_secret", clientSecret);
    params.append("grant_type",    "refresh_token");

    const response = await axios.post(
        "https://accounts.zoho.in/oauth/v2/token",
        params
    );

    if (response.data.error) {
        throw new Error(`Zoho Cliq token error: ${JSON.stringify(response.data)}`);
    }

    cliqAccessToken = response.data.access_token;
    const expiresIn = response.data.expires_in_sec || response.data.expires_in || 3600;
    cliqTokenExpiry = Date.now() + (expiresIn * 1000);

    logger.info("[Notify] Cliq access token refreshed");
    return cliqAccessToken;
}

async function sendCliqAlert(body) {
    const webhook = process.env.NOTIFY_CLIQ_WEBHOOK;
    if (!webhook) return; // not configured — skip silently

    try {
        const token   = await getCliqAccessToken();
        const headers = token ? { Authorization: `Zoho-oauthtoken ${token}` } : {};

        await axios.post(webhook, { text: body }, { headers });
        logger.info("[Notify] Cliq alert sent");
    } catch (err) {
        logger.error("[Notify] Failed to send Cliq alert:", err.message);
    }
}

// ─── Dispatcher ───────────────────────────────────────────────────────────────

/**
 * Dispatch an alert to all configured channels.
 * Fire-and-forget — never throws.
 *
 * @param {object|null} websiteInfo  req.website (for context in the alert body)
 * @param {string}      event        Short code e.g. 'SERVER_ERROR', 'CRM_SYNC_FAILED'
 * @param {object}      details      Extra context (endpoint, error message, etc.)
 */
function notify(websiteInfo, event, details = {}) {
    const website = websiteInfo?.name || "Unknown Website";
    const subject = `[Alert] ${event} — ${website}`;
    const body = [
        `Event:   ${event}`,
        `Website: ${website} (id: ${websiteInfo?.id ?? "n/a"})`,
        `Time:    ${new Date().toISOString()}`,
        "",
        `Details:`,
        typeof details === "object"
            ? JSON.stringify(details, null, 2)
            : String(details)
    ].join("\n");

    // Fire all channels concurrently; errors in any channel are silently logged.
    // Promise.allSettled never rejects, so no .catch is needed.
    Promise.allSettled([
        sendEmailAlert(subject, body),
        sendCliqAlert(`*${subject}*\n${body}`)  // Cliq supports basic markdown
    ]);
}

module.exports = { notify };
