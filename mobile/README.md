# FinKart Preview (Android)

React Native + Expo SDK 58 with Expo Router. Start with [the rollout guide](../docs/FINANCE_ROLLOUT.md).

- Shared app screens: `../frontend/src/design/`, bundled into the Android app at build time
- Native routes and settings: `src/app/`
- Shared auth, API and theme state: `src/lib/state.tsx`
- Native module: `modules/finkart-native/android/`
- Background shake + overlay: `ShakeService.java`
- Durable account-scoped SQLite queue: `Outbox.java`
- Background sync: `SyncWorker.java`
- Android Keystore token storage: `SessionStore.java`

Use a development build or standalone APK, not Expo Go. The preview application ID differs from the existing Capacitor app so pending entries in that app remain intact.

```sh
npm ci --prefix ../frontend
npm ci
npm run bundle:design
npm run typecheck
npm run lint
npm run android
```

Run `npm run bundle:design` before invoking Gradle directly. The initial screens require the new backend migration before their data endpoints are available. No secrets belong in `EXPO_PUBLIC_*` variables.
