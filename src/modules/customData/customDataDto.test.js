const CustomDataDTO = require("./customDataDto");

describe("CustomDataDTO.validate", () => {
    it("returns isValid:true for valid leadId with extra custom fields", () => {
        const { isValid, dto } = CustomDataDTO.validate({ leadId: 42, score: 100, tag: "vip" });
        expect(isValid).toBe(true);
        expect(dto.leadId).toBe(42);
        expect(dto.customData).toEqual({ score: 100, tag: "vip" });
    });

    it("returns isValid:false when leadId is missing", () => {
        const { isValid } = CustomDataDTO.validate({ score: 100 });
        expect(isValid).toBe(false);
    });

    it("returns isValid:false when leadId is not an integer", () => {
        const { isValid } = CustomDataDTO.validate({ leadId: 1.5 });
        expect(isValid).toBe(false);
    });

    it("returns isValid:false when leadId is a string", () => {
        const { isValid } = CustomDataDTO.validate({ leadId: "abc" });
        expect(isValid).toBe(false);
    });

    it("separates leadId from customData correctly", () => {
        const { dto } = CustomDataDTO.validate({ leadId: 1, foo: "bar" });
        expect(dto.leadId).toBe(1);
        expect(dto.customData).not.toHaveProperty("leadId");
        expect(dto.customData.foo).toBe("bar");
    });
});
