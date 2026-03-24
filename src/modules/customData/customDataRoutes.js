const express = require("express");
const router = express.Router();
const scoreController = require("./customDataController");
const { customDataLimiter } = require("../../middleware/rateLimiter");

router.post("/lead/custom-data", customDataLimiter, scoreController.updateCustomData);

module.exports = router;
