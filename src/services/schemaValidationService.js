/**
 * Validates a custom_data object against the fields array from a registered form schema.
 *
 * Schema fields come from: api_keys.settings.forms[source].fields
 * Each field: { key, type, label, required }
 *
 * Strict mode:
 *   - Unknown keys (not in schema) are rejected
 *   - Required fields must be present
 *   - Present values are type-checked
 *
 * Returns { valid: true } or { valid: false, error: "..." }
 */

function checkType(key, value, type) {
    switch (type) {
        case "text":
            return typeof value !== "string"
                ? `'${key}' must be a string`
                : null;
        case "integer":
            return !Number.isInteger(value)
                ? `'${key}' must be an integer`
                : null;
        case "float":
            return typeof value !== "number"
                ? `'${key}' must be a number`
                : null;
        case "boolean":
            return typeof value !== "boolean"
                ? `'${key}' must be boolean (true or false)`
                : null;
        case "jsonb":
            return typeof value !== "object" || value === null
                ? `'${key}' must be an object or array`
                : null;
        default:
            return null; // unknown type — skip type check
    }
}

function validateCustomData(customData = {}, schemaFields = []) {
    const allowedKeys = new Set(schemaFields.map(f => f.key));

    // Strict: reject fields not defined in the schema
    for (const key of Object.keys(customData)) {
        if (!allowedKeys.has(key)) {
            return {
                valid: false,
                error: `Unknown field '${key}' in custom_data — not defined in registered form schema`
            };
        }
    }

    // Per-field: required check + type check
    for (const field of schemaFields) {
        const value = customData[field.key];

        if (field.required && (value === undefined || value === null)) {
            return {
                valid: false,
                error: `Required field '${field.key}' is missing from custom_data`
            };
        }

        if (value !== undefined && value !== null) {
            const typeErr = checkType(field.key, value, field.type);
            if (typeErr) return { valid: false, error: typeErr };
        }
    }

    return { valid: true };
}

module.exports = { validateCustomData };
