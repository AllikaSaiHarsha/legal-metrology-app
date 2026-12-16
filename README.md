# LegalMetrics · Field app

Take a package from **photo to reviewed inspection** on a phone. Scan immediately or start from a shop assigned by an administrator. If the connection drops, save the photos on the device and return to the same inspection when it reconnects.

[Field guide](docs/rounds.md) · [Screen gallery](docs/mobile-ui.md) · [APK and OTA releases](docs/releases.md) · [Web dashboard](https://github.com/AllikaSaiHarsha/legal-metrology-web) · [Vision and assessment](https://github.com/AllikaSaiHarsha/legal-metrology-backend)

| Start anywhere | Check the photo | Review a reading |
| --- | --- | --- |
| ![Home and capture shortcuts](docs/mobile/home.png) | ![Inspection panel preview](docs/mobile/preview.png) | ![Review with the source panel](docs/mobile/review.png) |

These previews use fictional records rendered through React Native Web. The [device test log](docs/rounds.md#android-offline-verification) describes what was checked on Android.

## First inspection

1. Sign in with the account your administrator created on the web. Open **Scan**. A visit is optional.
2. Take a clear photo of the front and add the back or any other panel that shows declarations. Check small print in full screen. Label and reorder the photos before saving.
3. Tap **Analyze and sync** online or **Save on device** offline. Check the status at the top of the screen. A server receipt means the package was transferred. Analysis may still be running.
4. Open **History** and select the inspection. Tap a declaration to see its sources. Confirm or correct the reading, add a reason and save the review. Resolve outstanding evidence before finalizing.
5. Choose **Open web report** to view the record in a browser. Sign in there with the same account if prompted.

The mobile and web clients display the same versioned assessment. A blurry photo, a network failure or an unavailable model should trigger a retry or a review. Review the evidence behind a failed declaration before acting on a finding. See [how the nine categories are assessed](https://github.com/AllikaSaiHarsha/legal-metrology-backend/blob/main/docs/assessment.md).

## Where to go

| Area | What you can do |
| --- | --- |
| Dashboard | Launch Camera or Gallery, open recent inspections, see pending work and check synchronization. |
| Visits | Load assigned stops before leaving, use directions where coordinates exist, scan at a stop and complete the visit online. |
| Scan | Add up to 24 panels to a package, inspect a photo, retake it or replace it from the gallery. |
| History | Reopen unfinished work on this phone, search team inspections, page through results and inspect source evidence. |
| Profile | Check account details and open Settings for feedback, gallery copies and app updates. Manage team members on the web. |

## Run from source

Use Node.js 22, npm and a compatible Expo SDK 57 native build. This project uses React Native 0.86 and TypeScript. Install and check the checkout first.

```sh
git clone https://github.com/AllikaSaiHarsha/legal-metrology-app.git
cd legal-metrology-app
npm ci
npm run typecheck
npm test
npx expo-doctor
```

Follow the [local web and storage setup](https://github.com/AllikaSaiHarsha/legal-metrology-web/blob/main/docs/rounds-setup.md). Set `EXPO_PUBLIC_WEB_API_URL` to the web origin and [connect the device](docs/rounds.md#connect-a-device). Run `npx expo start` for Metro. A standalone APK includes its bundle and can start without a development computer.

For UI experiments use the separate Android preview. **Open offline preview** stores sample work locally and never contacts an officer workspace. Use a real sign-in against an isolated test workspace to exercise reconnection, analysis and reporting.

## How the app fits together

| Source | Responsibility |
| --- | --- |
| [App.tsx](App.tsx) and [RoundsApp](screens/RoundsApp.tsx) | Native providers, session changes, navigation, app lifecycle and refresh. |
| [Navigation](components/rounds/Navigation.tsx), [Overview](components/rounds/Overview.tsx) and [Kit](components/rounds/Kit.tsx) | Tabs, status controls, dashboard, settings, typography and interaction feedback. |
| [Scanner](components/rounds/Scanner.tsx) and [Evidence](components/rounds/Evidence.tsx) | Photo order, labels, zoom, highlights, retakes and field review. |
| [Registry](components/rounds/Registry.tsx) | Inspection search, local entries, ordered visits and stop actions. |
| [Workspace validation](services/workspace-origin.js) and [API client](services/rounds-api.ts) | Validate the origin, restore sessions, renew access and call [the v2 API](https://github.com/AllikaSaiHarsha/legal-metrology-web/blob/main/docs/rounds-api.md). |
| [Outbox](services/rounds-outbox.ts) and [background task](services/rounds-background.ts) | Encrypt photos and metadata, resume uploads, cache assignments and record receipts. |

## Before distributing a build

Review the [release checklist](docs/releases.md) for the package identity, signing certificate, channel, runtime and workspace. Keep the existing installation until all real inspections have receipts. Uninstalling or clearing app data can permanently remove unsent work. Never put service credentials into an Expo public variable, screenshot or issue.
