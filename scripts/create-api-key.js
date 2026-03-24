/**
 * Create a new API key for a website.
 *
 * Required:
 *   --website "Site Name"
 *
 * Optional:
 *   --origin  "https://a.com,https://b.com"   (default: http://localhost:5001)
 *   --rate    100                              (requests/min, default: 60)
 *
 * Optional CRM config (if omitted, website falls back to global env vars):
 *   --crm-provider    zoho                    (default: zoho)
 *   --crm-datacenter  in                      (zoho datacenter: in | com | eu | com.au)
 *   --crm-client-id   <value>
 *   --crm-secret      <value>
 *   --crm-refresh     <value>
 *
 * Optional Email / SMTP config (if omitted, website falls back to global SMTP env vars):
 *   --smtp-host         smtp.yourmailprovider.com
 *   --smtp-port         587                   (default: 587)
 *   --smtp-secure       false                 (true | false, default: false)
 *   --smtp-user         <value>
 *   --smtp-pass         <value>
 *   --email-from-name   "Brand Support"
 *   --email-from-address support@yourbrand.com
 *
 * Examples:
 *   # Basic key (uses global Zoho + SMTP env vars)
 *   node scripts/create-api-key.js --website "My Site" --origin "https://mysite.com"
 *
 *   # Key with dedicated Zoho account
 *   node scripts/create-api-key.js --website "Client B" --origin "https://clientb.com" \
 *     --crm-provider zoho --crm-datacenter in \
 *     --crm-client-id 1000.XXX --crm-secret YYY --crm-refresh ZZZ
 *
 *   # Key with dedicated Zoho + dedicated SMTP
 *   node scripts/create-api-key.js --website "Client C" --origin "https://clientc.com" \
 *     --crm-provider zoho --crm-datacenter com \
 *     --crm-client-id 1000.XXX --crm-secret YYY --crm-refresh ZZZ \
 *     --smtp-host smtp.clientc.com --smtp-user notify@clientc.com --smtp-pass SECRET \
 *     --email-from-name "ClientC Support" --email-from-address support@clientc.com
 *
 *   # Key with dedicated SMTP only (uses global Zoho)
 *   node scripts/create-api-key.js --website "Client D" --origin "https://clientd.com" \
 *     --smtp-host smtp.clientd.com --smtp-user notify@clientd.com --smtp-pass SECRET \
 *     --email-from-name "ClientD" --email-from-address hello@clientd.com
 *
 * ─── Alert / notification env vars (global — our infrastructure) ─────────────
 * These are set once for the whole service. They are NOT per-website settings.
 * Alerts are sent from our own SMTP account to our own ops team.
 *
 *   NOTIFY_SMTP_HOST=smtp.ourservice.com
 *   NOTIFY_SMTP_PORT=587              (default: 587)
 *   NOTIFY_SMTP_SECURE=false          (true | false, default: false)
 *   NOTIFY_SMTP_USER=alerts@ourservice.com
 *   NOTIFY_SMTP_PASS=<value>
 *   NOTIFY_FROM_EMAIL=alerts@ourservice.com
 *   NOTIFY_FROM_NAME=Service Monitor
 *   NOTIFY_TO_EMAIL=ops@ourservice.com   (our team's inbox)
 *   NOTIFY_CLIQ_WEBHOOK=https://cliq.zoho.com/...
 *
 * Triggered for: SERVER_ERROR (5xx), CRM_SYNC_FAILED, UNREGISTERED_SOURCE,
 *                SCHEMA_VIOLATION, DUPLICATE_LEAD.
 * If these vars are absent, notifications are silently skipped (non-blocking).
 *
 * ─── Custom lead form schemas (settings.forms) ────────────────────────────────
 * After creating a key you can add form schemas to api_keys.settings.forms so
 * consumers (dashboards, integrations) know what custom_data keys to expect
 * for each lead source on this website.
 *
 * Schema shape (update via psql or a future update-key script):
 *
 *   settings.forms = {
 *     "<source_value>": {                // matches leads.source for this website
 *       "label": "Human-readable name",
 *       "fields": [
 *         { "key": "score",          "type": "integer", "label": "Score",          "required": false },
 *         { "key": "challenge_fear", "type": "text",    "label": "Challenge/Fear", "required": false },
 *         { "key": "result",         "type": "text",    "label": "Result",         "required": false }
 *       ]
 *     }
 *   }
 *
 * Two websites can share the same source name (e.g. "assessment-form") with
 * different field definitions — they live in separate api_keys rows.
 *
 * Lookup path: leads.website_id → api_keys → settings.forms[leads.source]
 */

require("dotenv").config();
const crypto = require("crypto");
const pool = require("../src/config/database");

async function main() {
    const args = process.argv.slice(2);
    const flags = {};

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg.startsWith("--")) {
            const key = arg.replace(/^--/, "");
            const value = args[i + 1];
            if (value && !value.startsWith("--")) {
                flags[key] = value;
                i++;
            }
        }
    }

    if (!flags.website) {
        console.error("[ERROR] Missing --website argument");
        console.log("Usage: node scripts/create-api-key.js --website \"Name\" --origin \"https://a.com\" --rate 100");
        process.exit(1);
    }

    const rawOrigins = flags.origin || "http://localhost:5001";
    const allowedOrigins = rawOrigins.split(",").map(o => o.trim());
    const rateLimit = parseInt(flags.rate) || 60;

    // ── CRM Block ─────────────────────────────────────────────────────────────
    // Only populated if all three OAuth credentials are provided.
    // If absent, website falls back to global ZOHO_* env vars.
    const settings = {};
    const hasCrmConfig = flags["crm-client-id"] && flags["crm-secret"] && flags["crm-refresh"];

    if (hasCrmConfig) {
        settings.crm = {
            provider:      flags["crm-provider"]    || "zoho",
            datacenter:    flags["crm-datacenter"]  || "in",
            client_id:     flags["crm-client-id"],
            client_secret: flags["crm-secret"],
            refresh_token: flags["crm-refresh"]
        };
    }

    // ── Email Block ───────────────────────────────────────────────────────────
    // Only populated if at minimum smtp-host + smtp-user + smtp-pass are given.
    // If absent, website falls back to global SMTP_* env vars.
    const hasEmailConfig = flags["smtp-host"] && flags["smtp-user"] && flags["smtp-pass"];

    if (hasEmailConfig) {
        settings.email = {
            host:         flags["smtp-host"],
            port:         parseInt(flags["smtp-port"]) || 587,
            secure:       flags["smtp-secure"] === "true",
            user:         flags["smtp-user"],
            pass:         flags["smtp-pass"],
            from_name:    flags["email-from-name"]    || flags.website,
            from_address: flags["email-from-address"] || flags["smtp-user"]
        };
    }

    // ── Generate Key ──────────────────────────────────────────────────────────
    const randomBytes = crypto.randomBytes(16).toString("hex");
    const apiKey  = `pk_live_${randomBytes}`;
    const keyHash = crypto.createHash("sha256").update(apiKey).digest("hex");

    console.log(`\n[INFO] Generating API Key for: "${flags.website}"...`);
    console.log(`   Allowed Origins  : ${allowedOrigins.join(", ")}`);
    console.log(`   Rate Limit       : ${rateLimit} req/min`);
    console.log(`   CRM Config       : ${hasCrmConfig
        ? `${settings.crm.provider} (${settings.crm.datacenter}) — dedicated credentials`
        : "none (will use global env vars)"}`);
    console.log(`   Email Config     : ${hasEmailConfig
        ? `${settings.email.host}:${settings.email.port} — from: ${settings.email.from_address}`
        : "none (will use global SMTP env vars)"}`);

    try {
        const query = `
            INSERT INTO api_keys (website_name, key_hash, allowed_origins, rate_limit, is_active, settings)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id;
        `;
        const values = [flags.website, keyHash, allowedOrigins, rateLimit, true, JSON.stringify(settings)];

        const res = await pool.query(query, values);

        console.log("\n[SUCCESS] API Key Created Successfully!");
        console.log("=========================================");
        console.log("API KEY: " + apiKey);
        console.log("=========================================");
        console.log("[WARNING] COPY THIS KEY NOW. You will not be able to see it again.");
        console.log("-----------------------------------------");
        console.log(`ID: ${res.rows[0].id} | Only a secure hash is stored in the database.`);

    } catch (err) {
        if (err.code === "23505") {
            console.error("\n[ERROR] Hash collision — extremely unlikely. Try again.");
        } else {
            console.error("\n[ERROR] Database Error:", err.message);
        }
    } finally {
        await pool.end();
    }
}

main();
