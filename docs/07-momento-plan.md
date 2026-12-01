# Momento: random-time experience sampling (plan, not started)

> **Status:** proposed 2026-12-01, **on hold** at the user's request ("save it for later").
> Nothing below is implemented. When it is picked up: answer the open decisions (§6), build on
> `stage`, test on Android and an installed iPhone, then merge to `main`.

## 1. What the user asked for

Today `MOMENTO` is "a dated event" (a birthday, a trip): it stores `eventDate` only, its tick is
not clickable, and it stays on the page until archived (docs/05-line-mapping.md).

The new meaning is an **experience sample**, a snapshot of one instant of the day:

1. At **random times**, only within the hours (and days) the user chooses (not at night), the app
   raises an **alarm**.
2. Answering it creates a Momento **automatically**, with the **exact time** and **where the user
   was**.
3. The user **completes it**: **who they were with** and **how they felt** (plus an optional note).
4. The type's **description and help** change to match (es + en).

## 2. The constraint that shapes the design

A PWA cannot wake itself at a random time while closed: browsers dropped scheduled local
notifications (Notification Triggers). The only reliable alarm is a **Web Push sent by a server**.

- Android: Chrome, installed or not.
- iPhone: only when the app is **installed on the home screen** (iOS 16.4+), after allowing
  notifications.
- A notification cannot read the location. The place is taken **when the user taps it** and the
  app opens: the time saved is the alarm time, the place is where they answer (seconds or minutes
  later).

This reverses three "not used in v1" items in CLAUDE.md: **web push**, **Lambda functions**,
**geolocation** (used only when creating a Momento). Update the Tech Stack and Decisions sections.

## 3. Plan

### 3.1 Data (schema + IndexedDB upgrade + docs/03 in the same change)

- `Activity` (bacuy-y only, like `GROCERY`):
  - `momentAt` (or reuse `eventDate`): the alarm time;
  - `locationLat`, `locationLng`, `locationAccuracy`;
  - `companions: string[]`;
  - `emotionValence` (−1..1), `emotionArousal` (0..1): the same axes as `Feedback`, so the two can
    be compared.
- New model `MomentSchedule` (one per user, read by the server): enabled, window start/end, days of
  the week, alarms per day, IANA time zone.
- New model `PushSubscription` (one per device): endpoint, keys, a device label.
- **Deterministic ids**: `uuidv5("<sub>:momento:<alarm ISO>")`, so a push reaching phone and
  computer creates the same row (works offline, like gratitude). Add to `src/lib/ids.ts` and to
  `scripts/stage-copy/remap.ts` (the PROD → STAGE copy must recompute these ids too).

### 3.2 Capture and completion (useful before alarms exist)

- "Capturar momento" button and the `!momento` mark create a Momento for **now**, with the
  location if allowed.
- **Completion sheet**: who (name chips suggested from earlier entries: "Ana", "solo",
  "familia"…), emotion (the Feedback picker), optional note.
- Local first and synced like every line: works offline.

### 3.3 The alarm

- Settings → "Momentos aleatorios": on/off, window (e.g. 08:00–21:00), days, alarms per day,
  "test now", and enabling notifications per device.
- **Scheduler Lambda** every 5 min (Amplify Gen 2 function `schedule`):
  - the day's random times are derived from `hash(sub, local date)`: no stored state, the same
    user and day always give the same times, always inside the window;
  - sends Web Push (VAPID keys as Amplify secrets); deletes subscriptions that answer 404/410;
  - ≈ 8,600 runs a month: free tier.
- **Service worker**: `push` and `notificationclick` handlers (switch `vite-plugin-pwa` to
  `injectManifest`, or `importScripts` into the generated worker). The tap opens the app, which
  creates the Momento (time from the payload, location from the device) and opens the sheet.

### 3.4 Text, help, tests, release

- New description, e.g. "Un instante de tu día: dónde estabas, con quién y cómo te sentías."
- Update docs/05, the in-app Guide (Help.tsx) and CLAUDE.md.
- Unit tests: random times inside the window, deterministic ids, the sheet; e2e: capture and
  complete.
- STAGE → test on phones → merge to `main`.

## 4. Existing code to reuse

- Emotion picker and keys: `src/components/FeedbackForm.tsx`, `src/services/feedback/emotion.ts`.
- bacuy-x models for later: `EnvironmentState` (lat/lng, emotion), `KnownPlace` (named places
  with a radius), see `../bacuy-x/amplify/data/resource.ts`.
- MOMENTO today: `services/lifecycle/tick.ts` (not clickable), `LinePanel.tsx` (`eventDate`),
  `Help.tsx`, locales `help.types.MOMENTO`.

## 5. Costs and risks

- Lambda and push: within free tier. A place name needs a geocoding service (e.g. Amazon
  Location): small cost.
- iPhone works only installed; notifications must be allowed per device.
- The Amplify account's AppSync limit (50 per region) is unaffected: this adds no new API.

## 6. Open decisions (ask before building)

1. **Alarms per day:** one, or a user-chosen number (e.g. 1–5)?
2. **Unanswered alarm:** discard it (suggested: no real place or feeling), or create a Momento
   with the time only?
3. **Where Momentos live:** suggested: an unfinished one shows at the top of the page until
   completed; completed ones go to a "Momentos" list (own tab or inside the Journal), by day.
4. **Place:** coordinates only (a small 📍 with accuracy), or also a place name (geocoding
   service, small cost)? Later, saved places (Home / Work) could name them for free.
5. **Existing Momentos** (dated events): keep as they are, new fields empty?
