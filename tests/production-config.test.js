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
