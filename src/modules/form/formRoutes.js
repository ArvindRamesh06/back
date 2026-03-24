const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const formController = require("./formController");
const adminSecretValidator = require("../../middleware/adminSecretValidator");

// Rate limiter for admin form endpoints — 10 requests per minute per IP.
const adminLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: "error",
        message: "Too many requests. Please try again later.",
        code: "RATE_LIMITED"
    }
});

// All form admin endpoints require x-admin-secret header.
// website_id is passed in the body (POST) or as a query param (?website_id=1).

// POST   /admin/forms                     — register a new form source
// GET    /admin/forms?website_id=1         — list all registered forms
// PUT    /admin/forms/:source?website_id=1 — update a form schema
// DELETE /admin/forms/:source?website_id=1 — unregister a form source

router.post("/admin/forms", adminLimiter, adminSecretValidator, formController.registerForm);
router.get("/admin/forms", adminLimiter, adminSecretValidator, formController.getForms);
router.put("/admin/forms/:source", adminLimiter, adminSecretValidator, formController.updateForm);
router.delete("/admin/forms/:source", adminLimiter, adminSecretValidator, formController.deleteForm);

module.exports = router;
