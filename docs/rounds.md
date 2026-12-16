# Field guide and offline sync

[App overview](../README.md) · [Screen gallery](mobile-ui.md) · [Release guide](releases.md) · [Server setup](https://github.com/AllikaSaiHarsha/legal-metrology-web/blob/main/docs/rounds-setup.md)

## Choose a workspace

| Mode | How to enter | What happens to a photo |
| --- | --- | --- |
| Production | Sign in to the configured HTTPS workspace with an officer account. | Enters that officer's encrypted queue and transfers to the shared workspace on save. |
| Connected Android preview | Confirm the server address and sign in to a test workspace. | Uses the same upload protocol as production. Any successful write affects the selected server. |
| Offline preview | Choose **Open offline preview** in the separate Android preview package. | Stays with the sample inspector on the phone. No session, upload, Gemini call or server score is created. |
| Isolated demonstration | Use a separate demo build with `EXPO_PUBLIC_ROUNDS_DEMO=1` and a dedicated demo server. Choose **Open sample workspace**. | Uses the demo environment. Keep fictional data separate from officer accounts. |
| Browser | Start Expo for web and sign in to an appropriate test environment. | Drafts and photo bytes live in memory. Finish before refreshing or closing the tab. |

**A real offline inspection starts with a real sign-in.** Before going out of coverage, sign in online, refresh Home and load Visits. If an administrator needs to give you access or assign a route, they do that on the web. An assignment is always optional for scanning.

## Connect a device

Set `EXPO_PUBLIC_WEB_API_URL` to the Next.js web origin. The [client](../services/rounds-api.ts) adds `/api/v2` and obtains upload instructions. The phone never needs a database connection or a URL for the Python service.

- **Remote** — use the same HTTPS origin as the dashboard. Omit any API path, query or fragment. The [validator](../services/workspace-origin.js) accepts a public domain or public IPv4 address. The certificate must cover the exact address. The preview adds HTTPS if a scheme is omitted.
- **Production** — the build fixes the server address and disables demo entry. A phone with internet access needs neither USB nor Metro.
- **Preview** — sign out before changing servers. The app remembers the selected origin after sign-in. If older session data has no origin, sign in again. Finish pending transfers against the original server first.

### Local Android with USB

Use the [Compose workspace](https://github.com/AllikaSaiHarsha/legal-metrology-web/blob/main/docs/rounds-setup.md) on the development machine. Start web, storage and analysis there. For a compatible Android preview and a device that has approved USB debugging, run the following from a terminal with Android Platform Tools.

```sh
adb devices
adb reverse tcp:3000 tcp:3000
adb reverse tcp:9000 tcp:9000
adb reverse --list
```

Use `http://localhost:3000` as the preview workspace with `http://localhost:9000` as the local storage endpoint configured on web. The first tunnel carries sign-in and inspection requests. The second carries the signed MinIO transfers. Preserve the exact host and port in each signed URL. If login works but a photo never transfers, check the second tunnel.

For a development checkout, set the public web origin in an untracked local environment file, then start Metro with `npx expo start`. Use a compatible native build for camera, SecureStore, SQLite and background task checks. Only development and preview validation allow explicit loopback HTTP with a port. Check the native network configuration for the build being tested.

After confirming all test receipts, remove the two test mappings with `adb reverse --remove tcp:9000` and `adb reverse --remove tcp:3000`. Local USB testing requires the computer to be reachable for uploads. Reconnect both tunnels after a USB interruption.

## Inspect a package

1. Open **Scan** directly, use a Dashboard shortcut or choose **Scan at this stop** in Visits. Confirm the shop or standalone label on the scanner.
2. Keep all four edges visible. Avoid flash glare, especially over price and dates. Use **Gallery** if camera access is denied. Check the first photo before adding others.
3. Label the panels Front, Back, Side, Nutrition, Top, Base or Detail. Use the move controls to fix the order. Open a panel full screen, zoom and use **Fit** to recenter. Retake a blurred image before saving.
4. Choose **Save on device** offline or **Analyze and sync** online. Open the sync indicator to inspect pending work. An editable draft still needs this explicit save.
5. When connected, open the received inspection in History. A receipt can appear before analysis finishes. For failed analysis use **Retry photo**. Use **Replace photo** if the evidence itself is unreadable.
6. Select a declaration, inspect each available source and review the outcome. A missing observation has no trustworthy highlight. Record a value where appropriate and explain the decision. **Save review** creates a new assessment revision.
7. Use **Save inspection** when the record is ready to finalize. If another person edited it, retain your proposed change, reopen the current revision and compare before resubmitting. Open the web report and verify the revision before sharing.

Owners and administrators can edit. Other officers in the team can consult shared records. Opening a browser report may require a separate web sign-in. Assessment interpretation is documented in the [nine-field guide](https://github.com/AllikaSaiHarsha/legal-metrology-backend/blob/main/docs/assessment.md).

## Visits in the field

Open Visits while online to refresh the ordered list, addresses, expected counts and existing submissions. Native builds retain the last downloaded list. A cached list can be stale if the supervisor has since reassigned a shop. **Directions** uses the device's map app when coordinates are present. Its offline capabilities depend on that app.

For an assigned inspection, the queue keeps the stop ID. When sending, it starts or resumes the visit and attaches the inspection to that visit. Reconnect and confirm the packages appear at the correct stop before choosing **Complete visit**. Keep a blocked submission if the assignment changed and have an administrator check it. Starting a second scan for the same package risks creating a duplicate.

## What the device keeps

The [scanner controller](../screens/RoundsApp.tsx) prepares JPEGs at quality 0.88 and resizes images wider than 2,800 pixels. The manifest describes those prepared bytes. The [native outbox](../services/rounds-outbox.ts) associates each operation UUID with the workspace, team and officer.

| Local state | What it means | Next action |
| --- | --- | --- |
| `draft` | Editable photos, never submitted. | Reopen in History and save explicitly. |
| `saved` | Ready to send, possibly waiting for a retry time. | Reconnect or choose **Sync now**. |
| `uploading` | A transfer was started. | Allow it to resume after interruption. |
| `blocked` | The API returned a condition needing attention. | Resolve the cause and retry manually. |
| `received` | The app recorded the server inspection ID after acknowledgement. | Open the server record to follow analysis and review. |

SQLite `rounds.db` stores encrypted draft and route payloads in `drafts` and `route_cache`. Owner and operation identifiers are lookup keys. Panel files are encrypted separately through Expo Crypto and FileSystem. SecureStore holds the session and device keys. Copies saved to the system gallery fall outside that protection. Turn off gallery copies in Settings when local policy requires it.

**Do not clear data or uninstall to fix a sync error.** Sign back into the same workspace, team and account on the same installation. A second phone can recover server-confirmed panels, while pending work remains on the original device.

### Transfer and retry behavior

1. The client submits the same operation UUID on each attempt. An existing receipt lets it finish locally without resending the photos.
2. The server registers an ordered manifest and returns upload instructions. The phone sends missing bytes with the specified headers. A retry can encounter an existing object. The server still verifies the transfer at commit.
3. Commit records the panels, receipt and job together. The phone persists the server ID and attempts to remove its queued photo files. A replacement follows the existing inspection's panel replacement route.
4. The worker processes the job independently. Reopen the record to fetch its assessment. A lost response during transfer calls for retrying the original operation. A model error after commit calls for retrying analysis.

Launch, foreground and connectivity changes provide sync opportunities. While saved or interrupted uploads are pending, the app checks for eligible work every 12 seconds in the foreground with connectivity. Transient failures back off up to five minutes. API responses 403, 404, 409, 413 and 415 mark an item blocked. Check permissions, assignment, operation conflict, photo size and format respectively. **Sync now** can retry a blocked or delayed item after correction. It skips unsaved drafts.

The [background task](../services/rounds-background.ts) requests a 15-minute minimum interval. The operating system schedules actual runs and may defer them. Bring the app to the foreground to confirm a time-sensitive submission.

## Repeatable verification

Use a test officer, synthetic packaging and an isolated connected workspace. Record the build, package, origin, OS and channel. Keep photos, sign-in details, personal data and signed URLs out of issue reports.

- **Offline restart** — sign in online, disable connectivity, take two photos, save, force-stop and reopen offline. Confirm both panels and their order. Verify there is no server receipt yet.
- **Reconnect** — keep History open, reconnect, then refresh on web. Expect one inspection, one receipt and the same panels. Retry sync and confirm the counts stay unchanged.
- **Session expiry** — interrupt a saved transfer and expire the test session. A different officer should see none of the original device drafts. Restore the same account to resume.
- **Evidence review** — use conflicting prices on two test panels. Both observations should remain visible. Save a reasoned correction, reopen on web and compare the report.
- **Hardware** — check camera permission refusal, gallery fallback, haptics on and off, sound, text scaling, keyboard dismissal, back navigation, zoom and safe areas. Confirm tapping a selected tab keeps its rounded indicator.

Run `npm run typecheck`, `npm test` and `npx expo-doctor`. The [Maestro smoke test](../.maestro/rounds.yaml) targets `com.legalmetrology.app`. Run `maestro test .maestro/rounds.yaml` after signing into an isolated test build with that ID. It checks navigation and entry points. It does not operate the shutter or prove sync recovery. The separate preview ID needs its own test target.

## Android offline verification

On 14 December 2026, an internal ARM64 APK from [26da4cb](https://github.com/AllikaSaiHarsha/legal-metrology-app/commit/26da4cb) ran on a physical Android 17 phone. It had a separate application ID and OTA disabled. A real label photo saved offline survived a force-stop and relaunch with the USB API tunnel disconnected. The isolated account still had zero server inspections before reconnection.

Returning connectivity and the USB tunnel triggered sync. A second read confirmed one inspection, one matching SHA-256 image, one receipt, one completed job and nine fields. The test used local PostgreSQL, private S3-compatible storage and a deterministic vision response. Live inference, OS-scheduled sync and a full phone reboot were outside that test.

The older APK could show empty History until reopened. A subsequent fix refreshes visible results when a receipt arrives and ignores stale responses. The automated suite exercises ordering. Repeat the reconnect test with History open for each release. The [separate cloud checks](https://github.com/AllikaSaiHarsha/legal-metrology-web/blob/main/docs/rounds-parity.md) used generated labels through the API.
