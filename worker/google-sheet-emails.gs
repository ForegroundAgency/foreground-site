/**
 * Copy for the automated emails. Lives next to google-sheet.gs in the same
 * Apps Script project (add it with + > Script, name it "emails").
 *
 * Same copy as the "Foreground — Audit Email Templates" doc. To change an
 * email, edit it here, save, and it's used on the next run. No redeploy needed.
 *
 * Each email is a list of parts:
 *   "text"                       a paragraph. **bold** works.
 *   { button: [label, url] }     a button
 *   { list: [...] }              bullet points
 *   { steps: [...] }             numbered list
 *   { sign: [closing, name] }    sign-off
 * {{name}} and {{practice}} are filled in from the row.
 */

const BOOKING_LINK = "https://cal.com/foregroundagency/30min";

// Business postal address for the footer of follow-ups (US law asks for one
// in marketing email). Leave blank until you have one, e.g. a PO box.
const POSTAL_ADDRESS = "";

const SENDERS = {
  nautica: { name: "Nautica from Foreground", email: "nautica@foregroundagency.com", sign: "Nautica Harvin · Co-founder, Foreground" },
  francis: { name: "Francis from Foreground", email: "francis@foregroundagency.com", sign: "Francis Amponsah · Co-founder, Foreground" },
};

const AUDIT_CHECKS = [
  "**Google ranking:** where you show up when people nearby search for your treatments",
  "**Reviews:** how your rating and review count compare with the med spas around you",
  "**Website:** how fast it loads, how it reads on a phone, and whether it’s built to book",
  "**Booking:** how many taps it takes to go from finding you to booking",
];

/** Adds the payment line when "Payment link" is filled in. */
function paymentPart(lead) {
  return lead.paymentLink ? [{ button: ["Start your recommended package", lead.paymentLink] }] : [];
}

const EMAILS = {
  /* ----- Video route (under $20K) ----- */

  V1: (lead) => ({
    from: "nautica",
    subject: "Your video audit is in the works",
    preview: "A personal walkthrough of your results, coming in 24 to 48 hours.",
    body: [
      "Hi {{name}},",
      "Thanks for requesting a free Visibility Audit for {{practice}}.",
      "Francis and I are putting together a short video that walks through what we find, so you can watch it whenever it suits you. We’ll look at:",
      { list: AUDIT_CHECKS },
      "You’ll get it within 24 to 48 hours. Have questions before then? Just reply to this email.",
      { sign: ["Talk soon,", "nautica"] },
    ],
  }),

  V2: (lead) => ({
    from: "francis",
    subject: "Your video audit is ready",
    preview: "A short walkthrough, plus the first thing we’d fix.",
    body: [
      "Hi {{name}},",
      "Your video audit for {{practice}} is ready.",
      { button: ["Watch your audit", lead.videoLink] },
      "If you only have a minute, skip to the end. That’s where we cover the one change we’d make first.",
      "Want to go through it together? Nautica and I are happy to walk you through the next steps on a quick call:",
      { button: ["Book a call", BOOKING_LINK] },
      ...paymentPart(lead),
      { sign: ["Talk soon,", "francis"] },
    ],
  }),

  V3: (lead) => ({
    from: "nautica",
    subject: "Quick question about your audit",
    preview: "What stood out to you?",
    followUp: true,
    body: [
      "Hi {{name}},",
      "Did you get a chance to watch your video audit? I’m curious which part stood out most.",
      "If you’d like help with any of it, reply here or pick a time to talk it through with Francis and me:",
      { button: ["Book a call", BOOKING_LINK] },
      ...paymentPart(lead),
      "If now isn’t the right time, no problem. The video’s yours to keep.",
      { sign: ["", "nautica"] },
    ],
  }),

  /* ----- Booked a call ----- */

  Booked: (lead) => ({
    from: "francis",
    subject: "You’re booked: here’s how to get the most from your audit call",
    preview: "Three questions to think about before we talk.",
    body: [
      "Hi {{name}},",
      "You’re booked for your free 30-minute audit call. Nautica and I will walk you through what we found for {{practice}}: your Google ranking, reviews, website and booking flow.",
      "To make the 30 minutes count, have a think about these before we talk:",
      {
        steps: [
          "Which two or three treatments do you most want to book more of?",
          "How do most new clients find you today?",
          "How many more clients a month could you take on right now?",
        ],
      },
      lead.treatment
        ? "You mentioned " + lead.treatment + " when you booked, so we’ll start there."
        : "",
      "Need to move the call? Use the reschedule link in your Cal.com invite.",
      { sign: ["See you then,", "francis"] },
    ],
  }),

  /* ----- Call route ($20K+), didn't book ----- */

  "01A": () => ({
    from: "nautica",
    subject: "Your visibility audit is in the works",
    preview: "Here’s what we’re checking, and how to get your results.",
    body: [
      "Hi {{name}},",
      "Thanks for requesting a free Visibility Audit for {{practice}}. Francis and I are on it.",
      "Here’s what we’ll look at:",
      { list: AUDIT_CHECKS },
      "We’ll go over the results with you on a free 30-minute call, so you leave knowing exactly what to fix first. If you haven’t picked a time yet, choose one below!",
      { button: ["See your results!", BOOKING_LINK] },
      { sign: ["Talk soon,", "nautica"] },
    ],
  }),

  "Day 2": () => ({
    from: "francis",
    subject: "The 10-minute Google fix most med spas skip",
    preview: "One change you can make today while we finish your audit.",
    followUp: true,
    body: [
      "Hi {{name}},",
      "While Nautica and I put your audit together, here’s one thing you can do today.",
      "**Quick win:** open your Google Business Profile and add every treatment you offer as its own service, using the words your clients search. “Hydrafacial” and “lip filler” get found; “Signature Glow Package” doesn’t.",
      "**From our work:** a Northern Virginia med spa had a treatment page called “Carboxy Facial.” People search “Carboxytherapy” about nine times as often, so we renamed it. Small, specific changes like that are how a one-provider studio competes with bigger clinics.",
      "Want to see what else is holding {{practice}} back? Your audit is ready to walk through:",
      { button: ["Book your audit call", BOOKING_LINK] },
      { sign: ["Best,", "francis"] },
    ],
  }),

  "Day 4": () => ({
    from: "nautica",
    subject: "Can a new client book you in 3 taps?",
    preview: "A 30-second test to run on your own website.",
    followUp: true,
    body: [
      "Hi {{name}},",
      "**Quick win:** pull up your website on your phone and try to book a treatment. Count the taps. If it’s more than three, or the button is hard to find, you’re losing people who were ready to book.",
      "**From our work:** a four-provider med spa offers more than 20 treatments and was building her site one page at a time. We set it up so every treatment page runs from one connected source she edits like a spreadsheet. Now she adds a treatment or swaps a photo herself, without calling anyone.",
      "Your audit covers your site and booking flow too. Francis and I can go through it with you:",
      { button: ["Book your audit call", BOOKING_LINK] },
      { sign: ["Best,", "nautica"] },
    ],
  }),

  "Day 7": () => ({
    from: "francis",
    subject: "Should we close your audit?",
    preview: "Our last note, plus one easy win for this week.",
    followUp: true,
    body: [
      "Hi {{name}},",
      "We haven’t found a time to go over your audit yet, so this is my last note about it.",
      "**Quick win:** text or email every client you see this week a direct link to leave a Google review, within a day of their visit. Reviews are one of the biggest things nearby searchers compare.",
      "**From our work:** a Northern Virginia med spa started with 19 Google reviews against clinics with hundreds. Instead of trying to outshout them, we set up a simple review request so happy clients get asked automatically, and the owner never has to chase anyone.",
      "If now isn’t the right time, no problem. If it is, Nautica and I still have your audit ready:",
      { button: ["Book your audit call", BOOKING_LINK] },
      { sign: ["Best,", "francis"] },
    ],
  }),
};

/* ---------- Turning parts into an email ---------- */

/** Returns { html, text } for an email. */
function render(email, lead) {
  const fill = (s) =>
    s.replace(/\{\{name\}\}/g, lead.firstName || "there").replace(/\{\{practice\}\}/g, lead.practice || "your practice");
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const inline = (s) => esc(fill(s)).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const plain = (s) => fill(s).replace(/\*\*(.+?)\*\*/g, "$1");
  const P = 'style="margin:0 0 16px"';

  const html = [];
  const text = [];
  email.body.forEach((part) => {
    if (!part) return;
    if (typeof part === "string") {
      html.push(`<p ${P}>${inline(part)}</p>`);
      text.push(plain(part));
    } else if (part.button) {
      const [label, url] = part.button;
      html.push(
        `<p style="margin:4px 0 20px"><a href="${esc(url)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:999px">${esc(label)}</a></p>`
      );
      text.push(`${label}: ${url}`);
    } else if (part.list || part.steps) {
      const tag = part.list ? "ul" : "ol";
      const items = part.list || part.steps;
      html.push(`<${tag} style="margin:0 0 16px;padding-left:22px">${items.map((i) => `<li style="margin:0 0 6px">${inline(i)}</li>`).join("")}</${tag}>`);
      text.push(items.map((i, n) => (part.list ? "- " : `${n + 1}. `) + plain(i)).join("\n"));
    } else if (part.sign) {
      const [closing, who] = part.sign;
      const line = SENDERS[who].sign;
      html.push(`<p ${P}>${closing ? esc(closing) + "<br>" : ""}${esc(line)}</p>`);
      text.push((closing ? closing + "\n" : "") + line);
    }
  });

  // Follow-ups get a way out, so people unsubscribe instead of marking spam.
  const footerHtml = [];
  const footerText = [];
  if (email.followUp) {
    const link = unsubscribeUrl(lead.email);
    footerHtml.push(link ? `Not the right time? <a href="${esc(link)}" style="color:#888">Unsubscribe</a> and we won’t email again.` : "Not the right time? Reply “stop” and we won’t email again.");
    footerText.push(link ? `Not the right time? Unsubscribe: ${link}` : "Not the right time? Reply “stop” and we won’t email again.");
    if (POSTAL_ADDRESS) {
      footerHtml.push("Foreground · " + esc(POSTAL_ADDRESS));
      footerText.push("Foreground · " + POSTAL_ADDRESS);
    }
  }

  // Hidden preview line: the snippet inboxes show next to the subject.
  const preview = `<div style="display:none;max-height:0;overflow:hidden">${esc(email.preview || "")}</div>`;
  const footer = footerHtml.length
    ? `<p style="margin:28px 0 0;font-size:12px;color:#888">${footerHtml.join("<br>")}</p>`
    : "";
  return {
    html: `${preview}<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#222;max-width:560px">${html.join("")}${footer}</div>`,
    text: text.join("\n\n") + (footerText.length ? "\n\n--\n" + footerText.join("\n") : ""),
  };
}
