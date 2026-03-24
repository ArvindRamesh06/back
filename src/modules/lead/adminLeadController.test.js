jest.mock("./leadService");

const leadService = require("./leadService");
const { listLeads, getLead } = require("./adminLeadController");

const mockLead = {
    id: 42,
    website_id: 3,
    first_name: "Ravi",
    last_name: "Kumar",
    email: "ravi@example.com",
    phone: "9876543210",
    country_code: "+91",
    source: "contact-form",
    custom_data: {},
    crm_status: null,
    created_at: "2026-01-01T00:00:00.000Z"
};

describe("adminLeadController", () => {
    let req, res, next;

    beforeEach(() => {
        jest.resetAllMocks();
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        next = jest.fn();
    });

    // ── listLeads ─────────────────────────────────────────────────────────────

    describe("listLeads", () => {
        it("calls getLeads(null) when website_id is absent", async () => {
            req = { query: {} };
            leadService.getLeads.mockResolvedValue([mockLead]);
            await listLeads(req, res, next);
            expect(leadService.getLeads).toHaveBeenCalledWith(null);
        });

        it("calls getLeads(3) when website_id=3 is in query", async () => {
            req = { query: { website_id: "3" } };
            leadService.getLeads.mockResolvedValue([mockLead]);
            await listLeads(req, res, next);
            expect(leadService.getLeads).toHaveBeenCalledWith(3);
        });

        it("returns 200 with success envelope and data array", async () => {
            req = { query: {} };
            leadService.getLeads.mockResolvedValue([mockLead]);
            await listLeads(req, res, next);
            expect(res.json).toHaveBeenCalledWith({
                status: "success",
                data: [mockLead]
            });
        });

        it("returns 200 with empty array when no leads", async () => {
            req = { query: {} };
            leadService.getLeads.mockResolvedValue([]);
            await listLeads(req, res, next);
            expect(res.json).toHaveBeenCalledWith({ status: "success", data: [] });
        });

        it("calls next(err) on service failure", async () => {
            req = { query: {} };
            const err = new Error("DB down");
            leadService.getLeads.mockRejectedValue(err);
            await listLeads(req, res, next);
            expect(next).toHaveBeenCalledWith(err);
        });
    });

    // ── getLead ───────────────────────────────────────────────────────────────

    describe("getLead", () => {
        it("calls getLeadById(42, null) when website_id is absent", async () => {
            req = { params: { id: "42" }, query: {} };
            leadService.getLeadById.mockResolvedValue(mockLead);
            await getLead(req, res, next);
            expect(leadService.getLeadById).toHaveBeenCalledWith(42, null);
        });

        it("calls getLeadById(42, 3) when website_id=3 is in query", async () => {
            req = { params: { id: "42" }, query: { website_id: "3" } };
            leadService.getLeadById.mockResolvedValue(mockLead);
            await getLead(req, res, next);
            expect(leadService.getLeadById).toHaveBeenCalledWith(42, 3);
        });

        it("returns 200 with lead data when found", async () => {
            req = { params: { id: "42" }, query: {} };
            leadService.getLeadById.mockResolvedValue(mockLead);
            await getLead(req, res, next);
            expect(res.json).toHaveBeenCalledWith({ status: "success", data: mockLead });
        });

        it("returns 404 when lead is not found", async () => {
            req = { params: { id: "999" }, query: {} };
            leadService.getLeadById.mockResolvedValue(null);
            await getLead(req, res, next);
            expect(res.status).toHaveBeenCalledWith(404);
            expect(res.json).toHaveBeenCalledWith({
                status: "error",
                message: "Lead not found"
            });
        });

        it("returns 404 on cross-tenant access (wrong website_id)", async () => {
            req = { params: { id: "42" }, query: { website_id: "99" } };
            leadService.getLeadById.mockResolvedValue(null);
            await getLead(req, res, next);
            expect(res.status).toHaveBeenCalledWith(404);
        });

        it("calls next(err) on service failure", async () => {
            req = { params: { id: "42" }, query: {} };
            const err = new Error("DB down");
            leadService.getLeadById.mockRejectedValue(err);
            await getLead(req, res, next);
            expect(next).toHaveBeenCalledWith(err);
        });
    });
});
