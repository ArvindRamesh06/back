const LeadDTO = require("./leadDto");

const validData = {
    firstName:  "John",
    lastName:   "Doe",
    email:      "john@example.com",
    phone:      "9876543210",
    country_code: "+91",
    source:     "website",
    device_type: "Desktop"
};

describe("LeadDTO.validate", () => {
    it("returns isValid:true for valid data", () => {
        const { isValid, dto } = LeadDTO.validate(validData);
        expect(isValid).toBe(true);
        expect(dto.firstName).toBe("John");
        expect(dto.email).toBe("john@example.com");
    });

    it("applies default country_code +91 when absent", () => {
        const data = { ...validData };
        delete data.country_code;
        const { isValid, dto } = LeadDTO.validate(data);
        expect(isValid).toBe(true);
        expect(dto.country_code).toBe("+91");
    });

    it("applies default device_type Unknown when absent", () => {
        const data = { ...validData };
        delete data.device_type;
        const { isValid, dto } = LeadDTO.validate(data);
        expect(isValid).toBe(true);
        expect(dto.device_type).toBe("Unknown");
    });

    it("applies default custom_data {} when absent", () => {
        const { isValid, dto } = LeadDTO.validate(validData);
        expect(isValid).toBe(true);
        expect(dto.custom_data).toEqual({});
    });

    it("strips whitespace from phone and accepts 10-digit result", () => {
        const { isValid, dto } = LeadDTO.validate({ ...validData, phone: "98765 43210" });
        expect(isValid).toBe(true);
        expect(dto.phone).toBe("9876543210");
    });

    it("rejects phone that is not 10 digits after stripping", () => {
        const { isValid } = LeadDTO.validate({ ...validData, phone: "12345" });
        expect(isValid).toBe(false);
    });

    it("rejects invalid email", () => {
        const { isValid, errors } = LeadDTO.validate({ ...validData, email: "not-an-email" });
        expect(isValid).toBe(false);
        expect(errors.length).toBeGreaterThan(0);
    });

    it("rejects missing firstName", () => {
        const { isValid } = LeadDTO.validate({ ...validData, firstName: undefined });
        expect(isValid).toBe(false);
    });

    it("rejects firstName shorter than 2 chars", () => {
        const { isValid } = LeadDTO.validate({ ...validData, firstName: "J" });
        expect(isValid).toBe(false);
    });

    it("rejects missing source", () => {
        const { isValid } = LeadDTO.validate({ ...validData, source: undefined });
        expect(isValid).toBe(false);
    });
});
