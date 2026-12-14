import config from "../app.json";
import type { Officer } from "./rounds-api";

// Only the separately packaged preview has a local workspace. It does not
// issue a session or tokens, call the API, or own a real officer's uploads.
export const previewOwner: Officer | null =
  config.expo.android.package === "com.legalmetrology.roundspreview" &&
  process.env.EXPO_PUBLIC_WEB_API_URL === "http://127.0.0.1:3000"
    ? { id: "local-preview", teamId: "preview-f31cedf-r2", name: "Sample Inspector", email: null, role: "inspector" }
    : null;
