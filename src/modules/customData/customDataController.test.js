jest.mock("./customDataService");
jest.mock("../apiLogs/apiLogRepo");
jest.mock("../../config/logger");

const scoreService = require("./customDataService");
const logRepo = require("../apiLogs/apiLogRepo");
const logger = require("../../config/logger");
const { updateCustomData } = require("./customDataController");

const TEST_IP = "1.2.3.4"; // NOSONAR — test value only, never used in network calls

describe("customDataController.updateCustomData", () => {
    let req, res, next;

    beforeEach(() => {
        jest.resetAllMocks();
        logRepo.log = jest.fn().mockResolvedValue(undefined);
        logger.info = jest.fn();

        req = { body: { leadId: 1, score: 90 }, ip: TEST_IP, website: { id: 1 } };
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        next = jest.fn();
    });

    it("returns 200 with updated lead on success", async () => {
        scoreService.processCustomDataUpdate.mockResolvedValue({ id: 1, custom_data: { score: 90 } });
        await updateCustomData(req, res, next);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
    });

    it("logs success non-blocking", async () => {
        scoreService.processCustomDataUpdate.mockResolvedValue({ id: 1 });
        await updateCustomData(req, res, next);
        expect(logRepo.log).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
    });

    it("calls next(error) on failure", async () => {
        const err = new Error("not found");
        scoreService.processCustomDataUpdate.mockRejectedValue(err);
        await updateCustomData(req, res, next);
        expect(next).toHaveBeenCalledWith(err);
    });

    it("logs failure on error", async () => {
        scoreService.processCustomDataUpdate.mockRejectedValue(new Error("fail"));
        await updateCustomData(req, res, next);
        expect(logRepo.log).toHaveBeenCalledWith(expect.objectContaining({ status: "error" }));
    });
});
