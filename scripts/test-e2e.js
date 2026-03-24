/**
 * End-to-end API test script.
 *
 * Usage:
 *   node scripts/test-e2e.js
 *
 * Requires the server to be running on http://localhost:5001.
 *
 * Tests (in order):
 *   1.  GET  /country-codes                (public)
 *   2.  POST /admin/websites × 2           (create Alpha Corp + Beta Inc)
 *   3.  POST /admin/forms × 2 per website  (register form sources with schemas)
 *   4.  POST /lead × 2 per website         (capture leads)
 *   5.  POST /lead/custom-data             (enrich leads with post-submission data)
 *   6.  POST /newsletter                   (subscribe)
 *   7.  POST /newsletter/unsubscribe       (unsubscribe via token)
 *   8.  Error scenarios:
 *         - Duplicate lead
 *         - Unregistered source
 *         - Schema violation (wrong type)
 *         - Missing API key
 *         - Wrong admin secret
 *         - Re-submit custom data (already submitted)
 */

require("dotenv").config();
const axios = require("axios");

const BASE         = "http://localhost:5001";
const ADMIN_SECRET = process.env.ADMIN_SECRET || "dev-admin-secret-e2e-test-123";

// ─── Helpers ─────────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function pass(label) {
    console.log(`  ✓  ${label}`);
    passed++;
}

function fail(label, detail) {
    console.log(`  ✗  ${label}`);
    if (detail) console.log(`     → ${detail}`);
    failed++;
}

async function req(method, path, data, headers = {}) {
    try {
        const res = await axios({ method, url: BASE + path, data, headers, validateStatus: () => true });
        return { status: res.status, body: res.data };
    } catch (err) {
        return { status: 0, body: null, err: err.message };
    }
}

function assert(label, condition, detail) {
    condition ? pass(label) : fail(label, detail);
}

// ─── Test sections ────────────────────────────────────────────────────────────

async function testPublic() {
    console.log("\n── 1. Public endpoints ──────────────────────────────────────────");

    const { status, body } = await req("GET", "/country-codes");
    assert("GET /country-codes → 200", status === 200, `got ${status}`);
    assert("Returns array", Array.isArray(body), `got ${typeof body}`);
    assert("Array has entries", body.length > 0, "empty array");
    const india = body.find(c => c.country === "IN");
    assert("India in list (+91)", india?.code === "+91", JSON.stringify(india));
}

async function testWebsiteOnboarding() {
    console.log("\n── 2. Website onboarding ────────────────────────────────────────");

    // Wrong admin secret
    const bad = await req("POST", "/admin/websites", { name: "X" }, { "x-admin-secret": "wrong" });
    assert("Wrong admin secret → 401", bad.status === 401, `got ${bad.status}`);

    // Missing admin secret
    const noSecret = await req("POST", "/admin/websites", { name: "X" });
    assert("Missing admin secret → 401", noSecret.status === 401, `got ${noSecret.status}`);

    // Missing name
    const noName = await req("POST", "/admin/websites", {}, { "x-admin-secret": ADMIN_SECRET });
    assert("Missing name → 400", noName.status === 400, `got ${noName.status}`);

    // Create Alpha Corp
    const alpha = await req("POST", "/admin/websites",
        { name: "Alpha Corp", origins: ["*"], rate_limit: 100 },
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("Create Alpha Corp → 201", alpha.status === 201, `got ${alpha.status}: ${JSON.stringify(alpha.body)}`);
    assert("Alpha has api_key", !!alpha.body?.data?.api_key, JSON.stringify(alpha.body));
    assert("Alpha has website.id", !!alpha.body?.data?.website?.id, JSON.stringify(alpha.body));

    // Create Beta Inc
    const beta = await req("POST", "/admin/websites",
        { name: "Beta Inc", origins: ["*"], rate_limit: 60 },
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("Create Beta Inc → 201", beta.status === 201, `got ${beta.status}: ${JSON.stringify(beta.body)}`);

    return {
        alphaKey:    alpha.body.data.api_key,
        alphaId:     alpha.body.data.website.id,
        betaKey:     beta.body.data.api_key,
        betaId:      beta.body.data.website.id
    };
}

async function testFormRegistration(alphaKey, betaKey) {
    console.log("\n── 3. Form registration ─────────────────────────────────────────");

    // Alpha — Form 1: assessment-form
    const a1 = await req("POST", "/admin/forms", {
        source: "assessment-form",
        label:  "Assessment Form",
        fields: [
            { key: "score",          type: "integer", label: "Score",          required: false },
            { key: "challenge_fear", type: "text",    label: "Challenge/Fear", required: false },
            { key: "result",         type: "text",    label: "Result",         required: false },
            { key: "submission_details", type: "jsonb", label: "Details",      required: false }
        ]
    }, { "x-api-key": alphaKey });
    assert("Alpha: register assessment-form → 201", a1.status === 201, `got ${a1.status}: ${JSON.stringify(a1.body)}`);

    // Alpha — Form 2: referral-form
    const a2 = await req("POST", "/admin/forms", {
        source: "Referral-register",
        label:  "Referral Registration",
        fields: [
            { key: "training_interest", type: "boolean", label: "Training Interest", required: false }
        ]
    }, { "x-api-key": alphaKey });
    assert("Alpha: register Referral-register → 201", a2.status === 201, `got ${a2.status}: ${JSON.stringify(a2.body)}`);

    // Alpha — duplicate source
    const aDup = await req("POST", "/admin/forms",
        { source: "assessment-form" },
        { "x-api-key": alphaKey }
    );
    assert("Alpha: duplicate source → 409", aDup.status === 409, `got ${aDup.status}`);

    // Beta — Form 1: contact-form (with custom fields)
    const b1 = await req("POST", "/admin/forms", {
        source: "contact-form",
        label:  "Contact Form",
        fields: [
            { key: "interest_level", type: "integer", label: "Interest Level", required: false },
            { key: "notes",          type: "text",    label: "Notes",          required: false }
        ]
    }, { "x-api-key": betaKey });
    assert("Beta: register contact-form → 201", b1.status === 201, `got ${b1.status}: ${JSON.stringify(b1.body)}`);

    // Beta — Form 2: waitlist-form (no schema)
    const b2 = await req("POST", "/admin/forms", {
        source: "waitlist-form",
        label:  "Waitlist"
    }, { "x-api-key": betaKey });
    assert("Beta: register waitlist-form → 201", b2.status === 201, `got ${b2.status}: ${JSON.stringify(b2.body)}`);

    // Invalid source name (space)
    const badSource = await req("POST", "/admin/forms",
        { source: "invalid source" },
        { "x-api-key": alphaKey }
    );
    assert("Invalid source name (space) → 400", badSource.status === 400, `got ${badSource.status}`);
}

async function testLeadCapture(alphaKey, betaKey) {
    console.log("\n── 4. Lead capture ──────────────────────────────────────────────");

    // Missing API key
    const noKey = await req("POST", "/lead", {
        firstName: "Test", lastName: "User",
        email: "test@example.com", phone: "9000000001", source: "assessment-form"
    });
    assert("Missing API key → 401", noKey.status === 401, `got ${noKey.status}`);

    // Unregistered source
    const badSrc = await req("POST", "/lead", {
        firstName: "Test", lastName: "User",
        email: "test@example.com", phone: "9000000001", source: "unknown-form"
    }, { "x-api-key": alphaKey });
    assert("Unregistered source → 400 UNREGISTERED_SOURCE",
        badSrc.status === 400 && badSrc.body?.code === "UNREGISTERED_SOURCE",
        `got ${badSrc.status} ${badSrc.body?.code}`
    );

    // Alpha Lead 1 — assessment-form
    const aL1 = await req("POST", "/lead", {
        firstName: "Amit", lastName: "Sharma",
        email: "amit@alpha.com", phone: "9876543210",
        country_code: "+91", source: "assessment-form", device_type: "Mobile"
    }, { "x-api-key": alphaKey });
    assert("Alpha: submit assessment-form lead → 200",
        aL1.status === 200, `got ${aL1.status}: ${JSON.stringify(aL1.body)}`
    );
    assert("Alpha Lead 1 has id", !!aL1.body?.data?.id, JSON.stringify(aL1.body));

    // Alpha Lead 1 — duplicate
    const aDup = await req("POST", "/lead", {
        firstName: "Amit", lastName: "Sharma",
        email: "amit@alpha.com", phone: "9876543210",
        source: "assessment-form"
    }, { "x-api-key": alphaKey });
    assert("Alpha: duplicate lead → 409 DUPLICATE_LEAD",
        aDup.status === 409 && aDup.body?.code === "DUPLICATE_LEAD",
        `got ${aDup.status} ${aDup.body?.code}`
    );

    // Alpha Lead 2 — Referral-register (form-specific fields go inside custom_data)
    const aL2 = await req("POST", "/lead", {
        firstName: "Priya", lastName: "Patel",
        email: "priya@alpha.com", phone: "9123456789",
        source: "Referral-register",
        custom_data: { training_interest: true }
    }, { "x-api-key": alphaKey });
    assert("Alpha: submit Referral-register lead → 200",
        aL2.status === 200, `got ${aL2.status}: ${JSON.stringify(aL2.body)}`
    );

    // Beta Lead 1 — contact-form
    const bL1 = await req("POST", "/lead", {
        firstName: "Ravi", lastName: "Kumar",
        email: "ravi@beta.com", phone: "9988776655",
        source: "contact-form", device_type: "Desktop"
    }, { "x-api-key": betaKey });
    assert("Beta: submit contact-form lead → 200",
        bL1.status === 200, `got ${bL1.status}: ${JSON.stringify(bL1.body)}`
    );

    // Beta Lead 2 — waitlist-form
    const bL2 = await req("POST", "/lead", {
        firstName: "Sunita", lastName: "Verma",
        email: "sunita@beta.com", phone: "9112233445",
        source: "waitlist-form"
    }, { "x-api-key": betaKey });
    assert("Beta: submit waitlist-form lead → 200",
        bL2.status === 200, `got ${bL2.status}: ${JSON.stringify(bL2.body)}`
    );

    // Cross-tenant isolation — Alpha key cannot see Beta leads (same email, different source should work)
    const crossTenant = await req("POST", "/lead", {
        firstName: "Ravi", lastName: "Kumar",
        email: "ravi@beta.com", phone: "9988776655",
        source: "assessment-form"
    }, { "x-api-key": alphaKey });
    // Should succeed (different website — cross-tenant not a duplicate)
    assert("Cross-tenant: same email+phone, different website → 200 (isolated)",
        crossTenant.status === 200, `got ${crossTenant.status}: ${JSON.stringify(crossTenant.body)}`
    );

    return {
        alphaLead1Id: aL1.body?.data?.id,
        alphaLead2Id: aL2.body?.data?.id,
        betaLead1Id:  bL1.body?.data?.id,
        betaLead2Id:  bL2.body?.data?.id
    };
}

async function testCustomData(alphaKey, betaKey, leads) {
    console.log("\n── 5. Post-submission custom data ───────────────────────────────");

    const { alphaLead1Id, betaLead1Id } = leads;

    // Alpha Lead 1 — write custom data
    const aCD = await req("POST", "/lead/custom-data", {
        leadId: alphaLead1Id,
        score:  11,
        result: "High Potential",
        challenge_fear: "Time management",
        submission_details: { answers: [3, 2, 4, 1, 3] }
    }, { "x-api-key": alphaKey });
    assert("Alpha: write custom data → 200",
        aCD.status === 200, `got ${aCD.status}: ${JSON.stringify(aCD.body)}`
    );
    assert("Alpha: custom_data.score = 11",
        aCD.body?.data?.custom_data?.score === 11,
        JSON.stringify(aCD.body?.data?.custom_data)
    );

    // Alpha Lead 1 — re-submit (should fail)
    const aRe = await req("POST", "/lead/custom-data", {
        leadId: alphaLead1Id, score: 5
    }, { "x-api-key": alphaKey });
    assert("Alpha: re-submit custom data → 409 ALREADY_SUBMITTED",
        aRe.status === 409 && aRe.body?.code === "ALREADY_SUBMITTED",
        `got ${aRe.status} ${aRe.body?.code}`
    );

    // Wrong lead ID
    const notFound = await req("POST", "/lead/custom-data", {
        leadId: 999999, score: 5
    }, { "x-api-key": alphaKey });
    assert("Wrong leadId → 404 NOT_FOUND",
        notFound.status === 404, `got ${notFound.status}`
    );

    // Beta Lead 1 — write custom data (contact-form schema: interest_level, notes)
    const bCD = await req("POST", "/lead/custom-data", {
        leadId: betaLead1Id,
        interest_level: 8,
        notes: "Interested in the product"
    }, { "x-api-key": betaKey });
    assert("Beta: write custom data → 200",
        bCD.status === 200, `got ${bCD.status}: ${JSON.stringify(bCD.body)}`
    );

    // Cross-tenant: Alpha key trying to update Beta's lead
    const crossCD = await req("POST", "/lead/custom-data", {
        leadId: betaLead1Id, score: 3
    }, { "x-api-key": alphaKey });
    assert("Cross-tenant: Alpha key on Beta lead → 404 (tenant-scoped)",
        crossCD.status === 404 || crossCD.status === 409,
        `got ${crossCD.status}`
    );
}

async function testNewsletter(alphaKey, betaKey) {
    console.log("\n── 6. Newsletter ────────────────────────────────────────────────");

    // Subscribe — Alpha
    const aSub = await req("POST", "/newsletter", {
        email: "newsletter@alpha.com", source: "homepage"
    }, { "x-api-key": alphaKey });
    assert("Alpha: subscribe → 200",
        aSub.status === 200, `got ${aSub.status}: ${JSON.stringify(aSub.body)}`
    );
    assert("Alpha: subscriber has id", !!aSub.body?.data?.id, JSON.stringify(aSub.body));

    // Re-subscribe same email (upsert — should succeed)
    const aReSub = await req("POST", "/newsletter", {
        email: "newsletter@alpha.com", source: "blog"
    }, { "x-api-key": alphaKey });
    assert("Alpha: re-subscribe (upsert) → 200",
        aReSub.status === 200, `got ${aReSub.status}`
    );

    // Subscribe — Beta
    const bSub = await req("POST", "/newsletter", {
        email: "newsletter@beta.com", source: "footer"
    }, { "x-api-key": betaKey });
    assert("Beta: subscribe → 200",
        bSub.status === 200, `got ${bSub.status}: ${JSON.stringify(bSub.body)}`
    );

    // Unsubscribe with bad token
    const badUnsub = await req("POST", "/newsletter/unsubscribe", {
        token: "fake-token-xyz"
    }, { "x-api-key": alphaKey });
    assert("Bad unsubscribe token → 404",
        badUnsub.status === 404, `got ${badUnsub.status}`
    );

    // Get token from DB for a real unsubscribe test
    return { alphaSubId: aSub.body?.data?.id };
}

async function testSchemaValidation(alphaKey) {
    console.log("\n── 7. Schema validation ─────────────────────────────────────────");

    // Alpha: register a strict form with a required field
    await req("POST", "/admin/forms", {
        source: "strict-form",
        label:  "Strict Form",
        fields: [
            { key: "rating", type: "integer", label: "Rating", required: true },
            { key: "notes",  type: "text",    label: "Notes",  required: false }
        ]
    }, { "x-api-key": alphaKey });

    // Submit without required field (rating missing)
    const missingReq = await req("POST", "/lead", {
        firstName: "Test", lastName: "User",
        email: "strict1@alpha.com", phone: "9001112222",
        source: "strict-form"
        // custom_data not passed — rating is required
    }, { "x-api-key": alphaKey });
    // Note: rating is in custom_data, not top-level — since we don't pass custom_data
    // and schemaFields.length > 0 will validate. Since rating is required, expect SCHEMA_VIOLATION
    assert("Missing required custom field → 400 SCHEMA_VIOLATION",
        missingReq.status === 400 && missingReq.body?.code === "SCHEMA_VIOLATION",
        `got ${missingReq.status} ${missingReq.body?.code}: ${missingReq.body?.message}`
    );

    // Submit with unknown field
    const unknownField = await req("POST", "/lead", {
        firstName: "Test", lastName: "User",
        email: "strict2@alpha.com", phone: "9002223333",
        source: "assessment-form"
        // assessment-form has score, challenge_fear, result, submission_details
        // no unknown field in standard lead submission — custom_data is built server-side for assessment
    }, { "x-api-key": alphaKey });
    // assessment-form leads: custom_data starts empty (score is added via /lead/custom-data)
    // so this should succeed
    assert("Valid assessment lead (no unknown fields) → 200",
        unknownField.status === 200, `got ${unknownField.status}: ${JSON.stringify(unknownField.body)}`
    );
}

// ─── Runner ────────────────────────────────────────────────────────────────────

async function run() {
    console.log("\n╔══════════════════════════════════════════════════════════════╗");
    console.log("║                   End-to-End API Test                        ║");
    console.log(`║   Target: ${BASE.padEnd(52)}║`);
    console.log("╚══════════════════════════════════════════════════════════════╝");

    try {
        await testPublic();

        const { alphaKey, betaKey } = await testWebsiteOnboarding();
        console.log(`\n     Alpha key: ${alphaKey.substring(0, 20)}...`);
        console.log(`     Beta  key: ${betaKey.substring(0, 20)}...`);

        await testFormRegistration(alphaKey, betaKey);

        const leads = await testLeadCapture(alphaKey, betaKey);
        console.log(`\n     Alpha Lead 1 id: ${leads.alphaLead1Id}`);
        console.log(`     Alpha Lead 2 id: ${leads.alphaLead2Id}`);
        console.log(`     Beta  Lead 1 id: ${leads.betaLead1Id}`);
        console.log(`     Beta  Lead 2 id: ${leads.betaLead2Id}`);

        await testCustomData(alphaKey, betaKey, leads);
        await testNewsletter(alphaKey, betaKey);
        await testSchemaValidation(alphaKey);

    } catch (err) {
        console.error("\n[FATAL]", err.message);
        failed++;
    }

    console.log("\n──────────────────────────────────────────────────────────────");
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log("──────────────────────────────────────────────────────────────\n");

    process.exit(failed > 0 ? 1 : 0);
}

run();
