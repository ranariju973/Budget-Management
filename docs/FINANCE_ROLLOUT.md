# FinKart manual finance rollout

The manual finance migration was applied to the connected Supabase project on 2 December 2026. Verification found 25 legacy income rows migrated with zero amount or date mismatches. The backend successfully read the new dashboard data. The deployed website bundle contains the updated manual dashboard, and the live backend exposes the authenticated income-entry and transaction routes.

## Upgrade the shared database

Sync pending entries in the existing Capacitor app before cutover, including any old monthly-income writes. Keep that app installed while testing the preview.

Apply [002_manual_finance.sql](../backend/migrations/002_manual_finance.sql) to the existing FinKart Supabase project using **SQL Editor → New query → Run**. This file works on the original schema and the earlier email-preview schema. It can be rerun. Alternatively, configure the PostgreSQL session connection string as `DATABASE_URL` in `backend/.env` and run the following from the repository root.

```sh
cd backend
npm ci
npm run migrate:finance
```

Each old monthly total becomes one dated income entry on the first of its month. The original totals remain readable. A migration ledger prevents repeat migrations from recreating deleted entries. The manual history includes previously linked category records. Any pre-existing raw email records stay archived. If you previously enabled forwarding, remove the FinKart filter in Gmail and disable the old Resend webhook.

## Deploy the backend and website

Deploy the Express backend after the SQL migration, followed by the website. Use the existing Supabase and authentication settings. The manual finance features require no Gmail or Resend setup. Keep the current Google OAuth callback for website and mobile sign-in.

From the repository root:

```sh
(cd backend && npm test && npm run test:legacy)
(cd frontend && npm ci && npm run build && npm run test:finance)
(cd mobile && npm ci && npm run typecheck && npm run lint)
```

For browser tests, set `PLAYWRIGHT_CHROME_PATH` to the installed Chrome executable or install Playwright Chromium. Tests use local fixtures.

**Budget balance** is the selected month’s income minus expenses and unpaid lends made in that month. The expense generated when a borrow is repaid counts once. **Today’s credits** include income, new borrowing and repayments received on lends. **Today’s debits** include expenses, new lends and repayments made on borrows. The activity day changes at midnight in India, including while a historical month is selected. For example, borrowing ₹100 adds ₹100 to today’s credits while the budget balance stays the same.

The signed ARM64 test APK is available locally at `artifacts/FinKart-Preview.apk`. Its package signature was verified. Automated backend, browser, Expo lint/typecheck and gesture checks passed. Physical-phone overlay, sensor, permissions and background-sync checks remain pending.

The website's `/FinKart-Preview.apk` download is routed to `frontend/api/android-download.js`, which reads the same public version feed as the app and redirects to the verified APK in the public `android-previews` Supabase Storage bucket. Only release binaries belong in this bucket. Financial records remain separate, and client uploads are not granted. The APK is not committed to Git, so a local copy in `frontend/public/` alone does not publish it through a Git-based Vercel deployment.

## Install the Android preview

Install the standalone **FinKart Preview** APK on an ARM64 Android phone running Android 8 or later. The preview uses package ID `com.budget.app.expo` and installs alongside the existing Capacitor app. A locally built preview uses a development signing key. Use a permanent signing key for store distribution.

Open the avatar menu and choose **Shake, reminders & sync**. Allow display over other apps and notifications, then enable shake. With the screen on, shake twice and choose **Expense**, **Income**, **Borrow** or **Lend**. If you shake on the lock screen, unlock within one minute to continue. The lock screen notification contains no entry details. The date defaults to today and is editable. Income is available from Home and Add. The ongoing notification includes Pause. Open FinKart once after a reboot or force-stop to resume an enabled shortcut.

You can enable **Fingerprint unlock** on the same settings screen. On supported Android devices it protects the saved session when reopening FinKart. A password or Google sign-in remains available through **Sign in another way**.

The popup and the app’s Add screen share a SQLite outbox. Saved entries appear in server totals after sync. Profile shows pending or rejected entries. WorkManager retries temporary failures. Signing back into the original account resumes its queue.

To build a new preview, configure `EXPO_PUBLIC_API_URL` as the deployed HTTPS API base. From `mobile/` run:

```sh
npx expo prebuild --platform android
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK is written to `mobile/android/app/build/outputs/apk/release/app-release.apk`. Verify the package signature with Android SDK `apksigner verify` before publishing. From the repository root, publish using the existing private backend Supabase settings:

```sh
node backend/scripts/publish-android-preview.js mobile/android/app/build/outputs/apk/release/app-release.apk
```

The publisher uploads to an immutable SHA-256 path, downloads the public object to verify its hash, then updates the public release feed. Once the download handler is deployed, new releases become available to app update checks and website downloads together; a separate website deployment is not needed for each APK. No backend credentials are written to the public feed or APK. For a cloud preview use the `preview` build profile in `mobile/eas.json`. The native overlay requires a development build or standalone APK.

## Android update popup

Install FinKart Preview 1.0.2 (build 3) once to enable update prompts. It checks the public `android-updates/latest.json` Storage object at launch and when returning to the foreground, at most once every 15 minutes. A newer Android build shows the installed and available versions with **Update now** and **Later**. Later dismisses that release for the current app session. Offline or invalid responses do not interrupt the app, and the popup stays hidden while fingerprint unlock is required.

For each new release, increment `expo.version` and `expo.android.versionCode` in `mobile/app.json`, rebuild the APK, and run the publisher above. Set `ANDROID_HOME` to your SDK if it is outside its standard location. The publisher reads the actual APK version and verifies its signature before uploading. It rejects downgrades, signing-key changes, and different APKs that reuse a build number. After the uploaded APK's public hash is verified, it publishes the small version manifest. Installed apps and the website download handler can then detect the release without a separate website deployment.

The version manifest contains only public release information; no financial records, account data, or service keys. Only the backend publisher writes it. Update now opens the verified public APK download, and Android handles installation confirmation.

## Physical phone checks

- From another app, trigger the popup, save all three kinds, and check that the previous app is still visible. Verify a repeated shake opens only one popup.
- Turn off networking and save through both the popup and Add. Reopen FinKart, reconnect and verify each entry uploads once. Try a second account while the first has pending entries.
- Check the ongoing Pause action, lock screen, reboot, and revocation of overlay and notification permissions.
- Compare the two dashboards after adding income and settling one borrow and one lend. Check theme, reminder, Google sign-in and a group invite.

### Cloud status and offline mutations (1.0.3)

Apply `backend/supabase/migrations/20261204012552_offline_mutations.sql` before deploying the backend. The additive migration preserves existing records and queues. `/api/health` advertises `offline-mutations-v1` once the compatible API is live. Deploy this backend before the shared UI and APK.

Queued updates and deletes carry `operationId` and `baseRevision`. The server atomically checks the revision and records successful results for retry safety. HTTP 409 preserves the local change for explicit review; temporary failures keep the queue. Existing clients without mutation metadata retain their existing API behavior.

The Android SQLite queue retains its existing schema; mutation metadata is added inside its JSON payload, so no destructive migration or reinstall is needed. Unsent creates can be edited/cancelled locally. Changes queued during uploads depend on the preceding operation's confirmed revision. Routine upload status appears in the header cloud control; notifications use the supplied status plates with native safe-area spacing.

Validation: `node --test frontend/checks/*.test.mjs`, `npm --prefix frontend run test:finance`, `npm --prefix backend test`, and mobile lint/typecheck/update tests. Use the same signing certificate and versionCode 4 for release 1.0.3.

Release 1.0.4 (versionCode 5) additionally resolves queued create dependencies using the API's `_id` field (with `id` compatibility). It supersedes 1.0.3 without changing the signing key.

### FinKart branding and mobile layout (1.0.5, build 6)

The master logo is `frontend/src/design/assets/finkart-logo.svg`. Run `node mobile/scripts/brand-assets.mjs` to derive the compact vector mark and platform-required PNG icons. Expo's app name is FinKart; package ID and signing key remain unchanged. New APK downloads use the FinKart.apk filename while existing download URLs stay compatible.

Daily charts default to the India calendar day, including zero values; historical months default to their last day. Chart summaries have reserved space above plots. Mobile hero fades apply below the existing md breakpoint. Auth success notices are stored natively, delivered on the destination screen, and acknowledged once by the shared Status Toaster.
