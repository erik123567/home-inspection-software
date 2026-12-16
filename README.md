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

## Switching over, scheduling and the office

- **CSV imports.** Clients & agents → Import CSV takes exports from ISN, Spectora or any spreadsheet. A template's "Import comments (CSV)" loads a comment library (section, item, title, comment, category, cost). Both show a preview with a dry run first and never duplicate.
- **Drag to reschedule** on the week calendar. It warns about overlaps and time off and can send the "When the time changes" message. Reminders follow the new time.
- **Calendar feed.** Settings → Your calendar feed gives each person a private iCalendar link (office staff can also get everyone's jobs).
- **Review requests** go out 2 days after the inspection once a review link is set in Settings.
- **Booking widget.** Settings has embed code for the booking form (iframe that sizes itself) and a "Book an inspection" button.
- **Reports** (owners and office): booked and collected revenue, referring agents and agencies, services, booking sources, inspector pay (set per person in Settings), unpaid finished jobs, and a CSV export.

## More AI in the report

All of these use the same Anthropic key and the company's "AI comment suggestions" switch. Nothing AI writes is published without the inspector saving it, except the client Q&A answers, which only draw on the published report.

- **Summary.** "Draft from findings" writes the overview at the top of the report; the inspector edits and saves it.
- **Data plates.** Hover a photo on the web (or long-press it on the phone) → Read data plate. Brand, model, serial and age go into a comment. The age is decoded from the serial only when the brand's format is known. The model is checked against the CPSC recall database (saferproducts.gov, public, no key); a listed model turns the comment into a recommendation with the recall link. Matching is by model text, so treat it as a lead, not a verdict.
- **Photo markup and captions.** Click a photo in the web editor to draw arrows, circles and labels and to get a suggested caption. The markup is drawn on the report and PDF.
- **Change a comment by instruction.** Under each comment: "make it a safety issue, it's by the dryer". On the phone, use the keyboard's microphone.
- **Ask about your report.** Clients and buyer's agents can ask questions on the report page. Answers come only from the report, link to the items used, decline legal or negotiation advice, are limited to 40 a day per inspection, and are listed on the inspection page. Turn it off in Settings.

## Hands-free and rapid-fire capture

- **Hands-free (phone):** start it at the beginning of a walk-through and just talk. The phone
  records in rolling clips (screen stays awake, keeps recording in the background) and photos
  taken from that screen are saved unassigned with their time. On Finish, `/api/ai/capture`
  transcribes the clips, and Claude splits the talk into separate findings, puts each on the
  right report item, matches your comment library (or drafts a comment in your voice), and
  attaches the photos you took while talking about it.
- **Rapid-fire (phone):** shoot every photo first. Then open the talk-through: one photo at a
  time, hold to talk, it moves to the next. Claude sees each photo with what you said about it.
- **Review first:** nothing goes into the report until you add it. The phone has a Findings
  screen ("Add all placed findings", change the item, dismiss); the web report editor shows the
  same suggestions, plus an amber panel for findings Claude couldn't place.
- Sessions live in `capture_sessions`; `/api/cron/ai` retries any that are waiting on uploads.

## Web report

The client and agent web report is interactive: cover photo and home facts, client and agent
contacts, filter pills by category, a sticky section list with counts, finding cards with
photo counts (tap for full text and all photos), a gallery view, dark mode, and a "+" on each
card that adds it to the repair request. "Summary PDF" prints just the cover and summary
(`report.pdf?summary=1`); the full PDF still uses the print layout.

## Reinspections, branding, phone markup

- **Reinspections.** On a job with a report, "Book a reinspection" creates a new job for the same
  property, client, agents and inspector (with a fee or no charge), then you schedule it. Its report
  lists every earlier finding except informational notes; mark each Repaired, Partially repaired,
  Not repaired or Not accessible on the phone or web, and add notes and photos as usual. The client
  report and PDF lead with what's still open.
- **Branding.** Settings → Branding takes a logo and an accent color. They show on the web
  report, PDF, booking page, and a branded HTML version of every email. Replies go to the
  company's email.
- **Phone photo markup.** Tap a photo to draw arrows, circles and labels and add a caption. It
  uses the same format as the web editor, so the markup shows on the report and PDF.

## Attachments, promo codes, agent booking

- **Report attachments.** The report editor takes files (radon results, sewer scope video, WDI
  form). Clients and agents download them from the web report; the PDF lists them.
- **Promo codes.** Services & pricing → Promo codes: percent or dollar off, optional end date and
  use limit. Entered on the booking page, or prefilled with `/book/<company>?code=SPRING25`.
  The discount is priced on the server and goes on the invoice.
- **Agents book from their portal.** "Book an inspection for a client" opens booking with the
  agent filled in and tied to their existing contact; the job is marked as agent-booked.

## Office: messages, inbox, invoices, calendar

- **Messages:** send an email or text from any job or client page, typed or from a template, with merge fields filled in. Every message, automatic or by hand, shows in that job's and client's message history. Emails go out with the company logo and color, and replies go to the company email.
- **Inbox:** texts clients and agents send back show up in the Inbox as conversations, with an unread count in the menu. Reply right there. A client who texts STOP stops getting texts. Needs the Twilio webhook (see the go-live guide).
- **Invoices:** add, change or remove invoice lines on the job (a negative amount is a discount). Totals and the job price update. Record payments, refund all or part of one (card payments refund to the card through Stripe), and email or text the client a pay-online link. Clients get an invoice or receipt page and PDF from their link.
- **Calendar:** month view next to the week view, plus a list of booked jobs that still need a time.
- **Service area:** list the ZIP codes you serve in Settings (a trailing * covers a range, like 212*). Online booking turns away addresses outside them.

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
