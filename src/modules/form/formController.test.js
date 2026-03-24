jest.mock("./formService");
jest.mock("../../config/logger");

const formService = require("./formService");
const logger = require("../../config/logger");
const { registerForm, getForms, updateForm, deleteForm } = require("./formController");

describe("formController", () => {
    let req, res, next;

    beforeEach(() => {
        jest.resetAllMocks();
        logger.info = jest.fn();
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        next = jest.fn();
    });

    describe("registerForm", () => {
        it("returns 201 on success", async () => {
            req = { body: { website_id: 1, source: "test" } };
            formService.registerForm.mockResolvedValue({ source: "test", website: "Alpha" });
            await registerForm(req, res, next);
            expect(res.status).toHaveBeenCalledWith(201);
        });

        it("calls next(err) on error", async () => {
            req = { body: {} };
            formService.registerForm.mockRejectedValue(new Error("fail"));
            await registerForm(req, res, next);
            expect(next).toHaveBeenCalled();
        });
    });

    describe("getForms", () => {
        it("returns 400 when website_id is missing", async () => {
            req = { query: {} };
            await getForms(req, res, next);
            expect(res.status).toHaveBeenCalledWith(400);
        });

        it("returns 200 with forms on success", async () => {
            req = { query: { website_id: "1" } };
            formService.getForms.mockResolvedValue({ website_name: "Alpha", forms: {} });
            await getForms(req, res, next);
            expect(res.status).toHaveBeenCalledWith(200);
        });
    });

    describe("updateForm", () => {
        it("returns 400 when website_id is missing", async () => {
            req = { query: {}, params: { source: "test" }, body: {} };
            await updateForm(req, res, next);
            expect(res.status).toHaveBeenCalledWith(400);
        });

        it("returns 200 on success", async () => {
            req = { query: { website_id: "1" }, params: { source: "test" }, body: { label: "Updated" } };
            formService.updateForm.mockResolvedValue({ source: "test" });
            await updateForm(req, res, next);
            expect(res.status).toHaveBeenCalledWith(200);
        });
    });

    describe("deleteForm", () => {
        it("returns 400 when website_id is missing", async () => {
            req = { query: {}, params: { source: "test" } };
            await deleteForm(req, res, next);
            expect(res.status).toHaveBeenCalledWith(400);
        });

        it("returns 200 on success", async () => {
            req = { query: { website_id: "1" }, params: { source: "test" } };
            formService.deleteForm.mockResolvedValue({ source: "test" });
            await deleteForm(req, res, next);
            expect(res.status).toHaveBeenCalledWith(200);
        });
    });
});
