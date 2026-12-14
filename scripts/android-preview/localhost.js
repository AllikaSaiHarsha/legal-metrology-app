const { withAndroidManifest, withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");

module.exports = function previewNetwork(config) {
  if (config.android.package !== "com.legalmetrology.roundspreview") throw new Error("Preview APK only");
  const changed = withAndroidManifest(config, mod => {
    const app = mod.modResults.manifest.application[0].$;
    app["android:networkSecurityConfig"] = "@xml/preview_network";
    return mod;
  });
  return withDangerousMod(changed, ["android", async mod => {
    const folder = path.join(mod.modRequest.platformProjectRoot, "app/src/main/res/xml");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "preview_network.xml"), `<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">127.0.0.1</domain>
    <domain includeSubdomains="false">localhost</domain>
  </domain-config>
</network-security-config>`);
    return mod;
  }]);
};
