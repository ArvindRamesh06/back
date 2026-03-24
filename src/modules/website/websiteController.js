const websiteService = require("./websiteService");
const logger = require("../../config/logger");

async function getWebsites(req, res, next) {
    try {
        const websites = await websiteService.getWebsites();
        res.status(200).json({
            status: "success",
            data: { websites }
        });
    } catch (error) {
        next(error);
    }
}

async function createWebsite(req, res, next) {
    try {
        const result = await websiteService.createWebsite(req.body);

        logger.info(`[Admin] Website created: "${result.website.website_name}" (id: ${result.website.id})`);

        res.status(201).json({
            status:  "success",
            message: "Website created. Copy the api_key now — it will not be shown again.",
            data:    result
        });
    } catch (error) {
        next(error);
    }
}

async function updateWebsite(req, res, next) {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) {
            return res.status(400).json({ status: "error", message: "Invalid website id" });
        }
        const website = await websiteService.updateWebsite(id, req.body);
        logger.info(`[Admin] Website updated: id ${id}`);
        res.status(200).json({ status: "success", data: { website } });
    } catch (error) {
        next(error);
    }
}

module.exports = { createWebsite, getWebsites, updateWebsite };
