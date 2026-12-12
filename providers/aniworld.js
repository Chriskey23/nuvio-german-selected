"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const ANIWORLD_BASE = "https://aniworld.to";
function getTmdbTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" || mediaType === "anime" ? "tv" : "movie";
  return fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`).then((res) => res.json()).then((data) => data.name || data.title || data.original_title).catch(() => null);
}
function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  return getTmdbTitle(tmdbId, mediaType).then((title) => {
    if (!title) return [];
    return fetch(`${ANIWORLD_BASE}/ajax/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": `${ANIWORLD_BASE}/search`
      },
      body: `keyword=${encodeURIComponent(title)}`
    }).then((res) => res.json()).then((items) => {
      const streams = [];
      if (Array.isArray(items)) {
        items.forEach((item) => {
          if (item.link && item.link.startsWith("/anime/stream/")) {
            const season = seasonNum || 1;
            const episode = episodeNum || 1;
            const cleanTitle = item.title ? item.title.replace(/<\/?[^>]+(>|$)/g, "") : title;
            streams.push({
              name: "Aniworld",
              title: `${cleanTitle} S${season}E${episode} (Deutsch)`,
              url: `${ANIWORLD_BASE}${item.link}/staffel-${season}/episode-${episode}`,
              quality: "1080p • HLS",
              format: "m3u8",
              language: "Deutsch"
            });
          }
        });
      }
      return streams;
    }).catch((err) => {
      console.log("[Aniworld] Error: " + err.message);
      return [];
    });
  });
}
if (typeof module !== "undefined") {
  module.exports = { getStreams };
}
