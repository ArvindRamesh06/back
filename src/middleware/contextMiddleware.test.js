jest.mock("../config/context", () => ({
    asyncLocalStorage: {
        run: jest.fn((store, cb) => cb())
    }
}));

const { asyncLocalStorage } = require("../config/context");
const contextMiddleware = require("./contextMiddleware");

describe("contextMiddleware", () => {
    it("calls asyncLocalStorage.run with a Map and invokes next()", () => {
        const next = jest.fn();
        const req = {};
        const res = {};

        contextMiddleware(req, res, next);

        expect(asyncLocalStorage.run).toHaveBeenCalledTimes(1);
        const [store] = asyncLocalStorage.run.mock.calls[0];
        expect(store).toBeInstanceOf(Map);
        expect(next).toHaveBeenCalledTimes(1);
    });

    it("calls next inside the run callback", () => {
        const next = jest.fn();
        contextMiddleware({}, {}, next);
        expect(next).toHaveBeenCalled();
    });
});
