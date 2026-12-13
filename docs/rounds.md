# LegalMetrics Rounds for field officers

Set `EXPO_PUBLIC_WEB_API_URL` to the Next.js origin in the environment. A physical device needs reachable web and evidence endpoints. Android emulator localhost access can use `adb reverse` for each local service port or a configured test hostname. The mobile app uses the same officer account as web.

Install using `npm ci`. Start Metro with `npx expo start`. For camera, SQLite, SecureStore and background synchronization, use an Expo SDK 57 development build on the device. The EAS profiles and channels are unchanged. The native runtime version changes with the app version.

The Scan tab works independently of Visits. Capture a front photo and add any back, side or detail photos. A draft is encrypted on device. Choosing Analyze and sync sends missing photos, obtains one receipt and waits for the shared scorecard. Choosing Save on device while offline keeps the draft ready for a future transfer. Keep the app open for immediate retry. Device background execution is opportunistic. Reconnect and reauthenticate with the same officer account to resume an interrupted transfer. Browser builds support online capture using in-memory drafts.

Download a route with connectivity. Its stop list stays available offline. Directions open the device's maps application using saved shop coordinates. No continuous location access is required.

For a demo build, set `EXPO_PUBLIC_ROUNDS_DEMO=1` and point the build at the separate demo web instance. Use the sample workspace sign-in. Never configure that build against production.

Run `npm run typecheck` and `npx expo-doctor`. Open a saved report in the browser and sign in with the same officer account if its web session has expired.

Run `npm test` to verify receipt replay and result labels. Run the Maestro flow after signing into an isolated development build.
