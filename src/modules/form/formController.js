const formService = require("./formService");
const logger = require("../../config/logger");

async function registerForm(req, res, next) {
    try {
        const result = await formService.registerForm(req.body);

        logger.info(`[Admin] Form registered: "${result.source}" for "${result.website}" (website_id: ${result.website_id})`);

        return res.status(201).json({
            status: "success",
            message: `Form source '${result.source}' registered for '${result.website}'.`,
            data: result
        });
    } catch (err) {
        next(err);
    }
}

async function getForms(req, res, next) {
    try {
        const websiteId = parseInt(req.query.website_id, 10);
        if (!websiteId) {
            return res.status(400).json({
                status: "error",
                message: "website_id query parameter is required.",
                code: "INVALID_INPUT"
            });
        }

        const result = await formService.getForms(websiteId);

        logger.info(`[Admin] Forms listed for "${result.website_name}" (website_id: ${websiteId})`);

        return res.status(200).json({
            status: "success",
            data: result
        });
    } catch (err) {
        next(err);
    }
}

async function updateForm(req, res, next) {
    try {
        const websiteId = parseInt(req.query.website_id, 10);
        if (!websiteId) {
            return res.status(400).json({
                status: "error",
                message: "website_id query parameter is required.",
                code: "INVALID_INPUT"
            });
        }

        const { source } = req.params;
        const result = await formService.updateForm(websiteId, source, req.body);

        logger.info(`[Admin] Form updated: "${source}" for website_id: ${websiteId}`);

        return res.status(200).json({
            status: "success",
            message: `Form source '${source}' updated.`,
            data: result
        });
    } catch (err) {
        next(err);
    }
}

async function deleteForm(req, res, next) {
    try {
        const websiteId = parseInt(req.query.website_id, 10);
        if (!websiteId) {
            return res.status(400).json({
                status: "error",
                message: "website_id query parameter is required.",
                code: "INVALID_INPUT"
            });
        }

        const { source } = req.params;
        const result = await formService.deleteForm(websiteId, source);

        logger.info(`[Admin] Form deleted: "${source}" for website_id: ${websiteId}`);

        return res.status(200).json({
            status: "success",
            message: `Form source '${source}' has been removed.`,
            data: result
        });
    } catch (err) {
        next(err);
    }
}

module.exports = { registerForm, getForms, updateForm, deleteForm };
