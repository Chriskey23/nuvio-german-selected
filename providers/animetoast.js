"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://www.animetoast.cc";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };

function absoluteUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}
function cleanText(value) {
  return String(value || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}
async function getTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" || mediaType === "anime" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.name || data.title || data.original_title || null;
}
function findPages(html) {
  const links = [];
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    const url = absoluteUrl(match[1]);
    if (url.startsWith(BASE) && !/\/(?:page|category|tag|author|wp-content|wp-admin)\//i.test(url)) {
      const text = cleanText(match[2]) || (match[0].match(/title=["']([^"']+)/i) || [])[1] || "";
      if (text && !links.some((item) => item.url === url)) links.push({ url, text });
    }
  }
  return links;
}
function playableLinks(html, pageUrl, title) {
  const urls = [];
  const re = /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:[?#][^"'\\\s<>]*)?/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    const url = match[0];
    if (url && !/youtube\.com/i.test(url) && !urls.includes(url)) urls.push(url);
  }
  return urls.map((url) => ({
    name: "AnimeToast",
    title: `${title} • AnimeToast`,
    url,
    quality: "Auto • Stream",
    format: /\.m3u8(?:[?#]|$)/i.test(url) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(url) ? "mpd" : "mp4",
    language: "Deutsch",
    headers: { ...HEADERS, Referer: pageUrl || BASE }
  }));
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  if (mediaType !== "tv" && mediaType !== "series" && mediaType !== "anime" && mediaType !== "movie") return [];
  try {
    const title = await getTitle(tmdbId, mediaType);
    if (!title) return [];
    const search = await fetch(`${BASE}/?s=${encodeURIComponent(title)}`, { headers: HEADERS });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const pages = findPages(await search.text());
    const normalized = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const page = pages.find((item) => item.text.toLowerCase().replace(/[^a-z0-9]/g, "").includes(normalized))
      || pages[0];
    if (!page) return [];
    const detail = await fetch(page.url, { headers: HEADERS });
    if (!detail.ok) throw new Error(`Anime page returned ${detail.status}`);
    const html = await detail.text();
    let targetUrl = page.url;
    if ((mediaType === "tv" || mediaType === "series" || mediaType === "anime") && seasonNum && episodeNum) {
      const candidates = findPages(html).filter((item) => {
        const label = `${item.text} ${item.url}`;
        return new RegExp(`(?:episode|ep\\.?|e)[\\s/_-]*0*${episodeNum}(?:\\D|$)`, "i").test(label);
      });
      const seasonMatches = candidates.filter((item) =>
        new RegExp(`(?:season|staffel|s)[\\s/_-]*0*${seasonNum}(?:\\D|$)`, "i").test(`${item.text} ${item.url}`)
      );
      const episode = seasonMatches.length === 1 ? seasonMatches[0] : candidates.length === 1 ? candidates[0] : null;
      if (!episode) return [];
      targetUrl = episode.url;
    }
    const targetResponse = targetUrl === page.url ? null : await fetch(targetUrl, { headers: HEADERS });
    if (targetResponse && !targetResponse.ok) throw new Error(`Episode returned ${targetResponse.status}`);
    const target = targetResponse ? await targetResponse.text() : html;
    return playableLinks(target, targetUrl, title);
  } catch (error) {
    console.log(`[AnimeToast] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
