/**
 * Foreground API (Cloudflare Worker), served at foregroundagency.com/api/*
 *
 *   POST /api/audit         The free audit form on /audit/. Adds or updates
 *                           the contact in Brevo and puts them on a list by
 *                           route ("call" or "video"). Also sends the lead to
 *                           the Google Sheet, which emails hello@ (optional,
 *                           see google-sheet.gs).
 *   POST /api/cal-webhook   Cal.com booking webhook. Saves the booking time
 *                           and the five booking answers on the same contact,
 *                           and sends the booking to the Google Sheet, which
 *                           sends the booking confirmation email.
 *
 * Secrets (Cloudflare > Workers > foreground-api > Settings > Variables):
 *   BREVO_API_KEY       Brevo > SMTP & API > API keys (optional; Brevo is skipped without it)
 *   CAL_WEBHOOK_SECRET  the "Secret" you type when adding the Cal.com webhook
 *   SHEET_URL           web app URL of the Google Sheet script (optional)
 *   SHEET_KEY           the key its setup() printed (optional)
 * Plain variables (wrangler.toml [vars]): list IDs and allowed origins.
 */

const BREVO = "https://api.brevo.com/v3";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
    const cors = allowed.includes(origin)
      ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" }
      : {};

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json({ error: "Not found" }, 404, cors);

    try {
      if (url.pathname === "/api/audit") {
        if (origin && !allowed.includes(origin)) return json({ error: "Forbidden" }, 403);
        return await handleAudit(request, env, ctx, cors);
      }
      if (url.pathname === "/api/cal-webhook") return await handleCal(request, env);
    } catch (err) {
      console.error(err);
      return json({ error: "Server error" }, 500, cors);
    }
    return json({ error: "Not found" }, 404, cors);
  },
};

/* ---------- Audit form ---------- */
async function handleAudit(request, env, ctx, cors) {
  const d = await request.json().catch(() => null);
  if (!d) return json({ error: "Bad request" }, 400, cors);
  if (d.company_url) return json({ ok: true }, 200, cors); // honeypot: pretend it worked

  const email = clean(d.email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Invalid email" }, 400, cors);

  // Same rule as the site: under $20K a month gets the video audit instead
  // of a call. Revenue is the only rule.
  const route = /under/i.test(d.revenue) ? "video" : "call";
  const phone = usPhone(d.phone);
  const optIn = d.smsOptIn === true;
  // Email consent: one required box on the form covers the audit emails,
  // follow-ups and the monthly tip. Stored in the sheet with the time
  // received, which is the record of consent.
  const emailOptIn = d.emailOptIn === true;

  const attributes = {
    FIRSTNAME: clean(d.firstName),
    LASTNAME: clean(d.lastName),
    PRACTICE: clean(d.practice),
    WEBSITE: clean(d.website),
    CITY: clean(d.city),
    STATE: clean(d.state),
    ROLE: clean(d.role),
    REVENUE: clean(d.revenue),
    TIMELINE: clean(d.timeline),
    PHONE: phone || clean(d.phone),
    SMS_OPT_IN: optIn ? "Yes" : "No",
    AUDIT_ROUTE: route,
    AUDIT_REQUESTED: today(),
    LEAD_SOURCE: "Website audit form",
  };
  // Brevo's SMS field is what its texts go to, so only fill it for people who
  // ticked the opt-in box.
  if (optIn && phone) attributes.SMS = phone;

  const listIds = [env.LIST_ALL, route === "video" ? env.LIST_VIDEO : env.LIST_CALL]
    .map(Number).filter(Boolean);

  // Brevo and the sheet are saved separately, so one being down doesn't lose the lead.
  const sheet = sendToSheet(env, {
    nextStep: route === "video" ? "Send video audit" : "Book a call",
    firstName: attributes.FIRSTNAME,
    lastName: attributes.LASTNAME,
    role: attributes.ROLE,
    practice: attributes.PRACTICE,
    website: attributes.WEBSITE,
    city: attributes.CITY,
    state: attributes.STATE,
    email,
    phone: attributes.PHONE,
    smsOptIn: attributes.SMS_OPT_IN,
    revenue: attributes.REVENUE,
    timeline: attributes.TIMELINE,
    emailOptIn: emailOptIn ? "Yes" : "No",
  }).catch((err) => {
    console.error(err);
    return false;
  });
  ctx.waitUntil(sheet); // let it finish after the visitor has moved on

  if (!env.BREVO_API_KEY) {
    if (!(await sheet)) throw new Error("Neither Brevo nor the sheet saved the lead");
    return json({ ok: true, route }, 200, cors);
  }
  try {
    await upsertContact(env, email, attributes, listIds);
  } catch (err) {
    if (!(await sheet)) throw err;
    console.error(err);
  }
  return json({ ok: true, route }, 200, cors);
}

/* ---------- Google Sheet + email alert ---------- */
/** Resolves true once the row is saved, false if the sheet isn't set up. */
async function sendToSheet(env, lead) {
  return postToSheet(env, { lead });
}

async function postToSheet(env, data) {
  if (!env.SHEET_URL || !env.SHEET_KEY) return false;
  const res = await fetch(env.SHEET_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key: env.SHEET_KEY, ...data }),
  });
  // Apps Script answers 200 even for errors, so check what it says.
  const text = await res.text();
  let out = {};
  try { out = JSON.parse(text); } catch { /* an HTML error or sign-in page */ }
  if (!out.ok) throw new Error(`Sheet ${res.status}: ${out.error || text.slice(0, 200)}`);
  if (data.lead && !out.emailed) console.error("Sheet row saved, but the email alert failed");
  return true;
}

/* ---------- Cal.com webhook ---------- */
async function handleCal(request, env) {
  const raw = await request.text();
  if (env.CAL_WEBHOOK_SECRET) {
    const sig = request.headers.get("X-Cal-Signature-256") || "";
    const expected = await hmacHex(env.CAL_WEBHOOK_SECRET, raw);
    if (!timingSafeEqual(sig, expected)) return json({ error: "Bad signature" }, 401);
  }
  const body = JSON.parse(raw || "{}");
  const event = body.triggerEvent;
  const p = body.payload || {};
  if (!p.attendees?.length) return json({ ok: true, skipped: event }); // e.g. Cal.com's "ping" test

  const attendee = p.attendees[0];
  const email = clean(attendee.email).toLowerCase();
  if (!email) return json({ ok: true, skipped: "no email" });

  const r = p.responses || {};
  const answer = (...keys) => {
    for (const k of keys) {
      const v = r[k];
      if (v == null) continue;
      const val = typeof v === "object" && "value" in v ? v.value : v;
      if (val !== "" && val != null) return Array.isArray(val) ? val.join(", ") : String(val);
    }
    return undefined;
  };

  const status = { BOOKING_CREATED: "Booked", BOOKING_RESCHEDULED: "Rescheduled", BOOKING_CANCELLED: "Cancelled" }[event] || event;
  const attributes = {
    CALL_STATUS: status,
    CALL_AT: p.startTime || undefined,
    BOOKING_BLOCKER: answer("blocker"),
    NEW_CLIENTS_LAST_MONTH: answer("new-clients"),
    EXTRA_CAPACITY: answer("capacity"),
    TARGET_TREATMENT: answer("treatment"),
    YEARS_OPEN: answer("years-open"),
  };
  // People who booked straight from Cal.com (not through the site form)
  // still get a contact, with their name split from the booking.
  const [first, ...rest] = clean(attendee.name).split(" ");
  attributes.FIRSTNAME = first || undefined;
  attributes.LASTNAME = rest.join(" ") || undefined;
  attributes.LEAD_SOURCE = undefined;

  // The sheet sends the booking confirmation email.
  let savedToSheet = false;
  try {
    savedToSheet = await postToSheet(env, {
      booking: {
        email,
        status,
        callAt: callTime(p.startTime, attendee.timeZone),
        treatment: attributes.TARGET_TREATMENT,
        firstName: attributes.FIRSTNAME,
        lastName: attributes.LASTNAME,
      },
    });
  } catch (err) {
    console.error(err);
  }

  if (env.BREVO_API_KEY) {
    const listIds = event === "BOOKING_CANCELLED" ? [] : [env.LIST_CALL].map(Number).filter(Boolean);
    try {
      await upsertContact(env, email, attributes, listIds, { keepNames: true });
    } catch (err) {
      if (!savedToSheet) throw err;
      console.error(err);
    }
  } else if (!savedToSheet) {
    return json({ error: "Booking not saved" }, 500); // Cal.com tries again
  }
  return json({ ok: true });
}

/** "Tue, Jan 6, 2:00 PM CST" in the lead's time zone. */
function callTime(iso, timeZone) {
  if (!iso) return undefined;
  const opts = { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" };
  try {
    return new Date(iso).toLocaleString("en-US", { ...opts, timeZone: timeZone || "America/Chicago" });
  } catch {
    return new Date(iso).toLocaleString("en-US", { ...opts, timeZone: "America/Chicago" });
  }
}

/* ---------- Brevo ---------- */
async function upsertContact(env, email, attributes, listIds, { keepNames = false } = {}) {
  for (const k of Object.keys(attributes)) if (attributes[k] === undefined || attributes[k] === "") delete attributes[k];

  // From the Cal.com webhook, don't overwrite names the form already saved.
  if (keepNames) {
    const existing = await brevo(env, "GET", `/contacts/${encodeURIComponent(email)}`);
    if (existing.ok) {
      const cur = (await existing.json()).attributes || {};
      if (cur.FIRSTNAME) delete attributes.FIRSTNAME;
      if (cur.LASTNAME) delete attributes.LASTNAME;
    } else {
      attributes.LEAD_SOURCE = "Cal.com booking";
    }
  }

  const body = { email, attributes, updateEnabled: true };
  if (listIds.length) body.listIds = listIds;
  let res = await brevo(env, "POST", "/contacts", body);

  // Brevo refuses a phone number that's already on another contact.
  // Save everything else rather than lose the lead.
  if (!res.ok && attributes.SMS) {
    const text = await res.text();
    if (/sms|phone|duplicate/i.test(text)) {
      delete body.attributes.SMS;
      res = await brevo(env, "POST", "/contacts", body);
    } else {
      throw new Error(`Brevo ${res.status}: ${text}`);
    }
  }
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
}

function brevo(env, method, path, body) {
  return fetch(BREVO + path, {
    method,
    headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

/* ---------- Helpers ---------- */
const clean = (v) => String(v ?? "").trim().slice(0, 500);
const today = () => new Date().toISOString().slice(0, 10);

function usPhone(v) {
  const digits = String(v ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return "";
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}
