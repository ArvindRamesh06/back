const formRepo = require("./formRepo");
const FormDTO = require("./formDto");
const AppError = require("../../errors/AppError");

/**
 * Core fields that are mandatory on EVERY form submission.
 * These are validated by LeadDTO (not custom_data schema validation),
 * and are auto-injected into every form schema at registration time
 * so website developers know exactly what their UI must collect.
 * They are read-only and cannot be overridden or removed by the user.
 */
const CORE_FIELDS = [
    { key: "firstName",    type: "text",  label: "First Name",   required: true },
    { key: "lastName",     type: "text",  label: "Last Name",    required: true },
    { key: "email",        type: "email", label: "Email Address", required: true },
    { key: "phone",        type: "text",  label: "Phone Number", required: true },
    { key: "country_code", type: "text",  label: "Country Code", required: false, default: "+91" }
];

async function registerForm(rawData) {
    const validation = FormDTO.validateRegister(rawData);
    if (!validation.isValid) {
        throw new AppError(`Invalid input: ${validation.errors.join(", ")}`, 400, "INVALID_INPUT");
    }

    const { website_id, source, label, fields } = validation.dto;

    // Check for duplicate source via the repo (which also validates website exists)
    const existing = await formRepo.getForms(website_id);
    if (existing.forms[source]) {
        throw new AppError(
            `Form source '${source}' is already registered for '${existing.website_name}'.`,
            409,
            "FORM_ALREADY_EXISTS"
        );
    }

    // core_fields are always injected — they represent the mandatory lead fields
    // every website UI must collect. They are stored separately from user-defined
    // `fields` (which map to custom_data) so there is no ambiguity.
    const formSchema = { label: label || source, core_fields: CORE_FIELDS, fields };
    await formRepo.registerForm(website_id, source, formSchema);

    return { source, schema: formSchema, website_id, website: existing.website_name };
}

async function getForms(websiteId) {
    return await formRepo.getForms(websiteId);
}

async function updateForm(websiteId, source, rawData) {
    const validation = FormDTO.validateUpdate({ website_id: websiteId, ...rawData });
    if (!validation.isValid) {
        throw new AppError(`Invalid input: ${validation.errors.join(", ")}`, 400, "INVALID_INPUT");
    }

    const updates = {};
    if (validation.dto.label !== undefined) updates.label = validation.dto.label;
    if (validation.dto.fields !== undefined) updates.fields = validation.dto.fields;

    const updatedSchema = await formRepo.updateForm(websiteId, source, updates);
    return { source, schema: updatedSchema, website_id: websiteId };
}

async function deleteForm(websiteId, source) {
    await formRepo.deleteForm(websiteId, source);
    return { source, website_id: websiteId };
}

module.exports = { registerForm, getForms, updateForm, deleteForm };
