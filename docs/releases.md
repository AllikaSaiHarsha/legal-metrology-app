# Android builds and over-the-air updates

[Field setup](rounds.md) · [Build configuration](../app.config.js) · [App identity](../app.json) · [EAS profiles](../eas.json) · [GitHub Actions](https://github.com/AllikaSaiHarsha/legal-metrology-app/actions)

Use a native build for a first install, native libraries, permissions, launcher assets, an incompatible runtime or a new signing identity. Use EAS Update for compatible JavaScript, styling and bundled assets. A documentation change requires neither. A backend change can ship independently if the API and public web origin remain compatible.

## Identify the installation

| Build | Android application ID | Update channel | Runtime |
| --- | --- | --- | --- |
| Production | `com.legalmetrology.app` | `production` | App version from `app.json` |
| GitHub Rounds preview | `com.legalmetrology.roundspreview` | `rounds-preview` | `rounds-preview-<version>-1` |

The two packages can coexist. They have separate local data. Pending inspections cannot move between them. The generic EAS profiles named `development` and `preview` target their own channels. Never assume a build called “preview” receives the GitHub Rounds channel. Inspect the resolved configuration and target branch before publishing.

The app version at the Rounds migration was `1.2.0` with Android version code `2` in source. Read the current values from the candidate being built. EAS uses a remote app version source. Compare the actual package, version code and certificate against the installation being updated.

## Configuration checklist

| Setting | Production | GitHub Rounds preview |
| --- | --- | --- |
| `ROUNDS_CHECK_PRODUCTION` | `1` | Unset |
| `EXPO_PUBLIC_ROUNDS_ANDROID_PREVIEW` | `0` | `1` |
| `EXPO_PUBLIC_ROUNDS_DEMO` | `0` | `0` |
| `EXPO_PUBLIC_WEB_API_URL` | Approved web HTTPS origin | Intended preview workspace origin |
| Repository variable for GitHub builds | `ROUNDS_PRODUCTION_ORIGIN` | `ROUNDS_PREVIEW_ORIGIN` |

Both GitHub workflows fall back to `https://legalmetrics-rounds-harsha.vercel.app`. **The preview can write to the live workspace if you sign in there.** Change the preview origin for isolated tests or use **Open offline preview**. A production build has a fixed origin. The [production check](../scripts/check-production.cjs) validates the origin format and demo flag. Verify the destination yourself as part of review.

GitHub repository variables configure GitHub builds. EAS Update has its own environments. Confirm that the chosen EAS environment and the local app config resolve to the same intended public values before exporting. The `env` block in an EAS Build profile alone is insufficient to configure an OTA. See [Expo environment variables](https://docs.expo.dev/eas/environment-variables/usage/). Public values ship to devices. Store all database, signing, service and AI credentials outside the bundle and repository.

## GitHub build outputs

| Workflow | When it runs | Output |
| --- | --- | --- |
| [Mobile App CI](../.github/workflows/ci.yml) | Pushes to `main` and pull requests targeting `main` | TypeScript, Jest and Expo Doctor results on Node 22 |
| [Android preview APK](../.github/workflows/android-preview.yml) | Manual on `main` or matching app and preview paths on `main` | Installable ARM64 `LegalMetrics-Preview-<short-sha>.apk` retained 14 days |
| [Android production APK](../.github/workflows/android-production.yml) | Manual on `main` or an eligible production build-script change with `[production apk]` | `legalmetrics-production-unsigned` artifact containing `LegalMetrics-unsigned.apk` retained one day |

The production push trigger is restricted to its workflow file and `scripts/android-production/**`. A commit message alone cannot build an ordinary feature change for production. Use **Actions → Android production APK → Run workflow → main** for a reviewed release. The `[skip apk]` marker suppresses both automatic APK jobs on a push. A manual run still builds. These workflows do not publish an OTA or submit an app to a store.

### Verify and install

1. Confirm the repository, commit and successful run in Actions. Download the intended artifact before it expires and compare its SHA-256 with the workflow summary. Use `Get-FileHash -Algorithm SHA256` on Windows or `sha256sum` on Linux. If the artifact is a ZIP, compare the extracted APK.
2. A production artifact is **unsigned**. Use the established offline release signer and the original certificate. Keep signing material on the signing machine. An unsigned APK cannot be installed directly. Record a second digest for the signed file.
3. Verify the signed APK with Android SDK Build Tools. In this example the signer has named the result `LegalMetrics-signed.apk`.

```sh
apksigner verify --verbose --print-certs LegalMetrics-signed.apk
aapt dump badging LegalMetrics-signed.apk
adb devices
```

4. Compare signer fingerprint, package ID, supported ABI and version code. Check pending local work first. With one authorized, compatible device connected, use `adb install -r LegalMetrics-signed.apk` for an in-place update. For the preview use the downloaded signed preview filename.
5. Launch with the USB cable disconnected. Confirm the expected workspace, package branding, account, recent history and access to Settings. Repeat the [offline and reconnect checks](rounds.md#repeatable-verification).

If Android rejects the signature or downgrade, stop. Verify the intended build and recover the matching signing identity. Avoid uninstalling as a workaround while the original installation holds drafts. See [Android's APK signature tools](https://developer.android.com/tools/apksigner).

## Release a compatible OTA

An update follows **project → channel → branch → runtime and platform**. A production bundle must match the native app's capabilities. For any native change, advance the app version or otherwise provide a new compatible runtime, build the APK first and verify the [runtime policy](https://docs.expo.dev/eas-update/runtime-versions/).

### Read-only preflight

Use a clean checkout of the reviewed commit, the intended environment and an authenticated EAS CLI. Confirm free usage headroom in Expo and GitHub before starting a build or release. Inspect the following locally without publishing logs that contain configuration.

```sh
git status --short
git rev-parse HEAD
npm ci
npm run typecheck
npm test
npx expo-doctor
npx expo config --type public
eas whoami
eas project:info
eas channel:view rounds-preview
eas channel:view production
```

Check application ID, update URL, runtime, origin and the channel's linked branch. For production, also run `node scripts/check-production.cjs` with `ROUNDS_CHECK_PRODUCTION=1` and the intended environment configured. Record the last working update group for that platform and runtime.

### Publishing requires a release decision

The following commands change what phones receive. Run only the approved target, after matching its environment to the table above. Test preview separately. Rebuild the JS bundle in the production environment after review.

**Rounds preview only**

```sh
eas update --channel rounds-preview --platform android --environment preview --message "Describe the tested preview change"
```

**Production only**

```sh
eas update --channel production --platform android --environment production --message "Describe the approved release"
```

Record the Git commit, update group ID, channel, runtime, platform, time and test result. See [Expo deployment guidance](https://docs.expo.dev/eas-update/deployment/).

## Verify an update or recover

- Launch the standalone app online. Both Rounds builds check on load with a zero fallback timeout. The cached or embedded version can appear while the next update downloads.
- Go to **Profile → Settings → Check for updates**. When prompted, restart to apply. An ordinary next launch can also apply a downloaded update. Confirm the changed behavior and reopen a saved inspection.
- If no update appears, compare package, runtime, platform, project, channel mapping and network access. Check a real standalone build. Metro serves development code separately.
- If the new JS regresses, pause further publishing. Use the previous compatible source and environment for a reviewed corrective update on the same channel. Recheck with existing drafts before wider use. A native incompatibility needs a matching signed native build.
- Record a reproduction with synthetic data, OS version and the affected release. Never send officer evidence, account tokens or signed upload links in a public issue.
