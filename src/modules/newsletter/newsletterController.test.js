jest.mock("./newsletterService");
jest.mock("../../config/logger");

const newsletterService = require("./newsletterService");
const logger = require("../../config/logger");
const { subscribe, unsubscribe } = require("./newsletterController");

describe("newsletterController", () => {
    let req, res, next;

    beforeEach(() => {
        jest.resetAllMocks();
        logger.info = jest.fn();

        req = { body: {}, website: { id: 1 } };
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        next = jest.fn();
    });

    describe("subscribe", () => {
        it("returns 200 with result on success", async () => {
            req.body = { email: "a@b.com", source: "newsletter" };
            newsletterService.subscribe.mockResolvedValue({ id: 1, email: "a@b.com" });
            await subscribe(req, res, next);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
        });

        it("calls next(error) on failure", async () => {
            newsletterService.subscribe.mockRejectedValue(new Error("fail"));
            await subscribe(req, res, next);
            expect(next).toHaveBeenCalled();
        });
    });

    describe("unsubscribe", () => {
        it("returns 200 on successful unsubscribe", async () => {
            req.body = { token: "valid_token" };
            newsletterService.unsubscribe.mockResolvedValue({ id: 1, status: "unsubscribed" });
            await unsubscribe(req, res, next);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
        });

        it("throws 404 INVALID_TOKEN when result is null", async () => {
            req.body = { token: "bad_token" };
            newsletterService.unsubscribe.mockResolvedValue(null);
            await unsubscribe(req, res, next);
            expect(next).toHaveBeenCalledWith(expect.objectContaining({
                statusCode: 404, code: "INVALID_TOKEN"
            }));
        });

        it("calls next(error) on service error", async () => {
            newsletterService.unsubscribe.mockRejectedValue(new Error("fail"));
            await unsubscribe(req, res, next);
            expect(next).toHaveBeenCalled();
        });
    });
});
