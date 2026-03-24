module.exports = {
    coverageProvider: "v8",
    collectCoverage: true,
    coverageReporters: ["lcov", "text-summary"],
    testEnvironment: "node",
    // Explicitly tell Jest which files to measure coverage on.
    // This prevents test files themselves from appearing in the LCOV report,
    // which was causing SonarQube to flag missing coverage on *.test.js files.
    collectCoverageFrom: [
        "src/**/*.js",
        "!src/**/*.test.js",
        "!src/**/*.spec.js",
        "!**/node_modules/**"
    ]
};