# @yaticorp/wellbeing

Digital Wellbeing for YATICORPX3 — reads Android usage stats (screen time, time per app, unlocks, late-night use) for
the **opt-in, under-18** parent view. **Android only**; the web and iOS implementations are no-ops.

Read only. It never changes anything on the phone. The student grants "Usage access" themselves and can pause or stop
sharing any time — that is the disclosure, and it must stay visible (no hidden tracking).

## Pieces

- `android/.../UsageReader.java` — turns `UsageStatsManager` events into the `/api/wellbeing/sync` shape.
- `android/.../WellbeingPlugin.java` — Capacitor plugin: `checkPermission`, `requestPermission`, `collect`, `start`, `stop`.
- `android/.../SyncWorker.java` — WorkManager job (~every 2 h while on) that collects and POSTs to the saved endpoint.
- `src/` / `dist/` — the JS/TS interface (`registerPlugin('Wellbeing')`).

The app drives it through `src/native/wellbeing.js`; the student screen is `src/wellbeing/StudentWellbeing.jsx`
(`/digital-wellbeing`); the parent view is `src/parent` (served by the server's `src/wellbeing`).

## Build (from `yaticorp-lms-student/`)

```bash
npm install                 # links this file: dependency into node_modules
npx cap sync android        # regenerates capacitor.settings.gradle + app/capacitor.build.gradle (already wired by hand)
npx cap open android        # build/run the APK in Android Studio
```

`PACKAGE_USAGE_STATS` is declared in this plugin's manifest and in the app manifest; it is granted in **Settings →
Usage access**, not by a runtime prompt. `requestPermission()` opens that screen.

## Before release (required)

- **Play Console** — disclose parental/child monitoring, show a clear consent screen (done in `StudentWellbeing.jsx`),
  keep the "sharing is on" indication visible, and complete the Data safety form (collects "App activity / app usage",
  shared with the parent account).
- **Privacy policy** — add that, for students under 18 who opt in, app-usage summaries are shared with the linked
  parent and stored for 7 days.
- **Law (India, DPDP Act)** — monitoring a minor needs verifiable parental consent; confirm the flow with legal before
  launch.
