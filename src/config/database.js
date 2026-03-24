const { Pool } = require("pg");
require("./env"); // Ensure env vars are loaded

const poolConfig = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: {
            rejectUnauthorized: false, // Required for Render/Neon/etc
        },
    }
    : {
        user: process.env.DB_USER,
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        password: process.env.DB_PASSWORD,
        port: process.env.DB_PORT,
    };

// Debug log to check what we are connecting to
if (process.env.DATABASE_URL) {
    console.log("Using DATABASE_URL for connection.");
} else {
    console.log(`Using individual DB params. Host: ${process.env.DB_HOST}, User: ${process.env.DB_USER}, DB: ${process.env.DB_NAME}`);
}

const pool = new Pool(poolConfig);

module.exports = pool;
