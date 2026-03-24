jest.mock("../config/logger");
jest.mock("../services/notifyService");

const logger = require("../config/logger");
const { notify } = require("../services/notifyService");
const { errorHandler } = require("./errorHandler");
const AppError = require("../errors/AppError");

describe("errorHandler", () => {
    let req, res, next;

    beforeEach(() => {
        jest.resetAllMocks();
        logger.error = jest.fn();
        logger.warn = jest.fn();
        notify.mockImplementation(() => {});

        req = { method: "POST", originalUrl: "/lead", website: null };
        res = {
            headersSent: false,
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        next = jest.fn();
    });

    it("delegates to Express default handler when headers already sent", () => {
        res.headersSent = true;
        const err = new Error("oops");
        errorHandler(err, req, res, next);
        expect(next).toHaveBeenCalledWith(err);
        expect(res.status).not.toHaveBeenCalled();
    });

    it("returns 400 JSON for AppError with isOperational=true", () => {
        const err = new AppError("Bad input", 400, "INVALID_INPUT");
        errorHandler(err, req, res, next);
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
            status: "error",
            code: "INVALID_INPUT"
        }));
    });

    it("returns INTERNAL_ERROR code for non-operational error", () => {
        const err = new Error("Unexpected crash");
        errorHandler(err, req, res, next);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: "INTERNAL_ERROR" }));
    });

    it("logs error and calls notify for 5xx errors", () => {
        const err = new Error("DB down");
        err.statusCode = 500;
        errorHandler(err, req, res, next);
        expect(logger.error).toHaveBeenCalled();
        expect(notify).toHaveBeenCalled();
    });

    it("calls notify for UNREGISTERED_SOURCE 4xx error", () => {
        const err = new AppError("Source not registered", 400, "UNREGISTERED_SOURCE");
        errorHandler(err, req, res, next);
        expect(notify).toHaveBeenCalled();
    });

    it("calls notify for SCHEMA_VIOLATION error", () => {
        const err = new AppError("Schema invalid", 400, "SCHEMA_VIOLATION");
        errorHandler(err, req, res, next);
        expect(notify).toHaveBeenCalled();
    });

    it("calls notify for DUPLICATE_LEAD error", () => {
        const err = new AppError("Duplicate", 409, "DUPLICATE_LEAD");
        errorHandler(err, req, res, next);
        expect(notify).toHaveBeenCalled();
    });

    it("does NOT call notify for non-notify 4xx error", () => {
        const err = new AppError("Not found", 404, "NOT_FOUND");
        errorHandler(err, req, res, next);
        expect(notify).not.toHaveBeenCalled();
    });

    it("uses statusCode 500 when err.statusCode is missing", () => {
        const err = new Error("crash");
        errorHandler(err, req, res, next);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});
