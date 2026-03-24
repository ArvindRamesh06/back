jest.mock("../config/logger");

const logger = require("../config/logger");
const requestLogger = require("./requestLogger");

const TEST_IP = "1.2.3.4"; // NOSONAR — test value only, never used in network calls

describe("requestLogger", () => {
    let req, res, next;
    const listeners = {};

    beforeEach(() => {
        jest.resetAllMocks();
        logger.info = jest.fn();

        req = {
            method: "POST",
            originalUrl: "/lead",
            url: "/lead",
            ip: TEST_IP,
            headers: { host: "example.com" }
        };
        res = {
            statusCode: 200,
            on: jest.fn((event, cb) => { listeners[event] = cb; })
        };
        next = jest.fn();
    });

    it("calls next() immediately", () => {
        requestLogger(req, res, next);
        expect(next).toHaveBeenCalledTimes(1);
    });

    it("registers finish listener on res", () => {
        requestLogger(req, res, next);
        expect(res.on).toHaveBeenCalledWith("finish", expect.any(Function));
    });

    it("logs method, url, website name, IP, and status on finish", () => {
        req.website = { name: "Alpha Corp" };
        requestLogger(req, res, next);
        listeners["finish"]();
        expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("Alpha Corp"));
        expect(logger.info).toHaveBeenCalledWith(expect.stringContaining(TEST_IP));
        expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("200"));
    });

    it("uses host header when req.website is absent", () => {
        requestLogger(req, res, next);
        listeners["finish"]();
        expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("example.com"));
    });
});
