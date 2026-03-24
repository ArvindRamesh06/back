const newsletterRepo = require("./newsletterRepo");
const emailService = require("../../services/emailService");
const logger = require("../../config/logger");
const crypto = require("crypto");
const NewsletterDTO = require("./newsletterDto");
const AppError = require("../../errors/AppError");

async function subscribe(rawEmail, rawSource, websiteInfo = {}) {
    // 1. Validate
    const validation = NewsletterDTO.validate({ email: rawEmail, source: rawSource });
    if (!validation.isValid) {
        throw new AppError("Invalid email address", 400, "INVALID_EMAIL");
    }
    const { email, source } = validation.dto;

    // Extract the website's DB id for tenant-scoped DB operations.
    // Falls back to null so legacy callers without websiteInfo still work.
    const websiteId = websiteInfo.id ?? null;

    // Generate secure token
    const token = crypto.randomBytes(32).toString("hex");

    // Check if already subscribed to this SPECIFIC source (interest) for THIS website
    const existingSubscriber = await newsletterRepo.getSubscriber(email, websiteId);
    if (existingSubscriber) {
        // If status is subscribed AND source is already present in the list
        if (existingSubscriber.status === 'subscribed' &&
            existingSubscriber.source?.includes(source)) {
            throw new AppError("Already subscribed to this list.", 400, "ALREADY_SUBSCRIBED");
        }
    }

    const result = await newsletterRepo.addSubscriber(email, token, source, websiteId);

    // Send Welcome Email (Non-blocking) — passes per-website email config if available
    emailService.sendWelcomeEmail(email, source, token, websiteInfo.settings?.email || {})
        .catch(err => logger.error("Email send failed:", err));

    return result;
}

async function unsubscribe(token, websiteId = null) {
    if (!token) {
        throw new AppError("Missing token", 400, "INVALID_TOKEN");
    }
    return await newsletterRepo.removeSubscriber(token, websiteId);
}

module.exports = {
    subscribe,
    unsubscribe
};
