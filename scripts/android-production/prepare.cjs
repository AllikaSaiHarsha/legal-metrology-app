// A disposable Expo prebuild checkout. Never pass a keystore into CI.
const fs = require("node:fs");
const { getConfig } = require("expo/config");
const { checkProduction } = require("../check-production.cjs");
const app = getConfig(process.cwd()).exp;
checkProduction(process.env);
if (process.env.GITHUB_ACTIONS !== "true" || process.env.RUNNER_ENVIRONMENT !== "github-hosted" ||
    process.env.ROUNDS_CHECK_PRODUCTION !== "1" ||
    app.name !== "LegalMetrics" || app.android.package !== "com.legalmetrology.app" ||
    app.updates?.enabled !== true || app.updates.requestHeaders?.["expo-channel-name"] !== "production" ||
    app.updates.url !== "https://u.expo.dev/" + app.extra.eas.projectId ||
    app.runtimeVersion.policy !== "appVersion" || app.plugins.includes("./scripts/android-preview/localhost.js")) {
  throw new Error("Expected a production package, production OTA channel and matching EAS project.");
}
const path = "android/app/build.gradle";
const gradle = fs.readFileSync(path, "utf8");
const debugSigner = /(\brelease\s*\{[^{}]*?)signingConfig\s+signingConfigs\.debug\b/g;
if ([...gradle.matchAll(debugSigner)].length !== 1) {
  throw new Error("Inspect the Expo release signing configuration before building.");
}
fs.writeFileSync(path, gradle.replace(debugSigner, "$1signingConfig null"));
console.log("Production OTA runtime", app.version, "Android version code", app.android.versionCode);
