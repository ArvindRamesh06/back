const express = require("express");
const router = express.Router();
const adminLeadController = require("./adminLeadController");
const adminSecretValidator = require("../../middleware/adminSecretValidator");
const adminLimiter = require("../../middleware/adminRateLimiter");

// GET /admin/leads           — list all leads; filter by ?website_id=
// GET /admin/leads/:id       — single lead by ID; filter by ?website_id=
// Both protected by x-admin-secret, mounted BEFORE apiKeyValidator in app.js.
router.get("/admin/leads", adminLimiter, adminSecretValidator, adminLeadController.listLeads);
router.get("/admin/leads/:id", adminLimiter, adminSecretValidator, adminLeadController.getLead);

module.exports = router;
