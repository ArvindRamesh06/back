jest.mock("express-rate-limit", () => jest.fn((opts) => opts));

const rateLimit = require("express-rate-limit");
const mod = require("./rateLimiter");

const TEST_IP          = "1.2.3.4"; // NOSONAR — test value only, never used in network calls
const TEST_IP_FALLBACK = "5.6.7.8"; // NOSONAR — test value only, never used in network calls

describe("rateLimiter", () => {
    it("exports leadLimiter, customDataLimiter, newsletterLimiter", () => {
        expect(mod.leadLimiter).toBeDefined();
        expect(mod.customDataLimiter).toBeDefined();
        expect(mod.newsletterLimiter).toBeDefined();
    });

    it("keyGenerator returns site_id when req.website.id exists", () => {
        const opts = rateLimit.mock.calls[0][0]; // leadLimiter options
        const req = { website: { id: 42 }, ip: TEST_IP };
        expect(opts.keyGenerator(req)).toBe("site_42");
    });

    it("keyGenerator falls back to req.ip when no website", () => {
        const opts = rateLimit.mock.calls[0][0];
        const req = { ip: TEST_IP_FALLBACK };
        expect(opts.keyGenerator(req)).toBe(TEST_IP_FALLBACK);
    });

    it("max uses req.website.rate_limit when set", () => {
        const opts = rateLimit.mock.calls[0][0]; // leadLimiter
        const req = { website: { rate_limit: 200 } };
        expect(opts.max(req)).toBe(200);
    });

    it("max falls back to fallbackMax when website rate_limit is absent", () => {
        const opts = rateLimit.mock.calls[0][0]; // leadLimiter with fallbackMax=2
        const req = {};
        expect(opts.max(req)).toBe(2);
    });

    it("customDataLimiter has fallbackMax of 20", () => {
        const opts = rateLimit.mock.calls[1][0]; // customDataLimiter
        expect(opts.max({})).toBe(20);
    });

    it("newsletterLimiter has fallbackMax of 5", () => {
        const opts = rateLimit.mock.calls[2][0]; // newsletterLimiter
        expect(opts.max({})).toBe(5);
    });
});
