const dotenv = require("dotenv");
const path = require("path");

// Load .env from root backend directory
dotenv.config({ path: path.join(__dirname, "../../.env") });

module.exports = process.env;
