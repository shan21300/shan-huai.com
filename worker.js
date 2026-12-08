// Serves the site's static files and logs one visit per page load, with the
// visitor's approximate city / region / postal code / country (from Cloudflare's
// IP lookup — postal code is often the ISP's area, not the visitor's).
// No IP addresses or cookies are stored.
//
// Visits go to two places:
//   - Workers Logs (dashboard → Workers → holy-rain-4c97 → Logs): easy to browse,
//     kept for a few days.
//   - Analytics Engine dataset "shan_huai_visits": kept ~3 months, queried with SQL.

const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor/i;

function isPageLoad(request) {
  if (request.method !== "GET") return false;
  const dest = request.headers.get("Sec-Fetch-Dest");
  if (dest) return dest === "document";
  return (request.headers.get("Accept") || "").includes("text/html");
}

function externalReferrer(request, url) {
  const ref = request.headers.get("Referer");
  if (!ref) return "";
  try {
    const host = new URL(ref).hostname;
    return host === url.hostname ? "" : host;
  } catch {
    return "";
  }
}

// Temporarily hidden projects: /hidden-projects.js is the one list (shared with the
// browser); their URLs get a 404 "not available" page instead of the site.
// Read once per isolate (a deploy starts fresh isolates, so edits to the list apply).
let hiddenPaths = null;
async function getHiddenPaths(request, env) {
  if (hiddenPaths) return hiddenPaths;
  const res = await env.ASSETS.fetch(new URL("/hidden-projects.js", request.url));
  const src = res.ok ? await res.text() : "";
  const list = [];
  for (const m of src.matchAll(/^\s*"proj-[^"]+"\s*:\s*"(\/[^"]+)"/gm)) list.push(m[1].toLowerCase());
  hiddenPaths = list;
  return list;
}
async function isHidden(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const p = decodeURIComponent(url.pathname).replace(/\/+$/, "").toLowerCase();
  if (!p || p.startsWith("/images/")) return false;
  const list = await getHiddenPaths(request, env);
  return list.some((h) => p === h || p.startsWith(h + "/"));
}

export default {
  async fetch(request, env) {
    let response;
    try {
      const url = new URL(request.url);
      if (await isHidden(request, env, url)) {
        const page = await env.ASSETS.fetch(new URL("/unavailable.html", request.url));
        response = new Response(page.body, {
          status: 404,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
        });
      }
    } catch (err) {
      console.error("hidden-project check failed", err);
    }
    if (!response) response = await env.ASSETS.fetch(request);

    try {
      if (isPageLoad(request)) {
        const url = new URL(request.url);
        const cf = request.cf || {};
        const ua = request.headers.get("User-Agent") || "";
        const visit = {
          event: "visit",
          path: url.pathname,
          city: cf.city || "",
          region: cf.region || "",
          postalCode: cf.postalCode || "",
          country: cf.country || "",
          referrer: externalReferrer(request, url),
          device: /Mobi|Android|iPhone|iPad/i.test(ua) ? "mobile" : "desktop",
          bot: BOT_UA.test(ua),
        };

        console.log(visit);

        env.VISITS?.writeDataPoint({
          blobs: [
            visit.path,
            visit.city,
            visit.region,
            visit.country,
            visit.referrer,
            visit.device,
            visit.bot ? "bot" : "human",
            visit.postalCode,
          ],
          doubles: [1],
          indexes: [visit.country || "unknown"],
        });
      }
    } catch (err) {
      // Logging must never break the site.
      console.error("visit logging failed", err);
    }

    return response;
  },
};
