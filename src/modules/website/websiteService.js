const crypto = require("crypto");
const pool = require("../../config/database");
const WebsiteDTO = require("./websiteDto");
const AppError = require("../../errors/AppError");
const { bustCacheByWebsiteId } = require("../../middleware/apiKeyValidator");

const API_KEY_PREFIX = "pk_live_";

async function createWebsite(rawData) {
    const validation = WebsiteDTO.validate(rawData);
    if (!validation.isValid) {
        throw new AppError(
            `Invalid input: ${validation.errors.join(", ")}`,
            400,
            "INVALID_INPUT"
        );
    }

    const { name, origins, rate_limit, settings: { crm, email } = {} } = validation.dto;

    // ── Guard: duplicate website name ────────────────────────────────────────
    const existing = await pool.query(
        "SELECT id FROM api_keys WHERE LOWER(website_name) = LOWER($1)",
        [name]
    );
    if (existing.rows.length > 0) {
        throw new AppError(
            `A website named "${name}" already exists (id: ${existing.rows[0].id}).`,
            409,
            "DUPLICATE_WEBSITE"
        );
    }

    // Build settings — only include blocks that were explicitly provided
    const settings = {};
    if (crm) settings.crm = crm;
    if (email) settings.email = email;

    // Generate the API key — raw value shown once, only the hash is stored
    const rawKey = `${API_KEY_PREFIX}${crypto.randomBytes(16).toString("hex")}`;
    const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");

    const result = await pool.query(
        `INSERT INTO api_keys
             (website_name, key_hash, allowed_origins, rate_limit, is_active, settings)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, website_name, allowed_origins, rate_limit, is_active, settings, created_at`,
        [name, keyHash, origins, rate_limit, true, JSON.stringify(settings)]
    );

    return {
        website: result.rows[0],
        api_key: rawKey  // caller must display this immediately — never stored in plaintext
    };
}

async function getWebsites() {
    const result = await pool.query(
        `SELECT id, website_name, allowed_origins, rate_limit, is_active, created_at
         FROM api_keys
         ORDER BY id ASC`
    );
    return result.rows;
}

async function updateWebsite(id, rawData) {
    const validation = WebsiteDTO.validateUpdate(rawData);
    if (!validation.isValid) {
        throw new AppError(
            `Invalid input: ${validation.errors.join(", ")}`,
            400,
            "INVALID_INPUT"
        );
    }

    const existing = await pool.query("SELECT id FROM api_keys WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
        throw new AppError(`Website with id ${id} not found`, 404, "NOT_FOUND");
    }

    const { origins, rate_limit, is_active, settings } = validation.dto;

    const setClauses = [];
    const values = [];
    let idx = 1;

    if (origins !== undefined)    { setClauses.push(`allowed_origins = $${idx++}`); values.push(origins); }
    if (rate_limit !== undefined)  { setClauses.push(`rate_limit = $${idx++}`);      values.push(rate_limit); }
    if (is_active !== undefined)   { setClauses.push(`is_active = $${idx++}`);       values.push(is_active); }
    if (settings !== undefined)    { setClauses.push(`settings = $${idx++}`);        values.push(JSON.stringify(settings)); }

    setClauses.push(`updated_at = NOW()`);
    values.push(id);

    const result = await pool.query(
        `UPDATE api_keys SET ${setClauses.join(", ")} WHERE id = $${idx}
         RETURNING id, website_name, allowed_origins, rate_limit, is_active, settings, created_at, updated_at`,
        values
    );

    bustCacheByWebsiteId(id);

    return result.rows[0];
}

module.exports = { createWebsite, getWebsites, updateWebsite };
