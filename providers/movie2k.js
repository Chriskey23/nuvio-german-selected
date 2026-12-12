"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://movie2k.cx";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };
async function getTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.title || data.name || data.original_title || null;
}
function absoluteUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}
function findPages(html, title) {
  const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const pages = [];
  const re = /<h2\b[^>]*>[\s\S]*?<a\b[^>]*href=["'](\/stream\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/h2>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const text = m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const normalized = text.replace(/^\[SERIE\]\s*/i, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!wanted || normalized.includes(wanted) || wanted.includes(normalized)) pages.push(absoluteUrl(m[1]));
  }
  return pages;
}
function parseStreams(html, pageUrl, title) {
  const urls = [];
  const patterns = [
    /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:\?[^"'\\\s<>]*)?/gi,
    /loadMirror\(['"]([^'"]+)['"]\)/gi,
    /<(?:iframe|source)\b[^>]*(?:src|data-src)=["']([^"']+)["']/gi,
    /href=["'](https?:\/\/[^"']+)["']/gi
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(html)) !== null) {
      const url = absoluteUrl(m[1] || m[0]);
      if (url && !/^https?:\/\/(?:www\.)?movie2k\.cx\//i.test(url) && !/youtube\.com/i.test(url) && !urls.includes(url)) urls.push(url);
    }
  }
  if (!urls.length) urls.push(pageUrl);
  return urls.map((url) => ({
    name: "Movie2k",
    title: `${title} • Movie2k`,
    url,
    quality: /\.(m3u8|mp4|mpd)(?:\?|$)/i.test(url) ? "Auto • Stream" : "Auto • Website",
    format: /\.m3u8(?:\?|$)/i.test(url) ? "m3u8" : /\.mp4(?:\?|$)/i.test(url) ? "mp4" : "url",
    language: "Deutsch",
    headers: { ...HEADERS, Referer: pageUrl }
  }));
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  try {
    const title = await getTitle(tmdbId, mediaType);
    if (!title) return [];
    const search = await fetch(`${BASE}/search?q=${encodeURIComponent(title)}`, { headers: HEADERS });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const pages = findPages(await search.text(), title);
    if (!pages.length) return [];
    const pageUrl = pages[0];
    const page = await fetch(pageUrl, { headers: HEADERS });
    if (!page.ok) throw new Error(`Title page returned ${page.status}`);
    return parseStreams(await page.text(), pageUrl, title);
  } catch (error) {
    console.log(`[Movie2k] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
