const axios = require("axios");
const logger = require("../../config/logger");

// Maps Zoho datacenter codes to their base URLs
const DATACENTER_URLS = {
    "in":     { accounts: "https://accounts.zoho.in",      api: "https://www.zohoapis.in"      },
    "com":    { accounts: "https://accounts.zoho.com",     api: "https://www.zohoapis.com"     },
    "eu":     { accounts: "https://accounts.zoho.eu",      api: "https://www.zohoapis.eu"      },
    "com.au": { accounts: "https://accounts.zoho.com.au",  api: "https://www.zohoapis.com.au"  }
};

class ZohoAdapter {
    /**
     * @param {object} config  Per-website CRM config from settings.crm.
     *                         Falls back to global env vars when a field is absent,
     *                         so existing keys with no settings continue to work.
     *
     * config shape: { provider, datacenter, client_id, client_secret, refresh_token }
     */
    constructor(config = {}) {
        this.clientId     = config.client_id     || process.env.ZOHO_CLIENT_ID;
        this.clientSecret = config.client_secret || process.env.ZOHO_CLIENT_SECRET;
        this.refreshToken = config.refresh_token || process.env.ZOHO_REFRESH_TOKEN;

        const dc = (config.datacenter || "in").toLowerCase();
        this.urls = DATACENTER_URLS[dc] || DATACENTER_URLS["in"];

        // Per-instance token cache — each website has its own, not shared
        this.accessToken = null;
        this.tokenExpiry = null;
    }

    async getValidAccessToken() {
        // Use cached token if still valid (5-min buffer for clock drift).
        // Note: concurrent calls that both see an expired token will both attempt
        // to refresh. Acceptable for low-concurrency CRM sync; revisit if Zoho
        // token quota becomes a concern (fix: store the in-flight refresh Promise).
        if (this.accessToken && this.tokenExpiry && Date.now() < this.tokenExpiry - 300000) {
            logger.info("Using cached Zoho access token");
            return this.accessToken;
        }

        logger.info("Refreshing Zoho access token...");
        try {
            const params = new URLSearchParams();
            params.append("refresh_token", this.refreshToken);
            params.append("client_id",     this.clientId);
            params.append("client_secret", this.clientSecret);
            params.append("grant_type",    "refresh_token");

            const response = await axios.post(
                `${this.urls.accounts}/oauth/v2/token`,
                params
            );

            if (response.data.error) {
                throw new Error(`Zoho Token Error: ${JSON.stringify(response.data)}`);
            }

            this.accessToken = response.data.access_token;
            const expiresIn  = response.data.expires_in_sec || response.data.expires_in || 3600;
            this.tokenExpiry = Date.now() + (expiresIn * 1000);

            logger.info("Successfully refreshed Zoho access token");
            return this.accessToken;
        } catch (error) {
            logger.error("Failed to refresh Zoho token:", error.response?.data || error.message);
            throw error;
        }
    }

    async pushLead(lead, isRetry = false) {
        const makeRequest = async (forceRefresh = false) => {
            if (forceRefresh) {
                this.accessToken = null;
                this.tokenExpiry = null;
            }

            const token = await this.getValidAccessToken();

            const payload = {
                data: [
                    {
                        First_Name:  lead.firstName,
                        Last_Name:   lead.lastName,
                        Email:       lead.email,
                        Phone:       `${lead.country_code}${lead.phone}`,
                        Lead_Source: lead.source || "Website",
                        Description: `Device: ${lead.device_type}`
                    }
                ]
            };

            return axios.post(
                `${this.urls.api}/crm/v2/Leads`,
                payload,
                { headers: { Authorization: `Zoho-oauthtoken ${token}` } }
            );
        };

        try {
            const res = await makeRequest(isRetry);
            return res.data;
        } catch (error) {
            if (error.response?.status === 401 && !isRetry) {
                logger.info("Zoho API returned 401. Retrying with fresh token...");
                try {
                    const retryRes = await this.pushLead(lead, true);
                    logger.info("Retry successful");
                    return retryRes;
                } catch (retryError) {
                    logger.error("Retry failed:", retryError.response?.data || retryError.message);
                    throw retryError;
                }
            }
            logger.error("Error pushing lead to Zoho:", error.response?.data || error.message);
            throw error;
        }
    }
}

module.exports = ZohoAdapter;
