const pool = require("../../config/database");
const logger = require("../../config/logger");

/**
 * Write an API call record to api_logs.
 *
 * Non-blocking — catches its own errors so a logging failure never
 * interrupts the main request lifecycle.
 *
 * @param {object} entry
 * @param {number|null} entry.website_id
 * @param {string}      entry.endpoint       '/lead' | '/lead/custom-data' | etc.
 * @param {string}      entry.status         'success' | 'error'
 * @param {number}      entry.status_code    HTTP status code
 * @param {object}      entry.request_payload  Full request body (PII intentional — replay buffer)
 * @param {string|null} entry.error_message  Null on success
 * @param {string|null} entry.ip_address
 */
async function log({
    website_id,
    endpoint,
    status,
    status_code,
    request_payload,
    error_message,
    ip_address
}) {
    try {
        await pool.query(`
            INSERT INTO api_logs
                (website_id, endpoint, status, status_code, request_payload, error_message, ip_address)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
            website_id    ?? null,
            endpoint,
            status,
            status_code,
            JSON.stringify(request_payload ?? {}),
            error_message ?? null,
            ip_address    ?? null
        ]);
    } catch (err) {
        logger.error("Failed to write api_log:", err.message);
    }
}

module.exports = { log };
