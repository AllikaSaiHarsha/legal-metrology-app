const { checkProduction } = require("../scripts/check-production.cjs");
const env = { ROUNDS_CHECK_PRODUCTION: "1", EXPO_PUBLIC_ROUNDS_DEMO: "0" };
test.each(["", "http://127.0.0.1:3000", "https://localhost", "https://onrender.com",
  "https://user:pass@demo.example.org", "https://web.example.org/api/v2", "https://db.neon.tech"])(
  "production refuses invalid web origin %s", origin => {
    expect(() => checkProduction({ ...env, EXPO_PUBLIC_WEB_API_URL: origin })).toThrow();
  });
test("an HTTPS origin is allowed only without demo, while loopback previews still work", () => {
  const valid = { ...env, EXPO_PUBLIC_WEB_API_URL: "https://web.example.org" };
  expect(() => checkProduction(valid)).not.toThrow();
  expect(() => checkProduction({ ...valid, EXPO_PUBLIC_WEB_API_URL: "https://rounds-test.onrender.com" })).not.toThrow();
  expect(() => checkProduction({ ...valid, EXPO_PUBLIC_WEB_API_URL: "https://129.154.25.16" })).not.toThrow();
  expect(() => checkProduction({ ...valid, EXPO_PUBLIC_WEB_API_URL: "https://169.254.169.254" })).toThrow();
  expect(() => checkProduction({ ...valid, EXPO_PUBLIC_ROUNDS_DEMO: "1" })).toThrow();
  expect(() => checkProduction({ EXPO_PUBLIC_WEB_API_URL: "http://127.0.0.1:3000" })).not.toThrow();
});

test("production keeps the original package and uses only production OTA updates",()=>{
  const configure=require("../app.config.js");
  const config=require("../app.json").expo;
  const previous=process.env;
  try {
    process.env={...previous,...env,EXPO_PUBLIC_WEB_API_URL:"https://web.example.org",EXPO_PUBLIC_ROUNDS_ANDROID_PREVIEW:"0"};
    const result=configure({config});
    expect(result.name).toBe("LegalMetrics");
    expect(result.android.package).toBe("com.legalmetrology.app");
    expect(result.updates.enabled).toBe(true);
    expect(result.updates.checkAutomatically).toBe("ON_LOAD");
    expect(result.updates.requestHeaders["expo-channel-name"]).toBe("production");
    expect(result.updates.url).toBe("https://u.expo.dev/"+result.extra.eas.projectId);
    expect(result.runtimeVersion.policy).toBe("appVersion");
    process.env.EXPO_PUBLIC_ROUNDS_ANDROID_PREVIEW="1";
    expect(()=>configure({config})).toThrow();
  } finally { process.env=previous; }
});
