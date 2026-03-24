const winston = require('winston');
const path = require('path');
const { getStore } = require('./context');

const logFormat = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format((info) => {
        const store = getStore();
        if (store) {
            const clientId = store.get('clientId');
            const clientName = store.get('clientName');
            if (clientName) {
                info.message    = `[Client: ${clientName}] ${String(info.message)}`;
                info.clientId   = clientId;
                info.clientName = clientName;
            }
        }
        return info;
    })(),
    winston.format.json()
);

const logger = winston.createLogger({
    level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    format: logFormat,
    transports: [
        new winston.transports.File({
            filename: path.join(__dirname, '../../logs/error.log'),
            level: 'error'
        }),
        new winston.transports.File({
            filename: path.join(__dirname, '../../logs/warning.log'),
            level: 'warn',
            format: winston.format.combine(
                winston.format((info) => info.level === 'warn' ? info : false)(),
                logFormat
            )
        }),
    ],
});

// Add Info file log ONLY in production to avoid Live Server reload loops in dev
if (process.env.NODE_ENV === 'production') {
    logger.add(new winston.transports.File({
        filename: path.join(__dirname, '../../logs/info.log'),
        level: 'info',
        format: winston.format.combine(
            winston.format((info) => info.level === 'info' ? info : false)(),
            logFormat
        )
    }));
}

// Log to the console in all environments.
// Cloud providers (Render, AWS, Heroku) capture stdout/stderr.
logger.add(new winston.transports.Console({
    format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
            const metaString = Object.keys(meta).length ? JSON.stringify(meta) : '';
            return `${String(timestamp)} [${level}]: ${String(message)} ${metaString}`;
        })
    ),
}));

module.exports = logger;
