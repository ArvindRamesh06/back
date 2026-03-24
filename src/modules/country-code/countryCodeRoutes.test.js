const request = require("supertest");
const express = require("express");
const countryCodeRoutes = require("./countryCodeRoutes");

const app = express();
app.use("/", countryCodeRoutes);

describe("GET /country-codes", () => {
    it("returns 200 with an array of countries", async () => {
        const res = await request(app).get("/country-codes");
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);
        expect(res.body.length).toBeGreaterThan(0);
    });

    it("each entry has country, name, code and flag", () => {
        return request(app).get("/country-codes").then(res => {
            const first = res.body[0];
            expect(first).toHaveProperty("country");
            expect(first).toHaveProperty("name");
            expect(first).toHaveProperty("code");
            expect(first).toHaveProperty("flag");
        });
    });

    it("sets Cache-Control public, max-age=86400", async () => {
        const res = await request(app).get("/country-codes");
        expect(res.headers["cache-control"]).toContain("max-age=86400");
    });

    it("sets ETag header on full list (no search)", async () => {
        const res = await request(app).get("/country-codes");
        expect(res.headers["etag"]).toBeDefined();
    });

    it("returns 304 when If-None-Match matches ETag", async () => {
        const res1 = await request(app).get("/country-codes");
        const etag = res1.headers["etag"];
        const res2 = await request(app)
            .get("/country-codes")
            .set("If-None-Match", etag);
        expect(res2.status).toBe(304);
    });

    it("filters by search term in country name", async () => {
        const res = await request(app).get("/country-codes?search=india");
        expect(res.status).toBe(200);
        expect(res.body.length).toBeGreaterThan(0);
        const names = res.body.map(c => c.name.toLowerCase());
        expect(names.some(n => n.includes("india"))).toBe(true);
    });

    it("returns empty array for unknown search term", async () => {
        const res = await request(app).get("/country-codes?search=xyzunknown999");
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });

    it("does not return 304 for search requests (ETag is not used for filtering)", async () => {
        // Get the full list ETag
        const fullRes = await request(app).get("/country-codes");
        const fullEtag = fullRes.headers["etag"];

        // Sending that ETag with a search request should NOT get a 304
        // because search results are not cached with the full-list ETag
        const searchRes = await request(app)
            .get("/country-codes?search=us")
            .set("If-None-Match", fullEtag);
        expect(searchRes.status).toBe(200);
    });
});
