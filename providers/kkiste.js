"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://kkiste.eu";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": `${BASE}/` };
async function getTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.title || data.name || data.original_title || null;
}
function normalized(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  try {
    const type = mediaType === "tv" || mediaType === "series" ? "tvseries" : "movies";
    const title = await getTitle(tmdbId, mediaType);
    if (!title) return [];
    const browseUrl = `${BASE}/data/browse/?lang=2&keyword=${encodeURIComponent(title)}&year=&type=${type}&page=1`;
    const search = await fetch(browseUrl, { headers: { ...HEADERS, Accept: "application/json", "X-Requested-With": "XMLHttpRequest" } });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const data = await search.json();
    const movies = Array.isArray(data.movies) ? data.movies : [];
    const wanted = normalized(title);
    const item = movies.find((movie) => normalized(movie.title).includes(wanted) || wanted.includes(normalized(movie.title)));
    if (!item || !item._id) return [];
    const watch = await fetch(`${BASE}/data/watch/?_id=${encodeURIComponent(item._id)}`, {
      headers: { ...HEADERS, Accept: "application/json", "X-Requested-With": "XMLHttpRequest", Referer: browseUrl }
    });
    if (!watch.ok) throw new Error(`Watch endpoint returned ${watch.status}`);
    const watchData = await watch.json();
    const streams = Array.isArray(watchData.streams) ? watchData.streams : [];
    const urls = streams.filter((stream) => {
      if (!stream.stream) return false;
      return !seasonNum || (Number(stream.s) === Number(seasonNum) && Number(stream.e) === Number(episodeNum));
    });
    return urls.map((stream) => {
      let url = stream.stream;
      if (url.startsWith("//")) url = `https:${url}`;
      else if (url.startsWith("/")) url = `${BASE}${url}`;
      return {
        name: `KKiste • ${stream.hoster || "Stream"}`,
        title: `${title}${seasonNum ? ` S${seasonNum}E${episodeNum}` : ""} • KKiste`,
        url,
        quality: stream.release || "Auto • Link",
        format: /\.(m3u8|mp4)(?:\?|$)/i.test(url) ? (url.includes(".m3u8") ? "m3u8" : "mp4") : "url",
        language: watchData.lang === "3" ? "Englisch" : "Deutsch",
        headers: { ...HEADERS, Referer: browseUrl }
      };
    });
  } catch (error) {
    console.log(`[KKiste] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
