# Country Code API — Optimization Techniques

> A hands-on guide covering the performance, caching, and UX improvements applied to the `GET /country-codes` endpoint. Each section explains **what** was done, **why**, and **how it works** so you can apply the same patterns to other APIs.

---

## Table of Contents

1. [Pre-computed Data at Startup](#1-pre-computed-data-at-startup)
2. [Human-Readable Country Names](#2-human-readable-country-names)
3. [Server-Side Search & Filtering](#3-server-side-search--filtering)
4. [Gzip Compression](#4-gzip-compression)
5. [Cache-Control Headers](#5-cache-control-headers)
6. [ETag & 304 Not Modified](#6-etag--304-not-modified)
7. [Request Flow Diagram](#7-request-flow-diagram)
8. [Performance Impact Summary](#8-performance-impact-summary)

---

## 1. Pre-computed Data at Startup

### The Problem

If we build the country list inside the route handler, the server does the same work on **every single request** — mapping 245 countries, generating flag emojis, and sorting.

### The Solution

Build the list **once** when the server starts, and serve it from memory:

```javascript
// Runs ONCE at startup — O(1) on every request after that
const COUNTRY_CODES = getCountries().map((country) => {
    // ... build each entry
}).sort((a, b) => a.name.localeCompare(b.name));
```

### Why It Matters

| Approach | Work per request | Memory |
|---|---|---|
| Build inside handler | O(n) — 245 iterations every time | Allocated & GC'd every request |
| Pre-compute at startup | O(1) — just return the reference | One static array in memory (~16 KB) |

### When to Use This Pattern

Use this whenever the data is **static or rarely changing** — country lists, config lookups, enum mappings, timezone data, etc.

---

## 2. Human-Readable Country Names

### The Problem

The API originally returned only ISO codes like `"IN"`, `"US"`. The frontend had to maintain its own country name mapping — duplicated logic, extra code, and harder to keep in sync.

### The Solution

Use Node.js built-in `Intl.DisplayNames` API — **zero extra dependencies**:

```javascript
const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });

displayNames.of('IN');  // → "India"
displayNames.of('US');  // → "United States"
displayNames.of('JP');  // → "Japan"
```

### Before vs After

```diff
- { country: "IN", code: "+91", flag: "🇮🇳" }
+ { country: "IN", name: "India", code: "+91", flag: "🇮🇳" }
```

### Key Takeaway

Always check if Node.js has a **built-in API** before adding a dependency. `Intl.DisplayNames` supports regions, languages, currencies, and scripts out of the box.

---

## 3. Server-Side Search & Filtering

### The Problem

Without a filter, every client downloads all 245 countries even if they only need a few. On a search-as-you-type UI, that's wasteful.

### The Solution

Accept an optional `?search=` query parameter and filter server-side:

```javascript
router.get('/country-codes', (req, res) => {
    const { search } = req.query;

    let result = COUNTRY_CODES;
    if (search) {
        const term = search.toLowerCase();
        result = COUNTRY_CODES.filter(c =>
            c.name.toLowerCase().includes(term) ||
            c.country.toLowerCase().includes(term) ||
            c.code.includes(term)
        );
    }

    res.status(200).json(result);
});
```

### Usage Examples

| Request | Results |
|---|---|
| `GET /country-codes` | All 245 countries |
| `GET /country-codes?search=ind` | India, Indonesia, British Indian Ocean Territory |
| `GET /country-codes?search=+91` | India |
| `GET /country-codes?search=us` | United States (+ others containing "us") |

### Key Takeaway

Even for small datasets, offering a filter reduces payload size and lets the frontend defer sorting/filtering to the server — especially useful on mobile networks.

---

## 4. Gzip Compression

### The Problem

JSON responses are plain text — they transfer at full size over the network.

### The Solution

Add the `compression` middleware **globally** in `app.js`:

```javascript
const compression = require("compression");

app.use(express.json());
app.use(compression());  // ← Compress ALL responses
```

### How It Works

```
Browser sends:     Accept-Encoding: gzip, deflate, br
                          ↓
Server compresses: 16.3 KB  →  ~3-4 KB (gzip)
                          ↓
Server responds:   Content-Encoding: gzip
                          ↓
Browser auto-decompresses → your JS code sees normal JSON
```

> **No frontend changes needed.** Every modern browser sends `Accept-Encoding` automatically.

### Impact

| Route | Raw Size | Gzipped | Savings |
|---|---|---|---|
| `/country-codes` | ~16.3 KB | ~3-4 KB | **~75%** |
| All other routes | Varies | Compressed | Automatic |

### Key Takeaway

Add `compression()` to **every Express app**. It's a one-liner that benefits all routes with zero downside.

---

## 5. Cache-Control Headers

### The Problem

Without cache headers, the browser makes a **full network round-trip** on every page load to re-fetch data that hasn't changed.

### The Solution

Tell the browser to cache the response for 24 hours:

```javascript
res.set('Cache-Control', 'public, max-age=86400');
```

### Breaking Down the Header

| Directive | Meaning |
|---|---|
| `public` | Any cache can store this (browser, CDN, proxy) |
| `max-age=86400` | Cache is valid for 86,400 seconds (24 hours) |

### What Happens

```
First visit:   Browser fetches from server → stores in cache
Next visit     Browser serves from cache instantly (0ms)
(within 24h):  No network request at all!
After 24h:     Cache expires → browser fetches from server again
```

### Key Takeaway

Use `Cache-Control` for **any data that doesn't change frequently**. Country codes, config enums, static content — all great candidates.

---

## 6. ETag & 304 Not Modified

### The Problem

After the `Cache-Control` timer (24h) expires, the browser re-downloads the full response — even if the data hasn't changed at all.

### The Solution

**ETag** = a fingerprint (hash) of the response content. It enables the browser and server to agree on whether the data changed:

```javascript
const crypto = require('crypto');

// Hash the JSON once at startup
const FULL_JSON = JSON.stringify(COUNTRY_CODES);
const ETAG = `"${crypto.createHash('md5').update(FULL_JSON).digest('hex')}"`;
```

### The Full Flow

```
FIRST REQUEST:
    Browser  →  GET /country-codes
    Server   ←  200 OK
                 ETag: "6d9929b2f039f3d67ad952a4866b0ab5"
                 Body: [{ country: "AF", name: "Afghanistan", ... }, ...]
    Browser saves both the ETag and the data.

SECOND REQUEST (after cache expires):
    Browser  →  GET /country-codes
                 If-None-Match: "6d9929b2f039f3d67ad952a4866b0ab5"

    Server checks: Does our ETAG match If-None-Match?

    ✅ YES → Data hasn't changed
    Server   ←  304 Not Modified (NO body — 0 bytes transferred!)
    Browser serves the cached copy.

    ❌ NO → Data has changed
    Server   ←  200 OK + new body + new ETag
```

### Server-Side Implementation

```javascript
router.get('/country-codes', (req, res) => {
    // Short-circuit: client already has latest data
    if (req.headers['if-none-match'] === ETAG) {
        return res.status(304).end();
    }

    res.set('ETag', ETAG);
    res.status(200).json(result);
});
```

> **No frontend changes needed.** Browsers handle `If-None-Match` and `ETag` automatically.

### Cache-Control + ETag Working Together

```
0 – 24h:    Cache-Control kicks in → no network request at all (instant)
After 24h:  Cache expires → browser sends If-None-Match
            → Server returns 304 (tiny response, no body)
            → Browser reuses cached data for another 24h
```

### Key Takeaway

**ETag is the safety net after Cache-Control expires.** Together, they ensure the client almost never downloads the same data twice.

---

## 7. Request Flow Diagram

```
  GET /country-codes
          │
          ▼
     Has ?search= ?
      ┌────┴────┐
      No       Yes
      │         │
      ▼         ▼
   ETag match?  Filter list by term
    ┌──┴──┐         │
    Yes   No        │
    │     │         │
    ▼     └────┬────┘
   304         ▼
            Set Cache-Control
            Set ETag (if no search)
            Send 200 + JSON
```

---

## 8. Performance Impact Summary

| Scenario | Before | After |
|---|---|---|
| **First request ever** | 16.3 KB raw | ~3-4 KB (gzip) |
| **Repeat within 24h** | 16.3 KB raw (re-fetched) | 0 KB (served from browser cache) |
| **After 24h, data unchanged** | 16.3 KB raw (re-fetched) | ~0.2 KB (304 header only) |
| **Searching for "India"** | 16.3 KB (all countries) | ~0.3 KB (1 result, gzipped) |
| **Frontend code** | Needs name mapping + sorting | Data arrives ready to render |

### Applying These Patterns to Other APIs

These techniques aren't specific to country codes. Apply them to any endpoint that serves:

- **Static/rarely-changing data** → Pre-compute + Cache-Control + ETag
- **Large JSON payloads** → Gzip compression (already handled globally)
- **Lookup/dropdown data** → Add `?search=` filters
- **Display data** → Include human-readable labels server-side

---

*Document created: 27 February 2026*
*Files modified: `src/modules/country-code/countryCodeRoutes.js`, `src/app.js`*
