/**
 * Audit leads: Google Sheet, email alerts and the automated emails.
 *
 * Lives inside a Google Sheet (Extensions > Apps Script), not on the website.
 * The Cloudflare Worker sends two things here:
 *   - every audit form submission: adds a row to the "Audit leads" tab and
 *     emails NOTIFY
 *   - every Cal.com booking, reschedule or cancellation: updates that lead's
 *     row (or adds one if they booked without the form)
 *
 * The emails to leads (copy in google-sheet-emails.gs) are checked every
 * 5 minutes and go out when a row is ready for them:
 *   Video route (under $20K)
 *     V1   right away
 *     V2   once you paste the video into "Video link"
 *     V3   3 days after V2, if they haven't booked (OK to email only)
 *   Call route ($20K+)
 *     Booking confirmation   once "Call status" is Booked or Rescheduled (any route)
 *     01A  1 hour after the form, if they haven't booked
 *     Day 2, Day 4, Day 7    days after the form, if they still haven't booked
 *                            (OK to email only)
 * Each one is sent once per lead and logged in the "Emails sent" column.
 * "Unsubscribed" = Yes stops everything; the unsubscribe link sets it.
 *
 * Setup steps: worker/README.md, "Spreadsheet and email alerts" and
 * "Automated emails".
 */
const NOTIFY = "hello@foregroundagency.com";
const REPLY_TO = "hello@foregroundagency.com";
const TAB = "Audit leads";

// Column heading, then the field the Worker sends with each form submission
const COLUMNS = [
  ["Next step", "nextStep"],
  ["First name", "firstName"],
  ["Last name", "lastName"],
  ["Role", "role"],
  ["Practice", "practice"],
  ["Website or Instagram", "website"],
  ["City", "city"],
  ["State", "state"],
  ["Email", "email"],
  ["Phone", "phone"],
  ["OK to text", "smsOptIn"],
  ["Monthly revenue", "revenue"],
  ["Wants to start", "timeline"],
  // New columns go at the end so older rows stay lined up.
  ["OK to email", "emailOptIn"],
];

// Columns the form doesn't fill. Bookings, you, or the script fill these in.
const WORK_COLUMNS = [
  "Call status", // Booked, Rescheduled or Cancelled (from Cal.com)
  "Call at", // the booked time, in the lead's time zone
  "Target treatment", // their answer on the Cal.com booking form
  "Video link", // paste the video audit link here to send V2
  "Payment link", // optional: Stripe link, adds a "Start your recommended package" line
  "Unsubscribed", // "Yes" stops every email to this lead
  "Emails sent", // filled in by the script
];

// Steps for leads on the call route who haven't booked, in hours after the form
const CALL_FOLLOW_UPS = [
  ["01A", 1],
  ["Day 2", 48],
  ["Day 4", 96],
  ["Day 7", 168],
];
const V3_AFTER_HOURS = 72;

const HEADER = ["Received", ...COLUMNS.map(([label]) => label), ...WORK_COLUMNS];

/* ---------- One-time setup ---------- */

/** Run this once by hand. It sets up the tab, sends a test email and prints the key. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty("SPREADSHEET_ID", SpreadsheetApp.getActiveSpreadsheet().getId());
  if (!props.getProperty("KEY")) {
    props.setProperty("KEY", (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""));
  }
  // Gmail keeps mail you send to your own alias or group out of your inbox, so
  // alerts also go to the main address of whoever owns this script.
  props.setProperty("OWNER", Session.getEffectiveUser().getEmail());
  getTab();
  MailApp.sendEmail(recipients(), "Audit alerts are connected", "This is a test. New audit requests will arrive like this.");
  console.log("SHEET_KEY: " + props.getProperty("KEY"));
}

/**
 * Run this once by hand to turn on the automated emails. It:
 *   - marks every lead already in the sheet as done, so nobody gets an email late
 *   - starts the 5-minute check
 *   - checks which "Send mail as" addresses this account can use
 *   - emails you a sample of every email
 * The script starts in test mode: every email goes to you, not the lead.
 * When the samples look right, run goLive().
 */
function setupEmails() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("MODE")) props.setProperty("MODE", "test");

  const tab = getTab();
  const rows = readRows(tab);
  rows.forEach((row) => {
    if (!row.get("Emails sent")) row.set("Emails sent", "Before automation");
  });

  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "sendDueEmails")
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("sendDueEmails").timeBased().everyMinutes(5).create();

  // The unsubscribe link points at this script's web app (the same URL as
  // SHEET_URL in Cloudflare).
  const url = ScriptApp.getService().getUrl();
  if (url) props.setProperty("WEB_APP_URL", url.replace(/\/dev$/, "/exec"));
  console.log("Unsubscribe links use: " + (props.getProperty("WEB_APP_URL") || "nothing yet. Deploy the web app first."));

  checkSenders();
  sendSamples();
  console.log(`Marked ${rows.length} existing leads as done. Mode: ${props.getProperty("MODE")}. Samples sent to ${owner()}.`);
}

/** Emails start going to leads. Run by hand once the samples look right. */
function goLive() {
  PropertiesService.getScriptProperties().setProperty("MODE", "live");
  console.log("Live: emails now go to leads.");
}

/** Back to test mode: every email goes to you instead of the lead. */
function goTest() {
  PropertiesService.getScriptProperties().setProperty("MODE", "test");
  console.log("Test mode: emails go to " + owner());
}

/** Logs which "Send mail as" addresses work. Francis's emails need francis@ set up. */
function checkSenders() {
  const have = GmailApp.getAliases().map((a) => a.toLowerCase());
  Object.values(SENDERS).forEach((s) => {
    const ok = s.email === owner() || have.includes(s.email);
    console.log(`${s.email}: ${ok ? "ready" : "NOT set up yet. Add it in Gmail: Settings > Accounts > Send mail as"}`);
  });
}

/* ---------- Web app: called by the Worker ---------- */

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const expected = PropertiesService.getScriptProperties().getProperty("KEY");
    if (!expected || body.key !== expected) return reply({ ok: false, error: "Wrong key" });
    if (body.booking) return reply(saveBooking(body.booking));
    return reply(saveLead(body.lead));
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: String(err) });
  }
}

function saveLead(lead) {
  withLock(() => {
    const tab = getTab();
    const values = [new Date(), ...COLUMNS.map(([, field]) => asText(lead[field]))];
    tab.appendRow(values);
    SpreadsheetApp.flush();
  });

  // The row is saved by now, so a mail problem shouldn't report the lead as lost.
  let emailed = true;
  try {
    sendAlert(lead);
  } catch (err) {
    emailed = false;
    console.error(err);
  }
  return { ok: true, emailed };
}

/** A Cal.com booking, reschedule or cancellation, from the Worker. */
function saveBooking(b) {
  const email = String(b.email || "").trim().toLowerCase();
  if (!email) return { ok: true, skipped: "no email" };

  withLock(() => {
    const tab = getTab();
    let row = readRows(tab).reverse().find((r) => r.get("Email").toLowerCase() === email);
    if (!row) {
      // Booked straight from Cal.com, without the form
      tab.appendRow([new Date(), ...COLUMNS.map(([, field]) => asText({
        nextStep: "Book a call",
        firstName: b.firstName,
        lastName: b.lastName,
        email,
      }[field]))]);
      SpreadsheetApp.flush();
      row = readRows(tab).pop();
    }
    row.set("Call status", b.status || "");
    if (b.callAt) row.set("Call at", asText(b.callAt));
    if (b.treatment) row.set("Target treatment", asText(b.treatment));
    SpreadsheetApp.flush();
  });
  return { ok: true };
}

/* ---------- Sending ---------- */

/** Runs every 5 minutes. Sends at most one email per lead per run. */
function sendDueEmails() {
  withLock(() => {
    const now = Date.now();
    readRows(getTab()).forEach((row) => {
      if (/^yes/i.test(row.get("Unsubscribed")) || !row.get("Email")) return;
      if (/before automation/i.test(row.get("Emails sent"))) return;
      try {
        const due = nextEmail(row, now);
        if (due) send(row, due.template, due.key);
      } catch (err) {
        console.error(`${row.get("Email")}: ${err}`);
      }
    });
  });
}

/** Which email this lead should get now, if any. */
function nextEmail(row, now) {
  const log = row.get("Emails sent");
  const booked = /^(booked|rescheduled)$/i.test(row.get("Call status"));
  const optedIn = /^yes/i.test(row.get("OK to email"));
  const received = row.date("Received");
  const hoursSince = (t) => (t ? (now - t.getTime()) / 36e5 : 0);

  // Booking confirmation, and again if they move the call to a new time
  if (booked) {
    const key = "Booked " + row.get("Call at");
    return sentAt(log, key) ? null : { template: "Booked", key };
  }

  if (/video/i.test(row.get("Next step"))) {
    if (!sentAt(log, "V1")) return { template: "V1" };
    if (!row.get("Video link")) return null;
    const v2 = sentAt(log, "V2");
    if (!v2) return { template: "V2" };
    if (optedIn && !sentAt(log, "V3") && hoursSince(v2) >= V3_AFTER_HOURS) return { template: "V3" };
    return null;
  }

  // Call route, not booked: the latest step that's due. If the script was
  // off for a while, missed steps are skipped rather than sent in a pile.
  const due = CALL_FOLLOW_UPS.filter(([, hours]) => hoursSince(received) >= hours);
  const latest = due[due.length - 1];
  if (!latest || sentAt(log, latest[0])) return null;
  if (latest[0] !== "01A" && !optedIn) return null;
  if (hoursSince(received) - latest[1] > 24) return null; // more than a day late: too stale to send
  return { template: latest[0] };
}

function send(row, template, logKey = template) {
  const lead = leadFrom(row);
  const email = EMAILS[template](lead);
  const sender = SENDERS[email.from];
  const live = PropertiesService.getScriptProperties().getProperty("MODE") === "live";
  const to = live ? lead.email : owner();
  const subject = live ? email.subject : `[TEST for ${lead.email}] ${email.subject}`;
  const { html, text } = render(email, lead);

  const options = { htmlBody: html, name: sender.name, replyTo: REPLY_TO };
  if (sender.email !== owner()) {
    if (GmailApp.getAliases().map((a) => a.toLowerCase()).includes(sender.email)) {
      options.from = sender.email;
    } else {
      console.warn(`${sender.email} isn't a "Send mail as" address yet, so this one comes from ${owner()}`);
    }
  }
  GmailApp.sendEmail(to, subject, text, options);

  const stamp = Utilities.formatDate(new Date(), "America/Chicago", "yyyy-MM-dd HH:mm");
  const before = row.get("Emails sent");
  row.set("Emails sent", (before ? before + "\n" : "") + `${logKey} ${live ? "sent" : "test"} ${stamp}`);
  SpreadsheetApp.flush();
}

/** Emails you one of each, filled in with a made-up lead. */
function sendSamples() {
  const sample = {
    email: "sample@example.com",
    firstName: "Jordan",
    practice: "Glow Lab",
    videoLink: "https://www.loom.com/share/example",
    paymentLink: "https://buy.stripe.com/example",
    treatment: "lip filler",
  };
  Object.keys(EMAILS).forEach((name) => {
    const email = EMAILS[name](sample);
    const sender = SENDERS[email.from];
    const { html, text } = render(email, sample);
    GmailApp.sendEmail(owner(), `[SAMPLE ${name}, from ${sender.email}] ${email.subject}`, text, {
      htmlBody: html,
      name: sender.name,
      replyTo: REPLY_TO,
    });
  });
}

/**
 * When a logged email went out, or null. Test sends count too, so test mode
 * doesn't email you the same thing every 5 minutes.
 */
function sentAt(log, key) {
  const line = String(log || "").split("\n").find((l) => l.startsWith(key + " sent ") || l.startsWith(key + " test "));
  if (!line) return null;
  const stamp = line.slice(line.length - 16);
  const parsed = Utilities.parseDate(stamp, "America/Chicago", "yyyy-MM-dd HH:mm");
  return isNaN(parsed) ? new Date(0) : parsed;
}

/* ---------- Unsubscribe link ---------- */

/** The link at the bottom of follow-ups. Opens the web app, which marks the row. */
function unsubscribeUrl(email) {
  const base = PropertiesService.getScriptProperties().getProperty("WEB_APP_URL");
  if (!base || !email) return "";
  return `${base}?unsubscribe=${encodeURIComponent(email)}&t=${unsubscribeToken(email)}`;
}

function unsubscribeToken(email) {
  const key = PropertiesService.getScriptProperties().getProperty("KEY");
  const bytes = Utilities.computeHmacSha256Signature(email.toLowerCase(), key);
  return Utilities.base64EncodeWebSafe(bytes).slice(0, 22);
}

function doGet(e) {
  const email = String((e.parameter || {}).unsubscribe || "").trim().toLowerCase();
  const ok = email && e.parameter.t === unsubscribeToken(email);
  if (ok) {
    withLock(() => {
      readRows(getTab())
        .filter((r) => r.get("Email").trim().toLowerCase() === email)
        .forEach((r) => r.set("Unsubscribed", "Yes " + Utilities.formatDate(new Date(), "America/Chicago", "yyyy-MM-dd")));
    });
  }
  const message = ok
    ? "You're unsubscribed. You won't get any more emails from Foreground."
    : "That link didn't work. Reply to any of our emails with \"stop\" and we'll take you off the list.";
  return HtmlService.createHtmlOutput(
    `<div style="font-family:Arial,sans-serif;max-width:480px;margin:80px auto;padding:0 20px;font-size:16px;line-height:1.5;color:#222">${message}</div>`
  ).setTitle("Foreground");
}

function leadFrom(row) {
  return {
    email: row.get("Email").trim(),
    firstName: row.get("First name").trim(),
    practice: row.get("Practice").trim(),
    videoLink: row.get("Video link").trim(),
    paymentLink: row.get("Payment link").trim(),
    treatment: row.get("Target treatment").trim(),
  };
}

/* ---------- Alerts to you ---------- */

function sendAlert(lead) {
  const lines = COLUMNS.map(([label, field]) => `${label}: ${lead[field] || "-"}`);
  const sheetUrl = spreadsheet().getUrl();
  MailApp.sendEmail({
    to: recipients(),
    replyTo: lead.email,
    name: "Foreground audit form",
    subject: `New audit request: ${lead.practice || lead.email}`.replace(/\s+/g, " "),
    body: `${lines.join("\n")}\n\nTo write back, click their email address above.\nAll leads: ${sheetUrl}`,
  });
}

function recipients() {
  return [...new Set([NOTIFY, owner()].filter(Boolean))].join(",");
}

function owner() {
  return (PropertiesService.getScriptProperties().getProperty("OWNER") || Session.getEffectiveUser().getEmail()).toLowerCase();
}

/* ---------- Sheet helpers ---------- */

function spreadsheet() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID"));
}

function getTab() {
  const book = spreadsheet();
  let tab = book.getSheetByName(TAB);
  if (!tab) {
    tab = book.insertSheet(TAB, 0);
    tab.appendRow(HEADER);
    tab.setFrozenRows(1);
  }
  // A tab made before a column was added gets the new header too.
  if (tab.getLastColumn() < HEADER.length) {
    tab.getRange(1, 1, 1, HEADER.length).setValues([HEADER]);
  }
  tab.getRange(1, 1, 1, HEADER.length).setFontWeight("bold");
  return tab;
}

/** Rows as objects you read and write by column heading. */
function readRows(tab) {
  const last = tab.getLastRow();
  if (last < 2) return [];
  const width = HEADER.length;
  const range = tab.getRange(2, 1, last - 1, width);
  const values = range.getDisplayValues();
  const raw = range.getValues();
  const col = Object.fromEntries(HEADER.map((h, i) => [h, i]));
  return values.map((cells, i) => ({
    get: (name) => String(cells[col[name]] ?? ""),
    date: (name) => (raw[i][col[name]] instanceof Date ? raw[i][col[name]] : null),
    set: (name, value) => {
      cells[col[name]] = value;
      tab.getRange(i + 2, col[name] + 1).setValue(value);
    },
  }));
}

function withLock(fn) {
  // One at a time, so two submissions can't share a row or send twice.
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/** The leading apostrophe makes Sheets keep what people type as plain text, never a formula. */
function asText(value) {
  const text = String(value == null ? "" : value);
  return text ? "'" + text : "";
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
