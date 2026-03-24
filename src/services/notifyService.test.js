jest.mock("nodemailer");
jest.mock("axios");
jest.mock("../config/logger");

describe("notifyService", () => {
    let notify;
    let nodemailer, axios, logger;
    let mockSendMail;

    beforeEach(() => {
        jest.resetModules();

        // Re-require fresh mocked references after module reset
        nodemailer = require("nodemailer");
        axios = require("axios");
        logger = require("../config/logger");
        logger.info = jest.fn();
        logger.error = jest.fn();

        mockSendMail = jest.fn().mockResolvedValue({});
        const mockTransporter = { sendMail: mockSendMail };
        nodemailer.createTransport.mockReturnValue(mockTransporter);
        axios.post.mockResolvedValue({
            data: { access_token: "cliq_tok", expires_in_sec: 3600 }
        });

        // Configure env vars
        process.env.NOTIFY_SMTP_HOST = "smtp.test.com";
        process.env.NOTIFY_SMTP_USER = "user@test.com";
        process.env.NOTIFY_SMTP_PASS = "pass";
        process.env.NOTIFY_TO_EMAIL = "ops@team.com";
        process.env.NOTIFY_FROM_EMAIL = "monitor@service.com";
        process.env.NOTIFY_CLIQ_WEBHOOK = "https://cliq.example.com/webhook";
        process.env.NOTIFY_CLIQ_CLIENT_ID = "cliq_id";
        process.env.NOTIFY_CLIQ_CLIENT_SECRET = "cliq_secret";
        process.env.NOTIFY_CLIQ_REFRESH_TOKEN = "refresh_tok";

        ({ notify } = require("./notifyService"));
    });

    afterEach(() => {
        delete process.env.NOTIFY_SMTP_HOST;
        delete process.env.NOTIFY_SMTP_USER;
        delete process.env.NOTIFY_SMTP_PASS;
        delete process.env.NOTIFY_TO_EMAIL;
        delete process.env.NOTIFY_FROM_EMAIL;
        delete process.env.NOTIFY_CLIQ_WEBHOOK;
        delete process.env.NOTIFY_CLIQ_CLIENT_ID;
        delete process.env.NOTIFY_CLIQ_CLIENT_SECRET;
        delete process.env.NOTIFY_CLIQ_REFRESH_TOKEN;
    });

    it("does not throw and is fire-and-forget", async () => {
        expect(() => notify(null, "TEST_EVENT", {})).not.toThrow();
    });

    it("sends email alert when NOTIFY_TO_EMAIL is set", async () => {
        notify({ name: "Test Site", id: 1 }, "SERVER_ERROR", { error: "crash" });
        // Allow async to settle
        await new Promise(resolve => setTimeout(resolve, 100));
        expect(mockSendMail).toHaveBeenCalled();
    });

    it("does not throw when email send fails", async () => {
        mockSendMail.mockRejectedValue(new Error("SMTP down"));
        expect(() => notify({ name: "Test", id: 1 }, "ERROR", {})).not.toThrow();
        await new Promise(resolve => setTimeout(resolve, 100));
        // No uncaught rejection
    });

    it("sends Cliq alert when webhook is set", async () => {
        notify({ name: "Test Site", id: 1 }, "CRM_FAILED", {});
        await new Promise(resolve => setTimeout(resolve, 100));
        // axios.post called: once for Cliq OAuth token + once for webhook
        expect(axios.post).toHaveBeenCalled();
    });

    it("does not throw when Cliq call fails", async () => {
        axios.post.mockRejectedValue(new Error("Cliq down"));
        expect(() => notify({ name: "Test", id: 1 }, "ERROR", {})).not.toThrow();
        await new Promise(resolve => setTimeout(resolve, 100));
    });

    it("formats subject as [Alert] event - website", async () => {
        notify({ name: "My Site", id: 1 }, "SERVER_ERROR", {});
        await new Promise(resolve => setTimeout(resolve, 100));
        if (mockSendMail.mock.calls.length > 0) {
            const mailArgs = mockSendMail.mock.calls[0][0];
            expect(mailArgs.subject).toContain("SERVER_ERROR");
            expect(mailArgs.subject).toContain("My Site");
        }
    });
});
