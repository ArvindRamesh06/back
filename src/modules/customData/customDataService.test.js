jest.mock("../lead/leadRepo");
jest.mock("../../services/schemaValidationService");

const leadRepo = require("../lead/leadRepo");
const schemaValidation = require("../../services/schemaValidationService");
const { processCustomDataUpdate } = require("./customDataService");

const websiteInfo = {
    id: 2,
    settings: {
        forms: {
            "contact-form": { fields: [{ key: "score", type: "integer", required: false }] }
        }
    }
};

describe("customDataService.processCustomDataUpdate", () => {
    beforeEach(() => {
        jest.resetAllMocks();
        schemaValidation.validateCustomData.mockReturnValue({ valid: true });
        leadRepo.getLeadById.mockResolvedValue({
            rows: [{ id: 1, source: "contact-form", custom_data: {} }]
        });
        leadRepo.mergeCustomData.mockResolvedValue({
            rows: [{ id: 1, custom_data: { score: 90 } }]
        });
    });

    it("throws INVALID_INPUT when DTO validation fails", async () => {
        // No leadId
        await expect(processCustomDataUpdate({ score: 90 }, websiteInfo))
            .rejects.toMatchObject({ statusCode: 400, code: "INVALID_INPUT" });
    });

    it("throws NOT_FOUND when lead does not exist", async () => {
        leadRepo.getLeadById.mockResolvedValue({ rows: [] });
        await expect(processCustomDataUpdate({ leadId: 999, score: 90 }, websiteInfo))
            .rejects.toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
    });

    it("throws ALREADY_SUBMITTED when custom_data already exists", async () => {
        leadRepo.getLeadById.mockResolvedValue({
            rows: [{ id: 1, source: "contact-form", custom_data: { existing: "data" } }]
        });
        await expect(processCustomDataUpdate({ leadId: 1, score: 90 }, websiteInfo))
            .rejects.toMatchObject({ statusCode: 409, code: "ALREADY_SUBMITTED" });
    });

    it("throws SCHEMA_VIOLATION when custom data fails schema check", async () => {
        schemaValidation.validateCustomData.mockReturnValue({ valid: false, error: "bad field" });
        await expect(processCustomDataUpdate({ leadId: 1, score: "not-a-number" }, websiteInfo))
            .rejects.toMatchObject({ statusCode: 400, code: "SCHEMA_VIOLATION" });
    });

    it("calls mergeCustomData and returns updated lead", async () => {
        const result = await processCustomDataUpdate({ leadId: 1, score: 90 }, websiteInfo);
        expect(leadRepo.mergeCustomData).toHaveBeenCalledWith(1, { score: 90 }, 2);
        expect(result.custom_data).toEqual({ score: 90 });
    });

    it("scopes lead lookup to websiteId", async () => {
        await processCustomDataUpdate({ leadId: 1, score: 90 }, websiteInfo);
        expect(leadRepo.getLeadById).toHaveBeenCalledWith(1, 2);
    });
});
