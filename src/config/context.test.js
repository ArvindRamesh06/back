const { asyncLocalStorage, getStore } = require("./context");

describe("context", () => {
    it("getStore returns undefined outside of a run", () => {
        expect(getStore()).toBeUndefined();
    });

    it("provides a store inside asyncLocalStorage.run()", (done) => {
        const store = new Map();
        store.set("clientName", "TestClient");

        asyncLocalStorage.run(store, () => {
            const s = getStore();
            expect(s).toBe(store);
            expect(s.get("clientName")).toBe("TestClient");
            done();
        });
    });
});
