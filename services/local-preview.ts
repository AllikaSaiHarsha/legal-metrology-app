import { isPreview } from "./workspace";
import type { Officer } from "./rounds-api";

// Only the separately packaged preview has a local workspace. It does not
// issue a session or tokens, call the API, or own a real officer's uploads.
export const previewOwner: Officer | null =
  isPreview
    ? { id: "local-preview", teamId: "preview-f31cedf-r2", name: "Sample Inspector", email: null, role: "inspector" }
    : null;
