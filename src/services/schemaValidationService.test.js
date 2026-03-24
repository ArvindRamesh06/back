const { validateCustomData } = require("./schemaValidationService");

describe("validateCustomData", () => {
    const schema = [
        { key: "name",    type: "text",    required: true },
        { key: "age",     type: "integer", required: false },
        { key: "score",   type: "float",   required: false },
        { key: "active",  type: "boolean", required: false },
        { key: "meta",    type: "jsonb",   required: false }
    ];

    it("returns valid:true when all required fields are present and correct types", () => {
        const result = validateCustomData({ name: "Alice", age: 30 }, schema);
        expect(result.valid).toBe(true);
    });

    it("rejects unknown fields not in schema", () => {
        const result = validateCustomData({ name: "Alice", unknown_field: "x" }, schema);
        expect(result.valid).toBe(false);
        expect(result.error).toMatch(/Unknown field/);
    });

    it("rejects when required field is missing", () => {
        const result = validateCustomData({ age: 25 }, schema);
        expect(result.valid).toBe(false);
        expect(result.error).toMatch(/Required field 'name'/);
    });

    it("rejects when required field is null", () => {
        const result = validateCustomData({ name: null }, schema);
        expect(result.valid).toBe(false);
        expect(result.error).toMatch(/Required field 'name'/);
    });

    it("rejects wrong type for text field", () => {
        const result = validateCustomData({ name: 42 }, schema);
        expect(result.valid).toBe(false);
        expect(result.error).toMatch(/must be a string/);
    });

    it("rejects wrong type for integer field", () => {
        const result = validateCustomData({ name: "Alice", age: 1.5 }, schema);
        expect(result.valid).toBe(false);
        expect(result.error).toMatch(/must be an integer/);
    });

    it("rejects wrong type for float field", () => {
        const result = validateCustomData({ name: "Alice", score: "high" }, schema);
        expect(result.valid).toBe(false);
        expect(result.error).toMatch(/must be a number/);
    });

    it("rejects wrong type for boolean field", () => {
        const result = validateCustomData({ name: "Alice", active: "yes" }, schema);
        expect(result.valid).toBe(false);
        expect(result.error).toMatch(/must be boolean/);
    });

    it("passes null for optional jsonb field (null treated as absent)", () => {
        // The service code skips type-checking when value is null (treats null as no-value)
        const result = validateCustomData({ name: "Alice", meta: null }, schema);
        expect(result.valid).toBe(true);
    });

    it("rejects null for a required jsonb field", () => {
        const schemaWithRequired = [
            { key: "name", type: "text", required: true },
            { key: "data", type: "jsonb", required: true }
        ];
        const result = validateCustomData({ name: "Alice", data: null }, schemaWithRequired);
        expect(result.valid).toBe(false);
        expect(result.error).toMatch(/Required field 'data'/);
    });

    it("returns valid:true when optional field is absent", () => {
        const result = validateCustomData({ name: "Alice" }, schema);
        expect(result.valid).toBe(true);
    });

    it("returns valid:true for empty data and empty schema", () => {
        const result = validateCustomData({}, []);
        expect(result.valid).toBe(true);
    });

    it("returns valid:true for valid float (integer is also a float)", () => {
        const result = validateCustomData({ name: "Alice", score: 9.5 }, schema);
        expect(result.valid).toBe(true);
    });

    it("returns valid:true for valid jsonb object", () => {
        const result = validateCustomData({ name: "Alice", meta: { key: "val" } }, schema);
        expect(result.valid).toBe(true);
    });
});
