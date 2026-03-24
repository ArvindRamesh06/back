const rateLimit = require("express-rate-limit");

/**
 * Shared rate-limiter for all admin endpoints.
 * Allows 5 requests per minute per IP.
 * Imported by adminLeadRoutes and websiteRoutes to avoid duplication.
 */
module.exports = rateLimit({
    windowMs: 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: "error",
        message: "Too many requests. Please try again later.",
        code: "RATE_LIMITED"
    }
});
