// EAS runs this before installing dependencies, so use only Node built-ins.
function checkProduction(env) {
  if (env.ROUNDS_CHECK_PRODUCTION !== "1" && env.EAS_BUILD_PROFILE !== "production") return;
  const raw = env.EXPO_PUBLIC_WEB_API_URL || "";
  let url;
  try { url = new URL(raw); } catch { /* Fail closed without printing the value. */ }
  if (!url || url.protocol !== "https:" || url.origin !== raw.replace(/\/$/, "") ||
      /(^|\.)(localhost|local|invalid|onrender\.com|neon\.tech|example\.com)\.?$/.test(url.hostname) ||
      /^(?:\[|\d+\.\d+\.\d+\.\d+$)/.test(url.hostname) || !url.hostname.includes(".") ||
      env.EXPO_PUBLIC_ROUNDS_DEMO !== "0") {
    throw new Error("Set EXPO_PUBLIC_WEB_API_URL to the approved HTTPS web origin and disable demo mode for production.");
  }
}
if (require.main === module) checkProduction(process.env);
module.exports = { checkProduction };
