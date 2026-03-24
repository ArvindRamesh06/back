const logger = require("../config/logger");

function requestLogger(req, res, next) {
    // Log after response is finished to capture the final status code
    res.on("finish", () => {
        // req.website?.name is set by apiKeyValidator before the response is sent,
        // so it's available here for all protected routes. Fall back to the Host
        // header for public endpoints (e.g. /country-codes) that skip apiKeyValidator.
        const website = req.website?.name || req.headers["host"] || "unknown";
        const status  = res.statusCode;
        // e.g. POST /lead | Website: Alpha Corp | IP: 103.21.45.88 | Status: 200
        logger.info(`${req.method} ${req.originalUrl || req.url} | Website: ${website} | IP: ${req.ip} | Status: ${status}`);
    });

    next();
}

module.exports = requestLogger;
