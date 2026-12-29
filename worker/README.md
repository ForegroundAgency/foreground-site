# Foreground API (Cloudflare Worker)

Saves free-audit requests and Cal.com bookings to Brevo. Audit requests also go to a Google Sheet, which emails hello@foregroundagency.com.

| Route | What calls it | What it does |
|---|---|---|
| `POST /api/audit` | The form on `/audit/` (`src/pages/audit/`) | Adds or updates the contact in Brevo, adds them to "Audit requests (all)" plus "Audit: booked a call" or "Audit: video audit" |
| `POST /api/cal-webhook` | Cal.com webhook | Saves booking time, status and the 5 booking answers on the same contact |

Routing rule (same on the site and here): monthly revenue "Under $20K" goes to the video audit. Everyone else books a call.

Texts: Brevo's `SMS` field is only filled for people who tick the opt-in box. `PHONE` always holds the number. Only send texts to contacts with `SMS_OPT_IN = Yes`.

## One-time setup

### 1. Brevo fields and lists (done Dec 19: lists 7, 8, 9)
```bash
BREVO_API_KEY=xkeysib-... node worker/brevo-setup.mjs
```
Copy the three list IDs it prints into `wrangler.toml` under `[vars]`.

### 2. Deploy the Worker
**Easiest: connect GitHub.** Cloudflare > Workers & Pages > Create application > From Git repository > ForegroundAgency/foreground-site. Root directory `worker`, build command blank, deploy command `npx wrangler deploy`. Every merge to main then redeploys it. Add the two secrets below in the Worker's Settings > Variables and Secrets.

Or from a terminal, in this folder:
```bash
npx wrangler login
npx wrangler secret put BREVO_API_KEY        # paste the Brevo key
npx wrangler secret put CAL_WEBHOOK_SECRET   # make up a long random string
npx wrangler deploy
```
The route `foregroundagency.com/api/*` only works when the domain's DNS record has the orange cloud (proxied) on in Cloudflare.

No terminal? In the Cloudflare dashboard: **Workers & Pages > Create > Worker**, name it `foreground-api`, paste `src/index.js`, deploy. Then in the Worker's **Settings**: add the two secrets and the `ALLOWED_ORIGINS`, `LIST_ALL`, `LIST_CALL`, `LIST_VIDEO` variables, and under **Domains & Routes** add `foregroundagency.com/api/*`.

### 3. Cal.com
**Settings > Developer > Webhooks > New**
- Subscriber URL: `https://foreground-api.nauticaharvin17.workers.dev/api/cal-webhook`
- Events: Booking created, Booking rescheduled, Booking cancelled
- Secret: the same string you used for `CAL_WEBHOOK_SECRET`

**Event type > Advanced > Booking questions.** The Worker reads them by identifier, so set these exactly:

| Question | Identifier |
|---|---|
| What's the biggest thing holding back bookings right now? (required) | `blocker` |
| How many more clients a month could you take on? | `capacity` |
| New clients last month (0–10 / 11–25 / 26–50 / 50+) | `new-clients` |
| Which treatment do you want more bookings for? | `treatment` |
| Years in operation (optional) | `years-open` |

### 4. Spreadsheet and email alerts
Do this signed in to the Google account that should own the spreadsheet.
1. Make a new Google Sheet, then open **Extensions > Apps Script**. Replace what's there with everything in `google-sheet.gs` and save.
2. Pick **setup** in the toolbar and press **Run**. Approve the permissions. A test email goes to hello@foregroundagency.com and to your own main address (Gmail hides mail you send to your own alias), and the log shows `SHEET_KEY`.
3. **Deploy > New deployment > Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and copy the web app URL (it ends in `/exec`).
4. In Cloudflare, open **foreground-api > Settings > Variables and Secrets** (not the Build section) and add two secrets: `SHEET_URL` (the web app URL) and `SHEET_KEY`.

"Anyone" is needed so the Worker can reach the script. The script ignores anything sent without the key. After editing the script, use **Deploy > Manage deployments > Edit > New version**, which keeps the same URL.

Until both secrets are set, the Worker skips this step and only saves to Brevo. Once Brevo is removed (step 5), the sheet is required.

### 5. Automated emails (replaces Brevo)
The Sheet script now sends the lead emails from Gmail: V1–V3 for the video route, the booking confirmation, and 01A, Day 2, Day 4 and Day 7 for call leads who don't book. The copy is in `google-sheet-emails.gs`, the same as the Audit Email Templates doc. Do this signed in as **nautica@foregroundagency.com**, since emails send from the account that runs the script.

1. **Francis's address.** In nautica@'s Gmail: **Settings > Accounts > Send mail as > Add another email address**, add `francis@foregroundagency.com` (keep "Treat as an alias" on), and have Francis click the confirmation. Until then, Francis's emails go out from nautica@ with his name on them.
2. **Paste the code.** In the Sheet's Apps Script, replace `Code.gs` with `google-sheet.gs`. Then **+ > Script**, name it `emails`, and paste in `google-sheet-emails.gs`. Save.
3. **New version.** **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy.** Same URL, so nothing changes in Cloudflare. If this deployment was made by Francis's account, make a new one from nautica@ instead and update `SHEET_URL` in Cloudflare.
4. **Run `setupEmails`.** Approve the new Gmail permission. It marks every lead already in the sheet as done (so nobody gets a late email), turns on a check every 5 minutes, logs whether francis@ is ready, and emails you a sample of all 8 emails.
5. **Test mode first.** Every email goes to you with `[TEST for lead@…]` in the subject, and is logged in the row. Submit the form both ways and make a test booking. When it all looks right, run **`goLive`**. (`goTest` switches back.) Leads who came in during test mode won't get the emails they already got as tests; clear their "Emails sent" cell to resend.
6. **Remove Brevo.** Delete the `BREVO_API_KEY` secret in Cloudflare. The Worker then skips Brevo and saves only to the sheet.

**Day to day**, in the "Audit leads" tab:
- **Video link:** paste the video audit link to send V2. V3 follows 3 days later if they haven't booked.
- **Payment link** (optional): adds a "Start your recommended package" button to V2 and V3.
- **Call status / Call at / Target treatment:** filled in by Cal.com bookings.
- **Unsubscribed:** "Yes" stops every email. The unsubscribe link in follow-ups sets it, and you can type it when someone replies "stop".
- **Emails sent:** what went out and when.

V3 and Day 2–7 only go to rows where **OK to email** is Yes. Day 2–7 are skipped (not sent late) if the script was off for more than a day. Gmail allows about 1,500 emails a day on Workspace.

### 6. Test
Submit the form on `/audit/` once each way (a call route and a video route) and check that both contacts show up in Brevo on the right lists, in the spreadsheet, and as emails to hello@foregroundagency.com.
