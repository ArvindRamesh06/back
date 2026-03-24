jest.mock("../../config/database");
jest.mock("./websiteDto");
jest.mock("../../middleware/apiKeyValidator");

const pool = require("../../config/database");
const WebsiteDTO = require("./websiteDto");
const { bustCacheByWebsiteId } = require("../../middleware/apiKeyValidator");
const { createWebsite, getWebsites, updateWebsite } = require("./websiteService");

// ── createWebsite ─────────────────────────────────────────────────────────────

describe("websiteService.createWebsite", () => {
    beforeEach(() => {
        jest.resetAllMocks();
        WebsiteDTO.validate = jest.fn().mockReturnValue({
            isValid: true,
            errors: [],
            dto: { name: "Test Site", origins: ["*"], rate_limit: 60 }
        });
    });

    it("throws AppError for invalid DTO input", async () => {
        WebsiteDTO.validate.mockReturnValue({ isValid: false, errors: ["name is required"], dto: null });
        await expect(createWebsite({})).rejects.toMatchObject({ statusCode: 400, code: "INVALID_INPUT" });
    });

    it("throws AppError DUPLICATE_WEBSITE when name already exists", async () => {
        pool.query = jest.fn()
            .mockResolvedValueOnce({ rows: [{ id: 5 }] });
        await expect(createWebsite({ name: "Test Site" })).rejects.toMatchObject({
            statusCode: 409, code: "DUPLICATE_WEBSITE"
        });
    });

    it("inserts website and returns api_key starting with pk_live_", async () => {
        pool.query = jest.fn()
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [{ id: 1, website_name: "Test Site" }] });

        const result = await createWebsite({ name: "Test Site" });
        expect(result.api_key).toMatch(/^pk_live_/);
        expect(result.website).toBeDefined();
    });

    it("stores hash not raw key in DB (INSERT receives hash)", async () => {
        pool.query = jest.fn()
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [{ id: 1 }] });

        const result = await createWebsite({ name: "Test Site" });
        const insertCall = pool.query.mock.calls[1];
        const params = insertCall[1];
        expect(params[1]).not.toBe(result.api_key);
        expect(params[1]).toHaveLength(64);
    });
});

// ── getWebsites ───────────────────────────────────────────────────────────────

describe("websiteService.getWebsites", () => {
    const mockWebsites = [
        { id: 1, website_name: "Site A", allowed_origins: ["*"], rate_limit: 60, is_active: true },
        { id: 2, website_name: "Site B", allowed_origins: ["https://b.com"], rate_limit: 30, is_active: false }
    ];

    beforeEach(() => {
        jest.resetAllMocks();
    });

    it("returns array of website rows", async () => {
        pool.query = jest.fn().mockResolvedValue({ rows: mockWebsites });
        const result = await getWebsites();
        expect(result).toEqual(mockWebsites);
    });

    it("returns empty array when no websites exist", async () => {
        pool.query = jest.fn().mockResolvedValue({ rows: [] });
        const result = await getWebsites();
        expect(result).toEqual([]);
    });

    it("queries api_keys table ordered by id ASC", async () => {
        pool.query = jest.fn().mockResolvedValue({ rows: [] });
        await getWebsites();
        const [query] = pool.query.mock.calls[0];
        expect(query).toMatch(/FROM api_keys/);
        expect(query).toMatch(/ORDER BY id ASC/);
    });
});

// ── updateWebsite ─────────────────────────────────────────────────────────────

describe("websiteService.updateWebsite", () => {
    const mockUpdated = {
        id: 5,
        website_name: "Site A",
        allowed_origins: ["https://example.com"],
        rate_limit: 120,
        is_active: true,
        settings: {}
    };

    beforeEach(() => {
        jest.resetAllMocks();
        WebsiteDTO.validateUpdate = jest.fn().mockReturnValue({
            isValid: true,
            errors: [],
            dto: { origins: ["https://example.com"], rate_limit: 120 }
        });
    });

    it("throws INVALID_INPUT when DTO validation fails", async () => {
        WebsiteDTO.validateUpdate = jest.fn().mockReturnValue({
            isValid: false,
            errors: ["rate_limit must be a number"],
            dto: null
        });
        await expect(updateWebsite(5, {})).rejects.toMatchObject({
            statusCode: 400, code: "INVALID_INPUT"
        });
    });

    it("throws NOT_FOUND when website does not exist", async () => {
        pool.query = jest.fn()
            .mockResolvedValueOnce({ rows: [] });
        await expect(updateWebsite(99, {})).rejects.toMatchObject({
            statusCode: 404, code: "NOT_FOUND"
        });
    });

    it("returns updated website row on success", async () => {
        pool.query = jest.fn()
            .mockResolvedValueOnce({ rows: [{ id: 5 }] })
            .mockResolvedValueOnce({ rows: [mockUpdated] });
        const result = await updateWebsite(5, { rate_limit: 120 });
        expect(result).toEqual(mockUpdated);
    });

    it("calls bustCacheByWebsiteId with the website id after update", async () => {
        pool.query = jest.fn()
            .mockResolvedValueOnce({ rows: [{ id: 5 }] })
            .mockResolvedValueOnce({ rows: [mockUpdated] });
        await updateWebsite(5, { rate_limit: 120 });
        expect(bustCacheByWebsiteId).toHaveBeenCalledWith(5);
    });

    it("includes SET updated_at = NOW() in the query", async () => {
        pool.query = jest.fn()
            .mockResolvedValueOnce({ rows: [{ id: 5 }] })
            .mockResolvedValueOnce({ rows: [mockUpdated] });
        await updateWebsite(5, { rate_limit: 120 });
        const [updateQuery] = pool.query.mock.calls[1];
        expect(updateQuery).toMatch(/updated_at = NOW\(\)/);
    });

    it("serializes settings as JSON string in the UPDATE params", async () => {
        WebsiteDTO.validateUpdate = jest.fn().mockReturnValue({
            isValid: true,
            errors: [],
            dto: { settings: { crm: { provider: "zoho" } } }
        });
        pool.query = jest.fn()
            .mockResolvedValueOnce({ rows: [{ id: 5 }] })
            .mockResolvedValueOnce({ rows: [mockUpdated] });
        await updateWebsite(5, { settings: { crm: { provider: "zoho" } } });
        const updateParams = pool.query.mock.calls[1][1];
        expect(updateParams).toContain(JSON.stringify({ crm: { provider: "zoho" } }));
    });
});
