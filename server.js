const logger = require("./src/config/logger");

process.on("uncaughtException", (err) => {
    logger.error("UNCAUGHT EXCEPTION", err);
});

process.on("unhandledRejection", (reason) => {
    logger.error("UNHANDLED PROMISE REJECTION", reason);
});


const app = require("./src/app");
const initializeDatabase = require("./src/config/initDb");

const PORT = process.env.PORT || 5001;

async function startServer() {
    await initializeDatabase();

    const server = app.listen(PORT, () => {
        logger.info(`Backend running on http://localhost:${PORT}`);
    });

    server.on("error", (err) => {
        logger.error("Server Error:", err);
    });

    server.on("close", () => {
        logger.info("Server closed");
    });
}

startServer();