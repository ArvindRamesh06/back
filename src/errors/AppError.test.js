const AppError = require("./AppError");

describe("AppError", () => {
    it("creates an AppError with message, statusCode, and code", () => {
        const err = new AppError("Not found", 404, "NOT_FOUND");
        expect(err.message).toBe("Not found");
        expect(err.statusCode).toBe(404);
        expect(err.code).toBe("NOT_FOUND");
    });

    it("sets isOperational to true", () => {
        const err = new AppError("Bad request", 400, "BAD_REQUEST");
        expect(err.isOperational).toBe(true);
    });

    it("extends native Error", () => {
        const err = new AppError("test", 500, "SERVER_ERROR");
        expect(err instanceof Error).toBe(true);
        expect(err instanceof AppError).toBe(true);
    });

    it("has a stack trace", () => {
        const err = new AppError("test", 500, "SERVER_ERROR");
        expect(err.stack).toBeDefined();
    });
});
