
require('dotenv').config({ path: './.env' });
const { Pool } = require('pg');

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
});

async function updateKey() {
    try {
        const query = `
            UPDATE api_keys 
            SET allowed_origins = array_append(allowed_origins, 'https://www.getcamped.com')
            WHERE id = 2 AND NOT ('https://www.getcamped.com' = ANY(allowed_origins))
            RETURNING *;
        `;
        const res = await pool.query(query);
        if (res.rowCount > 0) {
            console.log("SUCCESS: Updated specific key.");
            console.log(JSON.stringify(res.rows[0], null, 2));
        } else {
            console.log("NO CHANGE: Origin might already exist or key not found.");
        }
    } catch (err) {
        console.error(err);
    } finally {
        await pool.end();
    }
}

updateKey();
