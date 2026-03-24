jest.mock("nodemailer");
jest.mock("../config/logger");

describe("emailService", () => {
    let sendWelcomeEmail;
    let nodemailer, logger;
    let mockSendMail, mockTransporter;

    beforeEach(() => {
        jest.resetModules();

        // Re-require fresh mocked references after module reset
        nodemailer = require("nodemailer");
        logger = require("../config/logger");
        logger.info = jest.fn();
        logger.error = jest.fn();

        mockSendMail = jest.fn().mockResolvedValue({ messageId: "msg-123" });
        mockTransporter = { sendMail: mockSendMail, verify: jest.fn() };

        nodemailer.createTransport.mockReturnValue(mockTransporter);
        nodemailer.createTestAccount.mockResolvedValue({
            user: "test@ethereal.email", pass: "testpass"
        });
        nodemailer.getTestMessageUrl.mockReturnValue("http://ethereal.url/preview");

        process.env.NODE_ENV = "test";

        ({ sendWelcomeEmail } = require("./emailService"));
    });

    afterEach(() => {
        delete process.env.NODE_ENV;
    });

    it("sends an email and returns info", async () => {
        const info = await sendWelcomeEmail("user@example.com", "newsletter", "tok123");
        expect(mockSendMail).toHaveBeenCalledTimes(1);
        expect(info.messageId).toBe("msg-123");
    });

    it("uses newsletter subject for non-community source", async () => {
        await sendWelcomeEmail("user@example.com", "newsletter", "tok");
        const mailArgs = mockSendMail.mock.calls[0][0];
        expect(mailArgs.subject).toMatch(/Newsletter/i);
    });

    it("uses community subject when source includes 'community'", async () => {
        await sendWelcomeEmail("user@example.com", "tech-community", "tok");
        const mailArgs = mockSendMail.mock.calls[0][0];
        expect(mailArgs.subject).toMatch(/Community/i);
    });

    it("builds unsubscribe URL from token", async () => {
        await sendWelcomeEmail("user@example.com", "newsletter", "mytoken123");
        const mailArgs = mockSendMail.mock.calls[0][0];
        expect(mailArgs.html).toContain("mytoken123");
    });

    it("returns undefined when no mailer could be built", async () => {
        // Set up the failure on the fresh reference
        nodemailer.createTestAccount.mockRejectedValue(new Error("no account"));
        // Reset modules and re-require so emailService loads fresh with the failing mock
        jest.resetModules();
        const freshNodemailer = require("nodemailer");
        freshNodemailer.createTestAccount.mockRejectedValue(new Error("no account"));
        const mod = require("./emailService");
        const result = await mod.sendWelcomeEmail("u@e.com", "newsletter", null);
        expect(result).toBeUndefined();
    });

    it("does not throw on sendMail failure (catches internally)", async () => {
        mockSendMail.mockRejectedValue(new Error("SMTP error"));
        await expect(sendWelcomeEmail("u@e.com", "newsletter", "tok")).resolves.not.toThrow();
    });
});
