const leadRepo = require("./leadRepo");
const geoService = require("../../services/geoService");
const crm = require("../../services/crm");
const logger = require("../../config/logger");
const LeadDTO = require("./leadDto");
const AppError = require("../../errors/AppError");
const schemaValidation = require("../../services/schemaValidationService");
const { notify } = require("../../services/notifyService");

function logLeadCreation(row) {
    logger.info("NEW LEAD CREATED", {
        name:      `${row.first_name} ${row.last_name}`,
        source:    row.source,
        countryCode: row.country_code,
        phone:     row.phone,
        email:     row.email,
        device:    row.device_type,
        ip:        row.ip_address,
        location:  [row.city, row.region, row.country].filter(Boolean).join(", ") || "-",
        createdAt: row.created_at
    });
}

async function processNewLead(rawData, ip, websiteInfo = {}) {
    // 1. Validate input via DTO — source is required, custom_data is optional
    const validation = LeadDTO.validate(rawData);
    if (!validation.isValid) {
        throw new AppError(`Invalid input: ${validation.errors.join(", ")}`, 400, "INVALID_INPUT");
    }

    // 2. Assemble lead record — geo data is merged in from the request IP
    const dto = validation.dto;
    const geoData = geoService.getGeoInfo(ip);

    const leadData = {
        first_name:   dto.firstName,
        last_name:    dto.lastName,
        country_code: dto.country_code,
        phone:        dto.phone,  // whitespace already stripped by DTO transform
        email:        dto.email,
        device_type:  dto.device_type,
        source:       dto.source,
        ip_address:   ip,
        ...geoData,
        website_id:   websiteInfo.id ?? null
    };

    // 3. Source enforcement — source must be registered via POST /admin/forms
    const registeredForms = websiteInfo.settings?.forms || {};
    if (!registeredForms[leadData.source]) {
        throw new AppError(
            `Form source '${leadData.source}' is not registered for this website. Use POST /admin/forms to register it first.`,
            400,
            "UNREGISTERED_SOURCE"
        );
    }

    // 4. Attach custom_data from the request body. Any form-specific fields
    //    (e.g. training_interest, scores, tags) should be passed inside
    //    custom_data by the client. Fields are validated against the registered
    //    form schema in step 5.
    leadData.custom_data = dto.custom_data;

    // 5. Validate custom_data against the registered form schema (strict).
    //    Fields submitted here are the ones known at form-fill time.
    //    Post-submission enrichment is handled separately via POST /lead/custom-data.
    const schemaFields = registeredForms[leadData.source]?.fields || [];
    if (schemaFields.length > 0) {
        const sv = schemaValidation.validateCustomData(leadData.custom_data, schemaFields);
        if (!sv.valid) throw new AppError(sv.error, 400, "SCHEMA_VIOLATION");
    }

    // 6. Persist — all lead types go into the unified leads table
    const result = await leadRepo.createLead(leadData);
    logLeadCreation(result.rows[0]);

    // 7. CRM sync (fire-and-forget — does not block the response)
    const crmAdapter = crm.getAdapter(websiteInfo.settings?.crm || {});

    crmAdapter.pushLead({
        firstName:    leadData.first_name,
        lastName:     leadData.last_name,
        email:        leadData.email,
        phone:        leadData.phone,
        country_code: leadData.country_code,
        device_type:  leadData.device_type,
        source:       leadData.source
    })
        .then(() => {
            logger.info("Lead pushed to Zoho CRM");
            return leadRepo.updateCrmStatus(result.rows[0].id, true, leadData.website_id);
        })
        .catch((e) => {
            logger.error("CRM push failed (non-blocking)", e);
            notify(websiteInfo, "CRM_SYNC_FAILED", {
                lead_id: result.rows[0].id,
                error:   e.message,
                source:  leadData.source
            });
            return leadRepo.updateCrmStatus(result.rows[0].id, false, leadData.website_id);
        });

    return result.rows[0];
}

async function getLeads(websiteId = null) {
    const result = await leadRepo.getLeads(websiteId);
    return result.rows;
}

async function getLeadById(id, websiteId = null) {
    const result = await leadRepo.getLeadById(id, websiteId);
    return result.rows[0] || null;
}

module.exports = { processNewLead, getLeads, getLeadById };
