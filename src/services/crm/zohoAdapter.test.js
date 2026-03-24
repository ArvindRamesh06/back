jest.mock("axios");
jest.mock("../../config/logger");

const axios = require("axios");
const logger = require("../../config/logger");
const ZohoAdapter = require("./zohoAdapter");

const mockConfig = {
    client_id: "test_id",
    client_secret: "test_secret",
    refresh_token: "test_refresh",
    datacenter: "in"
};

const mockLead = {
    firstName: "John", lastName: "Doe",
    email: "john@example.com", phone: "9876543210",
    country_code: "+91", device_type: "Desktop", source: "website"
};

describe("ZohoAdapter", () => {
    let adapter;

    beforeEach(() => {
        jest.resetAllMocks();
        logger.info = jest.fn();
        logger.error = jest.fn();
        logger.warn = jest.fn();
        adapter = new ZohoAdapter(mockConfig);
    });

    describe("getValidAccessToken", () => {
        it("fetches a new token when none cached", async () => {
            axios.post.mockResolvedValue({
                data: { access_token: "new_token", expires_in_sec: 3600 }
            });
            const token = await adapter.getValidAccessToken();
            expect(token).toBe("new_token");
            expect(axios.post).toHaveBeenCalledTimes(1);
        });

        it("returns cached token when still valid", async () => {
            adapter.accessToken = "cached_token";
            adapter.tokenExpiry = Date.now() + 3600000; // 1hr from now
            const token = await adapter.getValidAccessToken();
            expect(token).toBe("cached_token");
            expect(axios.post).not.toHaveBeenCalled();
        });

        it("refreshes token when expired (past expiry)", async () => {
            adapter.accessToken = "old_token";
            adapter.tokenExpiry = Date.now() - 1000; // already expired
            axios.post.mockResolvedValue({
                data: { access_token: "fresh_token", expires_in_sec: 3600 }
            });
            const token = await adapter.getValidAccessToken();
            expect(token).toBe("fresh_token");
        });

        it("throws when token API returns error field", async () => {
            axios.post.mockResolvedValue({
                data: { error: "invalid_grant" }
            });
            await expect(adapter.getValidAccessToken()).rejects.toThrow(/Zoho Token Error/);
        });
    });

    describe("pushLead", () => {
        beforeEach(() => {
            adapter.accessToken = "valid_token";
            adapter.tokenExpiry = Date.now() + 3600000;
        });

        it("sends POST to Zoho CRM /crm/v2/Leads", async () => {
            axios.post.mockResolvedValue({ data: { data: [{ code: "SUCCESS" }] } });
            await adapter.pushLead(mockLead);
            expect(axios.post).toHaveBeenCalledWith(
                expect.stringContaining("/crm/v2/Leads"),
                expect.objectContaining({ data: expect.any(Array) }),
                expect.objectContaining({ headers: expect.objectContaining({ Authorization: expect.any(String) }) })
            );
        });

        it("retries on 401 with fresh token", async () => {
            const err401 = Object.assign(new Error("Unauthorized"), { response: { status: 401 } });
            axios.post
                .mockRejectedValueOnce(err401)              // first call gets 401
                .mockResolvedValueOnce({                     // token refresh
                    data: { access_token: "new_tok", expires_in_sec: 3600 }
                })
                .mockResolvedValueOnce({ data: { data: [{ code: "SUCCESS" }] } }); // retry

            await adapter.pushLead(mockLead);
            expect(axios.post).toHaveBeenCalledTimes(3);
        });

        it("does not retry more than once (isRetry guard)", async () => {
            const err401 = Object.assign(new Error("Unauthorized"), { response: { status: 401 } });
            axios.post.mockRejectedValue(err401);
            await expect(adapter.pushLead(mockLead, true)).rejects.toThrow();
            // Only 1 axios call — no further retry
            expect(axios.post).toHaveBeenCalledTimes(1);
        });
    });
});
