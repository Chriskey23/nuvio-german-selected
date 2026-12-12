"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const MOFLIX_BASE = "https://moflix-stream.xyz";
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
          streams.push({
          name: "Moflix",
            title: `${t.name || title} (German HD)`,
            url: `${MOFLIX_BASE}/titles/${t.id}`,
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
