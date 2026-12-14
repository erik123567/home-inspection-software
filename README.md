# Home inspection software

One app to replace Spectora + ISN: scheduling and online booking, clients and agents,
agreements with e-signature, payments, and (next) an offline mobile app for writing reports
with photos and voice notes, plus web and PDF reports.

Built for one inspection company first (Maryland), and multi-company from day one so it can
be sold to other inspectors later.

## What's here

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js office app, public booking page (`/book/<company>`) and client portal (`/r/<token>`) |
| `apps/mobile` | Expo app for inspectors: offline jobs and reports with photos, video and voice notes |
| `powersync` | Sync rules (what each phone downloads) and a self-hosted service config for local dev |
| `packages/shared` | Pricing rules engine, availability/slot engine, merge fields. Used by web and (soon) mobile |
| `packages/db` | Generated Supabase database types |
| `supabase/migrations` | Postgres schema with row-level security |

## Run it locally

Needs Node 22+, pnpm 10, and Docker.

```bash
pnpm install
pnpm db:start                 # starts local Supabase in Docker, applies migrations
cp apps/web/.env.example apps/web/.env.local
# paste the PUBLISHABLE_KEY and SECRET_KEY printed by `pnpm db:start` into .env.local
pnpm --filter web dev         # http://localhost:3000
```

Create an account at `/login`, set up your company, and you get starter services, pricing
rules, a Maryland (COMAR 09.36.07) report template with a comment library, a pre-inspection
agreement, and booking/reminder message templates. All of it is editable.

Useful scripts: `pnpm test` (engine tests), `pnpm typecheck`, `pnpm lint`, `pnpm db:reset`,
`pnpm db:types` (regenerate `packages/db` types after a migration).

## How the data fits together

Everything hangs off an **inspection**. Booking one (office or online) creates the property,
client and agent records, the inspection with its priced services, the inspector assignment,
an invoice, and a frozen copy of the agreement to sign. Every table carries `company_id`, and
row-level security limits each user to their own company; inspectors only see jobs assigned
to them.

**Report release gate:** the client sees the report only when it is published *and* (if the
company requires it) the agreement is signed *and* the invoice is paid. See
`inspection_release_status()` in the second migration.

## Payments and messages

- **Card payments:** with `STRIPE_SECRET_KEY` set, the client portal shows a "Pay by card" button
  (Stripe Checkout). Payments are recorded by the webhook and again on the success redirect, and
  both paths are safe to repeat. Each company can later get its own Stripe Connect account
  (`companies.stripe_account_id`).
- **Automated messages:** confirmations, reminders, unsigned/unpaid nudges and report-ready
  notices, edited under Settings → Automated messages. Bookings queue messages right away;
  `/api/cron/messages` (every 15 minutes, `vercel.json`) queues time-based ones and sends
  anything due. Without email/SMS keys, messages stay queued, and anything over 24 hours old is
  dropped rather than sent late.

## AI comment suggestions

- **Voice notes:** an inspector records a note on an item in the mobile app. Once the audio
  uploads, the server transcribes it (Deepgram, `DEEPGRAM_API_KEY`) and Claude
  (`ANTHROPIC_API_KEY`, model `claude-opus-5-5`) matches it to the company's own comment
  library. Matches use the library wording unchanged; if nothing fits, Claude drafts a comment in
  the same voice. Suggestions appear on the item, on the phone and on the web, to add or dismiss.
- **Typed notes:** on the web report editor, "Describe what you see" does the same from text.
- The phone asks for matching right after the upload (`/api/ai/voice-notes`); `/api/cron/ai`
  (every 5 minutes) picks up anything missed. Each note is claimed before work starts, so the two
  never double up, and a failing note is retried up to 5 times.
- The library goes in a cached prompt block, so repeated notes for one company mostly pay the
  cached rate. Turn it off per company under Settings.
- Every accept/dismiss is stored on `ai_suggestions.decision`, for measuring and improving matching.

## Repair requests, agent portal, pre-publish checks

- **Repair request builder** (`/r/<token>/repairs`): once the report is released, the buyer picks
  report items to ask the seller to repair, replace, evaluate or credit. Credits default to the middle
  of the comment's cost range. Exports a PDF for the repair addendum. The buyer's agent edits the
  same list from their portal.
- **Agent portal** (`/a/<agent token>`): each agent gets a private link (shown on their contact page
  and used automatically in messages to them, instead of the client's page). It lists their
  inspections with you. Buyer's agents also get the report, PDF and repair request once the client
  can see them. Listing agents see the schedule only. Turn off agent report access per company
  (`companies.agent_report_access`).
- **Before you publish**: the web editor and the phone both run the same checks
  (`@his/shared` `checkReport`): unrated items, deficient items with no comment, serious comments on
  items rated fine, serious comments with no photo, empty or placeholder comments, uploads still
  pending. On the web, "Proofread the report" also has Claude read the whole report for
  contradictions, unclear or overstated wording, missing "who should fix it", and typos.

## Accounts needed to go live

Step-by-step setup: [docs/go-live.md](docs/go-live.md).

- **Supabase** project (database, auth, storage)
- **PowerSync Cloud** (free tier) for mobile offline sync, pointed at the Supabase database, with `powersync/sync-config.yaml`
- **Vercel** (or any Node host) for the web app. The 5- and 15-minute cron jobs need a paid
  Vercel plan; on the free plan, call the two `/api/cron/*` routes from any scheduler instead.
- **Stripe** for online payments
- **Postmark or Resend** for email, **Twilio** for SMS
- **Anthropic** API key for AI comment matching, **Deepgram** for voice-note transcription
- **Apple Developer** and **Google Play** accounts for the mobile app
