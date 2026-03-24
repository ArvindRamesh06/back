jest.mock("./leadService");
jest.mock("../apiLogs/apiLogRepo");

const leadService = require("./leadService");
const logRepo = require("../apiLogs/apiLogRepo");
const { createLead } = require("./leadController");

const TEST_IP = "1.2.3.4"; // NOSONAR — test value only, never used in network calls

describe("leadController.createLead", () => {
    let req, res, next;
    const mockLead = { id: 1, email: "john@example.com", first_name: "John" };

    beforeEach(() => {
        jest.resetAllMocks();
        logRepo.log = jest.fn().mockResolvedValue(undefined);
        req = {
            body: { email: "john@example.com" },
            ip: TEST_IP,
            website: { id: 1 }
        };
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        next = jest.fn();
    });

    it("returns 200 with lead data on success", async () => {
        leadService.processNewLead.mockResolvedValue(mockLead);
        await createLead(req, res, next);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
            status: "success", data: mockLead
        }));
    });

    it("logs success non-blocking", async () => {
        leadService.processNewLead.mockResolvedValue(mockLead);
        await createLead(req, res, next);
        expect(logRepo.log).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
    });

    it("converts PG unique violation (23505) to AppError 409 DUPLICATE_LEAD", async () => {
        const pgErr = Object.assign(new Error("unique violation"), { code: "23505" });
        leadService.processNewLead.mockRejectedValue(pgErr);
        await createLead(req, res, next);
        expect(next).toHaveBeenCalledWith(expect.objectContaining({
            statusCode: 409, code: "DUPLICATE_LEAD"
        }));
    });

    it("passes other errors to next() unchanged", async () => {
        const err = new Error("DB down");
        leadService.processNewLead.mockRejectedValue(err);
        await createLead(req, res, next);
        expect(next).toHaveBeenCalledWith(err);
    });

    it("logs failure on error", async () => {
        leadService.processNewLead.mockRejectedValue(new Error("fail"));
        await createLead(req, res, next);
        expect(logRepo.log).toHaveBeenCalledWith(expect.objectContaining({ status: "error" }));
    });
});
