const leadService = require("./leadService");

async function listLeads(req, res, next) {
    try {
        const websiteId = req.query.website_id ? Number(req.query.website_id) : null;
        const leads = await leadService.getLeads(websiteId);
        res.json({ status: "success", data: leads });
    } catch (err) {
        next(err);
    }
}

async function getLead(req, res, next) {
    try {
        const id = Number(req.params.id);
        const websiteId = req.query.website_id ? Number(req.query.website_id) : null;
        const lead = await leadService.getLeadById(id, websiteId);
        if (!lead) return res.status(404).json({ status: "error", message: "Lead not found" });
        res.json({ status: "success", data: lead });
    } catch (err) {
        next(err);
    }
}

module.exports = { listLeads, getLead };
