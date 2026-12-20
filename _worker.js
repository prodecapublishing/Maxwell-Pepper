// Cloudflare Pages advanced mode worker for prodecapublishing.com.
// Serves ".html" URLs directly with 200, the way GitHub Pages does, instead of
// the 308 redirect to the extensionless URL that Pages applies by default.
// Canonicals, sitemap.xml and internal links all use ".html" URLs.
// Legacy root book URLs permanently redirect to their /books/ pages.
// POST /api/subscribe stores a Resend contact and sends the 2027 cram-sheet email.
// Every other request is passed straight through to the static assets.

const LEGACY_BOOKS = {
  "/act-vocabulary-cipher-conspiracy": "/books.html",
  "/aws-cloud-practitioner": "/books/aws-cloud-practitioner.html",
  "/cicerone-exam-prep": "/books/cicerone-exam-prep.html",
  "/faa-part-107-study-guide": "/books/faa-part-107-study-guide.html",
  "/fe-civil-exam-prep": "/books/fe-civil-prep.html",
  "/fs-ps-exam-prep": "/books/fsps-exam-prep.html",
  "/ham-radio-license-study-guide": "/books/ham-radio-license-study-guide.html",
  "/isa-arborist-exam-prep": "/books/isa-arborist-exam-prep.html",
  "/mold-odor-removal-guide": "/books/mold-odor-removal.html",
  "/parapro-assessment-study-guide": "/books/parapro-study-guide.html",
  "/series-65-exam-prep": "/books/series-65-guide.html",
  "/the-escape-plan": "/books/the-escape-plan.html",
  "/the-market-doesnt-owe-you": "/books/the-market-doesnt-owe-you.html",
  "/wall-streets-apprentice": "/books/wall-streets-apprentice.html",
  "/wolric-overcome-worry": "/books/wolric.html",
};

const REMOVED_PATHS = {
  "/books/act-vocabulary": "/books.html",
  "/books/act-vocabulary.html": "/books.html",
  "/go/act-vocabulary": "/books.html",
  "/go/act-vocabulary/": "/books.html",
};

const EXAMS = {
  "part-107": {
    name: "FAA Part 107",
    book: "FAA Part 107 Remote Pilot Study Guide",
    paperback: "B0FD8LSJNB",
    audible: "B0FX1JL77T",
    kindle: "B0FD474LTK",
  },
  "series-65": {
    name: "Series 65",
    book: "Series 65 Prep: An Entertaining Guide",
    paperback: "B0DSH69FS3",
    audible: "B0FWYCXLPH",
    kindle: "B0DSGR4LHM",
  },
  "series-66": {
    name: "Series 66",
    book: "Series 66 Exam Prep",
    paperback: "B0H6S7NTJ1",
    audible: "B0H6T68L9Z",
    kindle: "B0H5CLSVP8",
  },
  "fs-ps-surveying": {
    name: "FS and PS Surveying",
    book: "FS and PS Exam Prep: A Surveyor's Tale",
    paperback: "B0FG32RYDY",
    audible: "B0FWZ142GD",
    kindle: "B0FG1VYYPP",
  },
  "epa-608": {
    name: "EPA 608",
    book: "EPA 608 Universal Certification Prep",
    paperback: "B0HGYVXCQJ",
    audible: "B0HH4M3B4M",
    kindle: "B0HH212FSJ",
  },
  "pesticide-applicator": {
    name: "Pesticide Applicator Core",
    book: "Pesticide Applicator Core Exam",
    paperback: "B0HGZNM4DG",
    audible: "B0HH4CBKZC",
    kindle: "B0HH3DXSSX",
  },
  parapro: {
    name: "ParaPro",
    book: "ParaPro Assessment Study Guide",
    paperback: "B0FLWH4DY4",
    audible: "B0FX1JNDR7",
    kindle: "B0FLNCH75T",
  },
  "locksmith-crl": {
    name: "Locksmith",
    book: "Shear Line",
    paperback: "B0HT44R5NK",
    audible: "B0HT5CL1X2",
    kindle: null,
  },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLACEHOLDER_ADDRESS = "SET_A_BUSINESS_OR_PO_BOX_ADDRESS";
const RATE_LIMIT = 8;
const RATE_WINDOW_SEC = 600;

function legacyBookTarget(pathname) {
  let path = pathname;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  if (path.toLowerCase().endsWith(".html")) path = path.slice(0, -".html".length);
  return LEGACY_BOOKS[path] || null;
}

function removedTarget(pathname) {
  if (REMOVED_PATHS[pathname]) return REMOVED_PATHS[pathname];
  let path = pathname;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  if (path === "/books/act-vocabulary" || path === "/go/act-vocabulary") return "/books.html";
  if (path === "/app/act-vocabulary" || path.startsWith("/app/act-vocabulary/")) return "/app/";
  return null;
}

function redirectTo(request, url, targetPath) {
  const dest = new URL(targetPath, url.origin);
  dest.search = url.search;
  const href = dest.href;
  const body = request.method === "HEAD"
    ? null
    : `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Moved</title><link rel="canonical" href="${href}"></head><body><p>This page has moved. <a href="${href}">Continue</a>.</p></body></html>`;
  return new Response(body, {
    status: 301,
    headers: {
      Location: href,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function mailingReady(env) {
  const address = (env.MAILING_ADDRESS || "").trim();
  return Boolean(
    env.RESEND_API_KEY &&
    env.RESEND_FROM &&
    address &&
    address !== PLACEHOLDER_ADDRESS
  );
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function rateLimited(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const hash = await sha256Hex(ip);
  const cache = caches.default;
  const key = new Request("https://prodecapublishing.com/__rate/subscribe/" + hash);
  const hit = await cache.match(key);
  let count = 0;
  if (hit) {
    count = parseInt(await hit.text(), 10) || 0;
  }
  if (count >= RATE_LIMIT) return true;
  await cache.put(
    key,
    new Response(String(count + 1), {
      headers: { "Cache-Control": "max-age=" + RATE_WINDOW_SEC },
    })
  );
  return false;
}

function amazon(asin) {
  return "https://www.amazon.com/dp/" + asin;
}

function emailBodies(exam, origin, address) {
  const pdf = origin + "/downloads/cram-sheets/2027-" + exam.slug + "-cram-sheet.pdf";
  const practice = origin + "/practice/" + exam.slug + "/";
  const formats = exam.kindle
    ? "paperback (" + amazon(exam.paperback) + "), Kindle (" + amazon(exam.kindle) + "), and an audiobook (" + amazon(exam.audible) + ")"
    : "a paperback (" + amazon(exam.paperback) + ") and an audiobook (" + amazon(exam.audible) + ")";
  const text =
    "Hi,\n\n" +
    "Here's your free 2027 " + exam.name + " Formula & Cram Sheet: " + pdf + "\n\n" +
    "Want more practice? The free " + exam.name + " practice questions are here: " + practice + "\n\n" +
    "If you'd like a full study guide, " + exam.book + " by Maxwell Pepper is available as " + formats + ". Maxwell Pepper wrote this guide and the free practice page.\n\n" +
    "Good luck with your studying,\nProdeca Publishing\n\n" +
    "To stop further Prodeca emails, reply with unsubscribe.\n" +
    address + "\n";
  const html =
    "<p>Hi,</p>" +
    "<p>Here's your free 2027 " + exam.name + " Formula &amp; Cram Sheet: <a href=\"" + pdf + "\">Download the PDF</a></p>" +
    "<p>Want more practice? The free " + exam.name + " practice questions are here: <a href=\"" + practice + "\">" + practice + "</a></p>" +
    "<p>If you'd like a full study guide, " + exam.book + " by Maxwell Pepper is available as " +
    (exam.kindle
      ? "a paperback (<a href=\"" + amazon(exam.paperback) + "\">Amazon paperback</a>), Kindle (<a href=\"" + amazon(exam.kindle) + "\">Kindle</a>), and an audiobook (<a href=\"" + amazon(exam.audible) + "\">Audible</a>)."
      : "a paperback (<a href=\"" + amazon(exam.paperback) + "\">Amazon paperback</a>) and an audiobook (<a href=\"" + amazon(exam.audible) + "\">Audible</a>).") +
    " Maxwell Pepper wrote this guide and the free practice page.</p>" +
    "<p>Good luck with your studying,<br>Prodeca Publishing</p>" +
    "<p>To stop further Prodeca emails, reply with unsubscribe. · " + address.replace(/</g, "&lt;") + "</p>";
  return { text, html, pdf };
}

async function resend(env, path, payload, idempotencyKey) {
  const headers = {
    Authorization: "Bearer " + env.RESEND_API_KEY,
    "Content-Type": "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  return fetch("https://api.resend.com" + path, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
}

async function saveContact(env, email, exam, tips) {
  const segment = env.RESEND_AUDIENCE_ID || env.RESEND_SEGMENT_ID || "";
  const payload = {
    email,
    unsubscribed: false,
    properties: {
      exam,
      signup_source: "practice",
      tips: tips ? "yes" : "no",
    },
  };
  if (segment) payload.segments = [{ id: segment }];
  let response = await resend(env, "/contacts", payload);
  if (response.status === 409 || response.status === 422) {
    const update = {
      email,
      unsubscribed: false,
      properties: payload.properties,
    };
    response = await fetch("https://api.resend.com/contacts/" + encodeURIComponent(email), {
      method: "PATCH",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(update),
    });
  }
  if (!response.ok && payload.properties) {
    const fallback = { email, unsubscribed: false };
    if (segment) fallback.segments = [{ id: segment }];
    response = await resend(env, "/contacts", fallback);
  }
  return response.ok || response.status === 409;
}

async function handleSubscribe(request, env) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { Allow: "POST, OPTIONS" } });
  }
  if (request.method !== "POST") return json({ ok: false }, 405);

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false }, 400);
  }

  const website = typeof body.website === "string" ? body.website.trim() : "";
  if (website) return json({ ok: true });

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const examSlug = typeof body.exam === "string" ? body.exam.trim() : "";
  const tips = Boolean(body.tips);
  if (!EMAIL_RE.test(email) || email.length > 254) return json({ ok: false }, 400);
  const exam = EXAMS[examSlug];
  if (!exam) return json({ ok: false }, 400);

  if (await rateLimited(request)) return json({ ok: false }, 429);
  if (!mailingReady(env)) return json({ ok: false }, 503);

  const saved = await saveContact(env, email, examSlug, tips);
  if (!saved) return json({ ok: false }, 502);

  const origin = new URL(request.url).origin;
  const address = env.MAILING_ADDRESS.trim();
  const copy = emailBodies({ ...exam, slug: examSlug }, origin, address);
  const sendPayload = {
    from: env.RESEND_FROM,
    to: [email],
    subject: "Your 2027 " + exam.name + " Formula & Cram Sheet",
    html: copy.html,
    text: copy.text,
  };
  if (env.RESEND_REPLY_TO) sendPayload.reply_to = [env.RESEND_REPLY_TO];

  const sent = await resend(
    env,
    "/emails",
    sendPayload,
    "cram-sheet/" + examSlug + "/" + (await sha256Hex(email)).slice(0, 32)
  );
  if (!sent.ok) return json({ ok: false }, 502);
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isGetOrHead = request.method === "GET" || request.method === "HEAD";

    if (url.pathname === "/api/subscribe") {
      return handleSubscribe(request, env);
    }

    if (isGetOrHead) {
      const removed = removedTarget(url.pathname);
      if (removed) return redirectTo(request, url, removed);
      const legacy = legacyBookTarget(url.pathname);
      if (legacy) return redirectTo(request, url, legacy);
    }

    if (isGetOrHead && url.pathname.endsWith(".html")) {
      let target = url.pathname;
      if (target === "/index.html") {
        target = "/";
      } else if (target.endsWith("/index.html")) {
        target = target.slice(0, -"index.html".length);
      } else {
        target = target.slice(0, -".html".length);
      }

      const assetUrl = new URL(url.toString());
      assetUrl.pathname = target;
      let response = await env.ASSETS.fetch(new Request(assetUrl.toString(), request));

      // Follow any redirect internally so the browser never sees one.
      for (let hops = 0; hops < 5 && response.status >= 300 && response.status < 400; hops++) {
        const location = response.headers.get("Location");
        if (!location) break;
        const next = new URL(location, assetUrl);
        if (next.origin !== url.origin) break;
        response = await env.ASSETS.fetch(new Request(next.toString(), request));
      }

      const headers = new Headers(response.headers);
      headers.delete("Location");
      return new Response(request.method === "HEAD" ? null : response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return env.ASSETS.fetch(request);
  },
};
