# Softknack Backend — API Reference

> Complete reference for all endpoints. Covers authentication, request/response shapes, query parameters, error codes, and rate limits.
> For a step-by-step onboarding walkthrough, see [getting-started.md](./getting-started.md).

---

## Table of Contents

1. [Base URL & Global Headers](#1-base-url--global-headers)
2. [Authentication](#2-authentication)
3. [Response Envelope](#3-response-envelope)
4. [Rate Limiting](#4-rate-limiting)
5. [Error Codes Reference](#5-error-codes-reference)
6. [Public Endpoints](#6-public-endpoints)
   - [GET /country-codes](#get-country-codes)
7. [Admin Endpoints](#7-admin-endpoints)
   - [POST /admin/websites](#post-adminwebsites)
   - [GET /admin/websites](#get-adminwebsites)
   - [PUT /admin/websites/:id](#put-adminwebsitesid)
   - [POST /admin/forms](#post-adminforms)
   - [GET /admin/forms](#get-adminforms)
   - [PUT /admin/forms/:source](#put-adminformssource)
   - [DELETE /admin/forms/:source](#delete-adminformssource)
   - [GET /admin/leads](#get-adminleads)
   - [GET /admin/leads/:id](#get-adminleadsid)
8. [Protected Endpoints (API Key)](#8-protected-endpoints-api-key)
   - [POST /lead](#post-lead)
   - [POST /newsletter](#post-newsletter)
   - [POST /newsletter/unsubscribe](#post-newsletterunsubscribe)

---

## 1. Base URL & Global Headers

```
https://your-domain.com
```

All responses are JSON. All request bodies must be `Content-Type: application/json`.
All responses are Gzip-compressed automatically when the client sends `Accept-Encoding: gzip`.

---

## 2. Authentication

There are two separate auth mechanisms — they are never mixed.

| Mechanism | Header | Used by |
|---|---|---|
| **API Key** | `x-api-key: pk_live_<hex>` | All `/lead`, `/newsletter` endpoints |
| **Admin Secret** | `x-admin-secret: <secret>` | All `/admin/*` endpoints |

### API Key (`x-api-key`)

Issued per website via `POST /admin/websites`. The raw key (`pk_live_...`) is shown **once** at creation — it is never stored. Only its SHA-256 hash is kept in the database.

- Attach as: `x-api-key: pk_live_<hex>`
- The key is resolved to a website record which carries: `id`, `name`, `rate_limit`, and per-website `settings` (CRM, email config, registered forms).
- Requests from disallowed origins are rejected with `403 Origin not allowed`.

### Admin Secret (`x-admin-secret`)

A single server-wide secret set via the `ADMIN_SECRET` environment variable. Used only for operator-level provisioning (creating websites, managing forms).

- Attach as: `x-admin-secret: <your-secret>`
- Comparison is done with `crypto.timingSafeEqual` to prevent timing attacks.
- If `ADMIN_SECRET` is not configured, all admin endpoints return `503`.

---

## 3. Response Envelope

All endpoints return a consistent JSON envelope:

### Success

```json
{
  "status": "success",
  "message": "Human-readable summary (optional)",
  "data": { ... }
}
```

### Error

```json
{
  "status": "error",
  "message": "Human-readable error description",
  "code": "MACHINE_READABLE_CODE"
}
```

---

## 4. Rate Limiting

Rate limits are enforced per-website (keyed by `website_id`). Limits are configured when creating a website. Unauthenticated callers fall back to conservative per-IP defaults.

| Endpoint | Default limit (per minute) | Per-website override |
|---|---|---|
| `POST /lead` | 2 req/min (per IP fallback) | `rate_limit` from website settings |
| `POST /newsletter` | 5 req/min | `rate_limit` from website settings |
| `POST /newsletter/unsubscribe` | 5 req/min | `rate_limit` from website settings |
| `POST /admin/websites` | 5 req/min (per IP) | Not overridable |
| `GET /admin/websites` | 5 req/min (per IP) | Not overridable |
| `PUT /admin/websites/:id` | 5 req/min (per IP) | Not overridable |
| `GET /admin/forms` | 10 req/min (per IP) | Not overridable |
| `POST /admin/forms` | 10 req/min (per IP) | Not overridable |
| `PUT /admin/forms/:source` | 10 req/min (per IP) | Not overridable |
| `DELETE /admin/forms/:source` | 10 req/min (per IP) | Not overridable |
| `GET /admin/leads` | 5 req/min (per IP) | Not overridable |
| `GET /admin/leads/:id` | 5 req/min (per IP) | Not overridable |

When exceeded, the response is:

```json
{
  "status": "error",
  "message": "Too many attempts. Please wait 1 minute."
}
```

Rate limit metadata is returned in `RateLimit-*` headers (RFC 6585 standard headers).

---

## 5. Error Codes Reference

| HTTP | `code` | Meaning |
|---|---|---|
| 400 | `INVALID_INPUT` | Validation failed — see `message` for field details |
| 400 | `INVALID_EMAIL` | Email format is invalid |
| 400 | `UNREGISTERED_SOURCE` | `source` not registered via `POST /admin/forms` |
| 400 | `SCHEMA_VIOLATION` | `custom_data` fields don't match the registered form schema |
| 401 | `UNAUTHORIZED` | Missing or invalid `x-api-key` / `x-admin-secret` |
| 403 | — | API key inactive, or origin not in `allowed_origins` |
| 404 | `NOT_FOUND` | Lead not found (or belongs to a different website) |
| 409 | `DUPLICATE_LEAD` | Email or phone already registered |
| 409 | `ALREADY_SUBSCRIBED` | Email already subscribed to this source for this website |
| 409 | `DUPLICATE_WEBSITE` | A website with this name already exists |
| 409 | `FORM_ALREADY_EXISTS` | Form source already registered for this website |
| 503 | `ADMIN_NOT_CONFIGURED` | `ADMIN_SECRET` env var is not set on the server |
| 429 | — | Rate limit exceeded |
| 500 | — | Internal Server Error |

---

## 6. Public Endpoints

These endpoints require **no authentication**.

---

### GET /country-codes

Returns a list of all country dial codes, sorted alphabetically by country name.

**No authentication required.** Supports browser-level caching via `Cache-Control` and `ETag`.

#### Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `search` | string | No | Filter results. Matches against country name (case-insensitive), ISO 2-letter code (case-insensitive), or dial code (e.g. `+91`). Returns all countries when omitted. |

#### Caching Behaviour

| Header | Value | Notes |
|---|---|---|
| `Cache-Control` | `public, max-age=86400` | Browser caches the response for 24 hours |
| `ETag` | MD5 hash of the full list | Sent only on unfiltered (`?search` absent) responses |

- If the client sends `If-None-Match` matching the current `ETag`, the server returns `304 Not Modified` with no body.
- When `?search=` is provided, `ETag` is **not** sent (filtered responses are not cacheable this way).

#### Response Shape

```json
[
  {
    "country": "IN",
    "name": "India",
    "code": "+91",
    "flag": "🇮🇳"
  },
  {
    "country": "US",
    "name": "United States",
    "code": "+1",
    "flag": "🇺🇸"
  }
]
```

| Field | Type | Description |
|---|---|---|
| `country` | string | ISO 3166-1 alpha-2 code (e.g. `"IN"`) |
| `name` | string | Human-readable country name in English |
| `code` | string | International dial code, prefixed with `+` (e.g. `"+91"`) |
| `flag` | string | Flag emoji derived from ISO code |

#### Examples

| Request | Result |
|---|---|
| `GET /country-codes` | All ~245 countries, sorted by name |
| `GET /country-codes?search=ind` | India, Indonesia, British Indian Ocean Territory |
| `GET /country-codes?search=+91` | India |
| `GET /country-codes?search=us` | United States + others containing "us" in name or code |
| `GET /country-codes?search=IN` | India (ISO code match) |

#### Status Codes

| Code | Meaning |
|---|---|
| `200 OK` | Results returned (may be empty array if no match) |
| `304 Not Modified` | Client already has the latest data (ETag matched) |

---

## 7. Admin Endpoints

All admin endpoints require the `x-admin-secret` header. Rate limit: **5–10 req/min per IP** (varies by endpoint).

---

### POST /admin/websites

Creates a new website tenant and generates an API key. The raw API key is returned **once** and never stored — copy it immediately.

#### Request Headers

```
x-admin-secret: <ADMIN_SECRET>
Content-Type: application/json
```

#### Request Body

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `name` | string (max 100) | **Yes** | — | Unique display name for the website |
| `origins` | string[] | No | `["http://localhost:5001"]` | Allowed CORS origins. Each must be a valid origin (scheme + host + optional port, no paths). Use `["*"]` to allow any origin. |
| `rate_limit` | integer (1–10000) | No | `60` | Max API requests per minute for this website's key |
| `settings` | object | No | `{}` | Per-website overrides for CRM and email. Contains two optional keys: `crm` and `email`. Omit entirely to use the server's global env vars. |
| `settings.crm` | object | No | Global env vars | Dedicated Zoho CRM credentials (see below) |
| `settings.email` | object | No | Global env vars | Dedicated SMTP email config (see below) |

**`settings.crm` object:**

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `provider` | string | No | `"zoho"` | CRM provider name |
| `datacenter` | enum | No | `"in"` | Zoho datacenter: `"in"`, `"com"`, `"eu"`, `"com.au"` |
| `client_id` | string | **Yes** (if crm set) | — | Zoho OAuth client ID |
| `client_secret` | string | **Yes** (if crm set) | — | Zoho OAuth client secret |
| `refresh_token` | string | **Yes** (if crm set) | — | Zoho OAuth refresh token |

**`settings.email` object:**

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `host` | string | **Yes** (if email set) | — | SMTP server hostname |
| `port` | integer | No | `587` | SMTP port |
| `secure` | boolean | No | `false` | Use TLS |
| `user` | string | **Yes** (if email set) | — | SMTP username |
| `pass` | string | **Yes** (if email set) | — | SMTP password |
| `from_name` | string | No | — | Display name for outgoing emails |
| `from_address` | string (email) | No | — | From email address |

#### Request Example

```json
{
  "name": "My Marketing Site",
  "origins": ["https://mysite.com", "https://www.mysite.com"],
  "rate_limit": 100,
  "settings": {
    "crm": {
      "datacenter": "in",
      "client_id": "1000.xxx",
      "client_secret": "abc123",
      "refresh_token": "1000.yyy"
    },
    "email": {
      "host": "smtp.mailgun.org",
      "port": 587,
      "user": "postmaster@mysite.com",
      "pass": "smtppassword",
      "from_name": "My Site",
      "from_address": "hello@mysite.com"
    }
  }
}
```

#### Response `201 Created`

```json
{
  "status": "success",
  "message": "Website created. Copy the api_key now — it will not be shown again.",
  "data": {
    "website": {
      "id": 1,
      "website_name": "My Marketing Site",
      "allowed_origins": ["https://mysite.com", "https://www.mysite.com"],
      "rate_limit": 100,
      "is_active": true,
      "settings": { "crm": { ... }, "email": { ... } },
      "created_at": "2026-02-27T10:00:00.000Z"
    },
    "api_key": "pk_live_a1b2c3d4e5f6..."
  }
}
```

> **Important:** `api_key` is shown only once. Store it securely — it cannot be retrieved again.

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 400 | `INVALID_INPUT` | Validation failed (bad origin format, name too long, etc.) |
| 401 | `UNAUTHORIZED` | Missing or wrong `x-admin-secret` |
| 409 | `DUPLICATE_WEBSITE` | A website with this name already exists |
| 503 | `ADMIN_NOT_CONFIGURED` | `ADMIN_SECRET` env var is not set |

---

### GET /admin/websites

Returns all provisioned websites. Does not expose `key_hash` or raw credentials.

#### Request Headers

```
x-admin-secret: <ADMIN_SECRET>
```

#### Response `200 OK`

```json
{
  "status": "success",
  "data": {
    "websites": [
      {
        "id": 1,
        "website_name": "My Marketing Site",
        "allowed_origins": ["https://mysite.com"],
        "rate_limit": 60,
        "is_active": true,
        "created_at": "2026-02-27T10:00:00.000Z"
      }
    ]
  }
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 401 | `UNAUTHORIZED` | Missing or wrong `x-admin-secret` |
| 503 | `ADMIN_NOT_CONFIGURED` | `ADMIN_SECRET` env var is not set |

---

### PUT /admin/websites/:id

Updates an existing website's origins, rate limit, active status, or settings. All fields are optional — send only what needs to change. The in-memory API key cache is busted immediately so changes take effect without a server restart.

#### Request Headers

```
x-admin-secret: <ADMIN_SECRET>
Content-Type: application/json
```

#### Path Parameters

| Parameter | Description |
|---|---|
| `id` | Integer ID of the website to update |

#### Request Body

All fields are optional. At least one must be provided.

| Field | Type | Description |
|---|---|---|
| `origins` | string[] | Replacement list of allowed CORS origins. Use `["*"]` to allow any origin. |
| `rate_limit` | integer (1–10000) | Max API requests per minute |
| `is_active` | boolean | Set to `false` to disable the website's API key |
| `settings` | object | Replacement settings object. Accepts `crm` and `email` sub-objects (same schema as `POST /admin/websites`). **Replaces** the entire settings object. |

#### Request Example

```json
{
  "origins": ["https://mysite.com", "http://localhost:3000"],
  "is_active": true
}
```

#### Response `200 OK`

```json
{
  "status": "success",
  "data": {
    "website": {
      "id": 1,
      "website_name": "My Marketing Site",
      "allowed_origins": ["https://mysite.com", "http://localhost:3000"],
      "rate_limit": 60,
      "is_active": true,
      "settings": {},
      "created_at": "2026-02-27T10:00:00.000Z",
      "updated_at": "2026-03-20T11:00:00.000Z"
    }
  }
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 400 | `INVALID_INPUT` | No fields provided, or invalid field values |
| 401 | `UNAUTHORIZED` | Missing or wrong `x-admin-secret` |
| 404 | `NOT_FOUND` | Website ID does not exist |
| 503 | `ADMIN_NOT_CONFIGURED` | `ADMIN_SECRET` env var is not set |

---

### POST /admin/forms

Registers a new form source for a website. The `source` value must be used as the `source` field in `POST /lead`. Leads submitted with an unregistered source are rejected.

#### Request Headers

```
x-admin-secret: <ADMIN_SECRET>
Content-Type: application/json
```

#### Request Body

| Field | Type | Required | Description |
|---|---|---|---|
| `website_id` | integer | **Yes** | The ID of the website to register this form under |
| `source` | string (max 50) | **Yes** | Unique identifier for this form. Alphanumeric, hyphens, underscores only. No spaces. |
| `label` | string (max 255) | No | Human-readable display name (defaults to `source` value) |
| `fields` | Field[] | No | Custom schema fields for `custom_data` (max 50 fields). See Field object below. |

**Field object:**

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `key` | string (max 50) | **Yes** | — | Field key used in `custom_data` |
| `type` | enum | **Yes** | — | Data type: `"text"`, `"integer"`, `"float"`, `"boolean"`, `"jsonb"` |
| `label` | string (max 255) | **Yes** | — | Display label for this field |
| `required` | boolean | No | `false` | Whether this field is required in `custom_data` |

> **Core fields** (`firstName`, `lastName`, `email`, `phone`, `country_code`) are auto-injected into every registered form schema. You do not define them in `fields` — they are handled by the lead submission validation automatically.

#### Request Example

```json
{
  "website_id": 1,
  "source": "contact-form",
  "label": "Contact Form",
  "fields": [
    { "key": "training_interest", "type": "boolean", "label": "Interested in Training?", "required": false },
    { "key": "budget",            "type": "integer",  "label": "Budget (USD)",             "required": false }
  ]
}
```

#### Response `201 Created`

```json
{
  "status": "success",
  "message": "Form source 'contact-form' registered for 'My Marketing Site'.",
  "data": {
    "source": "contact-form",
    "website_id": 1,
    "website": "My Marketing Site",
    "schema": {
      "label": "Contact Form",
      "core_fields": [
        { "key": "firstName",    "type": "text",  "label": "First Name",    "required": true },
        { "key": "lastName",     "type": "text",  "label": "Last Name",     "required": true },
        { "key": "email",        "type": "email", "label": "Email Address", "required": true },
        { "key": "phone",        "type": "text",  "label": "Phone Number",  "required": true },
        { "key": "country_code", "type": "text",  "label": "Country Code",  "required": false, "default": "+91" }
      ],
      "fields": [
        { "key": "training_interest", "type": "boolean", "label": "Interested in Training?", "required": false },
        { "key": "budget",            "type": "integer",  "label": "Budget (USD)",            "required": false }
      ]
    }
  }
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 400 | `INVALID_INPUT` | Validation failed (invalid source name, unknown field type, etc.) |
| 401 | `UNAUTHORIZED` | Missing or wrong `x-admin-secret` |
| 409 | `FORM_ALREADY_EXISTS` | A form with this `source` is already registered for this website |

---

### GET /admin/forms

Lists all registered form sources and their schemas for a given website.

#### Request Headers

```
x-admin-secret: <ADMIN_SECRET>
```

#### Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `website_id` | integer | **Yes** | The ID of the website whose forms to list |

#### Request Example

```
GET /admin/forms?website_id=1
```

#### Response `200 OK`

```json
{
  "status": "success",
  "data": {
    "website_name": "My Marketing Site",
    "forms": {
      "contact-form": {
        "label": "Contact Form",
        "core_fields": [ ... ],
        "fields": [
          { "key": "training_interest", "type": "boolean", "label": "Interested in Training?", "required": false }
        ]
      },
      "webinar-signup": {
        "label": "Webinar Signup",
        "core_fields": [ ... ],
        "fields": []
      }
    }
  }
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 400 | `INVALID_INPUT` | `website_id` is missing or not an integer |
| 401 | `UNAUTHORIZED` | Missing or wrong `x-admin-secret` |
| 404 | `NOT_FOUND` | Website ID does not exist |

---

### PUT /admin/forms/:source

Updates the `label` and/or `fields` schema of an existing registered form. At least one of `label` or `fields` must be provided.

#### Request Headers

```
x-admin-secret: <ADMIN_SECRET>
Content-Type: application/json
```

#### Path Parameters

| Parameter | Description |
|---|---|
| `source` | The source identifier of the form to update |

#### Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `website_id` | integer | **Yes** | The ID of the website that owns this form |

#### Request Body

| Field | Type | Required | Description |
|---|---|---|---|
| `label` | string (max 255) | No* | New display label for the form |
| `fields` | Field[] | No* | Replacement field schema (max 50 fields). **Replaces** the existing fields entirely. |

*At least one of `label` or `fields` must be provided.

#### Request Example

```
PUT /admin/forms/contact-form?website_id=1
```

```json
{
  "label": "Updated Contact Form",
  "fields": [
    { "key": "training_interest", "type": "boolean", "label": "Interested in Training?", "required": true },
    { "key": "budget",            "type": "integer",  "label": "Budget (USD)",            "required": false },
    { "key": "notes",             "type": "text",     "label": "Additional Notes",         "required": false }
  ]
}
```

#### Response `200 OK`

```json
{
  "status": "success",
  "message": "Form source 'contact-form' updated.",
  "data": {
    "source": "contact-form",
    "website_id": 1,
    "schema": {
      "label": "Updated Contact Form",
      "core_fields": [ ... ],
      "fields": [ ... ]
    }
  }
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 400 | `INVALID_INPUT` | Neither `label` nor `fields` provided, or invalid field definition |
| 401 | `UNAUTHORIZED` | Missing or wrong `x-admin-secret` |
| 404 | `NOT_FOUND` | Form source not found for this website |

---

### DELETE /admin/forms/:source

Unregisters a form source from a website. After deletion, new leads submitted with this `source` will be rejected.

#### Request Headers

```
x-admin-secret: <ADMIN_SECRET>
```

#### Path Parameters

| Parameter | Description |
|---|---|
| `source` | The source identifier of the form to remove |

#### Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `website_id` | integer | **Yes** | The ID of the website that owns this form |

#### Request Example

```
DELETE /admin/forms/contact-form?website_id=1
```

#### Response `200 OK`

```json
{
  "status": "success",
  "message": "Form source 'contact-form' has been removed.",
  "data": {
    "source": "contact-form",
    "website_id": 1
  }
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 400 | `INVALID_INPUT` | `website_id` is missing or not an integer |
| 401 | `UNAUTHORIZED` | Missing or wrong `x-admin-secret` |
| 404 | `NOT_FOUND` | Form source not found for this website |

---

---

### GET /admin/leads

Returns all leads across all websites, or filtered to a single website via the `website_id` query parameter.

#### Request Headers

```
x-admin-secret: <your-secret>
```

#### Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `website_id` | integer | No | Filter leads to a specific website. Omit to return all leads. |

#### Request Example

```
GET /admin/leads?website_id=3
x-admin-secret: your-secret
```

#### Response `200 OK`

```json
{
  "status": "success",
  "data": [
    {
      "id": 42,
      "website_id": 3,
      "first_name": "Ravi",
      "last_name": "Kumar",
      "email": "ravi@example.com",
      "phone": "9876543210",
      "country_code": "+91",
      "source": "contact-form",
      "device_type": "Mobile",
      "ip_address": "203.0.113.45",
      "city": "Mumbai",
      "region": "Maharashtra",
      "country": "IN",
      "timezone": "Asia/Kolkata",
      "latitude": "19.0760",
      "longitude": "72.8777",
      "custom_data": { "training_interest": true },
      "crm_status": null,
      "created_at": "2026-02-27T10:00:00.000Z"
    }
  ]
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 401 | `UNAUTHORIZED` | Missing or wrong `x-admin-secret` |
| 429 | — | Rate limit exceeded |

---

### GET /admin/leads/:id

Returns a single lead by ID. Optionally scope to a specific website for tenant-safe lookups.

#### Request Headers

```
x-admin-secret: <your-secret>
```

#### Path Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `id` | integer | **Yes** | The lead ID |

#### Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `website_id` | integer | No | Scope lookup to a specific website. Returns 404 if the lead belongs to a different website. |

#### Request Example

```
GET /admin/leads/42?website_id=3
x-admin-secret: your-secret
```

#### Response `200 OK`

```json
{
  "status": "success",
  "data": {
    "id": 42,
    "website_id": 3,
    "first_name": "Ravi",
    "last_name": "Kumar",
    "email": "ravi@example.com",
    "phone": "9876543210",
    "country_code": "+91",
    "source": "contact-form",
    "device_type": "Mobile",
    "ip_address": "203.0.113.45",
    "city": "Mumbai",
    "region": "Maharashtra",
    "country": "IN",
    "timezone": "Asia/Kolkata",
    "latitude": "19.0760",
    "longitude": "72.8777",
    "custom_data": { "training_interest": true },
    "crm_status": null,
    "created_at": "2026-02-27T10:00:00.000Z"
  }
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 401 | `UNAUTHORIZED` | Missing or wrong `x-admin-secret` |
| 404 | — | Lead not found, or `website_id` does not match the lead's website |
| 429 | — | Rate limit exceeded |

---

## 8. Protected Endpoints (API Key)

All endpoints in this section require the `x-api-key` header. Requests from origins not in the website's `allowed_origins` are rejected with `403`.

---

### POST /lead

Submits a new lead. The `source` must match a form registered via `POST /admin/forms`. If the form has a custom `fields` schema, the `custom_data` object is validated against it.

#### Request Headers

```
x-api-key: pk_live_<hex>
Content-Type: application/json
Origin: https://yoursite.com
```

#### Request Body

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `firstName` | string (min 2) | **Yes** | — | Lead's first name |
| `lastName` | string (min 1) | **Yes** | — | Lead's last name |
| `email` | string (email) | **Yes** | — | Lead's email address |
| `phone` | string | **Yes** | — | 10-digit phone number. Whitespace is stripped automatically. |
| `country_code` | string | No | `"+91"` | International dial code (e.g. `"+91"`, `"+1"`). Format: `+` followed by 1–3 digits. |
| `source` | string | **Yes** | — | Must match a registered form source for this website |
| `device_type` | string | No | `"Unknown"` | Device type hint from the client (e.g. `"Mobile"`, `"Desktop"`) |
| `custom_data` | object | No | `{}` | Arbitrary key-value data. Validated against the registered form schema if the form has defined `fields`. |

> **Geo-enrichment:** The server automatically resolves `city`, `region`, `country`, `timezone`, `latitude`, and `longitude` from the request IP. These are never required in the request body.

#### Request Example

```json
{
  "firstName": "Ravi",
  "lastName": "Kumar",
  "email": "ravi@example.com",
  "phone": "9876543210",
  "country_code": "+91",
  "source": "contact-form",
  "device_type": "Mobile",
  "custom_data": {
    "training_interest": true,
    "budget": 50000
  }
}
```

#### Response `200 OK`

```json
{
  "status": "success",
  "message": "Lead captured successfully",
  "data": {
    "id": 42,
    "website_id": 1,
    "first_name": "Ravi",
    "last_name": "Kumar",
    "email": "ravi@example.com",
    "phone": "9876543210",
    "country_code": "+91",
    "source": "contact-form",
    "device_type": "Mobile",
    "ip_address": "203.0.113.45",
    "city": "Mumbai",
    "region": "Maharashtra",
    "country": "IN",
    "timezone": "Asia/Kolkata",
    "latitude": "19.0760",
    "longitude": "72.8777",
    "custom_data": { "training_interest": true, "budget": 50000 },
    "crm_status": null,
    "created_at": "2026-02-27T10:00:00.000Z"
  }
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 400 | `INVALID_INPUT` | Missing or invalid required fields |
| 400 | `UNREGISTERED_SOURCE` | `source` is not registered via `POST /admin/forms` |
| 400 | `SCHEMA_VIOLATION` | `custom_data` doesn't match the registered form field schema |
| 401 | — | Missing `x-api-key` |
| 403 | — | Invalid/inactive API key, or request origin not in `allowed_origins` |
| 409 | `DUPLICATE_LEAD` | Email or phone already registered for this website |
| 429 | — | Rate limit exceeded |

---

### POST /newsletter

Subscribes an email to a newsletter list. If the email is already subscribed to a different source, the source is appended to their subscription list. Re-subscribing after unsubscribing is allowed (status resets to `subscribed`).

#### Request Headers

```
x-api-key: pk_live_<hex>
Content-Type: application/json
Origin: https://yoursite.com
```

#### Request Body

| Field | Type | Required | Description |
|---|---|---|---|
| `email` | string (email) | **Yes** | Email address to subscribe |
| `source` | string | No | Newsletter list or interest identifier (e.g. `"blog"`, `"promotions"`) |

#### Request Example

```json
{
  "email": "subscriber@example.com",
  "source": "blog"
}
```

#### Response `200 OK`

```json
{
  "status": "success",
  "message": "Subscribed successfully",
  "data": {
    "id": 7,
    "website_id": 1,
    "email": "subscriber@example.com",
    "status": "subscribed",
    "source": ["blog"],
    "unsubscribe_token": "a3f8c...",
    "unsubscribed_at": null,
    "created_at": "2026-02-27T10:00:00.000Z"
  }
}
```

> A welcome email is sent asynchronously using the website's configured SMTP settings. This is fire-and-forget — a failed email send does not affect the API response.

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 400 | `INVALID_EMAIL` | Email is not a valid address |
| 401 | — | Missing `x-api-key` |
| 403 | — | Invalid/inactive API key, or origin not allowed |
| 409 | `ALREADY_SUBSCRIBED` | Email is already subscribed to this specific `source` for this website |
| 429 | — | Rate limit exceeded |

---

### POST /newsletter/unsubscribe

Unsubscribes a user using the token from their welcome email. The token is scoped to the website — a token from one website cannot affect subscribers on another.

#### Request Headers

```
x-api-key: pk_live_<hex>
Content-Type: application/json
```

#### Request Body

| Field | Type | Required | Description |
|---|---|---|---|
| `token` | string | **Yes** | The `unsubscribe_token` value from the subscriber record (delivered in the welcome email) |

#### Request Example

```json
{
  "token": "a3f8c9d2e1b5f7..."
}
```

#### Response `200 OK`

```json
{
  "status": "success",
  "message": "Unsubscribed successfully",
  "data": {
    "id": 7,
    "website_id": 1,
    "email": "subscriber@example.com",
    "status": "unsubscribed",
    "source": ["blog"],
    "unsubscribed_at": "2026-02-27T11:00:00.000Z"
  }
}
```

#### Error Cases

| Status | Code | Cause |
|---|---|---|
| 400 | `INVALID_INPUT` | `token` is missing |
| 401 | — | Missing `x-api-key` |
| 403 | — | Invalid/inactive API key |
| 404 | `INVALID_TOKEN` | Token not found or belongs to a different website |
| 429 | — | Rate limit exceeded |

---

## Appendix: Quick Setup Checklist

1. Set `ADMIN_SECRET` env var to a long random string.
2. Set `CORS_ORIGINS` env var to a comma-separated list of allowed origins (or `*` for dev).
3. `POST /admin/websites` → note the `id`, copy the returned `api_key` immediately.
4. `POST /admin/forms` → register at least one form source for the website.
5. Use `x-api-key` on all `/lead` and `/newsletter` requests from the frontend.
6. Send any custom form fields nested inside `custom_data` in the `POST /lead` body.
7. (Optional) Set `settings.crm` and `settings.email` on website creation for CRM sync and welcome emails.

For a full walkthrough with examples, see [getting-started.md](./getting-started.md).

---

*Document created: 27 February 2026 — Last updated: March 2026*
*Covers: `app.js`, `countryCodeRoutes.js`, `websiteRoutes.js`, `formRoutes.js`, `leadRoutes.js`, `newsletterRoutes.js`*
