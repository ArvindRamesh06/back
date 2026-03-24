const pool = require("../../config/database");

/**
 * Insert a new lead into the unified leads table.
 *
 * data.custom_data (optional) holds any form-specific fields submitted
 * at registration time (e.g. { training_interest: true }).
 * Post-submission enrichment is written separately via mergeCustomData().
 */
async function createLead(data) {
    const query = `
        INSERT INTO leads (
            website_id,
            first_name, last_name, country_code, phone, email, source, device_type,
            ip_address, city, region, country, timezone, latitude, longitude,
            custom_data
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        RETURNING *;
    `;

    const values = [
        data.website_id,      // $1  — tenant isolation
        data.first_name,
        data.last_name,
        data.country_code,
        data.phone,
        data.email,
        data.source,
        data.device_type,
        data.ip_address,
        data.city,
        data.region,
        data.country,
        data.timezone,
        data.latitude,
        data.longitude,
        JSON.stringify(data.custom_data || {})  // $16
    ];

    return await pool.query(query, values);
}

/**
 * Fetch all leads with optional tenant ownership gate.
 *
 * When websiteId is provided the query filters to leads belonging to that
 * website (plus legacy rows where website_id IS NULL).
 * Returns rows ordered newest-first.
 */
async function getLeads(websiteId = null) {
    const query = websiteId != null
        ? `SELECT * FROM leads WHERE (website_id = $1 OR website_id IS NULL) ORDER BY id DESC`
        : `SELECT * FROM leads ORDER BY id DESC`;
    const params = websiteId != null ? [websiteId] : [];
    return await pool.query(query, params);
}

/**
 * Fetch a lead by ID with optional tenant ownership gate.
 *
 * When websiteId is provided the query also checks website_id = websiteId
 * (or website_id IS NULL for legacy rows). A cross-tenant request returns
 * zero rows, which the caller treats as 404 — indistinguishable from "not found".
 */
async function getLeadById(id, websiteId = null) {
    const query = websiteId != null
        ? `SELECT * FROM leads WHERE id = $1 AND (website_id = $2 OR website_id IS NULL)`
        : `SELECT * FROM leads WHERE id = $1`;
    const params = websiteId != null ? [id, websiteId] : [id];
    return await pool.query(query, params);
}

/**
 * Merge arbitrary custom_data fields into a lead row via JSONB || operator.
 *
 * Existing keys in custom_data are preserved; only the provided keys are
 * added or updated. websiteId in the WHERE clause ensures a cross-tenant
 * caller cannot overwrite a lead it does not own. The OR website_id IS NULL
 * clause keeps legacy rows (created before M-002) updatable.
 */
async function mergeCustomData(id, customData, websiteId = null) {
    const patch = JSON.stringify(customData);

    const query = websiteId != null
        ? `UPDATE leads
           SET custom_data = custom_data || $2::jsonb
           WHERE id = $1 AND (website_id = $3 OR website_id IS NULL)
           RETURNING *;`
        : `UPDATE leads
           SET custom_data = custom_data || $2::jsonb
           WHERE id = $1
           RETURNING *;`;

    const values = websiteId != null
        ? [id, patch, websiteId]
        : [id, patch];

    return await pool.query(query, values);
}

/**
 * Mark a lead row as CRM-synced (or not).
 *
 * websiteId is included in the WHERE clause so a cross-tenant caller cannot
 * flip crm_status on a row it doesn't own.
 */
async function updateCrmStatus(id, status, websiteId = null) {
    const query = websiteId != null
        ? `UPDATE leads SET crm_status = $1 WHERE id = $2 AND (website_id = $3 OR website_id IS NULL) RETURNING id`
        : `UPDATE leads SET crm_status = $1 WHERE id = $2 RETURNING id`;
    const params = websiteId != null ? [status, id, websiteId] : [status, id];

    return await pool.query(query, params);
}

module.exports = {
    createLead,
    getLeads,
    getLeadById,
    mergeCustomData,
    updateCrmStatus
};
