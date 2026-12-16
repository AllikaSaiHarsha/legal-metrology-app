import config from "../app.json";

export const isPreview = process.env.EXPO_PUBLIC_ROUNDS_ANDROID_PREVIEW === "1" ||
  config.expo.android.package === "com.legalmetrology.roundspreview";
export const configuredOrigin = process.env.EXPO_PUBLIC_WEB_API_URL?.trim() || "";

// Keep the EAS check and the runtime parser identical. Only the preview
// offers an editable address. Release builds use their configured origin.
export { workspaceOrigin } from "./workspace-origin";
