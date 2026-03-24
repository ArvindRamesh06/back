const pool = require("../../config/database");
const { bustCacheByWebsiteId } = require("../../middleware/apiKeyValidator");
const AppError = require("../../errors/AppError");

/**
 * Look up a website by ID and return its row.
 * Throws 404 if not found.
 */
async function getWebsiteById(websiteId) {
    const result = await pool.query(
        "SELECT id, website_name, settings FROM api_keys WHERE id = $1",
        [websiteId]
    );
    if (result.rows.length === 0) {
        throw new AppError(`Website with id ${websiteId} not found.`, 404, "WEBSITE_NOT_FOUND");
    }
    return result.rows[0];
}

/**
 * Return all registered forms for a website.
 */
async function getForms(websiteId) {
    const website = await getWebsiteById(websiteId);
    return {
        website_id: website.id,
        website_name: website.website_name,
        forms: website.settings?.forms || {}
    };
}

/**
 * Patch api_keys.settings.forms with a new form source entry.
 *
 * Uses the JSONB merge operator (||) so existing form schemas are preserved
 * and only the new source key is added.  After the DB write the in-memory
 * API key cache is invalidated so the next request immediately reflects the
 * new source without waiting for the 600s TTL.
 */
async function registerForm(websiteId, source, formSchema) {
    // Ensure website exists
    await getWebsiteById(websiteId);

    await pool.query(`
        UPDATE api_keys
        SET settings = jsonb_set(
            COALESCE(settings, '{}'),
            '{forms}',
            COALESCE(settings->'forms', '{}') || $2::jsonb,
            true
        ),
        updated_at = NOW()
        WHERE id = $1
        RETURNING id
    `, [websiteId, JSON.stringify({ [source]: formSchema })]);

    bustCacheByWebsiteId(websiteId);
}

/**
 * Update an existing form source's schema (label and/or fields).
 * Merges updates into the existing form entry.
 */
async function updateForm(websiteId, source, updates) {
    const website = await getWebsiteById(websiteId);
    const existingForms = website.settings?.forms || {};

    if (!existingForms[source]) {
        throw new AppError(
            `Form source '${source}' is not registered for '${website.website_name}'.`,
            404,
            "FORM_NOT_FOUND"
        );
    }

    // Merge updates into existing form schema
    const updatedSchema = { ...existingForms[source], ...updates };

    await pool.query(`
        UPDATE api_keys
        SET settings = jsonb_set(
            settings,
            $2::text[],
            $3::jsonb,
            true
        ),
        updated_at = NOW()
        WHERE id = $1
        RETURNING id
    `, [websiteId, ['forms', source], JSON.stringify(updatedSchema)]);

    bustCacheByWebsiteId(websiteId);
    return updatedSchema;
}

/**
 * Remove a form source from api_keys.settings.forms.
 */
async function deleteForm(websiteId, source) {
    const website = await getWebsiteById(websiteId);
    const existingForms = website.settings?.forms || {};

    if (!existingForms[source]) {
        throw new AppError(
            `Form source '${source}' is not registered for '${website.website_name}'.`,
            404,
            "FORM_NOT_FOUND"
        );
    }

    await pool.query(`
        UPDATE api_keys
        SET settings = settings #- $2::text[],
        updated_at = NOW()
        WHERE id = $1
        RETURNING id
    `, [websiteId, ['forms', source]]);

    bustCacheByWebsiteId(websiteId);
}

module.exports = { getForms, registerForm, updateForm, deleteForm };
