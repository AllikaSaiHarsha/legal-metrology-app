// EAS runs this before installing dependencies, so use only Node built-ins.
const { workspaceOrigin } = require("../services/workspace-origin");
function checkProduction(env) {
  if (env.ROUNDS_CHECK_PRODUCTION !== "1" && env.EAS_BUILD_PROFILE !== "production") return;
  const raw = env.EXPO_PUBLIC_WEB_API_URL || "";
  const origin = workspaceOrigin(raw, false);
  if (origin !== raw.replace(/\/$/, "") || env.EXPO_PUBLIC_ROUNDS_DEMO !== "0") {
    throw new Error("Set EXPO_PUBLIC_WEB_API_URL to the approved HTTPS web origin and disable demo mode for production.");
  }
}
if (require.main === module) checkProduction(process.env);
module.exports = { checkProduction };
