const { AsyncLocalStorage } = require('async_hooks');
const asyncLocalStorage = new AsyncLocalStorage();

const getStore = () => asyncLocalStorage.getStore();

module.exports = {
    asyncLocalStorage,
    getStore
};
