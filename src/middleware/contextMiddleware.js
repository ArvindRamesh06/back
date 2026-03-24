const { asyncLocalStorage } = require('../config/context');

const contextMiddleware = (req, res, next) => {
    const store = new Map();
    asyncLocalStorage.run(store, () => {
        next();
    });
};

module.exports = contextMiddleware;
