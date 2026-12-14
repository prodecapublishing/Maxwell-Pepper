// Cloudflare Pages advanced mode worker for prodecapublishing.com.
// Serves ".html" URLs directly with 200, the way GitHub Pages does, instead of
// the 308 redirect to the extensionless URL that Pages applies by default.
// Canonicals, sitemap.xml and internal links all use ".html" URLs.
// Every other request is passed straight through to the static assets.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isGetOrHead = request.method === "GET" || request.method === "HEAD";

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
