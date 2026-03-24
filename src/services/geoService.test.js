jest.mock("geoip-lite");

const geoip = require("geoip-lite");
const { getGeoInfo } = require("./geoService");

const TEST_IP           = "1.2.3.4";          // NOSONAR — test value only, never used in network calls
const TEST_IP_V4_MAPPED = "::ffff:192.168.1.1"; // NOSONAR — test value only, never used in network calls
const TEST_IP_STRIPPED  = "192.168.1.1";       // NOSONAR — test value only, never used in network calls

describe("getGeoInfo", () => {
    beforeEach(() => {
        jest.resetAllMocks();
    });

    it("strips ::ffff: IPv6 prefix from IPv4-mapped addresses", () => {
        geoip.lookup.mockReturnValue({ country: "IN", region: "MH", city: "Mumbai", timezone: "Asia/Kolkata", ll: [19.0760, 72.8777] });
        const result = getGeoInfo(TEST_IP_V4_MAPPED);
        expect(result.ip_address).toBe(TEST_IP_STRIPPED);
        expect(geoip.lookup).toHaveBeenCalledWith(TEST_IP_STRIPPED);
    });

    it("returns geo data when IP lookup succeeds", () => {
        geoip.lookup.mockReturnValue({
            country: "IN", region: "MH", city: "Mumbai",
            timezone: "Asia/Kolkata", ll: [19.076, 72.877]
        });
        const result = getGeoInfo(TEST_IP);
        expect(result.country).toBe("IN");
        expect(result.region).toBe("MH");
        expect(result.city).toBe("Mumbai");
        expect(result.timezone).toBe("Asia/Kolkata");
        expect(result.latitude).toBe(19.076);
        expect(result.longitude).toBe(72.877);
        expect(result.ip_address).toBe(TEST_IP);
    });

    it("returns null fields when IP is not found", () => {
        geoip.lookup.mockReturnValue(null);
        const result = getGeoInfo(TEST_IP);
        expect(result.country).toBeNull();
        expect(result.region).toBeNull();
        expect(result.city).toBeNull();
        expect(result.timezone).toBeNull();
        expect(result.latitude).toBeNull();
        expect(result.longitude).toBeNull();
    });

    it("handles malformed IP gracefully (catch block)", () => {
        geoip.lookup.mockImplementation(() => { throw new Error("bad ip"); });
        const result = getGeoInfo("not-an-ip");
        expect(result.country).toBeNull();
        expect(result.ip_address).toBe("not-an-ip");
    });
});
