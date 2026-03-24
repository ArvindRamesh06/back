const { z } = require("zod");

const newsletterSchema = z.object({
    email: z.email({ message: "Invalid email address" }),
    source: z.string().optional()
});

class NewsletterDTO {
    constructor(data) {
        this.email = data.email;
        this.source = data.source;
    }

    static validate(data) {
        const result = newsletterSchema.safeParse(data);

        if (!result.success) {
            const errors = result.error.issues.map(e => e.message);
            return { isValid: false, errors, dto: null };
        }
        return {
            isValid: true,
            errors: [],
            dto: new NewsletterDTO(result.data)
        };
    }
}

module.exports = NewsletterDTO;
