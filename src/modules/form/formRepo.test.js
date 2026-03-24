jest.mock("../../config/database");
jest.mock("../../middleware/apiKeyValidator", () => ({
    bustCacheByWebsiteId: jest.fn()
}));

const pool = require("../../config/database");
const { bustCacheByWebsiteId } = require("../../middleware/apiKeyValidator");
const { getForms, registerForm, updateForm, deleteForm } = require("./formRepo");

const mockWebsite = {
    id: 1,
    website_name: "Alpha Corp",
    settings: {
        forms: {
            "contact": { label: "Contact", fields: [], core_fields: [] }
        }
    }
};

describe("formRepo", () => {
    beforeEach(() => {
        jest.resetAllMocks();
        pool.query = jest.fn().mockResolvedValue({ rows: [mockWebsite] });
        bustCacheByWebsiteId.mockImplementation(() => {});
    });

    describe("getForms", () => {
        it("returns forms object for existing website", async () => {
            const result = await getForms(1);
            expect(result.forms).toHaveProperty("contact");
            expect(result.website_name).toBe("Alpha Corp");
        });

        it("throws 404 when website not found", async () => {
            pool.query.mockResolvedValue({ rows: [] });
            await expect(getForms(999)).rejects.toMatchObject({ statusCode: 404, code: "WEBSITE_NOT_FOUND" });
        });
    });

    describe("registerForm", () => {
        it("calls JSONB set query and busts cache", async () => {
            pool.query = jest.fn()
                .mockResolvedValueOnce({ rows: [mockWebsite] }) // getWebsiteById
                .mockResolvedValueOnce({ rows: [] }); // UPDATE

            await registerForm(1, "new-form", { label: "New", fields: [] });
            expect(pool.query).toHaveBeenCalledTimes(2);
            const updateCall = pool.query.mock.calls[1];
            expect(updateCall[0]).toMatch(/jsonb_set/);
            expect(bustCacheByWebsiteId).toHaveBeenCalledWith(1);
        });
    });

    describe("updateForm", () => {
        it("throws 404 FORM_NOT_FOUND when source not registered", async () => {
            await expect(updateForm(1, "nonexistent", { label: "X" })).rejects.toMatchObject({
                statusCode: 404, code: "FORM_NOT_FOUND"
            });
        });

        it("updates form and busts cache", async () => {
            pool.query = jest.fn()
                .mockResolvedValueOnce({ rows: [mockWebsite] }) // getWebsiteById
                .mockResolvedValueOnce({ rows: [] }); // UPDATE

            const result = await updateForm(1, "contact", { label: "Updated" });
            expect(result.label).toBe("Updated");
            expect(bustCacheByWebsiteId).toHaveBeenCalledWith(1);
        });
    });

    describe("deleteForm", () => {
        it("throws 404 FORM_NOT_FOUND when source not registered", async () => {
            await expect(deleteForm(1, "missing")).rejects.toMatchObject({
                statusCode: 404, code: "FORM_NOT_FOUND"
            });
        });

        it("deletes form and busts cache", async () => {
            pool.query = jest.fn()
                .mockResolvedValueOnce({ rows: [mockWebsite] }) // getWebsiteById
                .mockResolvedValueOnce({ rows: [] }); // UPDATE

            await deleteForm(1, "contact");
            const deleteCall = pool.query.mock.calls[1];
            expect(deleteCall[0]).toMatch(/#-/);
            expect(bustCacheByWebsiteId).toHaveBeenCalledWith(1);
        });
    });
});
