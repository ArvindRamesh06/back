# Getting Started — Softknack Lead Capture API

> A practical step-by-step guide to onboarding a new website, registering its forms, and capturing leads from your frontend.

---

## Overview

Every website goes through three setup steps before it can capture leads:

```
Step 1 — Provision website   →  POST /admin/websites   (one-time, server-side)
Step 2 — Register forms      →  POST /admin/forms       (once per form, server-side)
Step 3 — Capture leads       →  POST /lead              (every form submission, frontend)
```

Steps 1 and 2 use the **admin secret** and should only ever be called from your server or terminal — never from the browser. Step 3 uses the **website API key** and is called from your frontend.

---

## Prerequisites

| What you need | Where it comes from |
|---|---|
| `ADMIN_SECRET` value | Set as an env var on the server |
| Server base URL | Your deployment (e.g. `https://api.yourdomain.com`) |

For local development, the base URL is `http://localhost:5001`.

---

## Step 1 — Provision the Website

Call `POST /admin/websites` once per client website. This creates a tenant record and returns a **one-time API key** — copy it immediately, it cannot be retrieved again.

### Request

```bash
curl -X POST https://api.yourdomain.com/admin/websites \
  -H "x-admin-secret: YOUR_ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Acme Corp",
    "origins": ["https://acmecorp.com", "https://www.acmecorp.com"],
    "rate_limit": 60
  }'
```

### What each field means

| Field | Required | Default | Notes |
|---|---|---|---|
| `name` | **Yes** | — | Unique display name. Used in logs and form registration messages. |
| `origins` | No | `["http://localhost:5001"]` | Allowed CORS origins. Requests from any other origin are rejected with `403`. Use `["*"]` for dev/server-to-server only. |
| `rate_limit` | No | `60` | Max API requests per minute for this website's key. |
| `settings` | No | `{}` | Optional object with two keys: `crm` and `email`. Omit the whole object to use the server's global env vars for both. See [CRM & Email Config](#optional-with-dedicated-crm-and-email-config) below for all sub-fields. |

### Response

```json
{
  "status": "success",
  "message": "Website created. Copy the api_key now — it will not be shown again.",
  "data": {
    "website": {
      "id": 3,
      "website_name": "Acme Corp",
      "allowed_origins": ["https://acmecorp.com", "https://www.acmecorp.com"],
      "rate_limit": 60,
      "is_active": true,
      "settings": {},
      "created_at": "2026-03-11T09:00:00.000Z"
    },
    "api_key": "pk_live_a1b2c3d4e5f6..."
  }
}
```

> ⚠️ **Save the `api_key` immediately.** Only the SHA-256 hash is stored in the database. The raw key is shown exactly once and cannot be recovered.

**Note down:**
- `data.website.id` → you'll need the **website ID** for Step 2
- `data.api_key` → this is the **API key** your frontend will use in Step 3

---

## Step 2 — Register Form Sources

Before any lead can be submitted, every form/page on the website must be registered. This ties a `source` name (e.g. `"contact-form"`) to an optional custom field schema.

Call `POST /admin/forms` once per form.

### Minimal registration (no custom fields)

If your form only collects the standard contact fields (name, email, phone), register with no `fields`:

```bash
curl -X POST https://api.yourdomain.com/admin/forms \
  -H "x-admin-secret: YOUR_ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "website_id": 3,
    "source": "contact-form",
    "label": "Main Contact Form"
  }'
```

### Registration with custom fields

If your form collects additional data beyond contact info (interest level, budget, quiz result, etc.), declare those fields in the `fields` array:

```bash
curl -X POST https://api.yourdomain.com/admin/forms \
  -H "x-admin-secret: YOUR_ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "website_id": 3,
    "source": "inquiry-form",
    "label": "Product Inquiry Form",
    "fields": [
      { "key": "budget",            "type": "integer", "label": "Budget (USD)",          "required": false },
      { "key": "training_interest", "type": "boolean", "label": "Interested in Training","required": false },
      { "key": "notes",             "type": "text",    "label": "Additional Notes",       "required": false }
    ]
  }'
```

### Field types

| `type` value | Validates as |
|---|---|
| `text` | Any string |
| `integer` | Whole number (e.g. `5`, `100`) |
| `float` | Any number (e.g. `3.14`) |
| `boolean` | `true` or `false` |
| `jsonb` | Any object or array |

### Response

```json
{
  "status": "success",
  "message": "Form source 'inquiry-form' registered for 'Acme Corp'.",
  "data": {
    "source": "inquiry-form",
    "website_id": 3,
    "website": "Acme Corp",
    "schema": {
      "label": "Product Inquiry Form",
      "core_fields": [
        { "key": "firstName",    "type": "text",  "label": "First Name",    "required": true },
        { "key": "lastName",     "type": "text",  "label": "Last Name",     "required": true },
        { "key": "email",        "type": "email", "label": "Email Address", "required": true },
        { "key": "phone",        "type": "text",  "label": "Phone Number",  "required": true },
        { "key": "country_code", "type": "text",  "label": "Country Code",  "required": false, "default": "+91" }
      ],
      "fields": [
        { "key": "budget",            "type": "integer", "label": "Budget (USD)",           "required": false },
        { "key": "training_interest", "type": "boolean", "label": "Interested in Training", "required": false },
        { "key": "notes",             "type": "text",    "label": "Additional Notes",        "required": false }
      ]
    }
  }
}
```

> **Note:** `core_fields` (name, email, phone, country_code) are auto-injected into every form. You never define them in `fields` — they are always required on `POST /lead` regardless of your form schema.

### Common mistakes

| Mistake | Error | Fix |
|---|---|---|
| Submitting a lead before registering its source | `400 UNREGISTERED_SOURCE` | Run `POST /admin/forms` first |
| Using spaces or special chars in `source` | `400 INVALID_INPUT` | Only alphanumeric, hyphens, underscores: `my-form` ✅ |
| Registering the same `source` twice | `409 FORM_ALREADY_EXISTS` | Use `PUT /admin/forms/:source` to update instead |

---

## Step 3 — Capture Leads from the Frontend

With the website provisioned and at least one form registered, your frontend can now submit leads via `POST /lead` using the API key from Step 1.

### Request

```javascript
// JavaScript / fetch
const response = await fetch('https://api.yourdomain.com/lead', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': 'pk_live_a1b2c3d4e5f6...'
  },
  body: JSON.stringify({
    firstName:    'Ravi',
    lastName:     'Kumar',
    email:        'ravi@example.com',
    phone:        '9876543210',
    country_code: '+91',
    source:       'contact-form',     // must match a registered form source
    device_type:  'Mobile'
  })
});
```

### With custom fields

If the form has a registered schema with custom fields, send them nested inside `custom_data`:

```javascript
body: JSON.stringify({
  firstName:    'Priya',
  lastName:     'Patel',
  email:        'priya@example.com',
  phone:        '9123456789',
  country_code: '+91',
  source:       'inquiry-form',
  custom_data: {
    budget:            50000,
    training_interest: true,
    notes:             'Interested in the weekend batch'
  }
})
```

> `custom_data` fields are validated against the schema you registered in Step 2. Unknown keys are rejected with `SCHEMA_VIOLATION`.

### Always-required base fields

These four fields are mandatory on **every** submission, regardless of form source or schema:

| Field | Validation |
|---|---|
| `firstName` | string, min 2 characters |
| `lastName` | string, min 1 character |
| `email` | valid email address |
| `phone` | exactly 10 digits (spaces stripped automatically) |

### Success response

```json
{
  "status": "success",
  "message": "Lead captured successfully",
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
    "city": "Mumbai",
    "region": "Maharashtra",
    "country": "IN",
    "timezone": "Asia/Kolkata",
    "custom_data": {},
    "crm_status": false,
    "created_at": "2026-03-11T09:30:00.000Z"
  }
}
```

> **Geo-enrichment is automatic.** The server resolves `city`, `region`, `country`, `timezone`, `latitude`, and `longitude` from the request IP. You never send these.

---

## Step 4 — Verify Everything Works

### Check the registered forms

```bash
curl "https://api.yourdomain.com/admin/forms?website_id=3" \
  -H "x-admin-secret: YOUR_ADMIN_SECRET"
```

### Test a lead submission end-to-end

```bash
curl -X POST https://api.yourdomain.com/lead \
  -H "x-api-key: pk_live_a1b2c3d4e5f6..." \
  -H "Content-Type: application/json" \
  -H "Origin: https://acmecorp.com" \
  -d '{
    "firstName": "Test",
    "lastName": "User",
    "email": "test@example.com",
    "phone": "9000000001",
    "source": "contact-form"
  }'
```

Expected: `200 OK` with the lead object.

### Common errors and fixes

| Error | Code | Fix |
|---|---|---|
| `Missing x-api-key header` | 401 | Add `x-api-key` header to the request |
| `Origin not allowed` | 403 | Add the request origin to `allowed_origins` via `POST /admin/websites` |
| `Form source '...' is not registered` | 400 `UNREGISTERED_SOURCE` | Register the source with `POST /admin/forms` |
| `Phone must be exactly 10 digits` | 400 `INVALID_INPUT` | Ensure phone has no country code prefix — that goes in `country_code` |
| `This email or phone number is already registered` | 409 `DUPLICATE_LEAD` | Duplicate per `(email/phone, source, website_id)` — each source is independent |
| `'rating' must be an integer` | 400 `SCHEMA_VIOLATION` | Field type mismatch — check the registered schema for this source |

---

## Managing Websites Over Time

### List all provisioned websites

```
GET /admin/websites
x-admin-secret: YOUR_ADMIN_SECRET
```

Use this to find a website's `id` if you don't have it handy.

### Update a website's origins, rate limit, or settings

`PUT` does a **partial update** — only the fields you send are changed. The API key cache is busted immediately so no server restart is needed.

```
PUT /admin/websites/3
x-admin-secret: YOUR_ADMIN_SECRET
Content-Type: application/json
```

```json
{
  "origins": ["https://acmecorp.com", "http://localhost:3000"],
  "rate_limit": 120
}
```

| Field | Description |
|---|---|
| `origins` | Replaces the full allowed origins list |
| `rate_limit` | New requests-per-minute cap |
| `is_active` | `false` disables the website's API key without deleting it |
| `settings` | Replaces the entire `crm`/`email` settings block |

---

## Viewing Captured Leads

### List all leads

```
GET /admin/leads
x-admin-secret: YOUR_ADMIN_SECRET
```

Returns all leads across every website, newest first.

### Filter by website

```
GET /admin/leads?website_id=3
x-admin-secret: YOUR_ADMIN_SECRET
```

Returns only leads that belong to website `3`. Use this when each brand/client has its own website ID.

### Fetch a single lead

```
GET /admin/leads/42
x-admin-secret: YOUR_ADMIN_SECRET
```

Or with tenant scope to prevent accidental cross-website access:

```
GET /admin/leads/42?website_id=3
x-admin-secret: YOUR_ADMIN_SECRET
```

Returns `404` if the lead doesn't exist or belongs to a different website.

---

## Managing Forms Over Time

### List all forms for a website

```bash
curl "https://api.yourdomain.com/admin/forms?website_id=3" \
  -H "x-admin-secret: YOUR_ADMIN_SECRET"
```

### Update a form's label or fields

`PUT` **replaces** the entire `fields` array. Include all fields you want to keep.

```bash
curl -X PUT "https://api.yourdomain.com/admin/forms/inquiry-form?website_id=3" \
  -H "x-admin-secret: YOUR_ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "label": "Updated Inquiry Form",
    "fields": [
      { "key": "budget",  "type": "integer", "label": "Budget (USD)", "required": true },
      { "key": "notes",   "type": "text",    "label": "Notes",        "required": false }
    ]
  }'
```

> **Schema changes are live immediately.** Any lead submitted after the update is validated against the new schema. Existing lead records are unaffected.

### Delete a form source

```bash
curl -X DELETE "https://api.yourdomain.com/admin/forms/inquiry-form?website_id=3" \
  -H "x-admin-secret: YOUR_ADMIN_SECRET"
```

After deletion, leads submitted with this `source` are rejected with `400 UNREGISTERED_SOURCE`. Existing lead records and their `custom_data` are retained in the database.

---

## Optional: With Dedicated CRM and Email Config

If each website needs its own Zoho account and SMTP sender, pass a `settings` object when creating the website. Both `settings.crm` and `settings.email` are fully optional — omit either one and the server falls back to its global environment variables.

### `settings.crm` — Zoho CRM credentials

| Field | Required | Default | Description |
|---|---|---|---|
| `datacenter` | No | `"in"` | Zoho datacenter region: `"in"` (India), `"com"` (US/Global), `"eu"` (Europe), `"com.au"` (Australia) |
| `client_id` | **Yes** | — | Zoho OAuth client ID |
| `client_secret` | **Yes** | — | Zoho OAuth client secret |
| `refresh_token` | **Yes** | — | Zoho OAuth refresh token |

If `settings.crm` is omitted entirely, the server uses `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` env vars.

### `settings.email` — SMTP config

| Field | Required | Default | Description |
|---|---|---|---|
| `host` | **Yes** | — | SMTP server hostname (e.g. `"smtp.mailgun.org"`) |
| `port` | No | `587` | SMTP port |
| `secure` | No | `false` | `true` = TLS, `false` = STARTTLS |
| `user` | **Yes** | — | SMTP login username |
| `pass` | **Yes** | — | SMTP login password |
| `from_name` | No | — | Display name for outgoing emails (e.g. `"Acme Support"`) |
| `from_address` | No | — | Sender email address (e.g. `"support@acmecorp.com"`) |

If `settings.email` is omitted entirely, the server uses `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, etc. env vars.

### Full example

```bash
curl -X POST https://api.yourdomain.com/admin/websites \
  -H "x-admin-secret: YOUR_ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Acme Corp",
    "origins": ["https://acmecorp.com"],
    "rate_limit": 60,
    "settings": {
      "crm": {
        "datacenter":    "in",
        "client_id":     "1000.XXXXXXXX",
        "client_secret": "YYYYYYYY",
        "refresh_token": "ZZZZZZZZ"
      },
      "email": {
        "host":         "smtp.acmecorp.com",
        "port":         587,
        "secure":       false,
        "user":         "notify@acmecorp.com",
        "pass":         "smtppassword",
        "from_name":    "Acme Support",
        "from_address": "support@acmecorp.com"
      }
    }
  }'
```

> You can provide just `settings.crm`, just `settings.email`, or both — they are fully independent.

---

## Optional: Newsletter Subscription

Websites can also capture newsletter subscribers independently of leads.

### Subscribe

```bash
curl -X POST https://api.yourdomain.com/newsletter \
  -H "x-api-key: pk_live_a1b2c3d4e5f6..." \
  -H "Content-Type: application/json" \
  -d '{ "email": "user@example.com", "source": "homepage-footer" }'
```

### Unsubscribe (via token from welcome email)

```bash
curl -X POST https://api.yourdomain.com/newsletter/unsubscribe \
  -H "x-api-key: pk_live_a1b2c3d4e5f6..." \
  -H "Content-Type: application/json" \
  -d '{ "token": "a3f8c9d2e1b5f7..." }'
```

---

## Quick Reference Checklist

Use this checklist every time you onboard a new website:

- [ ] **`POST /admin/websites`** — provision the website, note the `id` and save the `api_key`
- [ ] **`GET /admin/websites`** — verify the website appears in the list
- [ ] **`POST /admin/forms`** — register each form source (one call per form/page)
- [ ] Add `x-api-key` to your frontend form submission handler
- [ ] Verify the request `Origin` header matches one of the registered `allowed_origins`
- [ ] Test with `POST /lead` — confirm `200 OK` and check the lead appears in the database
- [ ] **`GET /admin/leads?website_id=<id>`** — verify the captured lead is visible
- [ ] (Optional) Configure `settings.crm` and `settings.email` for CRM sync and welcome emails

---

*Last updated: March 2026*
*See [api-reference.md](./api-reference.md) for the full endpoint reference.*
