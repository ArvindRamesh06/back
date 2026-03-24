jest.mock("./websiteService");
jest.mock("../../config/logger");

const websiteService = require("./websiteService");
const logger = require("../../config/logger");
const { createWebsite, getWebsites, updateWebsite } = require("./websiteController");

describe("websiteController", () => {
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

    // ── createWebsite ─────────────────────────────────────────────────────────

    describe("createWebsite", () => {
        beforeEach(() => {
            req = { body: { name: "Test Site" } };
        });

        it("returns 201 with website and api_key on success", async () => {
            websiteService.createWebsite.mockResolvedValue({
                website: { id: 1, website_name: "Test Site" },
                api_key: "pk_live_abc123"
            });
            await createWebsite(req, res, next);
            expect(res.status).toHaveBeenCalledWith(201);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
                status: "success",
                data: expect.objectContaining({ api_key: "pk_live_abc123" })
            }));
        });

        it("logs website creation on success", async () => {
            websiteService.createWebsite.mockResolvedValue({
                website: { id: 1, website_name: "Test Site" },
                api_key: "pk_live_abc123"
            });
            await createWebsite(req, res, next);
            expect(logger.info).toHaveBeenCalled();
        });

        it("calls next(error) on failure", async () => {
            websiteService.createWebsite.mockRejectedValue(new Error("DB error"));
            await createWebsite(req, res, next);
            expect(next).toHaveBeenCalledWith(expect.any(Error));
        });
    });

    // ── getWebsites ───────────────────────────────────────────────────────────

    describe("getWebsites", () => {
        beforeEach(() => {
            req = {};
        });

        it("returns 200 with websites array on success", async () => {
            const mockWebsites = [{ id: 1, website_name: "Site A" }];
            websiteService.getWebsites.mockResolvedValue(mockWebsites);
            await getWebsites(req, res, next);
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith({
                status: "success",
                data: { websites: mockWebsites }
            });
        });

        it("returns 200 with empty array when no websites exist", async () => {
            websiteService.getWebsites.mockResolvedValue([]);
            await getWebsites(req, res, next);
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith({
                status: "success",
                data: { websites: [] }
            });
        });

        it("calls next(error) on service failure", async () => {
            websiteService.getWebsites.mockRejectedValue(new Error("DB error"));
            await getWebsites(req, res, next);
            expect(next).toHaveBeenCalledWith(expect.any(Error));
        });
    });

    // ── updateWebsite ─────────────────────────────────────────────────────────

    describe("updateWebsite", () => {
        it("returns 400 when id param is not a valid number", async () => {
            req = { params: { id: "abc" }, body: {} };
            await updateWebsite(req, res, next);
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                status: "error",
                message: "Invalid website id"
            });
        });

        it("does not call service when id is NaN", async () => {
            req = { params: { id: "abc" }, body: {} };
            await updateWebsite(req, res, next);
            expect(websiteService.updateWebsite).not.toHaveBeenCalled();
        });

        it("returns 200 with updated website on success", async () => {
            req = { params: { id: "5" }, body: { rate_limit: 120 } };
            const mockWebsite = { id: 5, website_name: "Site A", rate_limit: 120 };
            websiteService.updateWebsite.mockResolvedValue(mockWebsite);
            await updateWebsite(req, res, next);
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith({
                status: "success",
                data: { website: mockWebsite }
            });
        });

        it("calls service with parsed integer id", async () => {
            req = { params: { id: "5" }, body: { rate_limit: 120 } };
            websiteService.updateWebsite.mockResolvedValue({ id: 5 });
            await updateWebsite(req, res, next);
            expect(websiteService.updateWebsite).toHaveBeenCalledWith(5, req.body);
        });

        it("logs update on success", async () => {
            req = { params: { id: "5" }, body: {} };
            websiteService.updateWebsite.mockResolvedValue({ id: 5 });
            await updateWebsite(req, res, next);
            expect(logger.info).toHaveBeenCalled();
        });

        it("calls next(error) on service failure", async () => {
            req = { params: { id: "5" }, body: {} };
            websiteService.updateWebsite.mockRejectedValue(new Error("DB error"));
            await updateWebsite(req, res, next);
            expect(next).toHaveBeenCalledWith(expect.any(Error));
        });
    });
});
