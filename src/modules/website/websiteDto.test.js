const WebsiteDTO = require("./websiteDto");

describe("WebsiteDTO.validate", () => {
    it("returns isValid:true for valid minimal input", () => {
        const { isValid } = WebsiteDTO.validate({ name: "My Website", settings: {} });
        expect(isValid).toBe(true);
    });

    it("applies default origins [http://localhost:5001]", () => {
        const { dto } = WebsiteDTO.validate({ name: "My Website", settings: {} });
        expect(dto.origins).toEqual(["http://localhost:5001"]);
    });

    it("applies default rate_limit 60", () => {
        const { dto } = WebsiteDTO.validate({ name: "My Website", settings: {} });
        expect(dto.rate_limit).toBe(60);
    });

    it("rejects missing settings", () => {
        const { isValid } = WebsiteDTO.validate({ name: "My Website" });
        expect(isValid).toBe(false);
    });

    it("rejects name longer than 100 chars", () => {
        const { isValid } = WebsiteDTO.validate({ name: "a".repeat(101), settings: {} });
        expect(isValid).toBe(false);
    });

    it("rejects empty name", () => {
        const { isValid } = WebsiteDTO.validate({ name: "", settings: {} });
        expect(isValid).toBe(false);
    });

    it("allows wildcard origin *", () => {
        const { isValid, dto } = WebsiteDTO.validate({ name: "test", origins: ["*"], settings: {} });
        expect(isValid).toBe(true);
        expect(dto.origins).toContain("*");
    });

    it("rejects origin with path", () => {
        const { isValid } = WebsiteDTO.validate({ name: "test", origins: ["https://example.com/path"], settings: {} });
        expect(isValid).toBe(false);
    });

    it("rejects origin with query string", () => {
        const { isValid } = WebsiteDTO.validate({ name: "test", origins: ["https://example.com?q=1"], settings: {} });
        expect(isValid).toBe(false);
    });

    it("accepts valid origin https://example.com", () => {
        const { isValid } = WebsiteDTO.validate({ name: "test", origins: ["https://example.com"], settings: {} });
        expect(isValid).toBe(true);
    });

    it("rejects rate_limit below 1", () => {
        const { isValid } = WebsiteDTO.validate({ name: "test", rate_limit: 0, settings: {} });
        expect(isValid).toBe(false);
    });

    it("rejects rate_limit above 10000", () => {
        const { isValid } = WebsiteDTO.validate({ name: "test", rate_limit: 10001, settings: {} });
        expect(isValid).toBe(false);
    });

    it("rejects invalid settings.crm.datacenter value", () => {
        const { isValid } = WebsiteDTO.validate({
            name: "test",
            settings: {
                crm: { provider: "zoho", datacenter: "us", client_id: "x", client_secret: "y", refresh_token: "z" }
            }
        });
        expect(isValid).toBe(false);
    });

    it("accepts valid settings.crm config", () => {
        const { isValid, dto } = WebsiteDTO.validate({
            name: "test",
            settings: {
                crm: { provider: "zoho", datacenter: "in", client_id: "id", client_secret: "secret", refresh_token: "tok" }
            }
        });
        expect(isValid).toBe(true);
        expect(dto.settings.crm.client_id).toBe("id");
    });

    it("rejects invalid settings.email.from_address", () => {
        const { isValid } = WebsiteDTO.validate({
            name: "test",
            settings: {
                email: { host: "smtp.test.com", user: "u", pass: "p", from_address: "not-an-email" }
            }
        });
        expect(isValid).toBe(false);
    });

    it("accepts settings with only email configured", () => {
        const { isValid, dto } = WebsiteDTO.validate({
            name: "test",
            settings: {
                email: { host: "smtp.test.com", user: "u", pass: "p" }
            }
        });
        expect(isValid).toBe(true);
        expect(dto.settings.email.host).toBe("smtp.test.com");
        expect(dto.settings.crm).toBeUndefined();
    });
});
