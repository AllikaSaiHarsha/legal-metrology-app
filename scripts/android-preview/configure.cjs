// Assert the same config that Expo prebuild and EAS Update consume.
const { getConfig } = require("expo/config");
const { workspaceOrigin } = require("../../services/workspace-origin");
const app = getConfig(process.cwd()).exp;
if (
  process.env.GITHUB_ACTIONS !== "true" ||
  process.env.RUNNER_ENVIRONMENT !== "github-hosted" ||
  app.android.package !== "com.legalmetrology.roundspreview" ||
  app.updates?.enabled !== true ||
  app.updates.url !== "https://u.expo.dev/" + app.extra.eas.projectId ||
  app.updates.requestHeaders["expo-channel-name"] !== "rounds-preview" ||
  !app.runtimeVersion.startsWith("rounds-preview-")
) throw new Error("Expected an isolated OTA-enabled preview.");
workspaceOrigin(process.env.EXPO_PUBLIC_WEB_API_URL || "", false);
console.log("Validated preview origin and OTA runtime", app.runtimeVersion);
