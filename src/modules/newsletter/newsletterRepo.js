const pool = require("../../config/database");

/**
 * Upsert a newsletter subscriber scoped to a specific website.
 *
 * ON CONFLICT target is (email, website_id) — the composite UNIQUE constraint
 * added by migration M-002. This means the same email can subscribe to multiple
 * different websites independently.
 *
 * If the subscriber already exists for this website, their status is reset to
 * 'subscribed' and the source is appended to the array (deduped).
 */
async function addSubscriber(email, token, source = 'newsletter', websiteId = null) {
    const insertQuery = `
        INSERT INTO newsletter_subscribers(website_id, email, status, unsubscribe_token, source)
        VALUES($1, $2, 'subscribed', $3, ARRAY[$4::text])
        ON CONFLICT(email, website_id)
        DO UPDATE SET
            status = 'subscribed',
            unsubscribed_at = NULL,
            -- Only rotate the token when the subscriber is coming back from
            -- 'unsubscribed' state. While already subscribed (e.g. adding a
            -- second source), preserve the existing token so any unsubscribe
            -- links already emailed out continue to work.
            unsubscribe_token = CASE
                WHEN newsletter_subscribers.status = 'unsubscribed' THEN $3
                ELSE newsletter_subscribers.unsubscribe_token
            END,
            source = (
                SELECT array_agg(DISTINCT elem)
                FROM unnest(
                    COALESCE(newsletter_subscribers.source, '{}') || ARRAY[$4::text]
                ) AS elem
            )
        RETURNING *;
    `;

    const result = await pool.query(insertQuery, [websiteId, email, token, source]);
    return result.rows[0];
}

/**
 * Mark a subscriber as unsubscribed by their token.
 *
 * websiteId is optional (the unsubscribe link in emails is a public endpoint
 * with no API key). When provided, the WHERE clause is scoped to that tenant
 * so a token from one website cannot accidentally unsubscribe a row belonging
 * to another. The OR website_id IS NULL clause keeps legacy rows updatable.
 */
async function removeSubscriber(token, websiteId = null) {
    const query = websiteId != null
        ? `UPDATE newsletter_subscribers
           SET status = 'unsubscribed', unsubscribed_at = CURRENT_TIMESTAMP
           WHERE unsubscribe_token = $1 AND (website_id = $2 OR website_id IS NULL)
           RETURNING *;`
        : `UPDATE newsletter_subscribers
           SET status = 'unsubscribed', unsubscribed_at = CURRENT_TIMESTAMP
           WHERE unsubscribe_token = $1
           RETURNING *;`;
    const params = websiteId != null ? [token, websiteId] : [token];
    const result = await pool.query(query, params);
    return result.rows[0];
}

/**
 * Fetch a subscriber scoped to a specific website.
 *
 * When websiteId is provided, the lookup is scoped to that tenant.
 * The OR website_id IS NULL clause preserves backward compat for legacy rows
 * that were inserted before M-002 ran (their website_id is NULL).
 */
async function getSubscriber(email, websiteId = null) {
    const query = websiteId != null
        ? `SELECT * FROM newsletter_subscribers WHERE email = $1 AND (website_id = $2 OR website_id IS NULL)`
        : `SELECT * FROM newsletter_subscribers WHERE email = $1`;
    const params = websiteId != null ? [email, websiteId] : [email];
    const result = await pool.query(query, params);
    return result.rows[0];
}

module.exports = {
    addSubscriber,
    removeSubscriber,
    getSubscriber
};
