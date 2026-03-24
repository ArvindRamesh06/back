jest.mock("../../config/database");
jest.mock("../../config/logger");

const pool = require("../../config/database");
const logger = require("../../config/logger");
const { log } = require("./apiLogRepo");

const TEST_IP = "1.2.3.4"; // NOSONAR — test value only, never used in network calls

describe("apiLogRepo.log", () => {
    beforeEach(() => {
        jest.resetAllMocks();
        pool.query = jest.fn().mockResolvedValue({ rows: [] });
        logger.error = jest.fn();
    });

    it("inserts a log entry with correct fields", async () => {
        await log({
            website_id: 1,
            endpoint: "/lead",
            status: "success",
            status_code: 200,
            request_payload: { email: "a@b.com" },
            error_message: null,
            ip_address: TEST_IP
        });

        expect(pool.query).toHaveBeenCalledTimes(1);
        const [query, params] = pool.query.mock.calls[0];
        expect(query).toMatch(/INSERT INTO api_logs/);
        expect(params).toEqual([
            1, "/lead", "success", 200,
            JSON.stringify({ email: "a@b.com" }),
            null, TEST_IP
        ]);
    });

    it("uses null defaults for undefined fields", async () => {
        await log({ endpoint: "/lead", status: "error", status_code: 500 });

        const [, params] = pool.query.mock.calls[0];
        expect(params[0]).toBeNull(); // website_id
        expect(params[5]).toBeNull(); // error_message
        expect(params[6]).toBeNull(); // ip_address
    });

    it("does not throw when DB query fails", async () => {
        pool.query.mockRejectedValue(new Error("DB down"));
        await expect(log({ endpoint: "/test", status: "error", status_code: 500 })).resolves.not.toThrow();
        expect(logger.error).toHaveBeenCalled();
    });
});
