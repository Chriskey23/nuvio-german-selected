"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://aether.ist";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };
async function getTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.title || data.name || data.original_title || null;
}
function playableUrls(html, pageUrl, title) {
  const urls = [];
  const re = /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:\?[^"'\\\s<>]*)?|<(?:iframe|source)\b[^>]*(?:src|data-src)=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = m[1] || m[0];
    if (!/youtube\.com/i.test(url) && !urls.includes(url)) urls.push(url);
  }
  if (!urls.length) urls.push(pageUrl);
  return urls.map((url) => ({
    name: "Aether",
    title: `${title} • Aether`,
    url,
    quality: /\.(m3u8|mp4|mpd)(?:\?|$)/i.test(url) ? "Auto • Stream" : "Auto • Website",
    format: /\.m3u8(?:\?|$)/i.test(url) ? "m3u8" : /\.mp4(?:\?|$)/i.test(url) ? "mp4" : "url",
    language: "Deutsch",
    headers: { ...HEADERS, Referer: pageUrl }
  }));
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  try {
    const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
    if (type === "tv" && (!seasonNum || !episodeNum)) return [];
    const title = await getTitle(tmdbId, mediaType);
    if (!title) return [];
    const path = type === "tv"
      ? `/media/tmdb-tv-${tmdbId}/${seasonNum}/${episodeNum}`
      : `/media/tmdb-movie-${tmdbId}`;
    const url = `${BASE}${path}`;
    const response = await fetch(url, { headers: HEADERS, redirect: "follow" });
    if (!response.ok) throw new Error(`Media route returned ${response.status}`);
    return playableUrls(await response.text(), response.url || url, title);
  } catch (error) {
    console.log(`[Aether] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
