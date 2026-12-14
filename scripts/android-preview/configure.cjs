// This script only edits a disposable GitHub-hosted runner checkout.
const fs = require("node:fs");
const path = require("node:path");
const config = require("../../app.json");
const app = config.expo;
if (
  process.env.GITHUB_ACTIONS !== "true" ||
  process.env.RUNNER_ENVIRONMENT !== "github-hosted" ||
  process.env.EXPO_PUBLIC_WEB_API_URL !== "http://127.0.0.1:3000" ||
  app.android.package !== "com.legalmetrology.app"
) throw new Error("Expected an isolated GitHub runner and the loopback test API.");

app.name = "LegalMetrics Preview";
app.android.package = "com.legalmetrology.roundspreview";
app.updates = { enabled: false };
delete app.runtimeVersion;
app.plugins.push("./scripts/android-preview/localhost.js");
fs.writeFileSync(path.resolve(__dirname, "../../app.json"), JSON.stringify(config, null, 2) + "\n");
