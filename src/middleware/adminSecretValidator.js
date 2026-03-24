const crypto = require("crypto");
const logger = require("../config/logger");

/**
 * Middleware for operator-only admin endpoints (e.g. POST /admin/websites).
 *
 * Checks the `x-admin-secret` header against the ADMIN_SECRET environment
 * variable. This is intentionally separate from the per-website x-api-key
 * middleware so that website provisioning endpoints are not accidentally
 * accessible to regular API key holders.
 *
 * Set ADMIN_SECRET to a long random string in your .env / deployment secrets.
 * If ADMIN_SECRET is not set, the endpoint returns 503 (locked).
 */
function adminSecretValidator(req, res, next) {
    const expected = process.env.ADMIN_SECRET;

    if (!expected) {
        logger.error("[AdminSecret] ADMIN_SECRET env var is not configured — endpoint locked");
        return res.status(503).json({
            status:  "error",
            message: "Admin endpoint is not configured on this server.",
            code:    "ADMIN_NOT_CONFIGURED"
        });
    }

    const provided = req.headers["x-admin-secret"];
    if (!provided) {
        logger.warn(`[AdminSecret] Unauthorized attempt on ${req.method} ${req.originalUrl}`);
        return res.status(401).json({
            status:  "error",
            message: "Missing or invalid x-admin-secret header.",
            code:    "UNAUTHORIZED"
        });
    }

    // Use timingSafeEqual to prevent timing attacks on the secret comparison.
    // Both buffers must be the same length; mismatched length is an instant reject.
    const providedBuf = Buffer.from(provided);
    const expectedBuf = Buffer.from(expected);
    const isValid = providedBuf.length === expectedBuf.length &&
                    crypto.timingSafeEqual(providedBuf, expectedBuf);

    if (!isValid) {
        logger.warn(`[AdminSecret] Unauthorized attempt on ${req.method} ${req.originalUrl}`);
        return res.status(401).json({
            status:  "error",
            message: "Missing or invalid x-admin-secret header.",
            code:    "UNAUTHORIZED"
        });
    }

    next();
}

module.exports = adminSecretValidator;
