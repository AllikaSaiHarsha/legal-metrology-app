// Keep EAS release settings intact. The GitHub APK has a distinct native
// identity and runtime so it can only receive compatible Rounds previews.
module.exports = ({ config }) => {
  const env = process.env;
  if (env.ROUNDS_CHECK_PRODUCTION === "1" || env.EAS_BUILD_PROFILE === "production") {
    require("./scripts/check-production.cjs").checkProduction(env);
    if (env.EXPO_PUBLIC_ROUNDS_ANDROID_PREVIEW === "1" || config.android.package !== "com.legalmetrology.app") {
      throw new Error("Production builds must use the original Android identity.");
    }
    return {
      ...config,
      updates: {
        ...config.updates,
        enabled: true,
        checkAutomatically: "ON_LOAD",
        fallbackToCacheTimeout: 0,
        requestHeaders: { "expo-channel-name": "production" },
      },
    };
  }
  if (env.EXPO_PUBLIC_ROUNDS_ANDROID_PREVIEW !== "1") return config;
  if (env.ROUNDS_CHECK_PRODUCTION === "1" ||
      env.EXPO_PUBLIC_ROUNDS_DEMO !== "0" ||
      config.android.package !== "com.legalmetrology.app") {
    throw new Error("Use an isolated Rounds Android preview environment.");
  }
  return {
    ...config,
    name: "LegalMetrics Preview",
    android: { ...config.android, package: "com.legalmetrology.roundspreview" },
    runtimeVersion: "rounds-preview-" + config.version + "-1",
    updates: {
      ...config.updates,
      enabled: true,
      checkAutomatically: "ON_LOAD",
      fallbackToCacheTimeout: 0,
      requestHeaders: { "expo-channel-name": "rounds-preview" },
    },
    plugins: [...config.plugins, "./scripts/android-preview/localhost.js"],
  };
};
