"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const MOFLIX_BASE = "https://moflix-stream.xyz";
function directMediaUrls(value, urls = []) {
  if (typeof value === "string") {
    try {
      const url = new URL(value);
      if (/^https?:$/.test(url.protocol) && /\.(?:m3u8|mp4|mpd)$/i.test(url.pathname) && !urls.includes(url.href)) {
        urls.push(url.href);
      }
    } catch {}
  } else if (Array.isArray(value)) {
    value.forEach((item) => directMediaUrls(item, urls));
  } else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => directMediaUrls(item, urls));
  }
  return urls;
}
function getTmdbTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  return fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`).then((res) => res.json()).then((data) => data.title || data.name || data.original_title).catch(() => null);
}
function getStreams(tmdbId, mediaType) {
  return getTmdbTitle(tmdbId, mediaType).then((title) => {
    if (!title) return [];
    return fetch(`${MOFLIX_BASE}/api/v1/titles?query=${encodeURIComponent(title)}`).then((res) => res.json()).then((data) => {
      const streams = [];
      if (data && Array.isArray(data.titles)) {
        data.titles.forEach((t) => {
          directMediaUrls(t).forEach((url) => {
            const format = new URL(url).pathname.match(/\.(m3u8|mp4|mpd)$/i)[1].toLowerCase();
            streams.push({
              name: "Moflix",
              title: `${t.name || title} • Moflix`,
              url,
              quality: `Auto • ${format.toUpperCase()}`,
              format,
              language: "Deutsch"
            });
          });
        });
      }
      return streams;
    }).catch(() => []);
  });
}
if (typeof module !== "undefined") {
  module.exports = { getStreams };
}
