jest.mock("../config/logger");

const logger = require("../config/logger");

describe("adminSecretValidator", () => {
    let req, res, next;

    beforeEach(() => {
        jest.resetModules();
        jest.resetAllMocks();
        logger.error = jest.fn();
        logger.warn = jest.fn();

        req = { method: "POST", originalUrl: "/admin/websites", headers: {} };
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        next = jest.fn();
    });

    it("returns 503 when ADMIN_SECRET is not configured", () => {
        delete process.env.ADMIN_SECRET;
        jest.resetModules();
        const validator = require("./adminSecretValidator");
        validator(req, res, next);
        expect(res.status).toHaveBeenCalledWith(503);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: "ADMIN_NOT_CONFIGURED" }));
    });

    it("returns 401 when x-admin-secret header is missing", () => {
        process.env.ADMIN_SECRET = "mysecret";
        jest.resetModules();
        const validator = require("./adminSecretValidator");
        validator(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: "UNAUTHORIZED" }));
        delete process.env.ADMIN_SECRET;
    });

    it("returns 401 when secret does not match", () => {
        process.env.ADMIN_SECRET = "correct-secret";
        jest.resetModules();
        const validator = require("./adminSecretValidator");
        req.headers["x-admin-secret"] = "wrong-secret";
        validator(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        delete process.env.ADMIN_SECRET;
    });

    it("returns 401 when lengths differ (no timingSafeEqual needed)", () => {
        process.env.ADMIN_SECRET = "short";
        jest.resetModules();
        const validator = require("./adminSecretValidator");
        req.headers["x-admin-secret"] = "a-very-long-different-secret";
        validator(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        delete process.env.ADMIN_SECRET;
    });

    it("calls next() when secret matches", () => {
        process.env.ADMIN_SECRET = "correct-secret";
        jest.resetModules();
        const validator = require("./adminSecretValidator");
        req.headers["x-admin-secret"] = "correct-secret";
        validator(req, res, next);
        expect(next).toHaveBeenCalledTimes(1);
        delete process.env.ADMIN_SECRET;
    });
});
