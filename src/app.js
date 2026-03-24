const path = require("path");
const express = require("express");
const cors = require("cors");
const compression = require("compression");
const requestLogger = require("./middleware/requestLogger");
const apiKeyValidator = require("./middleware/apiKeyValidator");
const { errorHandler } = require("./middleware/errorHandler");
const leadRoutes = require("./modules/lead/leadRoutes");
const newsletterRoutes = require("./modules/newsletter/newsletterRoutes");
const countryCodeRoutes = require("./modules/country-code/countryCodeRoutes");
const formRoutes = require("./modules/form/formRoutes");
const websiteRoutes = require("./modules/website/websiteRoutes");
const adminLeadRoutes = require("./modules/lead/adminLeadRoutes");

const app = express();

// Global Config
app.disable("x-powered-by"); // prevent Express version disclosure
app.set("trust proxy", 1);

app.use(require("./middleware/contextMiddleware"));

// CORS: allowed origins loaded from CORS_ORIGINS env var (comma-separated).
// Defaults to '*' if not set (dev-friendly). Set explicitly in production.
const corsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(",").map(o => o.trim())
    : ["*"];

app.use(cors({
    origin: function (origin, callback) {
        // Allow non-browser requests (curl, server-to-server, mobile apps)
        if (!origin) return callback(null, true);
        if (corsOrigins.includes("*") || corsOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error(`Origin '${origin}' not allowed by CORS`));
    },
    credentials: true
}));

app.use(express.json());
app.use(compression());
app.use(requestLogger);

// Serve Frontend Static Files (BEFORE API Key Validator)
app.use(express.static(path.join(__dirname, "../../frontend")));

// Public routes (no API key required — protected by their own middleware)
app.use("/", countryCodeRoutes); // mounts /country-codes
app.use("/", websiteRoutes);     // mounts /admin/websites  (protected by x-admin-secret)
app.use("/", formRoutes);        // mounts /admin/forms     (protected by x-admin-secret)
app.use("/", adminLeadRoutes);   // mounts /admin/leads     (protected by x-admin-secret)

app.use(apiKeyValidator);

// Protected routes (API key required)
app.use("/", leadRoutes);        // mounts /lead
app.use("/", newsletterRoutes);  // mounts /newsletter

// Error Handler (must be last)
app.use(errorHandler);

module.exports = app;
