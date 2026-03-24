const leadRepo = require("../lead/leadRepo");
const CustomDataDTO = require("./customDataDto");
const AppError = require("../../errors/AppError");
const schemaValidation = require("../../services/schemaValidationService");

async function processCustomDataUpdate(rawData, websiteInfo = {}) {
    // 1. Validate input — leadId required; all other fields are custom data
    const validation = CustomDataDTO.validate(rawData);
    if (!validation.isValid) {
        throw new AppError("Invalid leadId or custom data.", 400, "INVALID_INPUT");
    }

    const { leadId, customData } = validation.dto;

    // Extract website id for ownership validation.
    const websiteId = websiteInfo.id ?? null;

    // 2. Check existence — scoped to this website so cross-tenant IDs return 404
    const existing = await leadRepo.getLeadById(leadId, websiteId);
    if (existing.rows.length === 0) {
        throw new AppError("Lead not found.", 404, "NOT_FOUND");
    }

    // 3. Idempotency guard — reject if custom data was already submitted
    const existingCustomData = existing.rows[0].custom_data || {};
    if (Object.keys(existingCustomData).length > 0) {
        throw new AppError("Custom data already submitted for this lead.", 409, "ALREADY_SUBMITTED");
    }

    // 4. Validate submitted fields against the registered form schema (strict).
    const source = existing.rows[0].source;
    const schemaFields = websiteInfo.settings?.forms?.[source]?.fields || [];
    if (schemaFields.length > 0) {
        const sv = schemaValidation.validateCustomData(customData, schemaFields);
        if (!sv.valid) throw new AppError(sv.error, 400, "SCHEMA_VIOLATION");
    }

    // 5. Merge custom data into the lead row
    const updateResult = await leadRepo.mergeCustomData(leadId, customData, websiteId);

    return updateResult.rows[0];
}

module.exports = { processCustomDataUpdate };
