# Deployment Guide — `multitenancy-fix` Branch

> **Branch:** `multitenancy-fix`
> **PR:** https://github.com/Softknack/backend/compare/main...multitenancy-fix
> **Prepared for:** Dev Team
> **Date:** Feb 2026
> **Status:** Not yet deployed to production

---

## Summary of All Changes

### 🔴 Critical Bugs Fixed

| # | File | Issue | Fix |
|---|---|---|---|
| 1 | `leadRepo.js` | `createAssessmentLead` was missing `source` in the INSERT query. Every assessment lead submission was failing with a PostgreSQL NOT NULL constraint violation. | Added `source` column to the INSERT and bumped param count 13 → 14. |
| 2 | `emailService.js` | Always used Ethereal test accounts regardless of environment. Real welcome emails were never delivered to subscribers. | Production now uses real SMTP via env vars. Ethereal is dev-only. |
| 3 | `leadDto.js`, `scoreDto.js`, `newsletterDto.js` | Zod v4 renamed `ZodError.errors` → `ZodError.issues`. All validation failures were returning 500 instead of 400. | Updated all three DTOs to use `.issues`. |

---

### 🟠 Security

| # | File | Issue | Fix |
|---|---|---|---|
| 4 | `apiKeyValidator.js` | Raw API key was written to debug logs. | Only the SHA-256 hash is now logged. |
| 5 | `app.js` | `cors()` was called with no config, allowing requests from any origin. | Replaced with a dynamic origin check driven by the `CORS_ORIGINS` env var. Defaults to `*` so no existing sites break until you set it. |

---

### 🔵 Multitenancy — Per-Website CRM + Email Config + Data Isolation

Each website API key can now carry its own Zoho credentials and SMTP config in a `settings` JSONB column on the `api_keys` table. All lead and subscriber data is now fully isolated per website via a `website_id` FK on every data table. Websites with no config automatically fall back to global env vars — **all existing keys continue to work unchanged**.

| # | File | What Changed |
|---|---|---|
| 6 | `initDb.js` + `scripts/migrate.js` | Added `settings JSONB DEFAULT '{}'` column to `api_keys` (M-001). Added `website_id FK` + per-website UNIQUE constraints to all 4 data tables (M-002). Added `website_id` indexes to all 4 data tables (M-003). |
| 7 | `zohoAdapter.js` | Rewritten as a `class` with per-instance token cache. Two websites with different Zoho accounts no longer share a token. Datacenter URLs (`in` / `com` / `eu` / `com.au`) are now configurable per website. |
| 8 | `crm/index.js` | Changed from a singleton export to a `getAdapter(crmConfig)` factory. Each request gets the right adapter for that website. |
| 9 | `apiKeyValidator.js` | `req.website` now includes a `settings` field carrying per-website config downstream. |
| 10 | `leadController.js` + `leadService.js` | `req.website` passed into service; `website_id` stamped onto every lead before DB write so all rows are tenant-scoped. All `updateCrmStatus` calls now pass `website_id` — cross-tenant CRM status writes are blocked. |
| 11 | `leadRepo.js` | All 3 INSERT functions include `website_id`. `getAssessmentLeadById` and `updateScore` validate website ownership. `updateCrmStatus` scoped to tenant — cross-tenant callers cannot flip `crm_status` on a row they don't own. |
| 12 | `emailService.js` | `sendWelcomeEmail` now accepts an optional per-website email config. Falls back to global SMTP env vars when not provided. |
| 13 | `newsletterController.js` + `newsletterService.js` + `newsletterRepo.js` | `req.website.id` passed through to repo so subscribers are isolated per website. `ON CONFLICT` target updated to `(email, website_id)`. `removeSubscriber` now scoped to tenant so a token cannot unsubscribe a row belonging to a different website. |
| 14 | `scoreController.js` + `scoreService.js` | `req.website` passed to score service; `websiteId` forwarded to `updateScore` so the write is tenant-scoped end to end. |
| 15 | `scripts/create-api-key.js` | Added `--smtp-*` and `--email-from-*` flags so a dedicated SMTP account can be set at key creation time, alongside the existing `--crm-*` flags. |
| 16 | `rateLimiter.js` | `scoreLimiter` and `newsletterLimiter` were using hardcoded `max` values and IP-based rate limiting. Now use per-website `max` (via `req.website.rate_limit`) and `keyGenerator` keyed to `site_${req.website.id}` — consistent with `leadLimiter`. |

---

### 🟡 Code Quality

| # | File | Fix |
|---|---|---|
| 14 | `leadDto.js` | Removed dead `leadSchema` variable that was never used. |
| 15 | `leadService.js` | Log message was missing `direct-lead` from its source check, causing the wrong table name to be logged for that source type. |
| 16 | `newsletterService.js` | `console.error` replaced with `logger.error` so email failures appear in structured log files. |

---

## `settings` JSON Structure

Each API key's `settings` column supports two optional blocks. If a block is absent the website falls back to global env vars.

```json
{
  "crm": {
    "provider":      "zoho",
    "datacenter":    "in",
    "client_id":     "1000.XXXXXXXXXXXXXXXX",
    "client_secret": "YYYYYYYYYYYYYYYYYYYYY",
    "refresh_token": "ZZZZZZZZZZZZZZZZZZZZZ"
  },
  "email": {
    "host":         "smtp.yourmailprovider.com",
    "port":         587,
    "secure":       false,
    "user":         "your-smtp-user",
    "pass":         "your-smtp-password",
    "from_name":    "Brand Support",
    "from_address": "support@yourbrand.com"
  }
}
```

**Fallback behaviour:**

| `settings` block | Falls back to |
|---|---|
| `crm` absent | `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, datacenter `in` |
| `email` absent | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM_NAME`, `EMAIL_FROM_ADDRESS` |

---

## Environment Variables

### Application Config
- `NODE_ENV` — Set to `production`
- `PORT` — Optional, defaults to `5001`
- `CLIENT_URL` — Frontend URL (e.g. `https://www.getcamped.com`). Used in email unsubscribe links.

### Database
- `DATABASE_URL` — Full connection string (Render/Neon/etc). OR use individual params below.
- `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_NAME`, `DB_PORT`

### CORS *(new in this branch)*
- `CORS_ORIGINS` — Comma-separated allowed origins (e.g. `https://site1.com,https://site2.com`). Defaults to `*` if not set.

### Global Zoho CRM (used when a website has no `crm` in settings)
- `ZOHO_CLIENT_ID`
- `ZOHO_CLIENT_SECRET`
- `ZOHO_REFRESH_TOKEN`
- `CRM_PROVIDER` — Optional, defaults to `zoho`

### Global SMTP (used when a website has no `email` in settings) *(new in this branch)*
- `SMTP_HOST`
- `SMTP_PORT` — defaults to `587`
- `SMTP_SECURE` — `true` or `false`, defaults to `false`
- `SMTP_USER`
- `SMTP_PASS`
- `EMAIL_FROM_NAME`
- `EMAIL_FROM_ADDRESS`

---

## Deploy Steps

### Step 1 — Pull the branch / merge PR

```bash
git pull origin main
```

---

### Step 2 — Update `.env` on the production server

Add these new variables. **Do not remove any existing variables.**

```env
# ── CORS ─────────────────────────────────────────────────────────────────────
CORS_ORIGINS=https://yoursite1.com,https://yoursite2.com

# ── Global SMTP ───────────────────────────────────────────────────────────────
# Required in production. Dev auto-uses Ethereal if these are blank.
SMTP_HOST=smtp.yourmailprovider.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-username
SMTP_PASS=your-smtp-password
EMAIL_FROM_NAME=GetCamped Support
EMAIL_FROM_ADDRESS=support@getcamped.com
```

> `ZOHO_*`, `DB_*`, and `CRM_PROVIDER` stay exactly as they are. No changes needed there.

---

### Step 3 — Run the database migration

> ⚠️ **Run this before restarting the server.** Safe to run against a live database.

```bash
node scripts/migrate.js
```

This runs all migrations in sequence. Each is idempotent — safe to re-run.

Currently includes:
- **M-001** — Adds `settings JSONB DEFAULT '{}'` to `api_keys`.
- **M-002** — Adds `website_id INTEGER REFERENCES api_keys(id)` to `leads`, `assessment_leads`, `referral_leads`, `newsletter_subscribers`. Drops old global UNIQUE constraints and replaces them with per-website composite ones. Column is nullable — existing rows keep `NULL` and remain readable.
- **M-003** — Adds `CREATE INDEX IF NOT EXISTS` on `website_id` for all 4 data tables. Prevents full-table scans on tenant-scoped queries as row counts grow.

> ⚠️ M-002 uses Postgres auto-generated constraint names (`leads_email_source_key`, etc.).
> If your live DB was initialized with a custom script the names may differ.
> Verify with `\d leads` in psql before running. The `IF EXISTS` qualifier makes a wrong
> name a no-op (not a failure) — but the old constraint would remain.

Expected output:
```
╔══════════════════════════════════════════════════╗
║           Database Migration Runner               ║
╚══════════════════════════════════════════════════╝

[MIGRATE] Running 3 migration(s)...

   Running M-001: Add settings JSONB to api_keys ...    [M-001] ✓ api_keys.settings column ready.
   Running M-002: Add website_id to all lead and subscriber tables ...    [M-002] ✓ website_id added to leads, assessment_leads, referral_leads, newsletter_subscribers.
   Running M-003: Add indexes on website_id for all data tables ...    [M-003] ✓ Indexes on website_id created for all data tables.

─────────────────────────────────────────────────────
[MIGRATE] Done. 3 passed, 0 failed.

[INFO] Current api_keys (N row(s)):
   [1] My Site | active:true | global env vars
```

---

### Step 4 — Restart the server

```bash
npm start
# or however you restart (PM2, systemd, Render deploy, etc.)
```

---

### Step 5 — Verify the deploy

```bash
# 1. Health — server is responding
curl https://yourapi.com/country-codes | head -c 100

# 2. Auth is working — should return 401
curl -X POST https://yourapi.com/lead \
  -H "Content-Type: application/json" \
  -d '{"firstName":"Test","lastName":"User","email":"t@t.com","phone":"9999999999"}'

# 3. Validation working — should return 400 (not 500)
curl -X POST https://yourapi.com/lead \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_KEY" \
  -d '{"firstName":"X"}'
```

---

## Creating API Keys for New Websites

### Basic key — uses global env vars for everything

```bash
node scripts/create-api-key.js \
  --website "Site Name" \
  --origin "https://yoursite.com" \
  --rate 100
```

### Key with dedicated Zoho account

```bash
node scripts/create-api-key.js \
  --website "Client B" \
  --origin "https://clientb.com" \
  --crm-provider zoho \
  --crm-datacenter in \
  --crm-client-id 1000.XXXXX \
  --crm-secret YYYYY \
  --crm-refresh ZZZZZ
```

### Key with dedicated SMTP (emails from client's own domain)

```bash
node scripts/create-api-key.js \
  --website "Client C" \
  --origin "https://clientc.com" \
  --smtp-host smtp.clientc.com \
  --smtp-port 587 \
  --smtp-user notify@clientc.com \
  --smtp-pass SECRET \
  --email-from-name "ClientC Support" \
  --email-from-address support@clientc.com
```

### Key with dedicated Zoho + dedicated SMTP

```bash
node scripts/create-api-key.js \
  --website "Client D" \
  --origin "https://clientd.com" \
  --crm-provider zoho --crm-datacenter in \
  --crm-client-id 1000.XXXXX --crm-secret YYYYY --crm-refresh ZZZZZ \
  --smtp-host smtp.clientd.com --smtp-port 587 \
  --smtp-user notify@clientd.com --smtp-pass SECRET \
  --email-from-name "ClientD Support" --email-from-address support@clientd.com
```

Supported `--crm-datacenter` values: `in` `com` `eu` `com.au`

---

## Verification After Deploy

```bash
# 1. Create a lead — confirm website_id is set in the DB row
curl -X POST https://yourapi.com/lead \
  -H "x-api-key: YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"firstName":"Test","lastName":"User","email":"t@t.com","phone":"9999999999","source":"direct-lead"}'

# In psql:  SELECT id, email, website_id FROM leads ORDER BY id DESC LIMIT 1;
# → website_id should match the api_keys.id for YOUR_KEY

# 2. Subscribe newsletter — confirm website_id is set
curl -X POST https://yourapi.com/newsletter \
  -H "x-api-key: YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"email":"sub@test.com","source":"newsletter"}'

# In psql:  SELECT id, email, website_id FROM newsletter_subscribers ORDER BY id DESC LIMIT 1;

# 3. Same email, different website key — should succeed (not 409)
# This proves per-website isolation is working
```

---

## Rollback

```bash
# 1. Redeploy main branch

# 2. Revert M-002 (removes website_id columns and restores old constraints)
psql $DATABASE_URL -c "
ALTER TABLE leads DROP COLUMN IF EXISTS website_id;
ALTER TABLE assessment_leads DROP COLUMN IF EXISTS website_id;
ALTER TABLE referral_leads DROP COLUMN IF EXISTS website_id;
ALTER TABLE newsletter_subscribers DROP COLUMN IF EXISTS website_id;
"

# 3. Revert M-001 (removes the settings column)
psql $DATABASE_URL -c "ALTER TABLE api_keys DROP COLUMN IF EXISTS settings;"
```

> Dropping `website_id` also drops the composite UNIQUE constraints. Postgres will re-apply the
> original global UNIQUE constraints automatically when the old `initDb.js` schema runs on next
> server start for any new tables it tries to create (existing tables are unaffected by `CREATE TABLE IF NOT EXISTS`).

---

## Commits in this PR

| Hash | Description |
|---|---|
| `e43aff9` | fix: add missing source field to createAssessmentLead INSERT query |
| `a2eeb5d` | fix: security, email, cors, and code quality issues |
| `4915d47` | feat: add per-website settings JSONB to api_keys (DB schema) |
| `293a095` | feat: per-website CRM and email config wired through request pipeline |
| `2cb1a7d` | fix: update Zod v4 error property from .errors to .issues in all DTOs |
| `9ca934e` | feat: add SMTP email flags to create-api-key.js + consolidate into migrate.js |
| `8909bd5` | feat: Scenario B data isolation — website_id on all lead/subscriber tables |
| `(latest)` | fix: close cross-tenant write gaps — updateScore, updateCrmStatus, removeSubscriber, rate limiters; add M-003 indexes |
