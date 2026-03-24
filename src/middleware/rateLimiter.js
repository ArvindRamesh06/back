const rateLimit = require("express-rate-limit");

const RATE_WINDOW_MS = 60 * 1000; // 1 minute

// Factory — builds a rate limiter with per-website limits from the API key
// settings, with a conservative in-code fallback for unauthenticated callers.
function createLimiter({ fallbackMax, message }) {
    return rateLimit({
        windowMs:       RATE_WINDOW_MS,
        max:            (req) => req.website?.rate_limit || fallbackMax,
        keyGenerator:   (req) => req.website?.id ? `site_${req.website.id}` : req.ip,
        validate:       { xForwardedForHeader: false, keyGeneratorIpFallback: false },
        standardHeaders: true,
        legacyHeaders:   false,
        message:        { status: "error", message }
    });
}

const leadLimiter       = createLimiter({ fallbackMax: 2,  message: "Too many attempts. Please wait 1 minute." });
const customDataLimiter = createLimiter({ fallbackMax: 20, message: "Too many requests. Please wait 1 minute." });
const newsletterLimiter = createLimiter({ fallbackMax: 5,  message: "Too many newsletter requests. Please try again later." });

module.exports = { leadLimiter, customDataLimiter, newsletterLimiter };
