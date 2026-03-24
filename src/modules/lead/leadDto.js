const { z } = require("zod");

class LeadDTO {
    constructor(data) {
        this.firstName    = data.firstName;
        this.lastName     = data.lastName;
        this.email        = data.email;
        this.phone        = data.phone;
        this.country_code = data.country_code;
        this.source       = data.source;
        this.device_type  = data.device_type;
        this.ip_address   = data.ip_address;
        this.custom_data  = data.custom_data;
    }

    static validate(data) {
        const schema = z.object({
            firstName:    z.string().min(2, "First Name must be at least 2 characters"),
            lastName:     z.string().min(1, "Last Name is required"),
            email:        z.email({ message: "Invalid email address" }),
            phone:        z.string()
                            .transform(val => val.replace(/\s+/g, ""))
                            .pipe(z.string().regex(/^\d{10}$/, "Phone must be exactly 10 digits")),
            country_code: z.string()
                            .regex(/^\+\d{1,3}$/, "country_code must be a dial code like +91")
                            .optional()
                            .default("+91"),
            source:       z.string().min(1, "source is required"),
            device_type:  z.string().optional().default("Unknown"),
            ip_address:   z.string().optional(),
            custom_data:  z.record(z.string(), z.unknown()).optional().default({})
        });

        const result = schema.safeParse(data);

        if (!result.success) {
            const errors = result.error.issues.map(e => e.message);
            return { isValid: false, errors, dto: null };
        }

        return {
            isValid: true,
            errors:  [],
            dto:     new LeadDTO(result.data)
        };
    }
}

module.exports = LeadDTO;
