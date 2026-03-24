jest.mock("./zohoAdapter");
jest.mock("../../config/logger");

const ZohoAdapter = require("./zohoAdapter");
const logger = require("../../config/logger");
const { getAdapter } = require("./index");

describe("crm/index.getAdapter", () => {
    beforeEach(() => {
        jest.resetAllMocks();
        ZohoAdapter.mockImplementation((config) => ({ name: "ZohoAdapter", config }));
        logger.warn = jest.fn();
    });

    it("returns a ZohoAdapter for provider zoho", () => {
        const adapter = getAdapter({ provider: "zoho" });
        expect(ZohoAdapter).toHaveBeenCalledTimes(1);
        expect(adapter.name).toBe("ZohoAdapter");
    });

    it("returns ZohoAdapter and logs warning for unknown provider", () => {
        const adapter = getAdapter({ provider: "salesforce" });
        expect(adapter.name).toBe("ZohoAdapter");
        expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("salesforce"));
    });

    it("each call returns a new adapter instance", () => {
        const a1 = getAdapter({});
        const a2 = getAdapter({});
        expect(ZohoAdapter).toHaveBeenCalledTimes(2);
        // Both are separate mock results
        expect(a1).not.toBe(a2);
    });

    it("uses CRM_PROVIDER env var when provider not in config", () => {
        process.env.CRM_PROVIDER = "zoho";
        const adapter = getAdapter({});
        expect(adapter.name).toBe("ZohoAdapter");
        delete process.env.CRM_PROVIDER;
    });
});
