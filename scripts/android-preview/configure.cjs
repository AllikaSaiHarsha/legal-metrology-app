// This script only edits a disposable GitHub-hosted runner checkout.
const fs = require("node:fs");
const path = require("node:path");
const config = require("../../app.json");
const app = config.expo;
if (
  process.env.GITHUB_ACTIONS !== "true" ||
  process.env.RUNNER_ENVIRONMENT !== "github-hosted" ||
  process.env.EXPO_PUBLIC_ROUNDS_DEMO !== "0" ||
  app.android.package !== "com.legalmetrology.app"
) throw new Error("Expected an isolated preview build with demo services disabled.");

app.name = "LegalMetrics Preview";
app.android.package = "com.legalmetrology.roundspreview";
app.updates = { enabled: false };
delete app.runtimeVersion;
app.plugins.push("./scripts/android-preview/localhost.js");
fs.writeFileSync(path.resolve(__dirname, "../../app.json"), JSON.stringify(config, null, 2) + "\n");
