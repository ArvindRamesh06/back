const NewsletterDTO = require("./newsletterDto");

describe("NewsletterDTO.validate", () => {
    it("returns isValid:true for valid email", () => {
        const { isValid, dto } = NewsletterDTO.validate({ email: "user@example.com" });
        expect(isValid).toBe(true);
        expect(dto.email).toBe("user@example.com");
    });

    it("returns isValid:false for invalid email", () => {
        const { isValid, errors } = NewsletterDTO.validate({ email: "not-an-email" });
        expect(isValid).toBe(false);
        expect(errors.length).toBeGreaterThan(0);
    });

    it("returns isValid:false for missing email", () => {
        const { isValid } = NewsletterDTO.validate({});
        expect(isValid).toBe(false);
    });

    it("source is optional — passes without it", () => {
        const { isValid } = NewsletterDTO.validate({ email: "a@b.com" });
        expect(isValid).toBe(true);
    });

    it("source is stored in dto when provided", () => {
        const { dto } = NewsletterDTO.validate({ email: "a@b.com", source: "newsletter" });
        expect(dto.source).toBe("newsletter");
    });
});
