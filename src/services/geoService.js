const geoip = require("geoip-lite");

function getGeoInfo(ip) {
    let clientIp = ip;
    if (clientIp.startsWith("::ffff:")) {
        clientIp = clientIp.replace("::ffff:", "");
    }

    let geo;
    try {
        geo = geoip.lookup(clientIp) || {};
    } catch {
        // geoip.lookup() can throw on malformed IP strings — treat as unknown
        geo = {};
    }

    return {
        ip_address: clientIp,
        country: geo.country || null,
        region: geo.region || null,
        city: geo.city || null,
        timezone: geo.timezone || null,
        latitude: geo.ll?.[0] || null,
        longitude: geo.ll?.[1] || null
    };
}

module.exports = { getGeoInfo };
