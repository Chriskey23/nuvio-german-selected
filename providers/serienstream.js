"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const SERIENSTREAM_BASE = "https://serienstream.to";
function getTmdbTitle(tmdbId) {
  return fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`).then((res) => res.json()).then((data) => data.name || data.original_name).catch(() => null);
}
function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  if (mediaType !== "tv" && mediaType !== "series") {
    return Promise.resolve([]);
  }
  return getTmdbTitle(tmdbId).then((title) => {
    if (!title) return [];
    const searchUrl = `${SERIENSTREAM_BASE}/suche?term=${encodeURIComponent(title)}&tab=shows`;
    return fetch(searchUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Referer": SERIENSTREAM_BASE
      }
    }).then((res) => res.text()).then((html) => {
      const streams = [];
      const linkMatch = html.match(/href=["'](\/serie\/stream\/[^"']+)["']/gi);
      if (linkMatch) {
        linkMatch.forEach((linkPath) => {
          const cleanPath = linkPath.replace(/href=["']/, "").replace(/["']/, "");
          const season = seasonNum || 1;
          const episode = episodeNum || 1;
          const epUrl = `${SERIENSTREAM_BASE}${cleanPath}/staffel-${season}/episode-${episode}`;
          streams.push({
            name: "Serienstream / S.to",
            title: `${title} S${season}E${episode} (Deutsch)`,
            url: epUrl,
            quality: "Auto • HLS",
            format: "m3u8",
            language: "Deutsch"
          });
        });
      }
      return streams;
    }).catch((err) => {
      console.log("[Serienstream] Error: " + err.message);
      return [];
    });
  });
}
if (typeof module !== "undefined") {
  module.exports = { getStreams };
}
