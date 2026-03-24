jest.mock("./newsletterRepo");
jest.mock("../../services/emailService");
jest.mock("../../config/logger");

const newsletterRepo = require("./newsletterRepo");
const emailService = require("../../services/emailService");
const logger = require("../../config/logger");
const { subscribe, unsubscribe } = require("./newsletterService");

describe("newsletterService", () => {
    beforeEach(() => {
        jest.resetAllMocks();
        logger.error = jest.fn();
        emailService.sendWelcomeEmail = jest.fn().mockResolvedValue(undefined);
        newsletterRepo.getSubscriber.mockResolvedValue(null);
        newsletterRepo.addSubscriber.mockResolvedValue({ id: 1, email: "a@b.com", status: "subscribed" });
        newsletterRepo.removeSubscriber.mockResolvedValue({ id: 1, status: "unsubscribed" });
    });

    describe("subscribe", () => {
        it("throws INVALID_EMAIL for bad email", async () => {
            await expect(subscribe("not-an-email", "newsletter", {}))
                .rejects.toMatchObject({ statusCode: 400, code: "INVALID_EMAIL" });
        });

        it("throws ALREADY_SUBSCRIBED when already subscribed with same source", async () => {
            newsletterRepo.getSubscriber.mockResolvedValue({
                status: "subscribed",
                source: ["newsletter"]
            });
            await expect(subscribe("a@b.com", "newsletter", {}))
                .rejects.toMatchObject({ statusCode: 400, code: "ALREADY_SUBSCRIBED" });
        });

        it("allows re-subscription if source is different", async () => {
            newsletterRepo.getSubscriber.mockResolvedValue({
                status: "subscribed",
                source: ["other-source"]
            });
            const result = await subscribe("a@b.com", "newsletter", {});
            expect(result).toBeDefined();
        });

        it("calls addSubscriber with email, token, source, and websiteId", async () => {
            await subscribe("a@b.com", "newsletter", { id: 5 });
            expect(newsletterRepo.addSubscriber).toHaveBeenCalledWith(
                "a@b.com",
                expect.any(String), // token
                "newsletter",
                5
            );
        });

        it("token is a 64-char hex string", async () => {
            await subscribe("a@b.com", "newsletter", {});
            const [, token] = newsletterRepo.addSubscriber.mock.calls[0];
            expect(token).toMatch(/^[0-9a-f]{64}$/);
        });

        it("sends welcome email (non-blocking)", async () => {
            await subscribe("a@b.com", "newsletter", {});
            expect(emailService.sendWelcomeEmail).toHaveBeenCalled();
        });
    });

    describe("unsubscribe", () => {
        it("throws INVALID_TOKEN when token is missing", async () => {
            await expect(unsubscribe(null, 1))
                .rejects.toMatchObject({ statusCode: 400, code: "INVALID_TOKEN" });
        });

        it("calls removeSubscriber with token and websiteId", async () => {
            await unsubscribe("mytoken", 3);
            expect(newsletterRepo.removeSubscriber).toHaveBeenCalledWith("mytoken", 3);
        });

        it("returns the result from removeSubscriber", async () => {
            const result = await unsubscribe("mytoken", 1);
            expect(result.status).toBe("unsubscribed");
        });
    });
});
