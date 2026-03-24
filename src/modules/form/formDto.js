const { z } = require("zod");

const fieldSchema = z.object({
    key: z.string().min(1).max(50),
    type: z.enum(["text", "integer", "float", "boolean", "jsonb"]),
    label: z.string().min(1).max(255),
    required: z.boolean().default(false)
});

const registerSchema = z.object({
    website_id: z.number().int().min(1, "website_id is required"),
    source: z.string()
        .min(1, "source is required")
        .max(50, "source must be 50 characters or fewer")
        .regex(
            /^[a-zA-Z0-9_-]+$/,
            "source must be alphanumeric with hyphens or underscores only (no spaces)"
        ),
    label: z.string().min(1).max(255).optional(),
    fields: z.array(fieldSchema).max(50, "A form can have at most 50 fields").optional().default([])
});

const updateSchema = z.object({
    website_id: z.number().int().min(1, "website_id is required"),
    label: z.string().min(1).max(255).optional(),
    fields: z.array(fieldSchema).max(50, "A form can have at most 50 fields").optional()
}).refine(
    data => data.label !== undefined || data.fields !== undefined,
    { message: "At least one of 'label' or 'fields' must be provided" }
);

class FormDTO {
    static validateRegister(data) {
        const result = registerSchema.safeParse(data);
        if (!result.success) {
            const errors = result.error.issues.map(e => e.message);
            return { isValid: false, errors, dto: null };
        }
        return { isValid: true, errors: [], dto: result.data };
    }

    static validateUpdate(data) {
        const result = updateSchema.safeParse(data);
        if (!result.success) {
            const errors = result.error.issues.map(e => e.message);
            return { isValid: false, errors, dto: null };
        }
        return { isValid: true, errors: [], dto: result.data };
    }
}

module.exports = FormDTO;
