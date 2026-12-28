/**
 * Audit leads: Google Sheet + email alert.
 *
 * Lives inside a Google Sheet (Extensions > Apps Script), not on the website.
 * The Cloudflare Worker sends every audit form submission here. Each one adds
 * a row to the "Audit leads" tab and emails NOTIFY.
 * Setup steps: worker/README.md, "Spreadsheet and email alerts".
 */
const NOTIFY = "hello@foregroundagency.com";
const TAB = "Audit leads";

// Column heading, then the field the Worker sends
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
  ["OK to email (audit)", "emailOptIn"],
  ["Monthly tips", "tipsOptIn"],
];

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

/** Called by the Worker for each submission. */
function doPost(e) {
  try {
    const { key, lead } = JSON.parse(e.postData.contents);
    const expected = PropertiesService.getScriptProperties().getProperty("KEY");
    if (!expected || key !== expected) return reply({ ok: false, error: "Wrong key" });

    // One at a time, so two people submitting at once can't share a row.
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      getTab().appendRow([new Date(), ...COLUMNS.map(([, field]) => asText(lead[field]))]);
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }

    // The row is saved by now, so a mail problem shouldn't report the lead as lost.
    let emailed = true;
    try {
      sendAlert(lead);
    } catch (err) {
      emailed = false;
      console.error(err);
    }
    return reply({ ok: true, emailed });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: String(err) });
  }
}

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
  const owner = PropertiesService.getScriptProperties().getProperty("OWNER");
  return [...new Set([NOTIFY, owner].filter(Boolean))].join(",");
}

function spreadsheet() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID"));
}

function getTab() {
  const book = spreadsheet();
  let tab = book.getSheetByName(TAB);
  if (!tab) {
    tab = book.insertSheet(TAB, 0);
    tab.appendRow(["Received", ...COLUMNS.map(([label]) => label)]);
    tab.getRange(1, 1, 1, COLUMNS.length + 1).setFontWeight("bold");
    tab.setFrozenRows(1);
  }
  // A tab made before a column was added gets the new header too.
  const header = ["Received", ...COLUMNS.map(([label]) => label)];
  if (tab.getLastColumn() < header.length) {
    tab.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight("bold");
  }
  return tab;
}

/** The leading apostrophe makes Sheets keep what people type as plain text, never a formula. */
function asText(value) {
  const text = String(value == null ? "" : value);
  return text ? "'" + text : "";
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
