const { z } = require("zod");

// Only leadId is required. All other fields are arbitrary custom data
// defined by the form's registered schema.
const schema = z.object({
    leadId: z.number({ required_error: "leadId is required", invalid_type_error: "leadId must be a number" }).int()
}).catchall(z.unknown());

class CustomDataDTO {
    constructor(leadId, customData) {
        this.leadId     = leadId;
        this.customData = customData;
    }

    static validate(data) {
        const result = schema.safeParse(data);

        if (!result.success) {
            const errors = result.error.issues.map(e => e.message);
            return { isValid: false, errors, error: "INVALID_INPUT", dto: null };
        }

        const { leadId, ...customData } = result.data;
        return { isValid: true, errors: [], dto: new CustomDataDTO(leadId, customData) };
    }
}

module.exports = CustomDataDTO;
