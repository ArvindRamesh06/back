const FormDTO = require("./formDto");

describe("FormDTO.validateRegister", () => {
    const valid = {
        website_id: 1,
        source: "contact-form",
        label: "Contact Form",
        fields: [
            { key: "interest", type: "text", label: "Interest", required: true }
        ]
    };

    it("returns isValid:true for valid registration data", () => {
        const { isValid } = FormDTO.validateRegister(valid);
        expect(isValid).toBe(true);
    });

    it("rejects missing website_id", () => {
        const { isValid } = FormDTO.validateRegister({ ...valid, website_id: undefined });
        expect(isValid).toBe(false);
    });

    it("rejects source with spaces", () => {
        const { isValid } = FormDTO.validateRegister({ ...valid, source: "my form" });
        expect(isValid).toBe(false);
    });

    it("rejects source with special chars", () => {
        const { isValid } = FormDTO.validateRegister({ ...valid, source: "form@test" });
        expect(isValid).toBe(false);
    });

    it("accepts source with hyphens and underscores", () => {
        const { isValid } = FormDTO.validateRegister({ ...valid, source: "my-form_v2" });
        expect(isValid).toBe(true);
    });

    it("rejects field with unknown type", () => {
        const { isValid } = FormDTO.validateRegister({
            ...valid,
            fields: [{ key: "x", type: "unknown", label: "X", required: false }]
        });
        expect(isValid).toBe(false);
    });

    it("defaults fields to empty array when omitted", () => {
        const { isValid, dto } = FormDTO.validateRegister({ website_id: 1, source: "test" });
        expect(isValid).toBe(true);
        expect(dto.fields).toEqual([]);
    });
});

describe("FormDTO.validateUpdate", () => {
    it("rejects when neither label nor fields is provided", () => {
        const { isValid } = FormDTO.validateUpdate({ website_id: 1 });
        expect(isValid).toBe(false);
    });

    it("returns isValid:true when only label is provided", () => {
        const { isValid } = FormDTO.validateUpdate({ website_id: 1, label: "New Label" });
        expect(isValid).toBe(true);
    });

    it("returns isValid:true when only fields is provided", () => {
        const { isValid } = FormDTO.validateUpdate({
            website_id: 1,
            fields: [{ key: "score", type: "integer", label: "Score", required: false }]
        });
        expect(isValid).toBe(true);
    });

    it("rejects missing website_id", () => {
        const { isValid } = FormDTO.validateUpdate({ label: "New" });
        expect(isValid).toBe(false);
    });
});
