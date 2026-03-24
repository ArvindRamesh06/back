const express = require("express");
const router = express.Router();
const websiteController = require("./websiteController");
const { getWebsites, updateWebsite } = websiteController;
const adminSecretValidator = require("../../middleware/adminSecretValidator");
const adminLimiter = require("../../middleware/adminRateLimiter");

// POST /admin/websites — provision a new website and generate its API key.
// Protected by x-admin-secret (ADMIN_SECRET env var), NOT by x-api-key.
// Mounted BEFORE apiKeyValidator in app.js so it works without an existing key.
router.get("/admin/websites", adminLimiter, adminSecretValidator, getWebsites);
router.post("/admin/websites", adminLimiter, adminSecretValidator, websiteController.createWebsite);
router.put("/admin/websites/:id", adminLimiter, adminSecretValidator, updateWebsite);

module.exports = router;
