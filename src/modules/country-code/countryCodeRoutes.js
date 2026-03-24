const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const { getCountries, getCountryCallingCode } = require("libphonenumber-js");

// Resolve human-readable country names from ISO codes (built-in, zero deps).
const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });

// Built once at startup — the list of countries and dial codes never changes at runtime.
const COUNTRY_CODES = getCountries().map((country) => {
    const flag = country.toUpperCase().replace(/./g, char =>
        String.fromCodePoint(char.charCodeAt(0) + 127397)
    );
    return {
        country,
        name: displayNames.of(country),
        code: `+${getCountryCallingCode(country)}`,
        flag
    };
}).sort((a, b) => a.name.localeCompare(b.name));

// Pre-serialise the full list so we can hash it once and reuse it.
const FULL_JSON = JSON.stringify(COUNTRY_CODES);
const ETAG = `"${crypto.createHash('sha256').update(FULL_JSON).digest('hex')}"`;

router.get('/country-codes', (req, res) => {
    const { search } = req.query;

    // ── ETag: short-circuit with 304 when the client already has the latest data ──
    if (!search && req.headers['if-none-match'] === ETAG) {
        return res.status(304).end();
    }

    // ── Search / Filter ──────────────────────────────────────────────────────────
    let result = COUNTRY_CODES;
    if (search) {
        const term = search.toLowerCase();
        result = COUNTRY_CODES.filter(c =>
            c.name.toLowerCase().includes(term) ||
            c.country.toLowerCase().includes(term) ||
            c.code.includes(term)
        );
    }

    // ── Response ─────────────────────────────────────────────────────────────────
    res.set('Cache-Control', 'public, max-age=86400'); // cache for 24 hours
    if (!search) res.set('ETag', ETAG);                // ETag only for full list
    res.status(200).json(result);
});
module.exports = router;



/*
 * GET /country-codes — Request Flow
 *
 *   GET /country-codes
 *           │
 *           ▼
 *      Has ?search= ?
 *       ┌────┴────┐
 *       No       Yes
 *       │         │
 *       ▼         ▼
 *    ETag match?  Filter list by term
 *     ┌──┴──┐         │
 *     Yes   No        │
 *     │     │         │
 *     ▼     └────┬────┘
 *    304         ▼
 *             Set Cache-Control
 *             Set ETag (if no search)
 *             Send 200 + JSON
 */