# Mobile app (inspectors)

Expo (React Native) app for doing inspections in the field, fully offline.

- **Jobs:** your assigned inspections, grouped by day, with directions, access notes and tap-to-call.
- **Report:** starts from the company template on the phone, works with no signal. Rate items,
  pick info fields, add comments from your library (searchable), take photos/video, record voice notes.
- **Sync:** local SQLite kept in sync with Postgres by [PowerSync](https://www.powersync.com).
  Edits upload when there is signal; office edits on the web show up on the phone.
- **Media:** saved to the phone first, uploaded in the background (retries every 30 s).
- **Publish:** needs a connection; waits until every change and photo has uploaded.

## Run it

The app uses native modules (SQLite, camera, audio), so it runs in a **development build**,
not Expo Go.

```bash
cp .env.example .env   # fill in Supabase URL/key, PowerSync URL, web URL
npx expo run:ios       # or: npx expo run:android, or eas build --profile development
```

For local development, `pnpm db:start` then `pnpm sync:start` at the repo root runs Supabase and
a self-hosted PowerSync on `http://localhost:8080`. Sync rules live in `powersync/sync-config.yaml`.
