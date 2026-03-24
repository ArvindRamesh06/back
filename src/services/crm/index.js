const ZohoAdapter = require("./zohoAdapter");
const logger = require("../../config/logger");

/**
 * Returns the correct CRM adapter instance for a given website's CRM config.
 *
 * Reads `crmConfig.provider` to pick the adapter class. Falls back to Zoho
 * if provider is unknown or not set.
 *
 * Each call returns a NEW adapter instance with its own token cache, so
 * two websites with different Zoho accounts never share a token.
 *
 * @param {object} crmConfig  The `settings.crm` object from the api_keys row.
 *                            Pass {} or omit for global env var fallback.
 * @returns {ZohoAdapter}
 */
function getAdapter(crmConfig = {}) {
    const provider = (crmConfig.provider || process.env.CRM_PROVIDER || "zoho").toLowerCase();

    if (provider !== "zoho") {
        logger.warn(`Unknown CRM provider '${provider}', falling back to Zoho`);
    }
    return new ZohoAdapter(crmConfig);
}

module.exports = { getAdapter };
