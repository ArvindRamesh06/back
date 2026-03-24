const AppError  = require("../errors/AppError");
const logger    = require("../config/logger");
const { notify } = require("../services/notifyService");

// 4xx codes that indicate integration problems worth alerting on —
// operator needs to know a registered form is misconfigured or a source is missing.
const NOTIFY_CODES = new Set(["UNREGISTERED_SOURCE", "SCHEMA_VIOLATION", "DUPLICATE_LEAD"]);

const errorHandler = (err, req, res, next) => {
    // If headers already sent, delegate to Express's default handler
    if (res.headersSent) return next(err);

    const statusCode = err.statusCode || 500;
    const message    = err.message    || "Internal Server Error";

    if (statusCode >= 500) {
        logger.error(`[${req.method} ${req.originalUrl}] Server Error:`, err);
        notify(req.website, err.code || "SERVER_ERROR", {
            endpoint: req.originalUrl,
            method:   req.method,
            status:   statusCode,
            error:    message
        });
    } else {
        logger.warn(`[${req.method} ${req.originalUrl}] Client Error (${statusCode}): ${message}`);
        if (NOTIFY_CODES.has(err.code)) {
            notify(req.website, err.code, {
                endpoint: req.originalUrl,
                method:   req.method,
                status:   statusCode,
                error:    message
            });
        }
    }

    res.status(statusCode).json({
        status:  "error",
        message,
        // Only expose the app-level error code for intentional operational errors.
        // Unexpected crashes (e.g. ECONNREFUSED) return the generic code instead.
        code: err.isOperational ? err.code : "INTERNAL_ERROR"
    });
};

module.exports = { errorHandler };
