"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const KINOKING_BASE = "https://kinoking.to";
function getTmdbTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  return fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`).then((res) => res.json()).then((data) => data.title || data.name || data.original_title).catch(() => null);
}
function getStreams(tmdbId, mediaType) {
  return getTmdbTitle(tmdbId, mediaType).then((title) => {
    if (!title) return [];
    return fetch(`${KINOKING_BASE}/search?q=${encodeURIComponent(title)}`).then((res) => res.text()).then((html) => {
      const streams = [];
      const matches = html.match(/href=["'](\/stream\/[^"']+)["']/gi);
      if (matches) {
        matches.forEach((m) => {
          const urlPath = m.replace(/href=["']/, "").replace(/["']/, "");
          streams.push({
            name: "KinoKing",
            title: `${title} (German Stream)`,
            url: `${KINOKING_BASE}${urlPath}`,
            quality: "Auto • MP4",
            format: "mp4",
            language: "Deutsch"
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
