const request = require("supertest");
const express = require("express");

const mockLead = {
    id: 42, website_id: 3,
    first_name: "Ravi", last_name: "Kumar",
    email: "ravi@example.com", phone: "9876543210"
};

// Shared mock implementations (mutated per-test in beforeEach)
const mockListLeads = jest.fn();
const mockGetLead = jest.fn();
const mockAdminSecretValidator = jest.fn();

// Build a minimal Express app using jest.doMock so each test
// can control the middleware/controller behaviour.
// express-rate-limit is mocked to a pass-through to avoid open handles.
function buildApp() {
    jest.resetModules();

    jest.doMock("express-rate-limit", () => () => (req, res, next) => next());
    jest.doMock("../../middleware/adminSecretValidator", () => mockAdminSecretValidator);
    jest.doMock("./adminLeadController", () => ({
        listLeads: mockListLeads,
        getLead: mockGetLead
    }));

    const app = express();
    app.use(express.json());
    const adminLeadRoutes = require("./adminLeadRoutes");
    app.use("/", adminLeadRoutes);
    return app;
}

describe("adminLeadRoutes", () => {
    let app;

    beforeEach(() => {
        jest.clearAllMocks();

        // Default: auth passes through
        mockAdminSecretValidator.mockImplementation((req, res, next) => next());

        // Default: controllers return success
        mockListLeads.mockImplementation((req, res) => {
            res.json({ status: "success", data: [mockLead] });
        });
        mockGetLead.mockImplementation((req, res) => {
            res.json({ status: "success", data: mockLead });
        });

        app = buildApp();
    });

    // ── GET /admin/leads ──────────────────────────────────────────────────────

    describe("GET /admin/leads", () => {
        it("returns 200 and calls listLeads when admin secret is valid", async () => {
            const res = await request(app).get("/admin/leads");
            expect(res.status).toBe(200);
            expect(res.body.status).toBe("success");
            expect(mockListLeads).toHaveBeenCalledTimes(1);
        });

        it("passes request through adminSecretValidator before controller", async () => {
            await request(app).get("/admin/leads");
            expect(mockAdminSecretValidator).toHaveBeenCalled();
        });

        it("returns 401 when adminSecretValidator rejects", async () => {
            mockAdminSecretValidator.mockImplementation((req, res) => {
                res.status(401).json({ status: "error", message: "Unauthorized" });
            });
            const res = await request(app).get("/admin/leads");
            expect(res.status).toBe(401);
            expect(mockListLeads).not.toHaveBeenCalled();
        });

        it("forwards ?website_id query param to controller", async () => {
            let capturedReq;
            mockListLeads.mockImplementation((req, res) => {
                capturedReq = req;
                res.json({ status: "success", data: [] });
            });
            await request(app).get("/admin/leads?website_id=3");
            expect(capturedReq.query.website_id).toBe("3");
        });

        it("does not match POST /admin/leads", async () => {
            const res = await request(app).post("/admin/leads");
            expect(res.status).not.toBe(200);
        });
    });

    // ── GET /admin/leads/:id ──────────────────────────────────────────────────

    describe("GET /admin/leads/:id", () => {
        it("returns 200 and calls getLead when admin secret is valid", async () => {
            const res = await request(app).get("/admin/leads/42");
            expect(res.status).toBe(200);
            expect(res.body.data).toMatchObject({ id: 42 });
            expect(mockGetLead).toHaveBeenCalledTimes(1);
        });

        it("passes :id param to controller via req.params", async () => {
            let capturedReq;
            mockGetLead.mockImplementation((req, res) => {
                capturedReq = req;
                res.json({ status: "success", data: mockLead });
            });
            await request(app).get("/admin/leads/42");
            expect(capturedReq.params.id).toBe("42");
        });

        it("forwards ?website_id query param to controller", async () => {
            let capturedReq;
            mockGetLead.mockImplementation((req, res) => {
                capturedReq = req;
                res.json({ status: "success", data: mockLead });
            });
            await request(app).get("/admin/leads/42?website_id=3");
            expect(capturedReq.query.website_id).toBe("3");
        });

        it("returns 401 when adminSecretValidator rejects", async () => {
            mockAdminSecretValidator.mockImplementation((req, res) => {
                res.status(401).json({ status: "error", message: "Unauthorized" });
            });
            const res = await request(app).get("/admin/leads/42");
            expect(res.status).toBe(401);
            expect(mockGetLead).not.toHaveBeenCalled();
        });

        it("returns 404 when controller signals not found", async () => {
            mockGetLead.mockImplementation((req, res) => {
                res.status(404).json({ status: "error", message: "Lead not found" });
            });
            const res = await request(app).get("/admin/leads/999");
            expect(res.status).toBe(404);
        });
    });
});
