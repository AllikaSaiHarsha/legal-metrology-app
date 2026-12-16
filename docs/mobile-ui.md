# LegalMetrics on mobile

[Field guide](rounds.md) · [Offline verification](rounds.md#android-offline-verification) · [Release checklist](releases.md)

These images show the React Native screens rendered through React Native Web at 390 × 844 with fictional data, a local label fixture and stand-ins for the network and device APIs. They contain no officer records or phone photographs.

| Home | Inspect a label | Profile |
| --- | --- | --- |
| ![Home with direct camera and gallery shortcuts](mobile/home.png) | ![Photo selection and full-screen preview controls](mobile/preview.png) | ![Profile, preferences and sync](mobile/profile.png) |

| Recent inspections | Assigned visits | Device history offline |
| --- | --- | --- |
| ![Recent inspections and review status](mobile/recent.png) | ![Ordered stop list](mobile/visits.png) | ![Locally saved package](mobile/offline.png) |

| Sign in | Declaration review | Settings |
| --- | --- | --- |
| ![Officer sign in](mobile/login.png) | ![The selected declaration highlights its evidence](mobile/review.png) | ![Haptics, sound and gallery preferences](mobile/settings.png) |

## What to try

- Start with **Camera** or **Gallery** on Home, or choose **Scan** without a visit. Add a second side, tap its label, reorder it and open the photo full screen. Use the zoom controls or pinch and drag on a device. **Fit** recenters the image.
- In **History**, open a local draft to continue it. A draft waits for an explicit save. A saved inspection waits for connectivity and a server receipt. The status button at the top opens sync details. The History dot includes unfinished local work.
- Choose a declaration in a synchronized inspection. The review sheet follows the evidence panel. An uncertain reading stays uncertain until you change the outcome. Enter a reason to save a review.
- Use **Profile → Settings** for haptics, sound, gallery copies and update checks. Selection, camera and notification feedback respect the haptics switch. A gallery copy is outside the encrypted queue.
- From **Visits**, open a stop and start a scan. Use the back button to return to the stop. Standalone scans are always available from Home.

## Visual acceptance checks

| Surface | What to verify on a phone |
| --- | --- |
| Header and tabs | Respect the top inset and system gesture area. The active tab stays rounded. Scan remains reachable with large text. A second tap must leave the tab usable. |
| Home and recent inspections | Long products wrap without covering status. An empty list explains how to start. The most recent receipt refreshes visible History. |
| Evidence | Switch between portrait and landscape labels. Recenter after zooming. Each highlight must stay on its own photo. A missing source must remain explicit. |
| Review | Check the keyboard with a long reason. Read-only users can see the source without edit actions. Retry an unavailable panel separately. |
| Visits | Match saved stop order, location and submitted package count. Reopen the list after turning connectivity off. |
| Profile and Settings | Compare account details with the web account. Toggle haptics, sound and gallery copies individually. Relaunch and confirm the preferences. |
| Accessibility | Check TalkBack or VoiceOver labels, focus order, reduced motion, enlarged text and status text without relying on color. |

For fresh screenshots use a sample workspace, hide address and account details, and label each image with its platform and viewport. Capture offline, error and empty states alongside the happy path.

## Brand assets

The header uses the web app’s Lucide ScanLine, amber on forest green with a Barlow Semi Condensed wordmark. The header and sign-in screen share a bundled raster of that icon. The launcher uses the same path with adaptive icon padding. The [Lucide license](../assets/LICENSE-lucide.txt) accompanies the assets. A new native build is required to apply launcher changes.

## Verification

[GitHub Actions](https://github.com/AllikaSaiHarsha/legal-metrology-app/actions/runs/49324732986) passed TypeScript, the mobile tests and Expo Doctor on the UI revision. Run `npm run typecheck` and `npm test -- --silent`. Component tests exercise tab selection, feedback preferences, recent results, photo recovery, zoom bounds, offline save actions, review defaults and view-only access. The reconnect regression also checks for a late empty response arriving after a receipt.

The previous Android build was inspected on a physical device. The revised screens were checked remotely at 320, 390 and 430 pixels wide. Browser renders and mocked haptic calls cannot verify physical feedback, camera hardware, native gestures or OS insets. Repeat the device checks with this revision before release. Use a test account and an isolated server, and keep real evidence out of screenshots.
