const scoreService = require("./customDataService");
const logger = require("../../config/logger");
const logRepo = require("../apiLogs/apiLogRepo");

async function updateCustomData(req, res, next) {
    try {
        const updatedLead = await scoreService.processCustomDataUpdate(req.body, req.website);

        // Log success (non-blocking)
        logRepo.log({
            website_id:      req.website?.id,
            endpoint:        "/lead/custom-data",
            status:          "success",
            status_code:     200,
            request_payload: req.body,
            ip_address:      req.ip
        });

        logger.info("Custom data updated", { leadId: req.body.leadId });

        res.json({
            status:  "success",
            message: "Custom data updated successfully",
            data:    updatedLead
        });
    } catch (error) {
        // Log the failure (non-blocking)
        logRepo.log({
            website_id:      req.website?.id,
            endpoint:        "/lead/custom-data",
            status:          "error",
            status_code:     error.statusCode || 500,
            request_payload: req.body,
            error_message:   error.message,
            ip_address:      req.ip
        });

        next(error);
    }
}

module.exports = { updateCustomData };
