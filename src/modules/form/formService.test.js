jest.mock("./formRepo");

const formRepo = require("./formRepo");
const { registerForm, getForms, updateForm, deleteForm } = require("./formService");

describe("formService", () => {
    beforeEach(() => {
        jest.resetAllMocks();
        formRepo.getForms.mockResolvedValue({
            website_id: 1,
            website_name: "Alpha Corp",
            forms: {}
        });
        formRepo.registerForm.mockResolvedValue(undefined);
        formRepo.updateForm.mockResolvedValue({ label: "Updated", fields: [] });
        formRepo.deleteForm.mockResolvedValue(undefined);
    });

    describe("registerForm", () => {
        it("throws INVALID_INPUT for invalid data", async () => {
            await expect(registerForm({ website_id: 1 })) // missing source
                .rejects.toMatchObject({ statusCode: 400, code: "INVALID_INPUT" });
        });

        it("throws FORM_ALREADY_EXISTS when source is registered", async () => {
            formRepo.getForms.mockResolvedValue({
                website_id: 1,
                website_name: "Alpha",
                forms: { "contact": { label: "Contact" } }
            });
            await expect(registerForm({ website_id: 1, source: "contact" }))
                .rejects.toMatchObject({ statusCode: 409, code: "FORM_ALREADY_EXISTS" });
        });

        it("injects CORE_FIELDS into schema and calls repo.registerForm", async () => {
            await registerForm({ website_id: 1, source: "new-form" });
            expect(formRepo.registerForm).toHaveBeenCalledWith(
                1, "new-form",
                expect.objectContaining({ core_fields: expect.any(Array) })
            );
        });

        it("returns source, schema, website_id, website", async () => {
            const result = await registerForm({ website_id: 1, source: "new-form" });
            expect(result).toMatchObject({ source: "new-form", website_id: 1, website: "Alpha Corp" });
        });
    });

    describe("getForms", () => {
        it("delegates to formRepo.getForms", async () => {
            const result = await getForms(1);
            expect(formRepo.getForms).toHaveBeenCalledWith(1);
            expect(result.website_name).toBe("Alpha Corp");
        });
    });

    describe("updateForm", () => {
        it("throws INVALID_INPUT when validation fails (no label or fields)", async () => {
            await expect(updateForm(1, "test", {}))
                .rejects.toMatchObject({ statusCode: 400, code: "INVALID_INPUT" });
        });

        it("calls formRepo.updateForm and returns result", async () => {
            const result = await updateForm(1, "contact", { label: "Updated Label" });
            expect(formRepo.updateForm).toHaveBeenCalledWith(1, "contact", { label: "Updated Label" });
            expect(result.source).toBe("contact");
        });
    });

    describe("deleteForm", () => {
        it("calls formRepo.deleteForm and returns source and website_id", async () => {
            const result = await deleteForm(1, "contact");
            expect(formRepo.deleteForm).toHaveBeenCalledWith(1, "contact");
            expect(result).toEqual({ source: "contact", website_id: 1 });
        });
    });
});
