/**
 * test-forms-leads.js
 *
 * Tests the core_fields feature end-to-end:
 *   - Form registration (with and without extra fields)
 *   - core_fields auto-injected on every form
 *   - GET forms to verify stored schema
 *   - Duplicate form → 409
 *   - Update form → core_fields untouched
 *   - Lead capture (valid, invalid, edge cases)
 *   - Duplicate lead → 409
 *   - DELETE forms (cleanup)
 *
 * Usage:
 *   node scripts/test-forms-leads.js
 *
 * Requires the server running on http://localhost:5001
 */

require("dotenv").config();
const axios = require("axios");

const BASE         = "http://localhost:5001";
const ADMIN_SECRET = process.env.ADMIN_SECRET || "dev-admin-secret-e2e-test-123";

// ─── Helpers ──────────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;
const failures = [];

function pass(label) {
    console.log(`  ✓  ${label}`);
    passed++;
}

function fail(label, detail) {
    console.log(`  ✗  ${label}`);
    if (detail) console.log(`       → ${detail}`);
    failed++;
    failures.push({ label, detail });
}

function assert(label, condition, detail) {
    condition ? pass(label) : fail(label, String(detail ?? ""));
}

function section(title) {
    console.log(`\n${"─".repeat(60)}`);
    console.log(`  ${title}`);
    console.log("─".repeat(60));
}

async function api(method, path, data, headers = {}) {
    try {
        const res = await axios({
            method, url: BASE + path, data, headers,
            validateStatus: () => true
        });
        return { status: res.status, body: res.data };
    } catch (err) {
        return { status: 0, body: null, err: err.message };
    }
}

// ─── Setup: create a fresh website ────────────────────────────────────────────

async function setup() {
    section("SETUP — Create test website");

    const r = await api("POST", "/admin/websites",
        { name: `FormTest-${Date.now()}`, origins: ["*"], rate_limit: 200 },
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("Create test website → 201", r.status === 201,
        `${r.status}: ${JSON.stringify(r.body)}`);

    const websiteId = r.body?.data?.website?.id;
    const apiKey    = r.body?.data?.api_key;

    console.log(`\n     website_id : ${websiteId}`);
    console.log(`     api_key    : ${apiKey?.substring(0, 24)}...`);

    return { websiteId, apiKey };
}

// ─── 1. Form Registration ──────────────────────────────────────────────────────

async function testFormRegistration(websiteId) {
    section("1. FORM REGISTRATION");

    // 1a. Register form with NO extra fields
    const f1 = await api("POST", "/admin/forms",
        { website_id: websiteId, source: "contact-us", label: "Contact Us" },
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("Register contact-us (no extra fields) → 201", f1.status === 201,
        `${f1.status}: ${JSON.stringify(f1.body)}`);

    const schema1 = f1.body?.data?.schema;
    assert("contact-us has core_fields",
        Array.isArray(schema1?.core_fields) && schema1.core_fields.length === 5,
        JSON.stringify(schema1?.core_fields));
    assert("contact-us core_fields has firstName required",
        schema1?.core_fields?.find(f => f.key === "firstName")?.required === true);
    assert("contact-us core_fields has email required",
        schema1?.core_fields?.find(f => f.key === "email")?.required === true);
    assert("contact-us core_fields has phone required",
        schema1?.core_fields?.find(f => f.key === "phone")?.required === true);
    assert("contact-us core_fields has country_code not required",
        schema1?.core_fields?.find(f => f.key === "country_code")?.required === false);
    assert("contact-us fields is empty []",
        Array.isArray(schema1?.fields) && schema1.fields.length === 0);

    // 1b. Register form WITH extra fields
    const f2 = await api("POST", "/admin/forms", {
        website_id: websiteId,
        source: "demo-request",
        label: "Demo Request",
        fields: [
            { key: "training_interest", type: "text",    label: "Training Interest", required: true  },
            { key: "company_size",      type: "integer", label: "Company Size",      required: false },
            { key: "accepts_terms",     type: "boolean", label: "Accepts Terms",     required: true  }
        ]
    }, { "x-admin-secret": ADMIN_SECRET });
    assert("Register demo-request (3 extra fields) → 201", f2.status === 201,
        `${f2.status}: ${JSON.stringify(f2.body)}`);

    const schema2 = f2.body?.data?.schema;
    assert("demo-request has core_fields (5)",
        Array.isArray(schema2?.core_fields) && schema2.core_fields.length === 5);
    assert("demo-request has 3 custom fields",
        Array.isArray(schema2?.fields) && schema2.fields.length === 3);
    assert("demo-request training_interest is required",
        schema2?.fields?.find(f => f.key === "training_interest")?.required === true);
    assert("demo-request company_size is not required",
        schema2?.fields?.find(f => f.key === "company_size")?.required === false);

    // 1c. Duplicate source → 409
    const fDup = await api("POST", "/admin/forms",
        { website_id: websiteId, source: "contact-us" },
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("Duplicate source → 409 FORM_ALREADY_EXISTS",
        fDup.status === 409 && fDup.body?.code === "FORM_ALREADY_EXISTS",
        `${fDup.status} ${fDup.body?.code}`);

    // 1d. Invalid source name (space) → 400
    const fBad = await api("POST", "/admin/forms",
        { website_id: websiteId, source: "bad source name" },
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("Invalid source name (space) → 400",
        fBad.status === 400, `got ${fBad.status}`);
}

// ─── 2. GET forms ──────────────────────────────────────────────────────────────

async function testGetForms(websiteId) {
    section("2. GET FORMS");

    const r = await api("GET", `/admin/forms?website_id=${websiteId}`, null,
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("GET /admin/forms → 200", r.status === 200,
        `${r.status}: ${JSON.stringify(r.body)}`);

    const forms = r.body?.data?.forms;
    assert("Returns 2 forms", Object.keys(forms ?? {}).length === 2,
        JSON.stringify(Object.keys(forms ?? {})));
    assert("contact-us is present",    !!forms?.["contact-us"]);
    assert("demo-request is present",  !!forms?.["demo-request"]);
    assert("contact-us has core_fields in DB",
        Array.isArray(forms?.["contact-us"]?.core_fields) && forms["contact-us"].core_fields.length === 5);
    assert("demo-request has core_fields in DB",
        Array.isArray(forms?.["demo-request"]?.core_fields) && forms["demo-request"].core_fields.length === 5);
}

// ─── 3. Update form ────────────────────────────────────────────────────────────

async function testUpdateForm(websiteId) {
    section("3. UPDATE FORM");

    const r = await api("PUT", `/admin/forms/demo-request?website_id=${websiteId}`, {
        label: "Updated Demo Form",
        fields: [
            { key: "training_interest", type: "text",    label: "Training Interest", required: true  },
            { key: "company_size",      type: "integer", label: "Company Size",      required: true  },
            { key: "accepts_terms",     type: "boolean", label: "Accepts Terms",     required: true  },
            { key: "budget",            type: "text",    label: "Budget Range",      required: false }
        ]
    }, { "x-admin-secret": ADMIN_SECRET });
    assert("Update demo-request → 200", r.status === 200,
        `${r.status}: ${JSON.stringify(r.body)}`);

    const schema = r.body?.data?.schema;
    assert("Label updated correctly", schema?.label === "Updated Demo Form");
    assert("core_fields still present after update",
        Array.isArray(schema?.core_fields) && schema.core_fields.length === 5);
    assert("core_fields firstName still required after update",
        schema?.core_fields?.find(f => f.key === "firstName")?.required === true);
    assert("New budget field added (4 fields total)",
        Array.isArray(schema?.fields) && schema.fields.length === 4);
    assert("company_size is now required (updated)",
        schema?.fields?.find(f => f.key === "company_size")?.required === true);
}

// ─── 4. Lead Capture ──────────────────────────────────────────────────────────

async function testLeadCapture(apiKey, websiteId) {
    section("4. LEAD CAPTURE");

    const H = { "x-api-key": apiKey };

    // 4a. Valid lead — contact-us (no custom_data)
    const l1 = await api("POST", "/lead", {
        firstName: "Aanya", lastName: "Sharma",
        email: `aanya.${websiteId}@test.com`, phone: "9876543210",
        country_code: "+91", source: "contact-us"
    }, H);
    assert("Valid lead (contact-us, no custom_data) → 200",
        l1.status === 200, `${l1.status}: ${JSON.stringify(l1.body)}`);
    assert("Lead has id",         !!l1.body?.data?.id);
    assert("custom_data is {}",   JSON.stringify(l1.body?.data?.custom_data) === "{}");

    // 4b. Valid lead — demo-request (with custom_data, all required fields)
    const l2 = await api("POST", "/lead", {
        firstName: "Rohan", lastName: "Verma",
        email: `rohan.${websiteId}@test.com`, phone: "9123456780",
        source: "demo-request",
        custom_data: {
            training_interest: "React Native",
            company_size: 50,
            accepts_terms: true,
            budget: "10k-20k"
        }
    }, H);
    assert("Valid lead (demo-request, with custom_data) → 200",
        l2.status === 200, `${l2.status}: ${JSON.stringify(l2.body)}`);
    assert("custom_data.training_interest stored",
        l2.body?.data?.custom_data?.training_interest === "React Native");
    assert("custom_data.company_size stored",
        l2.body?.data?.custom_data?.company_size === 50);

    // 4c. Missing core field — no email
    const l3 = await api("POST", "/lead", {
        firstName: "Bad", lastName: "User",
        phone: "9000000001", source: "contact-us"
    }, H);
    assert("Missing email → 400 INVALID_INPUT",
        l3.status === 400 && l3.body?.code === "INVALID_INPUT",
        `${l3.status} ${l3.body?.code}: ${l3.body?.message}`);

    // 4d. Missing core field — no phone
    const l4 = await api("POST", "/lead", {
        firstName: "Bad", lastName: "User",
        email: "bad@test.com", source: "contact-us"
    }, H);
    assert("Missing phone → 400 INVALID_INPUT",
        l4.status === 400 && l4.body?.code === "INVALID_INPUT",
        `${l4.status} ${l4.body?.code}: ${l4.body?.message}`);

    // 4e. Missing core field — no firstName
    const l5 = await api("POST", "/lead", {
        lastName: "User",
        email: "nofirst@test.com", phone: "9000000002",
        source: "contact-us"
    }, H);
    assert("Missing firstName → 400 INVALID_INPUT",
        l5.status === 400 && l5.body?.code === "INVALID_INPUT",
        `${l5.status} ${l5.body?.code}: ${l5.body?.message}`);

    // 4f. Wrong type in custom_data (company_size = string, should be integer)
    const l6 = await api("POST", "/lead", {
        firstName: "Type", lastName: "Error",
        email: "typeerr@test.com", phone: "9000000003",
        source: "demo-request",
        custom_data: {
            training_interest: "React",
            company_size: "fifty",    // ← wrong type
            accepts_terms: true
        }
    }, H);
    assert("Wrong type in custom_data → 400 SCHEMA_VIOLATION",
        l6.status === 400 && l6.body?.code === "SCHEMA_VIOLATION",
        `${l6.status} ${l6.body?.code}: ${l6.body?.message}`);

    // 4g. Missing required custom field (training_interest)
    const l7 = await api("POST", "/lead", {
        firstName: "Missing", lastName: "Field",
        email: "missing@test.com", phone: "9000000004",
        source: "demo-request",
        custom_data: { company_size: 25, accepts_terms: true }
        // training_interest is required but missing
    }, H);
    assert("Missing required custom field → 400 SCHEMA_VIOLATION",
        l7.status === 400 && l7.body?.code === "SCHEMA_VIOLATION",
        `${l7.status} ${l7.body?.code}: ${l7.body?.message}`);

    // 4h. Unregistered source
    const l8 = await api("POST", "/lead", {
        firstName: "Ghost", lastName: "Form",
        email: "ghost@test.com", phone: "9000000005",
        source: "non-existent-form"
    }, H);
    assert("Unregistered source → 400 UNREGISTERED_SOURCE",
        l8.status === 400 && l8.body?.code === "UNREGISTERED_SOURCE",
        `${l8.status} ${l8.body?.code}`);

    // 4i. No API key
    const l9 = await api("POST", "/lead", {
        firstName: "No", lastName: "Key",
        email: "nokey@test.com", phone: "9000000006", source: "contact-us"
    });
    assert("No API key → 401", l9.status === 401, `got ${l9.status}`);

    // 4j. Duplicate lead (same email+source as l1)
    const l10 = await api("POST", "/lead", {
        firstName: "Aanya", lastName: "Sharma",
        email: `aanya.${websiteId}@test.com`, phone: "9876543210",
        source: "contact-us"
    }, H);
    assert("Duplicate lead (same email+phone+source) → 409 DUPLICATE_LEAD",
        l10.status === 409 && l10.body?.code === "DUPLICATE_LEAD",
        `${l10.status} ${l10.body?.code}`);

    return { lead1Id: l1.body?.data?.id, lead2Id: l2.body?.data?.id };
}

// ─── 5. Cleanup ────────────────────────────────────────────────────────────────

async function testCleanup(websiteId) {
    section("5. CLEANUP — DELETE forms");

    const d1 = await api("DELETE", `/admin/forms/contact-us?website_id=${websiteId}`,
        null, { "x-admin-secret": ADMIN_SECRET });
    assert("DELETE contact-us → 200", d1.status === 200, `got ${d1.status}`);

    const d2 = await api("DELETE", `/admin/forms/demo-request?website_id=${websiteId}`,
        null, { "x-admin-secret": ADMIN_SECRET });
    assert("DELETE demo-request → 200", d2.status === 200, `got ${d2.status}`);

    const verify = await api("GET", `/admin/forms?website_id=${websiteId}`,
        null, { "x-admin-secret": ADMIN_SECRET });
    assert("GET forms after cleanup → forms: {}",
        JSON.stringify(verify.body?.data?.forms) === "{}",
        JSON.stringify(verify.body?.data?.forms));
}

// ─── Runner ────────────────────────────────────────────────────────────────────

async function run() {
    const width = 60;
    console.log(`\n╔${"═".repeat(width)}╗`);
    console.log(`║${"  Forms + Leads — core_fields E2E Test".padEnd(width)}║`);
    console.log(`║${"  Target: " + BASE}${" ".repeat(width - 10 - BASE.length)}║`);
    console.log(`╚${"═".repeat(width)}╝`);

    try {
        const { websiteId, apiKey } = await setup();

        await testFormRegistration(websiteId);
        await testGetForms(websiteId);
        await testUpdateForm(websiteId);
        await testLeadCapture(apiKey, websiteId);
        await testCleanup(websiteId);

    } catch (err) {
        console.error("\n[FATAL]", err.message, err.stack);
        failed++;
    }

    console.log(`\n${"═".repeat(width + 2)}`);
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    if (failures.length > 0) {
        console.log("\n  Failed assertions:");
        failures.forEach(f => {
            console.log(`    ✗  ${f.label}`);
            if (f.detail) console.log(`         ${f.detail}`);
        });
    }
    console.log(`${"═".repeat(width + 2)}\n`);

    process.exit(failed > 0 ? 1 : 0);
}

run();
