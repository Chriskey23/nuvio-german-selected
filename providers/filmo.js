"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://filmo.to";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };
async function getTitle(tmdbId) {
  const res = await fetch(`https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.title || data.original_title || null;
}
function absoluteUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}
function getMediaFormat(url) {
  try {
    const pathname = new URL(url).pathname;
    if (/\.m3u8$/i.test(pathname)) return "m3u8";
    if (/\.mp4$/i.test(pathname)) return "mp4";
    if (/\.mpd$/i.test(pathname)) return "mpd";
  } catch {}
  return null;
}
function findDirectMedia(html, baseUrl) {
  const matches = html.match(/https?:\/\/[^"'\s<>]+|\/[^"'\s<>]+/gi) || [];
  for (const candidate of matches) {
    const escaped = candidate.replace(/\\\\u0026/g, "&").replace(/&amp;/g, "&");
    const url = absoluteUrl(escaped);
    if (getMediaFormat(url)) return url;
  }
  return null;
}
function moviePages(html, title) {
  const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const results = [];
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = absoluteUrl(m[1]);
    const text = m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const normalized = `${text} ${url}`.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (url.startsWith(`${BASE}/movies/`) && normalized.includes(wanted) && !results.includes(url)) results.push(url);
  }
  return results;
}
async function resolveProvider(payload, cookies, movieUrl) {
  const xsrf = (cookies.match(/XSRF-TOKEN=([^;]+)/i) || [])[1];
  const response = await fetch(`${BASE}/n`, {
    method: "POST",
    headers: {
      ...HEADERS,
      "Origin": BASE,
      "Content-Type": "application/json",
      ...(xsrf ? { "X-XSRF-TOKEN": decodeURIComponent(xsrf) } : {})
    },
    body: JSON.stringify({ p: payload })
  });
  if (!response.ok) throw new Error(`Provider resolve returned ${response.status}`);
  const data = await response.json();
  if (!data.x) throw new Error("Provider resolve response did not contain a link");
  const embed = await fetch(`${BASE}/n/${encodeURIComponent(data.x)}`, {
    headers: { ...HEADERS, Referer: movieUrl },
    redirect: "follow"
  });
  const resolvedUrl = embed.url && /^https?:\/\//i.test(embed.url) ? embed.url : `${BASE}/n/${encodeURIComponent(data.x)}`;
  const format = getMediaFormat(resolvedUrl);
  if (format) return resolvedUrl;
  const html = await embed.text();
  return findDirectMedia(html, resolvedUrl) || null;
}
async function getStreams(tmdbId, mediaType) {
  if (mediaType !== "movie" && mediaType !== "film") return [];
  try {
    const title = await getTitle(tmdbId);
    if (!title) return [];
    const search = await fetch(`${BASE}/search?q=${encodeURIComponent(title)}`, { headers: HEADERS });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const pages = moviePages(await search.text(), title);
    if (!pages.length) return [];
    const pageUrl = pages[0];
    const page = await fetch(pageUrl, { headers: HEADERS });
    if (!page.ok) throw new Error(`Movie page returned ${page.status}`);
    const html = await page.text();
    const cookies = page.headers.get("set-cookie") || "";
    const payloads = [];
    const tagPattern = /<[^>]+>/gi;
    let tagMatch;
    while ((tagMatch = tagPattern.exec(html)) !== null) {
      if (!/provider-chip/i.test(tagMatch[0])) continue;
      const payload = tagMatch[0].match(/\bdata-p=["']([^"']+)["']/i);
      if (payload) payloads.push(payload[1]);
    }
    const urls = [];
    for (const payload of payloads.slice(0, 5)) {
      try {
        const resolved = await resolveProvider(payload, cookies, pageUrl);
        if (resolved) urls.push(resolved);
      } catch (error) {
        console.log(`[Filmo] Provider link skipped: ${error.message}`);
      }
    }
    return urls.filter((url, index) => urls.indexOf(url) === index).map((url) => ({
      name: "Filmo",
      title: `${title} • Filmo`,
      url,
      quality: `Auto • ${getMediaFormat(url).toUpperCase()}`,
      format: getMediaFormat(url),
      language: "Deutsch",
      headers: { ...HEADERS, Referer: pageUrl }
    }));
  } catch (error) {
    console.log(`[Filmo] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
