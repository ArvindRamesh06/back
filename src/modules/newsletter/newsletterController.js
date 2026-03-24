const newsletterService = require("./newsletterService");
const logger   = require("../../config/logger");
const AppError = require("../../errors/AppError");

async function subscribe(req, res, next) {
    try {
        const { email, source } = req.body;
        const result = await newsletterService.subscribe(email, source, req.website);

        logger.info(`Newsletter subscription: ${email}`);

        res.json({
            status:  "success",
            message: "Subscribed successfully",
            data:    result
        });
    } catch (error) {
        next(error);
    }
}

async function unsubscribe(req, res, next) {
    try {
        const { token } = req.body;
        const result = await newsletterService.unsubscribe(token, req.website?.id ?? null);

        if (!result) {
            throw new AppError("Invalid token or subscriber not found.", 404, "INVALID_TOKEN");
        }

        logger.info(`Newsletter unsubscribe: ${token.substring(0, 10)}...`);

        res.json({
            status:  "success",
            message: "Unsubscribed successfully",
            data:    result
        });
    } catch (error) {
        next(error);
    }
}

module.exports = { subscribe, unsubscribe };
