# Going live

Follow these steps in order. Each one says which account it needs and which values to copy where.
Keep every key in the hosting dashboards. Never put one in the repo or in chat.

You'll end up with:

- the web app at a domain like `app.yourcompany.com`, which covers the office, booking, the client and agent portals, and the reports;
- the mobile app in the App Store and Google Play.

| Step | Account | Cost (check current pricing) |
|---|---|---|
| 1 | Supabase | Free tier to start; Pro recommended for daily backups |
| 2 | PowerSync Cloud | Free tier to start |
| 3 | Vercel | Pro plan needed for the 5- and 15-minute background jobs |
| 4 | Stripe | Per-transaction fees |
| 5 | Resend or Postmark (email), Twilio (text) | Usage based |
| 6 | Anthropic and Deepgram (AI) | Usage based |
| 7 | Apple Developer and Google Play | Apple yearly fee, Google one-time fee |

---

## 1. Database: Supabase

1. Create a project at supabase.com. Pick the US East region (closest to Maryland), and save the database password somewhere safe.
2. On your computer, in the repo:
   ```bash
   pnpm install
   npx supabase login
   npx supabase link --project-ref YOUR-PROJECT-REF   # shown in the project URL
   npx supabase db push                              # creates every table, rule and storage bucket
   ```
3. Under **Project Settings → API Keys**, copy:
   - the **project URL**;
   - the **publishable key**;
   - the **secret key**. This one stays on the server only.
4. Under **Authentication → URL Configuration**:
   - set **Site URL** to your web address, for example `https://app.yourcompany.com`;
   - add `https://app.yourcompany.com/auth/confirm` under **Redirect URLs**.
5. Under **Authentication → Emails**, set up custom SMTP. Use the same email provider as step 5 so sign-up and invite emails come from your domain.
6. Create the user PowerSync connects as. In the **SQL Editor**, run this with a long random password:
   ```sql
   create role powersync_role with replication bypassrls login password 'CHANGE-ME';
   grant usage on schema public to powersync_role;
   grant select on all tables in schema public to powersync_role;
   alter default privileges in schema public grant select on tables to powersync_role;
   ```
   You don't need to create the `powersync` publication yourself. The migrations already did that.

## 2. Offline sync: PowerSync Cloud

1. Create an instance at powersync.com.
2. Connect the database:
   - In Supabase, click **Connect**, choose **Direct**, and copy the connection string.
   - In PowerSync, open **Database Connection → Postgres** and paste it into **URI**.
   - Set **Username** to `powersync_role` and **Password** to the password from step 1.6.
   - Click **Test Connection**, then **Save Connection**.
3. Open **Client Auth**, select **Use Supabase Auth**, and click **Save and Deploy**.
4. Open **Sync Streams** and replace the contents with `powersync/sync-config.yaml` from this repo. Click **Validate**, then **Deploy**.
5. Copy the instance URL (`https://<id>.powersync.journeyapps.com`) from **Connect** in the top bar. The mobile app needs it in step 7.

## 3. Web app: Vercel

1. Import the GitHub repo at vercel.com and set **Root Directory** to `apps/web`.
2. Add these environment variables. The full list is in `apps/web/.env.example`.

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | project URL from step 1 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key |
   | `SUPABASE_SECRET_KEY` | secret key |
   | `NEXT_PUBLIC_SITE_URL` | `https://app.yourcompany.com` |
   | `CRON_SECRET` | any long random string |

3. Deploy. Then add your domain under **Settings → Domains**.
4. The two background jobs in `apps/web/vercel.json` start on their own:
   - messages, every 15 minutes;
   - AI voice notes, every 5 minutes.

   These schedules need the Pro plan. On the free plan, use any scheduler to call both `/api/cron/*` addresses with the header `Authorization: Bearer <CRON_SECRET>`.
5. Open the site, create your account, and set up your company. Then go through **Settings**:
   - company details and license number;
   - working hours;
   - your team;
   - services and prices;
   - the agreement text. Have a Maryland attorney review it;
   - your Google review link (for the review request message), and each inspector's pay rate if you want the pay report;
   - copy the booking embed code into your website, and add your calendar feed to Google or Apple Calendar.

## 4. Card payments: Stripe

1. In the Stripe dashboard, copy the **secret key** into Vercel as `STRIPE_SECRET_KEY`.
2. Under **Developers → Webhooks**, add an endpoint:
   - URL: `https://app.yourcompany.com/api/public/stripe/webhook`
   - events: `checkout.session.completed` and `checkout.session.async_payment_succeeded`

   Copy its **signing secret** into Vercel as `STRIPE_WEBHOOK_SECRET`.
3. Redeploy. The client page now shows **Pay by card**. Test it with Stripe's test keys first, then switch to live keys.

## 5. Email and text messages

- **Email** (pick one):
  - Resend: add and verify your domain, then set `RESEND_API_KEY`.
  - Postmark: set `POSTMARK_SERVER_TOKEN`.

  For either one, also set:
  - `EMAIL_FROM`, for example `Your Company <office@yourcompany.com>`;
  - `EMAIL_REPLY_TO`, the inbox where client replies should go.
- **Text messages** (Twilio): buy a local number and set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM_NUMBER`. US carriers require A2P 10DLC registration before business texts are delivered, which can take a few days. Start it early. So clients can text back, open the number in the Twilio console and set **A message comes in** to Webhook, `https://<your site>/api/public/twilio/sms`, HTTP POST. Replies land in the Inbox; a client who texts STOP is opted out of texts. Optionally set `EMAIL_REPLY_TO` to the address that should get email replies (it defaults to the company email in Settings).
- Redeploy, then check the wording of each automated message under **Settings → Automated messages**. Messages queued before the keys were added are not sent late. Anything older than a day is dropped.

## 6. AI comment suggestions (optional)

- `ANTHROPIC_API_KEY` (console.anthropic.com) turns on:
  - matching voice notes and typed notes to your comment library;
  - the AI proofread before publishing.
- `DEEPGRAM_API_KEY` (deepgram.com) turns on transcription of voice notes. Without it, typed notes still work.
- Set a monthly spend limit in both dashboards. Each note is a few cents or less, and your comment library is cached between notes.
- You can turn AI off for the company under **Settings**.

## 7. Mobile app: Apple and Google

1. In `apps/mobile`, set the four `EXPO_PUBLIC_*` values from `.env.example`. Set them as EAS environment variables (`npx eas-cli env:create`) so cloud builds get them.

   | Name | Value |
   |---|---|
   | `EXPO_PUBLIC_SUPABASE_URL` | project URL |
   | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key |
   | `EXPO_PUBLIC_POWERSYNC_URL` | instance URL from step 2 |
   | `EXPO_PUBLIC_WEB_URL` | `https://app.yourcompany.com` |

2. Build a test version and install it on your own phone:
   ```bash
   cd apps/mobile
   npx eas-cli login
   npx eas-cli build --profile development --platform ios   # or android
   ```
   Do a full inspection with airplane mode on, then turn it off and watch everything sync.
3. If you plan to publish under your own name, change the app name and the `com.inspectionhq.app` identifiers in `app.json` first. They can't be changed after the first store release.
4. Build for the stores and submit:
   ```bash
   npx eas-cli build --profile production --platform all
   npx eas-cli submit --platform ios
   npx eas-cli submit --platform android
   ```
   Apple review usually takes a day or two. App Store Connect needs a privacy policy URL, and the app uses the camera, photo library and microphone.

## 8. Before the first real inspection

- [ ] Book a test inspection through your public booking link, as if you were a client.
- [ ] Sign the agreement and pay $1 with a real card, then refund it in Stripe.
- [ ] Confirm the confirmation email and text arrived. Check that the agent's copy links to their agent portal, not the client page.
- [ ] Inspect on the phone (offline for part of it), publish, and open the report and PDF as the client.
- [ ] Build a repair request as the client, then open it from the agent portal.
- [ ] Add your real comment library and cost ranges, and invite your team.
- [ ] Export clients and agents from ISN/Spectora and load them with Clients & agents → Import CSV. Load your comment library the same way from the template page.
- [ ] Drag a test inspection to a new time and check the "new time" email.
- [ ] Read a real data plate (water heater or furnace) and check the age and recall line.
- [ ] Ask the report a question as the client, then see it listed on the inspection page.
