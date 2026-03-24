const pool = require("./database");
const logger = require("./logger");

async function initializeDatabase() {
    try {
        // api_keys is created first so that the four data tables can reference it via FK.
        await pool.query(`
            CREATE TABLE IF NOT EXISTS api_keys (
                id SERIAL PRIMARY KEY,
                website_name VARCHAR(100) NOT NULL,
                key_hash VARCHAR(255) UNIQUE NOT NULL,
                allowed_origins TEXT[],
                rate_limit INTEGER DEFAULT 60,
                is_active BOOLEAN DEFAULT TRUE,
                settings JSONB DEFAULT '{}',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS leads (
                id SERIAL PRIMARY KEY,
                website_id INTEGER REFERENCES api_keys(id),

                first_name VARCHAR(255) NOT NULL,
                last_name VARCHAR(255) NOT NULL,
                country_code VARCHAR(10) DEFAULT '+91',
                phone VARCHAR(50) NOT NULL,
                email VARCHAR(255) NOT NULL,
                source VARCHAR(50) NOT NULL,

                device_type VARCHAR(50),

                ip_address VARCHAR(50),
                country VARCHAR(50),
                region VARCHAR(50),
                city VARCHAR(50),
                timezone VARCHAR(50),
                latitude FLOAT,
                longitude FLOAT,

                crm_status BOOLEAN DEFAULT FALSE,

                -- Type-specific data (assessment scores, referral flags, etc.).
                -- Schema for each source is defined in api_keys.settings.forms[source].
                custom_data JSONB DEFAULT '{}',

                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                UNIQUE(email, source, website_id),
                UNIQUE(phone, source, website_id)
            );

            CREATE TABLE IF NOT EXISTS newsletter_subscribers (
                id SERIAL PRIMARY KEY,
                website_id INTEGER REFERENCES api_keys(id),
                email VARCHAR(255) NOT NULL,
                status VARCHAR(20) DEFAULT 'subscribed',
                source TEXT[] DEFAULT '{}',
                unsubscribe_token VARCHAR(100),
                subscribed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                unsubscribed_at TIMESTAMP NULL,
                UNIQUE(email, website_id)
            );

            CREATE TABLE IF NOT EXISTS api_logs (
                id SERIAL PRIMARY KEY,
                website_id INTEGER REFERENCES api_keys(id),
                endpoint VARCHAR(100) NOT NULL,
                status VARCHAR(20) NOT NULL,           -- 'success' | 'error'
                status_code INTEGER NOT NULL,
                request_payload JSONB,                 -- full submitted body (PII intentional — replay buffer)
                error_message TEXT,
                ip_address VARCHAR(50),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Indexes on website_id for efficient per-tenant queries on all data tables.
        // These are idempotent (CREATE INDEX IF NOT EXISTS) and match M-003 in migrate.js.
        await pool.query(`
            CREATE INDEX IF NOT EXISTS idx_leads_website_id           ON leads(website_id);
            CREATE INDEX IF NOT EXISTS idx_newsletter_subs_website_id ON newsletter_subscribers(website_id);
            CREATE INDEX IF NOT EXISTS idx_api_logs_website_id        ON api_logs(website_id);
            CREATE INDEX IF NOT EXISTS idx_api_logs_created_at        ON api_logs(created_at DESC);
        `);

        // Insert default test key if none exists
        // Key: pk_test_123
        // Hash (SHA-256): 16340ccfcaf8432c75ef638a6404cf550714fb491ac7696ea78db6cfb1991fe5
        const result = await pool.query("SELECT count(*) FROM api_keys");
        if (parseInt(result.rows[0].count) === 0) {
            logger.info("No API keys found. Please run 'node scripts/create-api-key.js' to generate one securely.");
        }

        logger.info("Database initialized successfully");
    } catch (err) {
        logger.error("DB Init Error:", err);
        process.exit(1);
    }
}

module.exports = initializeDatabase;

// Run directly when called as a script: node src/config/initDb.js
if (require.main === module) {
    initializeDatabase()
        .then(() => process.exit(0))
        .catch(e => {
            console.error(e);
            process.exit(1);
        });
}

