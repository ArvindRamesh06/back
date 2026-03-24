jest.mock("./leadRepo");
jest.mock("../../services/geoService");
jest.mock("../../services/crm");
jest.mock("../../config/logger");
jest.mock("../../services/schemaValidationService");
jest.mock("../../services/notifyService");

const leadRepo = require("./leadRepo");
const geoService = require("../../services/geoService");
const crm = require("../../services/crm");
const logger = require("../../config/logger");
const schemaValidation = require("../../services/schemaValidationService");
const { notify } = require("../../services/notifyService");
const { processNewLead, getLeads, getLeadById } = require("./leadService");

const TEST_IP = "1.2.3.4"; // NOSONAR — test value only, never used in network calls

const validRaw = {
    firstName: "John", lastName: "Doe",
    email: "john@example.com", phone: "9876543210",
    source: "contact-form"
};

const websiteInfo = {
    id: 1,
    settings: {
        forms: {
            "contact-form": { fields: [] }
        }
    }
};

describe("leadService.processNewLead", () => {
    let mockAdapter;

    beforeEach(() => {
        jest.resetAllMocks();
        logger.info = jest.fn();
        logger.error = jest.fn();
        notify.mockImplementation(() => {});

        geoService.getGeoInfo.mockReturnValue({
            ip_address: TEST_IP, country: "IN", region: "MH",
            city: "Mumbai", timezone: "Asia/Kolkata", latitude: 19.0, longitude: 72.8
        });

        schemaValidation.validateCustomData.mockReturnValue({ valid: true });

        leadRepo.createLead.mockResolvedValue({
            rows: [{ id: 1, ...validRaw, custom_data: {}, website_id: 1 }]
        });
        leadRepo.updateCrmStatus.mockResolvedValue({ rows: [{ id: 1 }] });

        mockAdapter = {
            pushLead: jest.fn().mockResolvedValue({ data: [{ code: "SUCCESS" }] })
        };
        crm.getAdapter.mockReturnValue(mockAdapter);
    });

    it("throws INVALID_INPUT when DTO validation fails", async () => {
        await expect(processNewLead({ email: "bad" }, TEST_IP, websiteInfo))
            .rejects.toMatchObject({ statusCode: 400, code: "INVALID_INPUT" });
    });

    it("throws UNREGISTERED_SOURCE when source not in forms", async () => {
        const websiteNoForms = { id: 1, settings: { forms: {} } };
        await expect(processNewLead(validRaw, TEST_IP, websiteNoForms))
            .rejects.toMatchObject({ statusCode: 400, code: "UNREGISTERED_SOURCE" });
    });

    it("calls geoService.getGeoInfo with the IP", async () => {
        await processNewLead(validRaw, TEST_IP, websiteInfo);
        expect(geoService.getGeoInfo).toHaveBeenCalledWith(TEST_IP);
    });

    it("calls leadRepo.createLead and returns the lead", async () => {
        const result = await processNewLead(validRaw, TEST_IP, websiteInfo);
        expect(leadRepo.createLead).toHaveBeenCalledTimes(1);
        expect(result.id).toBe(1);
    });

    it("throws SCHEMA_VIOLATION when schema validation fails", async () => {
        const websiteWithSchema = {
            id: 1,
            settings: {
                forms: {
                    "contact-form": {
                        fields: [{ key: "score", type: "integer", required: true }]
                    }
                }
            }
        };
        schemaValidation.validateCustomData.mockReturnValue({ valid: false, error: "score is required" });
        await expect(processNewLead(validRaw, TEST_IP, websiteWithSchema))
            .rejects.toMatchObject({ statusCode: 400, code: "SCHEMA_VIOLATION" });
    });

    it("CRM push is fire-and-forget (does not block response)", async () => {
        // pushLead is delayed — function should still return quickly
        mockAdapter.pushLead.mockReturnValue(new Promise(resolve => setTimeout(() => resolve({ data: [] }), 100)));
        const result = await processNewLead(validRaw, TEST_IP, websiteInfo);
        expect(result).toBeDefined(); // returned before pushLead resolves
    });

    it("calls updateCrmStatus(true) after successful CRM push", async () => {
        await processNewLead(validRaw, TEST_IP, websiteInfo);
        // Allow fire-and-forget to settle
        await new Promise(resolve => setTimeout(resolve, 50));
        expect(leadRepo.updateCrmStatus).toHaveBeenCalledWith(1, true, 1);
    });

    it("calls updateCrmStatus(false) and notify on CRM failure", async () => {
        mockAdapter.pushLead.mockRejectedValue(new Error("CRM down"));
        await processNewLead(validRaw, TEST_IP, websiteInfo);
        await new Promise(resolve => setTimeout(resolve, 50));
        expect(leadRepo.updateCrmStatus).toHaveBeenCalledWith(1, false, 1);
        expect(notify).toHaveBeenCalled();
    });
});

// ── getLeads ──────────────────────────────────────────────────────────────────

describe("leadService.getLeads", () => {
    const mockRows = [{ id: 1 }, { id: 2 }];

    beforeEach(() => {
        jest.resetAllMocks();
        leadRepo.getLeads = jest.fn().mockResolvedValue({ rows: mockRows });
    });

    it("calls leadRepo.getLeads with null when no websiteId given", async () => {
        await getLeads();
        expect(leadRepo.getLeads).toHaveBeenCalledWith(null);
    });

    it("calls leadRepo.getLeads with websiteId when provided", async () => {
        await getLeads(3);
        expect(leadRepo.getLeads).toHaveBeenCalledWith(3);
    });

    it("returns unwrapped rows array", async () => {
        const result = await getLeads();
        expect(result).toEqual(mockRows);
    });

    it("returns empty array when no leads exist", async () => {
        leadRepo.getLeads.mockResolvedValue({ rows: [] });
        const result = await getLeads();
        expect(result).toEqual([]);
    });
});

// ── getLeadById ───────────────────────────────────────────────────────────────

describe("leadService.getLeadById", () => {
    const mockRow = { id: 42, website_id: 3, email: "ravi@example.com" };

    beforeEach(() => {
        jest.resetAllMocks();
        leadRepo.getLeadById = jest.fn().mockResolvedValue({ rows: [mockRow] });
    });

    it("calls leadRepo.getLeadById with id and null websiteId by default", async () => {
        await getLeadById(42);
        expect(leadRepo.getLeadById).toHaveBeenCalledWith(42, null);
    });

    it("passes websiteId through when provided", async () => {
        await getLeadById(42, 3);
        expect(leadRepo.getLeadById).toHaveBeenCalledWith(42, 3);
    });

    it("returns the lead row when found", async () => {
        const result = await getLeadById(42);
        expect(result).toEqual(mockRow);
    });

    it("returns null when lead not found", async () => {
        leadRepo.getLeadById.mockResolvedValue({ rows: [] });
        const result = await getLeadById(999);
        expect(result).toBeNull();
    });

    it("returns null on cross-tenant access (wrong websiteId)", async () => {
        leadRepo.getLeadById.mockResolvedValue({ rows: [] });
        const result = await getLeadById(42, 99);
        expect(result).toBeNull();
    });
});
