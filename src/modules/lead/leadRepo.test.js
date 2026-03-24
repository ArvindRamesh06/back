jest.mock("../../config/database");

const pool = require("../../config/database");
const { createLead, getLeads, getLeadById, mergeCustomData, updateCrmStatus } = require("./leadRepo");

const TEST_IP = "1.2.3.4"; // NOSONAR — test value only, never used in network calls

describe("leadRepo", () => {
    const mockLead = {
        website_id: 1, first_name: "John", last_name: "Doe",
        country_code: "+91", phone: "9876543210", email: "john@example.com",
        source: "website", device_type: "Desktop", ip_address: TEST_IP,
        city: "Mumbai", region: "MH", country: "IN",
        timezone: "Asia/Kolkata", latitude: 19.076, longitude: 72.877,
        custom_data: {}
    };

    beforeEach(() => {
        pool.query = jest.fn().mockResolvedValue({ rows: [{ id: 1, ...mockLead }] });
    });

    afterEach(() => jest.resetAllMocks());

    describe("createLead", () => {
        it("executes INSERT with 16 params and returns row", async () => {
            const result = await createLead(mockLead);
            expect(pool.query).toHaveBeenCalledTimes(1);
            const [query, values] = pool.query.mock.calls[0];
            expect(query).toMatch(/INSERT INTO leads/);
            expect(values).toHaveLength(16);
            expect(result.rows[0].id).toBe(1);
        });

        it("serializes custom_data as JSON string", async () => {
            await createLead({ ...mockLead, custom_data: { score: 10 } });
            const [, values] = pool.query.mock.calls[0];
            expect(values[15]).toBe(JSON.stringify({ score: 10 }));
        });
    });

    describe("getLeads", () => {
        it("queries all leads with no params when websiteId is omitted", async () => {
            pool.query.mockResolvedValue({ rows: [{ id: 1, ...mockLead }] });
            await getLeads();
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/ORDER BY id DESC/);
            expect(query).not.toMatch(/website_id/);
            expect(params).toEqual([]);
        });

        it("adds tenant WHERE clause and passes websiteId param when provided", async () => {
            await getLeads(3);
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/website_id/);
            expect(params).toEqual([3]);
        });

        it("includes OR website_id IS NULL to cover legacy rows", async () => {
            await getLeads(3);
            const [query] = pool.query.mock.calls[0];
            expect(query).toMatch(/IS NULL/);
        });

        it("returns newest-first (ORDER BY id DESC)", async () => {
            await getLeads();
            const [query] = pool.query.mock.calls[0];
            expect(query).toMatch(/ORDER BY id DESC/);
        });

        it("returns all rows from the result", async () => {
            pool.query.mockResolvedValue({ rows: [{ id: 1 }, { id: 2 }] });
            const result = await getLeads();
            expect(result.rows).toHaveLength(2);
        });

        it("returns empty array when no leads exist", async () => {
            pool.query.mockResolvedValue({ rows: [] });
            const result = await getLeads();
            expect(result.rows).toHaveLength(0);
        });
    });

    describe("getLeadById", () => {
        it("queries without websiteId when not provided", async () => {
            await getLeadById(5);
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/WHERE id = \$1/);
            expect(params).toEqual([5]);
            expect(query).not.toMatch(/website_id/);
        });

        it("queries with tenant filter when websiteId is provided", async () => {
            await getLeadById(5, 2);
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/website_id/);
            expect(params).toEqual([5, 2]);
        });

        it("returns empty rows for cross-tenant access (wrong websiteId)", async () => {
            pool.query.mockResolvedValue({ rows: [] });
            const result = await getLeadById(1, 99);
            expect(result.rows).toHaveLength(0);
        });

        it("returns empty rows when lead does not exist", async () => {
            pool.query.mockResolvedValue({ rows: [] });
            const result = await getLeadById(999);
            expect(result.rows).toHaveLength(0);
        });
    });

    describe("mergeCustomData", () => {
        it("calls JSONB merge query", async () => {
            await mergeCustomData(1, { score: 90 });
            const [query, values] = pool.query.mock.calls[0];
            expect(query).toMatch(/custom_data \|\| /);
            expect(values[1]).toBe(JSON.stringify({ score: 90 }));
        });

        it("includes websiteId in query when provided", async () => {
            await mergeCustomData(1, { score: 90 }, 3);
            const [query, values] = pool.query.mock.calls[0];
            expect(query).toMatch(/website_id/);
            expect(values).toContain(3);
        });
    });

    describe("updateCrmStatus", () => {
        it("updates crm_status without websiteId", async () => {
            await updateCrmStatus(1, true);
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/crm_status = \$1/);
            expect(params).toEqual([true, 1]);
        });

        it("updates crm_status with websiteId", async () => {
            await updateCrmStatus(1, false, 3);
            const [, params] = pool.query.mock.calls[0];
            expect(params).toEqual([false, 1, 3]);
        });
    });
});
