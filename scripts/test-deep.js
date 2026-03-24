/**
 * Deep multi-tenant API test.
 *
 * Usage:
 *   node scripts/test-deep.js
 *
 * Requires the server to be running on http://localhost:5001.
 *
 * Coverage:
 *   3 websites  — Alpha Corp (EdTech), Beta Inc (SaaS), Gamma Labs (Healthcare)
 *   3 forms each — with different schemas, required fields, field types
 *   2–3 leads per form per website
 *   Custom-data enrichment per lead
 *   Newsletter subscribe / re-subscribe / unsubscribe per website
 *   Cross-tenant isolation (key from one site cannot touch another site's data)
 *   Error scenarios per section (bad input, wrong key, duplicates, schema violations)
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

async function api(method, path, data, headers = {}) {
    try {
        const res = await axios({
            method,
            url: BASE + path,
            data,
            headers,
            validateStatus: () => true
        });
        return { status: res.status, body: res.data };
    } catch (err) {
        return { status: 0, body: null, err: err.message };
    }
}

function assert(label, condition, detail) {
    condition ? pass(label) : fail(label, String(detail ?? ""));
}

function section(title) {
    console.log(`\n${"─".repeat(65)}`);
    console.log(`  ${title}`);
    console.log("─".repeat(65));
}

function sub(title) {
    console.log(`\n  ┌─ ${title}`);
}

// ─── 1. Country Codes ─────────────────────────────────────────────────────────

async function testPublic() {
    section("1. Public Endpoints");

    const { status, body } = await api("GET", "/country-codes");
    assert("GET /country-codes → 200", status === 200, `got ${status}`);
    assert("Returns non-empty array", Array.isArray(body) && body.length > 0, JSON.stringify(body).slice(0, 60));
    assert("India present (+91)", body?.find(c => c.country === "IN")?.code === "+91");
    assert("US present (+1)",     body?.find(c => c.country === "US")?.code === "+1");
    assert("Each entry has flag", body?.every(c => c.flag), "some entries missing flag");
}

// ─── 2. Website Provisioning ──────────────────────────────────────────────────

async function testProvisioning() {
    section("2. Website Provisioning");

    sub("Guard rails");
    const badSecret  = await api("POST", "/admin/websites", { name: "X" }, { "x-admin-secret": "bad" });
    assert("Wrong admin secret → 401",   badSecret.status  === 401, `got ${badSecret.status}`);

    const noSecret   = await api("POST", "/admin/websites", { name: "X" });
    assert("Missing admin secret → 401", noSecret.status   === 401, `got ${noSecret.status}`);

    const noName     = await api("POST", "/admin/websites", {}, { "x-admin-secret": ADMIN_SECRET });
    assert("Missing name → 400",         noName.status     === 400, `got ${noName.status}`);

    sub("Create 3 websites");
    const alpha = await api("POST", "/admin/websites",
        { name: "Alpha Corp",  origins: ["*"], rate_limit: 200 },
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("Create Alpha Corp → 201",  alpha.status === 201, `${alpha.status}: ${JSON.stringify(alpha.body)}`);
    assert("Alpha has api_key",        !!alpha.body?.data?.api_key);
    assert("Alpha has website.id",     !!alpha.body?.data?.website?.id);

    const beta = await api("POST", "/admin/websites",
        { name: "Beta Inc",    origins: ["*"], rate_limit: 150 },
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("Create Beta Inc → 201",    beta.status === 201, `${beta.status}: ${JSON.stringify(beta.body)}`);
    assert("Beta has api_key",         !!beta.body?.data?.api_key);

    const gamma = await api("POST", "/admin/websites",
        { name: "Gamma Labs",  origins: ["*"], rate_limit: 100 },
        { "x-admin-secret": ADMIN_SECRET }
    );
    assert("Create Gamma Labs → 201",  gamma.status === 201, `${gamma.status}: ${JSON.stringify(gamma.body)}`);
    assert("Gamma has api_key",        !!gamma.body?.data?.api_key);

    const alphaKey = alpha.body.data.api_key;
    const betaKey  = beta.body.data.api_key;
    const gammaKey = gamma.body.data.api_key;
    const alphaId  = alpha.body.data.website.id;
    const betaId   = beta.body.data.website.id;
    const gammaId  = gamma.body.data.website.id;

    console.log(`\n     Alpha  key: ${alphaKey.substring(0, 22)}...  id: ${alphaId}`);
    console.log(`     Beta   key: ${betaKey.substring(0, 22)}...  id: ${betaId}`);
    console.log(`     Gamma  key: ${gammaKey.substring(0, 22)}...  id: ${gammaId}`);

    return { alphaKey, betaKey, gammaKey, alphaId, betaId, gammaId };
}

// ─── 3. Form Registration ─────────────────────────────────────────────────────

async function testForms(alphaKey, betaKey, gammaKey) {
    section("3. Form Registration");

    // ── Alpha Corp: EdTech ──
    sub("Alpha Corp — 3 forms");

    const aF1 = await api("POST", "/admin/forms", {
        source: "assessment-form",
        label:  "Skill Assessment",
        fields: [
            { key: "score",          type: "integer", label: "Score",           required: false },
            { key: "challenge_fear", type: "text",    label: "Challenge / Fear", required: false },
            { key: "result",         type: "text",    label: "Result",           required: false }
        ]
    }, { "x-api-key": alphaKey });
    assert("Alpha: register assessment-form → 201", aF1.status === 201, `${aF1.status}: ${JSON.stringify(aF1.body)}`);

    const aF2 = await api("POST", "/admin/forms", {
        source: "referral-form",
        label:  "Referral Registration",
        fields: [
            { key: "referrer_name",     type: "text",    label: "Referrer",    required: false },
            { key: "training_interest", type: "boolean", label: "Training?",   required: true  }
        ]
    }, { "x-api-key": alphaKey });
    assert("Alpha: register referral-form → 201", aF2.status === 201, `${aF2.status}: ${JSON.stringify(aF2.body)}`);

    const aF3 = await api("POST", "/admin/forms", {
        source: "quiz-form",
        label:  "Product Quiz",
        fields: [
            { key: "quiz_score",  type: "integer", label: "Quiz Score",  required: true  },
            { key: "quiz_result", type: "text",    label: "Quiz Result", required: false }
        ]
    }, { "x-api-key": alphaKey });
    assert("Alpha: register quiz-form → 201", aF3.status === 201, `${aF3.status}: ${JSON.stringify(aF3.body)}`);

    // Duplicate guard
    const aDup = await api("POST", "/admin/forms",
        { source: "assessment-form" },
        { "x-api-key": alphaKey }
    );
    assert("Alpha: duplicate source → 409", aDup.status === 409, `got ${aDup.status}`);

    // Invalid source name
    const aBad = await api("POST", "/admin/forms",
        { source: "bad source!" },
        { "x-api-key": alphaKey }
    );
    assert("Alpha: invalid source name → 400", aBad.status === 400, `got ${aBad.status}`);

    // ── Beta Inc: SaaS ──
    sub("Beta Inc — 3 forms");

    const bF1 = await api("POST", "/admin/forms", {
        source: "contact-form",
        label:  "Contact Us",
        fields: [
            { key: "interest_level", type: "integer", label: "Interest (1-10)", required: false },
            { key: "notes",          type: "text",    label: "Notes",           required: false }
        ]
    }, { "x-api-key": betaKey });
    assert("Beta: register contact-form → 201", bF1.status === 201, `${bF1.status}: ${JSON.stringify(bF1.body)}`);

    const bF2 = await api("POST", "/admin/forms", {
        source: "waitlist-form",
        label:  "Waitlist",
        fields: []
    }, { "x-api-key": betaKey });
    assert("Beta: register waitlist-form (no schema) → 201", bF2.status === 201, `${bF2.status}: ${JSON.stringify(bF2.body)}`);

    const bF3 = await api("POST", "/admin/forms", {
        source: "demo-request",
        label:  "Request a Demo",
        fields: [
            { key: "company_size", type: "text",    label: "Company Size", required: true  },
            { key: "use_case",     type: "text",    label: "Use Case",     required: false }
        ]
    }, { "x-api-key": betaKey });
    assert("Beta: register demo-request → 201", bF3.status === 201, `${bF3.status}: ${JSON.stringify(bF3.body)}`);

    // ── Gamma Labs: Healthcare ──
    sub("Gamma Labs — 3 forms");

    const gF1 = await api("POST", "/admin/forms", {
        source: "consultation-form",
        label:  "Book Consultation",
        fields: [
            { key: "preferred_time",   type: "text", label: "Preferred Time",   required: true  },
            { key: "health_concern",   type: "text", label: "Health Concern",   required: false }
        ]
    }, { "x-api-key": gammaKey });
    assert("Gamma: register consultation-form → 201", gF1.status === 201, `${gF1.status}: ${JSON.stringify(gF1.body)}`);

    const gF2 = await api("POST", "/admin/forms", {
        source: "screening-form",
        label:  "Initial Screening",
        fields: [
            { key: "age",      type: "integer", label: "Age",      required: true  },
            { key: "symptoms", type: "text",    label: "Symptoms", required: false }
        ]
    }, { "x-api-key": gammaKey });
    assert("Gamma: register screening-form → 201", gF2.status === 201, `${gF2.status}: ${JSON.stringify(gF2.body)}`);

    const gF3 = await api("POST", "/admin/forms", {
        source: "feedback-form",
        label:  "Patient Feedback",
        fields: [
            { key: "rating",   type: "integer", label: "Rating (1-5)", required: true  },
            { key: "feedback", type: "text",    label: "Comments",     required: false }
        ]
    }, { "x-api-key": gammaKey });
    assert("Gamma: register feedback-form → 201", gF3.status === 201, `${gF3.status}: ${JSON.stringify(gF3.body)}`);

    // Cross-key guard: Beta key cannot register on Alpha's namespace
    const crossReg = await api("POST", "/admin/forms",
        { source: "stolen-form", label: "Intruder" },
        { "x-api-key": betaKey }
    );
    // Should succeed but only for Beta's tenant — not a security bug, just confirming isolation
    // (Each form is scoped to the website derived from the API key)
    assert("Cross-key form registration succeeds for that tenant", crossReg.status === 201, `got ${crossReg.status}`);
    // Clean it up mentally — it registers under Beta, not Alpha. We just verify 201 not 403.
}

// ─── 4. Lead Capture ──────────────────────────────────────────────────────────

async function testLeads(alphaKey, betaKey, gammaKey) {
    section("4. Lead Capture");

    const ids = {};

    // ── Guard rails ──
    sub("Guard rails");

    const noKey = await api("POST", "/lead", {
        firstName: "Ghost", lastName: "User",
        email: "ghost@nowhere.com", phone: "9000000000", source: "assessment-form"
    });
    assert("No API key → 401", noKey.status === 401, `got ${noKey.status}`);

    const badSrc = await api("POST", "/lead", {
        firstName: "Test", lastName: "User",
        email: "t@t.com", phone: "9000000001", source: "ghost-form"
    }, { "x-api-key": alphaKey });
    assert("Unregistered source → 400 UNREGISTERED_SOURCE",
        badSrc.status === 400 && badSrc.body?.code === "UNREGISTERED_SOURCE",
        `${badSrc.status} ${badSrc.body?.code}`
    );

    const missingName = await api("POST", "/lead", {
        email: "noname@alpha.com", phone: "9000000002", source: "assessment-form"
    }, { "x-api-key": alphaKey });
    assert("Missing firstName → 400 INVALID_INPUT",
        missingName.status === 400 && missingName.body?.code === "INVALID_INPUT",
        `${missingName.status} ${missingName.body?.code}`
    );

    // ── Alpha Corp leads ──
    sub("Alpha Corp leads");

    // assessment-form lead 1
    const aL1 = await api("POST", "/lead", {
        firstName: "Amit",    lastName: "Sharma",
        email: "amit@alpha.com",  phone: "9876543210",
        country_code: "+91",  source: "assessment-form", device_type: "Mobile"
    }, { "x-api-key": alphaKey });
    assert("Alpha/assessment: lead 1 → 200", aL1.status === 200, `${aL1.status}: ${JSON.stringify(aL1.body)}`);
    assert("Alpha/assessment: lead 1 has id", !!aL1.body?.data?.id);
    ids.aL1 = aL1.body?.data?.id;

    // assessment-form lead 2
    const aL2 = await api("POST", "/lead", {
        firstName: "Priya",   lastName: "Patel",
        email: "priya@alpha.com", phone: "9123456789",
        country_code: "+91",  source: "assessment-form", device_type: "Desktop"
    }, { "x-api-key": alphaKey });
    assert("Alpha/assessment: lead 2 → 200", aL2.status === 200, `${aL2.status}: ${JSON.stringify(aL2.body)}`);
    ids.aL2 = aL2.body?.data?.id;

    // Duplicate check on assessment-form
    const aDup = await api("POST", "/lead", {
        firstName: "Amit",  lastName: "Sharma",
        email: "amit@alpha.com", phone: "9876543210", source: "assessment-form"
    }, { "x-api-key": alphaKey });
    assert("Alpha: duplicate lead → 409 DUPLICATE_LEAD",
        aDup.status === 409 && aDup.body?.code === "DUPLICATE_LEAD",
        `${aDup.status} ${aDup.body?.code}`
    );

    // referral-form lead (with required custom field training_interest)
    const aL3 = await api("POST", "/lead", {
        firstName: "Rohan",   lastName: "Verma",
        email: "rohan@alpha.com", phone: "9001002003",
        source: "referral-form",
        custom_data: { referrer_name: "Amit Sharma", training_interest: true }
    }, { "x-api-key": alphaKey });
    assert("Alpha/referral: lead with required field → 200", aL3.status === 200, `${aL3.status}: ${JSON.stringify(aL3.body)}`);
    ids.aL3 = aL3.body?.data?.id;

    // referral-form — missing required field training_interest
    const aReferralBad = await api("POST", "/lead", {
        firstName: "No",  lastName: "Field",
        email: "nofield@alpha.com", phone: "9001002004",
        source: "referral-form",
        custom_data: { referrer_name: "Someone" }
        // training_interest is required but missing
    }, { "x-api-key": alphaKey });
    assert("Alpha/referral: missing required field → 400 SCHEMA_VIOLATION",
        aReferralBad.status === 400 && aReferralBad.body?.code === "SCHEMA_VIOLATION",
        `${aReferralBad.status} ${aReferralBad.body?.code}: ${aReferralBad.body?.message}`
    );

    // quiz-form lead (with required quiz_score)
    const aL4 = await api("POST", "/lead", {
        firstName: "Sara",    lastName: "Khan",
        email: "sara@alpha.com",  phone: "9009009000",
        source: "quiz-form",
        custom_data: { quiz_score: 85, quiz_result: "Advanced" }
    }, { "x-api-key": alphaKey });
    assert("Alpha/quiz: lead with required field → 200", aL4.status === 200, `${aL4.status}: ${JSON.stringify(aL4.body)}`);
    ids.aL4 = aL4.body?.data?.id;

    // quiz-form — missing required field quiz_score
    const aQuizBad = await api("POST", "/lead", {
        firstName: "No",  lastName: "Score",
        email: "noscore@alpha.com", phone: "9009009001",
        source: "quiz-form",
        custom_data: { quiz_result: "Beginner" }  // quiz_score required but missing
    }, { "x-api-key": alphaKey });
    assert("Alpha/quiz: missing required quiz_score → 400 SCHEMA_VIOLATION",
        aQuizBad.status === 400 && aQuizBad.body?.code === "SCHEMA_VIOLATION",
        `${aQuizBad.status} ${aQuizBad.body?.code}: ${aQuizBad.body?.message}`
    );

    // ── Beta Inc leads ──
    sub("Beta Inc leads");

    const bL1 = await api("POST", "/lead", {
        firstName: "Ravi",    lastName: "Kumar",
        email: "ravi@beta.com",   phone: "9988776655",
        source: "contact-form",   device_type: "Desktop"
    }, { "x-api-key": betaKey });
    assert("Beta/contact: lead 1 → 200", bL1.status === 200, `${bL1.status}: ${JSON.stringify(bL1.body)}`);
    ids.bL1 = bL1.body?.data?.id;

    const bL2 = await api("POST", "/lead", {
        firstName: "Sunita",  lastName: "Verma",
        email: "sunita@beta.com", phone: "9112233445",
        source: "contact-form",   device_type: "Mobile"
    }, { "x-api-key": betaKey });
    assert("Beta/contact: lead 2 → 200", bL2.status === 200, `${bL2.status}: ${JSON.stringify(bL2.body)}`);
    ids.bL2 = bL2.body?.data?.id;

    const bL3 = await api("POST", "/lead", {
        firstName: "Ankit",   lastName: "Mehta",
        email: "ankit@beta.com",  phone: "9445566778",
        source: "waitlist-form"
    }, { "x-api-key": betaKey });
    assert("Beta/waitlist: lead → 200", bL3.status === 200, `${bL3.status}: ${JSON.stringify(bL3.body)}`);
    ids.bL3 = bL3.body?.data?.id;

    // demo-request — missing required company_size
    const bDemoBad = await api("POST", "/lead", {
        firstName: "Demo",  lastName: "User",
        email: "demo@beta.com", phone: "9001122334",
        source: "demo-request",
        custom_data: { use_case: "Lead Management" }  // company_size required but missing
    }, { "x-api-key": betaKey });
    assert("Beta/demo: missing required company_size → 400 SCHEMA_VIOLATION",
        bDemoBad.status === 400 && bDemoBad.body?.code === "SCHEMA_VIOLATION",
        `${bDemoBad.status} ${bDemoBad.body?.code}: ${bDemoBad.body?.message}`
    );

    const bL4 = await api("POST", "/lead", {
        firstName: "Neha",    lastName: "Joshi",
        email: "neha@beta.com",   phone: "9667788990",
        source: "demo-request",
        custom_data: { company_size: "50-100", use_case: "CRM Integration" }
    }, { "x-api-key": betaKey });
    assert("Beta/demo: lead with required field → 200", bL4.status === 200, `${bL4.status}: ${JSON.stringify(bL4.body)}`);
    ids.bL4 = bL4.body?.data?.id;

    // ── Gamma Labs leads ──
    sub("Gamma Labs leads");

    // consultation-form — missing required preferred_time
    const gConsultBad = await api("POST", "/lead", {
        firstName: "Bad",   lastName: "Patient",
        email: "bad@gamma.com", phone: "9001234567",
        source: "consultation-form",
        custom_data: { health_concern: "Headache" }  // preferred_time required but missing
    }, { "x-api-key": gammaKey });
    assert("Gamma/consultation: missing required preferred_time → 400 SCHEMA_VIOLATION",
        gConsultBad.status === 400 && gConsultBad.body?.code === "SCHEMA_VIOLATION",
        `${gConsultBad.status} ${gConsultBad.body?.code}: ${gConsultBad.body?.message}`
    );

    const gL1 = await api("POST", "/lead", {
        firstName: "Deepa",   lastName: "Nair",
        email: "deepa@gamma.com", phone: "9876512345",
        country_code: "+91",  source: "consultation-form",
        custom_data: { preferred_time: "Morning 9-11am", health_concern: "Back pain" }
    }, { "x-api-key": gammaKey });
    assert("Gamma/consultation: lead 1 → 200", gL1.status === 200, `${gL1.status}: ${JSON.stringify(gL1.body)}`);
    ids.gL1 = gL1.body?.data?.id;

    const gL2 = await api("POST", "/lead", {
        firstName: "Kiran",   lastName: "Rao",
        email: "kiran@gamma.com", phone: "9812345678",
        source: "consultation-form",
        custom_data: { preferred_time: "Evening 5-7pm", health_concern: "Diabetes follow-up" }
    }, { "x-api-key": gammaKey });
    assert("Gamma/consultation: lead 2 → 200", gL2.status === 200, `${gL2.status}: ${JSON.stringify(gL2.body)}`);
    ids.gL2 = gL2.body?.data?.id;

    // screening-form lead (with required age)
    const gL3 = await api("POST", "/lead", {
        firstName: "Mohan",   lastName: "Das",
        email: "mohan@gamma.com", phone: "9823456789",
        source: "screening-form",
        custom_data: { age: 45, symptoms: "Fatigue, mild fever" }
    }, { "x-api-key": gammaKey });
    assert("Gamma/screening: lead with age → 200", gL3.status === 200, `${gL3.status}: ${JSON.stringify(gL3.body)}`);
    ids.gL3 = gL3.body?.data?.id;

    // feedback-form lead (with required rating)
    const gL4 = await api("POST", "/lead", {
        firstName: "Ananya",  lastName: "Singh",
        email: "ananya@gamma.com", phone: "9834567890",
        source: "feedback-form",
        custom_data: { rating: 5, feedback: "Excellent service, very professional." }
    }, { "x-api-key": gammaKey });
    assert("Gamma/feedback: lead with rating → 200", gL4.status === 200, `${gL4.status}: ${JSON.stringify(gL4.body)}`);
    ids.gL4 = gL4.body?.data?.id;

    // ── Cross-tenant isolation ──
    sub("Cross-tenant isolation");

    // Same email as Beta lead, submitted under Alpha — should be treated as separate (different website_id)
    const crossAlphaBeta = await api("POST", "/lead", {
        firstName: "Ravi",  lastName: "Kumar",
        email: "ravi@beta.com", phone: "9988776655",
        source: "assessment-form"
    }, { "x-api-key": alphaKey });
    assert("Alpha key + Beta email → 200 (cross-tenant allowed)",
        crossAlphaBeta.status === 200, `got ${crossAlphaBeta.status}: ${JSON.stringify(crossAlphaBeta.body)}`
    );

    // Same email as Gamma lead, submitted under Beta — should succeed (isolated)
    const crossBetaGamma = await api("POST", "/lead", {
        firstName: "Deepa", lastName: "Nair",
        email: "deepa@gamma.com", phone: "9876512345",
        source: "contact-form"
    }, { "x-api-key": betaKey });
    assert("Beta key + Gamma email → 200 (cross-tenant allowed)",
        crossBetaGamma.status === 200, `got ${crossBetaGamma.status}: ${JSON.stringify(crossBetaGamma.body)}`
    );

    // Alpha key trying to submit to a source registered under Beta — should fail
    const crossSrc = await api("POST", "/lead", {
        firstName: "Spy",  lastName: "Agent",
        email: "spy@nowhere.com", phone: "9000111222",
        source: "contact-form"   // this source exists under Beta, not Alpha
    }, { "x-api-key": alphaKey });
    assert("Alpha key on Beta source → 400 UNREGISTERED_SOURCE",
        crossSrc.status === 400 && crossSrc.body?.code === "UNREGISTERED_SOURCE",
        `${crossSrc.status} ${crossSrc.body?.code}`
    );

    console.log(`\n     Alpha leads:  aL1=${ids.aL1}  aL2=${ids.aL2}  aL3=${ids.aL3}  aL4=${ids.aL4}`);
    console.log(`     Beta  leads:  bL1=${ids.bL1}  bL2=${ids.bL2}  bL3=${ids.bL3}  bL4=${ids.bL4}`);
    console.log(`     Gamma leads:  gL1=${ids.gL1}  gL2=${ids.gL2}  gL3=${ids.gL3}  gL4=${ids.gL4}`);

    return ids;
}

// ─── 5. Post-submission Custom Data ───────────────────────────────────────────

async function testCustomData(alphaKey, betaKey, gammaKey, ids) {
    section("5. Post-Submission Custom Data");

    // ── Alpha Corp ──
    sub("Alpha Corp custom data");

    // Lead 1 (assessment) — enrich
    const aCD1 = await api("POST", "/lead/custom-data", {
        leadId: ids.aL1,
        score: 78,
        challenge_fear: "Procrastination",
        result: "High Potential"
    }, { "x-api-key": alphaKey });
    assert("Alpha/aL1: custom data → 200",          aCD1.status === 200, `${aCD1.status}: ${JSON.stringify(aCD1.body)}`);
    assert("Alpha/aL1: score = 78",                 aCD1.body?.data?.custom_data?.score === 78, JSON.stringify(aCD1.body?.data?.custom_data));
    assert("Alpha/aL1: result = 'High Potential'",  aCD1.body?.data?.custom_data?.result === "High Potential");

    // Lead 1 — re-submit (idempotency guard)
    const aCD1Re = await api("POST", "/lead/custom-data", {
        leadId: ids.aL1, score: 10
    }, { "x-api-key": alphaKey });
    assert("Alpha/aL1: re-submit → 409 ALREADY_SUBMITTED",
        aCD1Re.status === 409 && aCD1Re.body?.code === "ALREADY_SUBMITTED",
        `${aCD1Re.status} ${aCD1Re.body?.code}`
    );

    // Lead 2 (assessment) — enrich
    const aCD2 = await api("POST", "/lead/custom-data", {
        leadId: ids.aL2,
        score: 92,
        challenge_fear: "Public speaking",
        result: "Expert"
    }, { "x-api-key": alphaKey });
    assert("Alpha/aL2: custom data → 200",    aCD2.status === 200, `${aCD2.status}: ${JSON.stringify(aCD2.body)}`);
    assert("Alpha/aL2: score = 92",           aCD2.body?.data?.custom_data?.score === 92);

    // ── Beta Inc ──
    sub("Beta Inc custom data");

    // Lead 1 (contact) — enrich with contact-form schema fields
    const bCD1 = await api("POST", "/lead/custom-data", {
        leadId: ids.bL1,
        interest_level: 9,
        notes: "Very interested, requested callback"
    }, { "x-api-key": betaKey });
    assert("Beta/bL1: custom data → 200",               bCD1.status === 200, `${bCD1.status}: ${JSON.stringify(bCD1.body)}`);
    assert("Beta/bL1: interest_level = 9",              bCD1.body?.data?.custom_data?.interest_level === 9);
    assert("Beta/bL1: notes stored correctly",          bCD1.body?.data?.custom_data?.notes === "Very interested, requested callback");

    // Lead 2 (contact) — enrich
    const bCD2 = await api("POST", "/lead/custom-data", {
        leadId: ids.bL2,
        interest_level: 6,
        notes: "Needs follow-up in 2 weeks"
    }, { "x-api-key": betaKey });
    assert("Beta/bL2: custom data → 200", bCD2.status === 200, `${bCD2.status}: ${JSON.stringify(bCD2.body)}`);

    // Lead 3 (waitlist) — waitlist-form has NO schema, any fields should be accepted
    const bCD3 = await api("POST", "/lead/custom-data", {
        leadId: ids.bL3,
        any_field: "waitlist allows this",
        position: 42
    }, { "x-api-key": betaKey });
    assert("Beta/bL3: no-schema form accepts any fields → 200", bCD3.status === 200, `${bCD3.status}: ${JSON.stringify(bCD3.body)}`);

    // ── Gamma Labs ──
    sub("Gamma Labs custom data");

    // Lead 1 (consultation) — already has custom_data from lead submission; re-submit should 409
    const gCD1Re = await api("POST", "/lead/custom-data", {
        leadId: ids.gL1,
        preferred_time: "Evening"
    }, { "x-api-key": gammaKey });
    assert("Gamma/gL1: re-submit custom data (already set) → 409 ALREADY_SUBMITTED",
        gCD1Re.status === 409 && gCD1Re.body?.code === "ALREADY_SUBMITTED",
        `${gCD1Re.status} ${gCD1Re.body?.code}`
    );

    // Lead 3 (screening) — was submitted without custom_data, so enrichment is allowed
    // (screening-form lead gL3 had custom_data in original submission — re-submit will 409)
    const gCD3Re = await api("POST", "/lead/custom-data", {
        leadId: ids.gL3,
        age: 50,
        symptoms: "Updated symptoms"
    }, { "x-api-key": gammaKey });
    assert("Gamma/gL3: re-submit custom data (already set at lead creation) → 409 ALREADY_SUBMITTED",
        gCD3Re.status === 409 && gCD3Re.body?.code === "ALREADY_SUBMITTED",
        `${gCD3Re.status} ${gCD3Re.body?.code}`
    );

    // ── Cross-tenant isolation ──
    sub("Cross-tenant custom data isolation");

    // Alpha key trying to enrich Beta's lead
    const crossAlpha = await api("POST", "/lead/custom-data", {
        leadId: ids.bL1, score: 0
    }, { "x-api-key": alphaKey });
    assert("Alpha key on Beta lead → 404 (tenant-scoped)",
        crossAlpha.status === 404,
        `got ${crossAlpha.status}`
    );

    // Beta key trying to enrich Gamma's lead
    const crossBeta = await api("POST", "/lead/custom-data", {
        leadId: ids.gL1, rating: 1
    }, { "x-api-key": betaKey });
    assert("Beta key on Gamma lead → 404 (tenant-scoped)",
        crossBeta.status === 404,
        `got ${crossBeta.status}`
    );

    // Gamma key trying to enrich Alpha's lead
    const crossGamma = await api("POST", "/lead/custom-data", {
        leadId: ids.aL1, score: 0
    }, { "x-api-key": gammaKey });
    assert("Gamma key on Alpha lead → 404 (tenant-scoped)",
        crossGamma.status === 404,
        `got ${crossGamma.status}`
    );

    // Non-existent leadId
    const noLead = await api("POST", "/lead/custom-data", {
        leadId: 999999, score: 5
    }, { "x-api-key": alphaKey });
    assert("Non-existent leadId → 404 NOT_FOUND",
        noLead.status === 404 && noLead.body?.code === "NOT_FOUND",
        `${noLead.status} ${noLead.body?.code}`
    );

    // Missing leadId
    const noLeadId = await api("POST", "/lead/custom-data", {
        score: 10
    }, { "x-api-key": alphaKey });
    assert("Missing leadId → 400 INVALID_INPUT",
        noLeadId.status === 400,
        `${noLeadId.status} ${noLeadId.body?.code}`
    );
}

// ─── 6. Newsletter ────────────────────────────────────────────────────────────

async function testNewsletter(alphaKey, betaKey, gammaKey) {
    section("6. Newsletter");

    // ── Alpha Corp ──
    sub("Alpha Corp");

    const aSub1 = await api("POST", "/newsletter", {
        email: "news1@alpha.com", source: "homepage"
    }, { "x-api-key": alphaKey });
    assert("Alpha: subscribe news1 → 200", aSub1.status === 200, `${aSub1.status}: ${JSON.stringify(aSub1.body)}`);
    assert("Alpha: subscriber has id",     !!aSub1.body?.data?.id);
    assert("Alpha: subscriber has token",  !!aSub1.body?.data?.unsubscribe_token);

    const aSub2 = await api("POST", "/newsletter", {
        email: "news2@alpha.com", source: "blog"
    }, { "x-api-key": alphaKey });
    assert("Alpha: subscribe news2 → 200", aSub2.status === 200, `${aSub2.status}: ${JSON.stringify(aSub2.body)}`);

    // Upsert: re-subscribe same email — should succeed (not an error)
    const aReSub = await api("POST", "/newsletter", {
        email: "news1@alpha.com", source: "footer"
    }, { "x-api-key": alphaKey });
    assert("Alpha: re-subscribe (upsert) → 200", aReSub.status === 200, `got ${aReSub.status}`);

    // Real unsubscribe using token from first subscription
    const alphaToken = aSub1.body?.data?.unsubscribe_token;
    if (alphaToken) {
        const aUnsub = await api("POST", "/newsletter/unsubscribe", {
            token: alphaToken
        }, { "x-api-key": alphaKey });
        assert("Alpha: unsubscribe with valid token → 200",
            aUnsub.status === 200, `${aUnsub.status}: ${JSON.stringify(aUnsub.body)}`
        );
    }

    // ── Beta Inc ──
    sub("Beta Inc");

    const bSub1 = await api("POST", "/newsletter", {
        email: "news@beta.com", source: "landing-page"
    }, { "x-api-key": betaKey });
    assert("Beta: subscribe → 200",       bSub1.status === 200, `${bSub1.status}: ${JSON.stringify(bSub1.body)}`);
    assert("Beta: subscriber has id",     !!bSub1.body?.data?.id);
    assert("Beta: subscriber has token",  !!bSub1.body?.data?.unsubscribe_token);

    const betaToken = bSub1.body?.data?.unsubscribe_token;
    if (betaToken) {
        const bUnsub = await api("POST", "/newsletter/unsubscribe", {
            token: betaToken
        }, { "x-api-key": betaKey });
        assert("Beta: unsubscribe with valid token → 200",
            bUnsub.status === 200, `${bUnsub.status}: ${JSON.stringify(bUnsub.body)}`
        );
    }

    // ── Gamma Labs ──
    sub("Gamma Labs");

    const gSub1 = await api("POST", "/newsletter", {
        email: "news@gamma.com", source: "clinic-website"
    }, { "x-api-key": gammaKey });
    assert("Gamma: subscribe → 200",      gSub1.status === 200, `${gSub1.status}: ${JSON.stringify(gSub1.body)}`);
    assert("Gamma: subscriber has token", !!gSub1.body?.data?.unsubscribe_token);

    // ── Error cases ──
    sub("Newsletter error cases");

    // Bad unsubscribe token
    const badUnsub = await api("POST", "/newsletter/unsubscribe", {
        token: "totally-fake-token-xyz"
    }, { "x-api-key": alphaKey });
    assert("Bad unsubscribe token → 404", badUnsub.status === 404, `got ${badUnsub.status}`);

    // Invalid email
    const badEmail = await api("POST", "/newsletter", {
        email: "not-an-email", source: "homepage"
    }, { "x-api-key": alphaKey });
    assert("Invalid email → 400",         badEmail.status === 400, `got ${badEmail.status}`);

    // No API key
    const noKey = await api("POST", "/newsletter", {
        email: "ghost@nowhere.com", source: "homepage"
    });
    assert("Newsletter without API key → 401", noKey.status === 401, `got ${noKey.status}`);

    // Cross-tenant: Alpha token used against Beta key — should 404 (token is scoped to Alpha's website)
    if (alphaToken) {
        const crossUnsub = await api("POST", "/newsletter/unsubscribe", {
            token: alphaToken  // already unsubscribed anyway, but also wrong tenant
        }, { "x-api-key": betaKey });
        assert("Cross-tenant unsubscribe (Alpha token + Beta key) → 404",
            crossUnsub.status === 404, `got ${crossUnsub.status}`
        );
    }
}

// ─── Runner ────────────────────────────────────────────────────────────────────

async function run() {
    const width = 65;
    console.log(`\n╔${"═".repeat(width)}╗`);
    console.log(`║${"  Deep Multi-Tenant API Test".padEnd(width)}║`);
    console.log(`║${"  3 websites × 3 forms each — full flow".padEnd(width)}║`);
    console.log(`║${"  Target: " + BASE}${" ".repeat(width - 10 - BASE.length)}║`);
    console.log(`╚${"═".repeat(width)}╝`);

    try {
        await testPublic();

        const { alphaKey, betaKey, gammaKey } = await testProvisioning();

        await testForms(alphaKey, betaKey, gammaKey);

        const ids = await testLeads(alphaKey, betaKey, gammaKey);

        await testCustomData(alphaKey, betaKey, gammaKey, ids);

        await testNewsletter(alphaKey, betaKey, gammaKey);

    } catch (err) {
        console.error("\n[FATAL]", err.message, err.stack);
        failed++;
    }

    // ── Summary ──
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
