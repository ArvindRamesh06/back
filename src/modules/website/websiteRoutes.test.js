const request = require("supertest");
const express = require("express");

const mockWebsite = { id: 1, website_name: "Test Site" };

// Shared mock functions — mutated per-test in beforeEach
const mockGetWebsites    = jest.fn();
const mockCreateWebsite  = jest.fn();
const mockUpdateWebsite  = jest.fn();
const mockAdminSecretValidator = jest.fn();

// Build a minimal Express app using jest.doMock so each test can control
// middleware/controller behaviour. adminRateLimiter is mocked as pass-through
// to avoid open handles and rate-limit interference.
function buildApp() {
    jest.resetModules();

    jest.doMock("../../middleware/adminRateLimiter", () => (req, res, next) => next());
    jest.doMock("../../middleware/adminSecretValidator", () => mockAdminSecretValidator);
    jest.doMock("./websiteController", () => ({
        getWebsites:   mockGetWebsites,
        createWebsite: mockCreateWebsite,
        updateWebsite: mockUpdateWebsite
    }));

    const app = express();
    app.use(express.json());
    const websiteRoutes = require("./websiteRoutes");
    app.use("/", websiteRoutes);
    return app;
}

describe("websiteRoutes", () => {
    let app;

    beforeEach(() => {
        jest.clearAllMocks();

        // Default: auth passes through
        mockAdminSecretValidator.mockImplementation((req, res, next) => next());

        // Default: controllers return success
        mockGetWebsites.mockImplementation((req, res) => {
            res.status(200).json({ status: "success", data: { websites: [mockWebsite] } });
        });
        mockCreateWebsite.mockImplementation((req, res) => {
            res.status(201).json({ status: "success", data: { website: mockWebsite, api_key: "pk_live_abc" } });
        });
        mockUpdateWebsite.mockImplementation((req, res) => {
            res.status(200).json({ status: "success", data: { website: mockWebsite } });
        });

        app = buildApp();
    });

    // ── GET /admin/websites ───────────────────────────────────────────────────

    describe("GET /admin/websites", () => {
        it("returns 200 and calls getWebsites when admin secret is valid", async () => {
            const res = await request(app).get("/admin/websites");
            expect(res.status).toBe(200);
            expect(res.body.status).toBe("success");
            expect(mockGetWebsites).toHaveBeenCalledTimes(1);
        });

        it("passes request through adminSecretValidator before controller", async () => {
            await request(app).get("/admin/websites");
            expect(mockAdminSecretValidator).toHaveBeenCalled();
        });

        it("returns 401 when adminSecretValidator rejects", async () => {
            mockAdminSecretValidator.mockImplementation((req, res) => {
                res.status(401).json({ status: "error", message: "Unauthorized" });
            });
            const res = await request(app).get("/admin/websites");
            expect(res.status).toBe(401);
            expect(mockGetWebsites).not.toHaveBeenCalled();
        });

        it("does not match DELETE /admin/websites", async () => {
            const res = await request(app).delete("/admin/websites");
            expect(res.status).not.toBe(200);
        });
    });

    // ── POST /admin/websites ──────────────────────────────────────────────────

    describe("POST /admin/websites", () => {
        it("returns 201 and calls createWebsite when admin secret is valid", async () => {
            const res = await request(app)
                .post("/admin/websites")
                .send({ name: "New Site", origins: ["https://example.com"] });
            expect(res.status).toBe(201);
            expect(mockCreateWebsite).toHaveBeenCalledTimes(1);
        });

        it("passes request body to controller", async () => {
            let capturedReq;
            mockCreateWebsite.mockImplementation((req, res) => {
                capturedReq = req;
                res.status(201).json({ status: "success", data: {} });
            });
            await request(app).post("/admin/websites").send({ name: "New Site" });
            expect(capturedReq.body.name).toBe("New Site");
        });

        it("returns 401 when adminSecretValidator rejects", async () => {
            mockAdminSecretValidator.mockImplementation((req, res) => {
                res.status(401).json({ status: "error", message: "Unauthorized" });
            });
            const res = await request(app).post("/admin/websites");
            expect(res.status).toBe(401);
            expect(mockCreateWebsite).not.toHaveBeenCalled();
        });
    });

    // ── PUT /admin/websites/:id ───────────────────────────────────────────────

    describe("PUT /admin/websites/:id", () => {
        it("returns 200 and calls updateWebsite when admin secret is valid", async () => {
            const res = await request(app)
                .put("/admin/websites/5")
                .send({ rate_limit: 120 });
            expect(res.status).toBe(200);
            expect(mockUpdateWebsite).toHaveBeenCalledTimes(1);
        });

        it("passes :id param to controller via req.params", async () => {
            let capturedReq;
            mockUpdateWebsite.mockImplementation((req, res) => {
                capturedReq = req;
                res.status(200).json({ status: "success", data: { website: mockWebsite } });
            });
            await request(app).put("/admin/websites/5");
            expect(capturedReq.params.id).toBe("5");
        });

        it("forwards request body to controller", async () => {
            let capturedReq;
            mockUpdateWebsite.mockImplementation((req, res) => {
                capturedReq = req;
                res.status(200).json({ status: "success", data: { website: mockWebsite } });
            });
            await request(app).put("/admin/websites/5").send({ rate_limit: 120 });
            expect(capturedReq.body.rate_limit).toBe(120);
        });

        it("returns 401 when adminSecretValidator rejects", async () => {
            mockAdminSecretValidator.mockImplementation((req, res) => {
                res.status(401).json({ status: "error", message: "Unauthorized" });
            });
            const res = await request(app).put("/admin/websites/5");
            expect(res.status).toBe(401);
            expect(mockUpdateWebsite).not.toHaveBeenCalled();
        });

        it("does not match GET /admin/websites/:id", async () => {
            const res = await request(app).get("/admin/websites/5");
            expect(res.status).not.toBe(200);
        });
    });
});
