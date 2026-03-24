/**
 * Notification smoke-test.
 *
 * Usage:
 *   node scripts/test-notify.js
 *
 * Fires every outbound notification channel directly (no HTTP server needed):
 *   1. Alert notification  → Zoho Cliq webhook + alert email to dev@softknack.com
 *   2. Newsletter email    → Zoho Mail SMTP (or Ethereal if SMTP_USER is empty)
 *
 * After running, check:
 *   → Zoho Cliq channel  "wesbiteerrornotification"  for the alert message
 *   → dev@softknack.com  for the alert email
 *   → Server logs / console for the Ethereal preview URL (newsletter)
 */

require("dotenv").config();
const path = require("path");

// ─── Helpers ─────────────────────────────────────────────────────────────────

const CHECK  = "  ✓";
const CROSS  = "  ✗";
const ARROW  = "  →";

function section(title) {
    console.log(`\n${"─".repeat(60)}`);
    console.log(`  ${title}`);
    console.log("─".repeat(60));
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function run() {
    console.log("\n╔════════════════════════════════════════════════════════════╗");
    console.log("║              Notification Smoke Test                       ║");
    console.log("╚════════════════════════════════════════════════════════════╝");

    // ── 1. Validate env vars ──────────────────────────────────────────────────
    section("1. Env Config Check");

    const cliqWebhook = process.env.NOTIFY_CLIQ_WEBHOOK;
    const notifySMTP  = process.env.NOTIFY_SMTP_HOST;
    const notifyUser  = process.env.NOTIFY_SMTP_USER;
    const notifyTo    = process.env.NOTIFY_TO_EMAIL;
    const smtpUser    = process.env.SMTP_USER;

    console.log(cliqWebhook
        ? `${CHECK} NOTIFY_CLIQ_WEBHOOK = ${cliqWebhook.substring(0, 55)}...`
        : `${CROSS} NOTIFY_CLIQ_WEBHOOK not set — Cliq alerts will be skipped`
    );
    console.log(notifySMTP && notifyUser
        ? `${CHECK} NOTIFY SMTP = ${notifyUser} via ${notifySMTP}`
        : `${CROSS} NOTIFY_SMTP_HOST / NOTIFY_SMTP_USER not set — alert emails skipped`
    );
    console.log(notifyTo
        ? `${CHECK} NOTIFY_TO_EMAIL = ${notifyTo}`
        : `${CROSS} NOTIFY_TO_EMAIL not set`
    );
    console.log(smtpUser
        ? `${CHECK} SMTP_USER = ${smtpUser} (newsletter uses real Zoho)`
        : `${ARROW} SMTP_USER empty → newsletter emails use Ethereal (dev mode)`
    );

    // ── 2. Alert notification (Cliq + email) ──────────────────────────────────
    section("2. Alert Notification (Cliq + Email)");

    console.log("  Firing SERVER_ERROR alert...\n");

    // Require after env is loaded
    const { notify } = require(path.join(__dirname, "../src/services/notifyService"));

    notify(
        { name: "Softknack Dev (test)", id: 0 },
        "SERVER_ERROR",
        {
            endpoint: "/lead",
            method:   "POST",
            status:   500,
            error:    "Test alert fired from scripts/test-notify.js — everything is fine!"
        }
    );

    // Give the fire-and-forget Promises time to settle
    await wait(4000);

    console.log(`\n${CHECK} Alert dispatched.`);
    console.log(`${ARROW} Cliq  → open channel "wesbiteerrornotification" in Zoho Cliq`);
    console.log(`${ARROW} Email → check inbox: ${notifyTo || "(NOTIFY_TO_EMAIL not set)"}`);

    // ── 3. Newsletter welcome email ───────────────────────────────────────────
    section("3. Newsletter Welcome Email");

    console.log("  Sending welcome email to dev@softknack.com...\n");

    const { sendWelcomeEmail } = require(path.join(__dirname, "../src/services/emailService"));

    await sendWelcomeEmail(
        "dev@softknack.com",
        "newsletter",
        "test-unsubscribe-token-abc123",
        {} // no per-website config → uses global SMTP_* or Ethereal fallback
    );

    await wait(2000);

    if (!smtpUser) {
        console.log(`${CHECK} Newsletter email sent via Ethereal (dev mode).`);
        console.log(`${ARROW} Check server/console logs above for the Ethereal preview URL`);
        console.log(`${ARROW} URL format: https://ethereal.email/message/<id>`);
    } else {
        console.log(`${CHECK} Newsletter email sent via Zoho Mail (${smtpUser}).`);
        console.log(`${ARROW} Check inbox: dev@softknack.com`);
    }

    // ── 4. Live trigger instructions ─────────────────────────────────────────
    section("4. Live End-to-End Trigger (optional)");

    console.log("  To fire a real alert through the full HTTP request path,");
    console.log("  submit a lead with an unregistered source:");
    console.log();
    console.log("  curl -X POST http://localhost:5001/lead \\");
    console.log('    -H "Content-Type: application/json" \\');
    console.log('    -H "x-api-key: <YOUR_API_KEY>" \\');
    console.log("    -d '{");
    console.log('      \"firstName\":\"Test\",\"lastName\":\"User\",');
    console.log('      \"email\":\"live@test.com\",\"phone\":\"9999999999\",');
    console.log('      \"source\":\"fake-source\"');
    console.log("    }'");
    console.log();
    console.log("  → errorHandler fires notify() → Cliq + email both triggered");

    // ── Summary ───────────────────────────────────────────────────────────────
    console.log(`\n${"═".repeat(60)}`);
    console.log("  Done. Check Cliq + inbox to confirm delivery.");
    console.log(`${"═".repeat(60)}\n`);
}

run().catch(err => {
    console.error("\n[FATAL]", err.message);
    process.exit(1);
});
