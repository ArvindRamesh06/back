const { z } = require("zod");

/**
 * Validates that a string is a proper CORS origin (scheme + host + optional port).
 * Rejects URLs with paths, query strings, or fragments.
 * Valid:   https://example.com, http://localhost:5001
 * Invalid: https://example.com/path, https://example.com?q=1
 */
const originString = z.string().refine(
    (val) => {
        try {
            const url = new URL(val);
            // A valid origin has no pathname (beyond "/"), no search, no hash
            return url.pathname === "/" && url.search === "" && url.hash === "";
        } catch {
            return false;
        }
    },
    { message: "Each origin must be a valid origin (scheme + host + optional port, no paths)" }
);

const crmSchema = z.object({
    provider: z.string().default("zoho"),
    datacenter: z.enum(["in", "com", "eu", "com.au"]).default("in"),
    client_id: z.string().min(1),
    client_secret: z.string().min(1),
    refresh_token: z.string().min(1)
});

const emailSchema = z.object({
    host: z.string().min(1),
    port: z.number().int().default(587),
    secure: z.boolean().default(false),
    user: z.string().min(1),
    pass: z.string().min(1),
    from_name: z.string().optional(),
    from_address: z.email().optional()
});

const schema = z.object({
    name: z.string()
        .min(1, "name is required")
        .max(100, "name must be 100 characters or fewer"),
    origins: z.array(z.union([z.literal("*"), originString]))
        .optional()
        .default(["http://localhost:5001"]),
    rate_limit: z.number().int().min(1).max(10000).optional().default(60),
    settings: z.object({
        crm: crmSchema.optional(),
        email: emailSchema.optional()
    })
});

const updateSchema = z.object({
    origins: z.array(z.union([z.literal("*"), originString])).optional(),
    rate_limit: z.number().int().min(1).max(10000).optional(),
    is_active: z.boolean().optional(),
    settings: z.object({
        crm: crmSchema.optional(),
        email: emailSchema.optional()
    }).optional()
}).refine(
    data => Object.keys(data).length > 0,
    { message: "At least one field must be provided" }
);

class WebsiteDTO {
    static validate(data) {
        const result = schema.safeParse(data);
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

module.exports = WebsiteDTO;
