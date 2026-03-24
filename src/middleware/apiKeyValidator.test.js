jest.mock("../config/database");
jest.mock("../config/logger");
jest.mock("node-cache");
jest.mock("../config/context", () => ({
    getStore: jest.fn().mockReturnValue(new Map())
}));

describe("apiKeyValidator", () => {
    let validateApiKey;
    let pool, NodeCache, logger;
    let mockCache;
    let req, res, next;

    const mockKeyData = {
        id: 1,
        website_name: "Test Site",
        key_hash: "abc123",
        is_active: true,
        allowed_origins: ["https://example.com"],
        rate_limit: 100,
        settings: {}
    };

    beforeEach(() => {
        jest.resetModules();

        // Re-require after reset to get fresh mocked references
        pool = require("../config/database");
        NodeCache = require("node-cache");
        logger = require("../config/logger");
        logger.info = jest.fn();
        logger.warn = jest.fn();
        logger.error = jest.fn();

        // Setup mock cache instance
        mockCache = {
            get: jest.fn().mockReturnValue(null),
            set: jest.fn(),
            del: jest.fn(),
            keys: jest.fn().mockReturnValue([])
        };
        NodeCache.mockImplementation(() => mockCache);

        // Load module under test AFTER mocks are configured
        const mod = require("./apiKeyValidator");
        validateApiKey = mod;

        pool.query = jest.fn().mockResolvedValue({ rows: [mockKeyData] });

        req = {
            method: "GET",
            headers: { "x-api-key": "pk_live_testkey" },
            get: jest.fn((h) => h === "Origin" ? "https://example.com" : null)
        };
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        next = jest.fn();
    });

    it("calls next() for OPTIONS requests (skip validation)", async () => {
        req.method = "OPTIONS";
        await validateApiKey(req, res, next);
        expect(next).toHaveBeenCalledTimes(1);
        expect(pool.query).not.toHaveBeenCalled();
    });

    it("returns 401 when x-api-key header is missing", async () => {
        delete req.headers["x-api-key"];
        await validateApiKey(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
    });

    it("returns 401 for unknown API key (DB returns no rows)", async () => {
        pool.query.mockResolvedValue({ rows: [] });
        await validateApiKey(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
    });

    it("returns 403 for inactive API key", async () => {
        pool.query.mockResolvedValue({ rows: [{ ...mockKeyData, is_active: false }] });
        await validateApiKey(req, res, next);
        expect(res.status).toHaveBeenCalledWith(403);
    });

    it("returns 403 when origin is not allowed", async () => {
        pool.query.mockResolvedValue({ rows: [{ ...mockKeyData, allowed_origins: ["https://other.com"] }] });
        req.get = jest.fn().mockReturnValue("https://blocked.com");
        await validateApiKey(req, res, next);
        expect(res.status).toHaveBeenCalledWith(403);
    });

    it("attaches req.website and calls next() for valid key", async () => {
        await validateApiKey(req, res, next);
        expect(next).toHaveBeenCalledTimes(1);
        expect(req.website).toBeDefined();
        expect(req.website.id).toBe(1);
        expect(req.website.name).toBe("Test Site");
    });

    it("uses cache on second request (cache hit)", async () => {
        mockCache.get.mockReturnValue(mockKeyData);
        await validateApiKey(req, res, next);
        expect(pool.query).not.toHaveBeenCalled();
        expect(next).toHaveBeenCalled();
    });

    it("caches key after DB lookup", async () => {
        await validateApiKey(req, res, next);
        expect(mockCache.set).toHaveBeenCalled();
    });

    it("allows wildcard origin *", async () => {
        pool.query.mockResolvedValue({ rows: [{ ...mockKeyData, allowed_origins: ["*"] }] });
        req.get = jest.fn().mockReturnValue("https://any-origin.com");
        await validateApiKey(req, res, next);
        expect(next).toHaveBeenCalled();
    });
});

describe("bustCacheByWebsiteId", () => {
    let bustCacheByWebsiteId;
    let mockCache;

    beforeEach(() => {
        jest.resetModules();

        const NodeCache = require("node-cache");
        mockCache = {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
            keys: jest.fn().mockReturnValue(["hash1", "hash2"])
        };
        NodeCache.mockImplementation(() => mockCache);

        const mod = require("./apiKeyValidator");
        bustCacheByWebsiteId = mod.bustCacheByWebsiteId;
    });

    it("deletes cache entries matching websiteId", () => {
        mockCache.get
            .mockReturnValueOnce({ id: 1 })  // hash1 matches
            .mockReturnValueOnce({ id: 2 });  // hash2 does not match

        bustCacheByWebsiteId(1);
        expect(mockCache.del).toHaveBeenCalledWith("hash1");
        expect(mockCache.del).not.toHaveBeenCalledWith("hash2");
    });
});
