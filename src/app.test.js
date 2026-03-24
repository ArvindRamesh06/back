const request = require("supertest");
const express = require("express");


const createMockRouter = () => {
    const router = express.Router();
    router.get("/test-route", (req, res) => {
        res.status(200).json({ success: true });
    });
    return router;
};

describe("App Initialization & Basic Routes", () => {

    let app;

    beforeEach(() => {
        jest.resetModules(); // reset require cache

        // Set env BEFORE requiring app
        process.env.CORS_ORIGINS = "https://allowed.com";

        // ---- Mock Middlewares ----
        jest.doMock("./middleware/requestLogger", () => (req, res, next) => next());
        jest.doMock("./middleware/apiKeyValidator", () => (req, res, next) => next());
        jest.doMock("./middleware/contextMiddleware", () => (req, res, next) => next());

        jest.doMock("./middleware/errorHandler", () => ({
            errorHandler: (err, req, res, next) => {
                res.status(500).json({ message: "Mocked Error" });
            }
        }));

        // ---- Mock Routes ----
        jest.doMock("./modules/lead/leadRoutes", () => createMockRouter());
        jest.doMock("./modules/customData/customDataRoutes", () => createMockRouter());
        jest.doMock("./modules/newsletter/newsletterRoutes", () => createMockRouter());
        jest.doMock("./modules/country-code/countryCodeRoutes", () => createMockRouter());
        jest.doMock("./modules/form/formRoutes", () => createMockRouter());
        jest.doMock("./modules/website/websiteRoutes", () => createMockRouter());
        jest.doMock("./modules/lead/adminLeadRoutes", () => createMockRouter());

        app = require("./app");
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it("should respond 200 for mocked route", async () => {
        const res = await request(app).get("/test-route");

        expect(res.statusCode).toBe(200);
        expect(res.body.success).toBe(true);
    });

    it("should allow CORS for allowed origin", async () => {
        const res = await request(app)
            .get("/test-route")
            .set("Origin", "https://allowed.com");

        expect(res.statusCode).toBe(200);
    });

    it("should block disallowed CORS origin", async () => {
        const res = await request(app)
            .get("/test-route")
            .set("Origin", "https://blocked.com");

        expect(res.statusCode).toBe(500);
    });

});