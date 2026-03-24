const express = require("express");
const router = express.Router();
const leadController = require("./leadController");
const { leadLimiter } = require("../../middleware/rateLimiter");

router.post("/lead", leadLimiter, leadController.createLead);

module.exports = router;
