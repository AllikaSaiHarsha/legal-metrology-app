// Plain JS so the EAS pre-install check can run before TypeScript is installed.
function publicIPv4(host) {
  const [a, b, c] = host.split(".").map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}

function workspaceOrigin(input, preview, development = false) {
  const value = input.trim().replace(/\/$/, "");
  const raw = preview && !value.includes("://") ? "https://" + value : value;
  const invalid = new Error(preview
    ? "Enter the server’s HTTPS domain or public IPv4 address, without an API path."
    : "The workspace address is missing or invalid. Check the app configuration.");
  const match = /^https?:\/\/([a-z0-9.-]+)(?::([0-9]{1,5}))?$/i.exec(raw);
  if (!match) throw invalid;
  let url;
  try { url = new URL(raw); } catch { throw invalid; }
  const host = match[1].toLowerCase();
  // Refuse alternate numeric spellings that URL parsers can turn into loopback.
  if (url.hostname !== host || url.port === "0") throw invalid;
  const local = host === "localhost" || host === "127.0.0.1";
  if ((preview || development) && local && url.protocol === "http:" && url.port) return url.origin;
  if (url.protocol !== "https:" || url.port || host.length > 253 || !host.includes(".")) throw invalid;
  if (/^[0-9.]+$/.test(host)) {
    if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) ||
        host.split(".").some(n => String(Number(n)) !== n || Number(n) > 255) || !publicIPv4(host)) throw invalid;
  } else if (host.split(".").some(part => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part)) ||
      (/(^|\.)onrender\.com$/.test(host) && !/^[a-z0-9-]+\.onrender\.com$/.test(host)) ||
      !/\.[a-z]{2,63}$/.test(host) ||
      /(^|\.)(local|localhost|lan|internal|invalid|neon\.tech|example\.com)$/.test(host)) throw invalid;
  return url.origin;
}

module.exports = { workspaceOrigin };
