import config from "../app.json";

export const isPreview = config.expo.android.package === "com.legalmetrology.roundspreview";
export const configuredOrigin = process.env.EXPO_PUBLIC_WEB_API_URL?.trim() || "";

// Only the isolated preview can select a server at sign-in. Release builds
// are pinned to the HTTPS origin checked before EAS installs dependencies.
export function workspaceOrigin(input: string, preview: boolean, development = false): string {
  const value = input.trim().replace(/\/$/, "");
  const raw = preview && !value.includes("://") ? "https://" + value : value;
  const invalid = new Error(preview
    ? "Enter the HTTPS device name shown by Tailscale Serve, or a local USB test address."
    : "The workspace address is missing or invalid. Check the app configuration.");
  if (!/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(raw)) throw invalid;
  let url: URL;
  try { url = new URL(raw); } catch { throw invalid; }
  const host = url.hostname;
  const local = /^(?:localhost|127\.0\.0\.1)$/.test(host);
  if ((preview || development) && local && url.protocol === "http:" && url.port) return url.origin;
  if (url.protocol !== "https:" || local || !host.includes(".") || host.endsWith(".") ||
      /(^|\.)(local|localhost|invalid|onrender\.com|neon\.tech|example\.com)$/.test(host) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host)) throw invalid;
  if (preview && (!/^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(host) || url.port)) throw invalid;
  return url.origin;
}
