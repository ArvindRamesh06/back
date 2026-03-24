const express = require("express");
const router = express.Router();
const newsletterController = require("./newsletterController");
const { newsletterLimiter } = require("../../middleware/rateLimiter");

router.post("/newsletter", newsletterLimiter, newsletterController.subscribe);
router.post("/newsletter/unsubscribe", newsletterLimiter, newsletterController.unsubscribe);

module.exports = router;
