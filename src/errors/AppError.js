/**
 * Operational error with an HTTP status code and a machine-readable error code.
 *
 * isOperational = true marks this as an intentional, handled error (business
 * rule violation, validation failure, etc.) as opposed to an unexpected crash.
 * The error handler uses this flag to decide whether to expose err.code to the
 * client or return the generic "INTERNAL_ERROR" code instead.
 */
class AppError extends Error {
    constructor(message, statusCode, code) {
        super(message);
        this.statusCode    = statusCode;
        this.code          = code;
        this.isOperational = true;
    }
}

module.exports = AppError;
