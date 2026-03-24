/**
 * migrate.js — Single entry-point migration runner.
 *
 * Run this once on every deploy BEFORE restarting the server.
 * Every migration is idempotent — safe to run multiple times and safe
 * to run against a live database.
 *
 * Usage:
 *   node scripts/migrate.js
 */

require("dotenv").config();
const pool = require("../src/config/database");

// ─── Individual Migrations ────────────────────────────────────────────────────

/**
 * M-001: Add settings JSONB column to api_keys.
 */
async function migrate_M001(client) {
    await client.query(`
        ALTER TABLE api_keys
        ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{}';
    `);
    console.log("   [M-001] ✓ api_keys.settings column ready.");
}

/**
 * M-002: Add website_id (FK → api_keys.id) to all four data tables.
 */
async function migrate_M002(client) {

    // ensure legacy tables exist
    await client.query(`
        CREATE TABLE IF NOT EXISTS assessment_leads (
            id SERIAL PRIMARY KEY,
            website_id INTEGER,
            first_name VARCHAR(255),
            last_name VARCHAR(255),
            country_code VARCHAR(10),
            phone VARCHAR(50),
            email VARCHAR(255),
            source VARCHAR(50),
            device_type VARCHAR(50),
            ip_address VARCHAR(50),
            city VARCHAR(50),
            region VARCHAR(50),
            country VARCHAR(50),
            timezone VARCHAR(50),
            latitude FLOAT,
            longitude FLOAT,
            score INTEGER,
            challenge_fear TEXT,
            result TEXT,
            submission_details JSONB,
            crm_status BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS referral_leads (
            id SERIAL PRIMARY KEY,
            website_id INTEGER,
            first_name VARCHAR(255),
            last_name VARCHAR(255),
            country_code VARCHAR(10),
            phone VARCHAR(50),
            email VARCHAR(255),
            device_type VARCHAR(50),
            ip_address VARCHAR(50),
            city VARCHAR(50),
            region VARCHAR(50),
            country VARCHAR(50),
            timezone VARCHAR(50),
            latitude FLOAT,
            longitude FLOAT,
            training_interest BOOLEAN,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // leads
    await client.query(`
        ALTER TABLE leads
        ADD COLUMN IF NOT EXISTS website_id INTEGER REFERENCES api_keys(id);
    `);

    await client.query(`ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_email_source_key;`);
    await client.query(`ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_phone_source_key;`);

    await client.query(`
        DO $$ BEGIN
            ALTER TABLE leads
                ADD CONSTRAINT leads_email_source_website_key UNIQUE (email, source, website_id);
        EXCEPTION WHEN duplicate_table THEN NULL; END $$;
    `);

    await client.query(`
        DO $$ BEGIN
            ALTER TABLE leads
                ADD CONSTRAINT leads_phone_source_website_key UNIQUE (phone, source, website_id);
        EXCEPTION WHEN duplicate_table THEN NULL; END $$;
    `);

    // assessment_leads
    await client.query(`
        ALTER TABLE assessment_leads
        ADD COLUMN IF NOT EXISTS website_id INTEGER REFERENCES api_keys(id);
    `);

    await client.query(`ALTER TABLE assessment_leads DROP CONSTRAINT IF EXISTS assessment_leads_phone_email_key;`);

    await client.query(`
        DO $$ BEGIN
            ALTER TABLE assessment_leads
                ADD CONSTRAINT assessment_leads_phone_email_website_key UNIQUE (phone, email, website_id);
        EXCEPTION WHEN duplicate_table THEN NULL; END $$;
    `);

    // referral_leads
    await client.query(`
        ALTER TABLE referral_leads
        ADD COLUMN IF NOT EXISTS website_id INTEGER REFERENCES api_keys(id);
    `);

    await client.query(`ALTER TABLE referral_leads DROP CONSTRAINT IF EXISTS referral_leads_email_key;`);
    await client.query(`ALTER TABLE referral_leads DROP CONSTRAINT IF EXISTS referral_leads_phone_key;`);

    await client.query(`
        DO $$ BEGIN
            ALTER TABLE referral_leads
                ADD CONSTRAINT referral_leads_email_website_key UNIQUE (email, website_id);
        EXCEPTION WHEN duplicate_table THEN NULL; END $$;
    `);

    await client.query(`
        DO $$ BEGIN
            ALTER TABLE referral_leads
                ADD CONSTRAINT referral_leads_phone_website_key UNIQUE (phone, website_id);
        EXCEPTION WHEN duplicate_table THEN NULL; END $$;
    `);

    // newsletter_subscribers
    await client.query(`
        ALTER TABLE newsletter_subscribers
        ADD COLUMN IF NOT EXISTS website_id INTEGER REFERENCES api_keys(id);
    `);

    await client.query(`ALTER TABLE newsletter_subscribers DROP CONSTRAINT IF EXISTS newsletter_subscribers_email_key;`);

    await client.query(`
        DO $$ BEGIN
            ALTER TABLE newsletter_subscribers
                ADD CONSTRAINT newsletter_subscribers_email_website_key UNIQUE (email, website_id);
        EXCEPTION WHEN duplicate_table THEN NULL; END $$;
    `);

    console.log("   [M-002] ✓ website_id added to all tables.");
}

/**
 * M-003
 */
async function migrate_M003(client) {
    await client.query(`CREATE INDEX IF NOT EXISTS idx_leads_website_id ON leads(website_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_assessment_leads_website_id ON assessment_leads(website_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_referral_leads_website_id ON referral_leads(website_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_newsletter_subs_website_id ON newsletter_subscribers(website_id);`);

    console.log("   [M-003] ✓ Indexes created.");
}

/**
 * M-004
 */
async function migrate_M004(client) {

    await client.query(`
        ALTER TABLE leads
        ADD COLUMN IF NOT EXISTS custom_data JSONB DEFAULT '{}';
    `);

    await client.query(`
        INSERT INTO leads (
            website_id, first_name, last_name, country_code, phone, email, source,
            device_type, ip_address, city, region, country, timezone, latitude, longitude,
            crm_status, custom_data, created_at
        )
        SELECT
            website_id, first_name, last_name, country_code, phone, email, source,
            device_type, ip_address, city, region, country, timezone, latitude, longitude,
            crm_status,
            jsonb_strip_nulls(jsonb_build_object(
                'score', score,
                'challenge_fear', challenge_fear,
                'result', result,
                'submission_details', submission_details
            )),
            created_at
        FROM assessment_leads
        ON CONFLICT DO NOTHING;
    `);

    await client.query(`
        INSERT INTO leads (
            website_id, first_name, last_name, country_code, phone, email, source,
            device_type, ip_address, city, region, country, timezone, latitude, longitude,
            custom_data, created_at
        )
        SELECT
            website_id, first_name, last_name, country_code, phone, email, 'Referral-register',
            device_type, ip_address, city, region, country, timezone, latitude, longitude,
            jsonb_build_object('training_interest', COALESCE(training_interest, false)),
            created_at
        FROM referral_leads
        ON CONFLICT DO NOTHING;
    `);

    console.log("   [M-004] ✓ custom_data migration complete.");
}

/**
 * M-005
 */
async function migrate_M005(client) {
    await client.query(`
        CREATE TABLE IF NOT EXISTS api_logs (
            id SERIAL PRIMARY KEY,
            website_id INTEGER REFERENCES api_keys(id),
            endpoint VARCHAR(100),
            status VARCHAR(20),
            status_code INTEGER,
            request_payload JSONB,
            error_message TEXT,
            ip_address VARCHAR(50),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await client.query(`CREATE INDEX IF NOT EXISTS idx_api_logs_website_id ON api_logs(website_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_api_logs_created_at ON api_logs(created_at DESC);`);

    console.log("   [M-005] ✓ api_logs ready.");
}

/**
 * M-006
 */
async function migrate_M006(client) {

    await client.query(`
        ALTER TABLE api_keys
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
    `);

    await client.query(`
        UPDATE api_keys
        SET updated_at = created_at
        WHERE updated_at IS NULL;
    `);

    await client.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_api_keys_website_name_lower
        ON api_keys (LOWER(website_name));
    `);

    console.log("   [M-006] ✓ updated_at column added.");
}

// ─── Migration Registry ───────────────────────────────────────────────────────

const MIGRATIONS = [
    { id: "M-001", description: "Add settings JSONB to api_keys", fn: migrate_M001 },
    { id: "M-002", description: "Add website_id to lead tables", fn: migrate_M002 },
    { id: "M-003", description: "Add indexes on website_id", fn: migrate_M003 },
    { id: "M-004", description: "Merge legacy lead tables", fn: migrate_M004 },
    { id: "M-005", description: "Create api_logs table", fn: migrate_M005 },
    { id: "M-006", description: "Add updated_at column + unique website_name index", fn: migrate_M006 }
];

// ─── Runner ───────────────────────────────────────────────────────────────────

async function run() {

    console.log("\n╔══════════════════════════════════════════════════╗");
    console.log("║           Database Migration Runner               ║");
    console.log("╚══════════════════════════════════════════════════╝\n");

    console.log(`[MIGRATE] Running ${MIGRATIONS.length} migration(s)...\n`);

    const client = await pool.connect();

    let passed = 0;
    let failed = 0;

    try {

        for (const migration of MIGRATIONS) {

            process.stdout.write(`   Running ${migration.id}: ${migration.description} ... `);

            try {

                await migration.fn(client);
                passed++;

            } catch (err) {

                process.stdout.write("\n");
                console.error(`   [${migration.id}] ✗ FAILED: ${err.message}`);
                failed++;
            }
        }

    } finally {

        client.release();
    }

    console.log("\n─────────────────────────────────────────────────────");
    console.log(`[MIGRATE] Done. ${passed} passed, ${failed} failed.\n`);

    if (failed > 0) {
        process.exit(1);
    }
}

run().catch(err => {
    console.error("[MIGRATE] Unexpected error:", err.message);
    process.exit(1);
});
