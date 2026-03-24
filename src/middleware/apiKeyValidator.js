const crypto     = require("crypto");
const pool       = require("../config/database");
const logger     = require("../config/logger");
const NodeCache  = require("node-cache");
const { getStore } = require("../config/context");

// Simple in-memory cache — 600s TTL, checked every 2 minutes
const apiKeyCache = new NodeCache({ stdTTL: 600, checkperiod: 120 });

async function validateApiKey(req, res, next) {
    if (req.method === "OPTIONS") return next();

    const rawKey = req.headers["x-api-key"];

    if (!rawKey) {
        return res.status(401).json({
            status:  "error",
            message: "Missing x-api-key header"
        });
    }

    const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");

    // 1. Cache hit — skip DB
    const cachedKey = apiKeyCache.get(keyHash);
    if (cachedKey) {
        return validateOrigin(req, res, next, cachedKey);
    }

    // 2. Cache miss — query DB and populate cache
    try {
        const result = await pool.query(
            "SELECT * FROM api_keys WHERE key_hash = $1",
            [keyHash]
        );

        if (result.rows.length === 0) {
            logger.warn(`API key not found: ${keyHash.substring(0, 8)}...`);
            return res.status(401).json({
                status:  "error",
                message: "Invalid API Key"
            });
        }

        const keyData = result.rows[0];
        logger.info(`API key resolved: ${keyData.website_name}`);
        apiKeyCache.set(keyHash, keyData);

        return validateOrigin(req, res, next, keyData);

    } catch (error) {
        logger.error("API key validation DB error:", error);
        return res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
}

function validateOrigin(req, res, next, keyData) {
    if (!keyData.is_active) {
        return res.status(403).json({
            status:  "error",
            message: "API Key is inactive"
        });
    }

    const origin = req.get("Origin");

    if (keyData.allowed_origins && keyData.allowed_origins.length > 0) {
        // Wildcard allows any origin (typically used in development or server-to-server calls)
        const wildcardAllowed = keyData.allowed_origins.includes("*");

        if (!wildcardAllowed && (!origin || !keyData.allowed_origins.includes(origin))) {
            logger.warn(`Blocked origin: ${origin} for website: ${keyData.website_name}`);
            return res.status(403).json({
                status:  "error",
                message: "Origin not allowed"
            });
        }
    }

    // Attach website info to request (settings carries per-website CRM/email config)
    req.website = {
        id:         keyData.id,
        name:       keyData.website_name,
        rate_limit: keyData.rate_limit,
        settings:   keyData.settings || {}
    };

    // Store in AsyncLocalStorage for downstream log enrichment
    const store = getStore();
    if (store) {
        store.set("clientId",   keyData.id);
        store.set("clientName", keyData.website_name);
    }

    next();
}

/**
 * Invalidate ALL cached entries for a given website id.
 * Called after admin updates to api_keys.settings (e.g. registering a new
 * form source) so the next request picks up fresh data from the DB instead
 * of waiting for the 600s TTL to expire.
 */
function bustCacheByWebsiteId(websiteId) {
    for (const keyHash of apiKeyCache.keys()) {
        const entry = apiKeyCache.get(keyHash);
        if (entry && entry.id === websiteId) {
            apiKeyCache.del(keyHash);
            // No break — continue to remove all keys for this website
        }
    }
}

module.exports = validateApiKey;
module.exports.bustCacheByWebsiteId = bustCacheByWebsiteId;
