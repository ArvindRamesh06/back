jest.mock("../../config/database");

const pool = require("../../config/database");
const { addSubscriber, removeSubscriber, getSubscriber } = require("./newsletterRepo");

describe("newsletterRepo", () => {
    beforeEach(() => {
        pool.query = jest.fn().mockResolvedValue({ rows: [{ id: 1, email: "a@b.com", status: "subscribed" }] });
    });
    afterEach(() => jest.resetAllMocks());

    describe("addSubscriber", () => {
        it("executes UPSERT with ON CONFLICT", async () => {
            await addSubscriber("a@b.com", "token123", "newsletter", 1);
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/ON CONFLICT/);
            expect(params).toEqual([1, "a@b.com", "token123", "newsletter"]);
        });

        it("uses null websiteId when not provided", async () => {
            await addSubscriber("a@b.com", "tok");
            const [, params] = pool.query.mock.calls[0];
            expect(params[0]).toBeNull();
        });

        it("returns the inserted row", async () => {
            const result = await addSubscriber("a@b.com", "tok", "newsletter", 1);
            expect(result.email).toBe("a@b.com");
        });
    });

    describe("removeSubscriber", () => {
        it("sets status to unsubscribed by token without websiteId", async () => {
            await removeSubscriber("tok123");
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/status = 'unsubscribed'/);
            expect(params).toEqual(["tok123"]);
        });

        it("scopes to websiteId when provided", async () => {
            await removeSubscriber("tok123", 2);
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/website_id/);
            expect(params).toEqual(["tok123", 2]);
        });
    });

    describe("getSubscriber", () => {
        it("fetches by email without websiteId", async () => {
            await getSubscriber("a@b.com");
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/WHERE email = \$1/);
            expect(params).toEqual(["a@b.com"]);
        });

        it("fetches with tenant scope when websiteId provided", async () => {
            await getSubscriber("a@b.com", 3);
            const [query, params] = pool.query.mock.calls[0];
            expect(query).toMatch(/website_id/);
            expect(params).toEqual(["a@b.com", 3]);
        });
    });
});
