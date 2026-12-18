// Cloudflare Pages advanced mode worker for prodecapublishing.com.
// Serves ".html" URLs directly with 200, the way GitHub Pages does, instead of
// the 308 redirect to the extensionless URL that Pages applies by default.
// Canonicals, sitemap.xml and internal links all use ".html" URLs.
// Legacy root book URLs permanently redirect to their /books/ pages.
// Every other request is passed straight through to the static assets.

const LEGACY_BOOKS = {
  "/act-vocabulary-cipher-conspiracy": "/books/act-vocabulary.html",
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

function legacyBookTarget(pathname) {
  let path = pathname;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  if (path.toLowerCase().endsWith(".html")) path = path.slice(0, -".html".length);
  return LEGACY_BOOKS[path] || null;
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isGetOrHead = request.method === "GET" || request.method === "HEAD";

    if (isGetOrHead) {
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
