const leadService = require("./leadService");
const logRepo  = require("../apiLogs/apiLogRepo");
const AppError = require("../../errors/AppError");

const PG_UNIQUE_VIOLATION = "23505"; // Postgres error code for unique constraint

async function createLead(req, res, next) {
    try {
        const lead = await leadService.processNewLead(req.body, req.ip, req.website);

        // Log success (non-blocking)
        logRepo.log({
            website_id:      req.website?.id,
            endpoint:        "/lead",
            status:          "success",
            status_code:     200,
            request_payload: req.body,
            ip_address:      req.ip
        });

        res.status(200).json({
            status:  "success",
            message: "Lead captured successfully",
            data:    lead
        });
    } catch (error) {
        // Convert Postgres unique violation to AppError so errorHandler + notify handle it uniformly
        const err = error.code === PG_UNIQUE_VIOLATION
            ? new AppError("This email or phone number is already registered.", 409, "DUPLICATE_LEAD")
            : error;

        // Log the failure (non-blocking)
        logRepo.log({
            website_id:      req.website?.id,
            endpoint:        "/lead",
            status:          "error",
            status_code:     err.statusCode || 500,
            request_payload: req.body,
            error_message:   err.message,
            ip_address:      req.ip
        });

        next(err);
    }
}

module.exports = { createLead };
