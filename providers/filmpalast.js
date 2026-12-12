"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const FILMPALAST_BASE = "https://filmpalast.to";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  "Referer": FILMPALAST_BASE
};
function getMediaFileName(url) {
  const path = String(url || "").split("?")[0].split("#")[0];
  const fileName = path.substring(path.lastIndexOf("/") + 1);
  return /\.(?:mp4|m3u8|mpd|webm|mov|mkv)$/i.test(fileName) ? fileName : null;
}
function getTmdbTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  return fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`).then((res) => res.json()).then((data) => data.title || data.name || data.original_title).catch(() => null);
}
function getFirestreamSlug(url) {
  const match = url.match(/^https?:\/\/[^/]*firestream\.to\/e\/([^/?#]+)/i);
  return match ? match[1] : null;
}
function extractFirestream(embedUrl, moviePageUrl, title) {
  const slug = getFirestreamSlug(embedUrl);
  if (!slug) return Promise.resolve([]);
  const origin = "https://firestream.to";
  const pageHeaders = {
    "User-Agent": HEADERS["User-Agent"],
    "Referer": moviePageUrl
  };
  return fetch(embedUrl, { headers: pageHeaders }).then((res) => {
    if (!res.ok) return [];
    return res.text().then((html) => {
      const blobMatch = html.match(/<script[^>]+id=["']token-blob["'][^>]*>([^<]+)<\/script>/i);
      if (!blobMatch || !blobMatch[1]) return [];
      return fetch(`${origin}/api/videos/${encodeURIComponent(slug)}/resolve`, {
        method: "POST",
        headers: {
          "User-Agent": HEADERS["User-Agent"],
          "Referer": embedUrl,
          "Origin": origin,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ blob: blobMatch[1].trim() })
      }).then((resolveRes) => {
        if (!resolveRes.ok) return [];
        return resolveRes.json().then((data) => {
          const candidates = [
            { url: data.signedVideoUrl, quality: "1080p", label: "HD" },
            { url: data.signedVideoSdUrl, quality: "720p", label: "SD" }
          ];
          return candidates.filter((candidate) => typeof candidate.url === "string" && /^https?:\/\//i.test(candidate.url)).map((candidate) => {
            const fileName = getMediaFileName(candidate.url);
            return {
            name: fileName ? `Filmpalast \u2022 Firestream \u2022 ${fileName}` : "Filmpalast \u2022 Firestream",
            title: `${title} \u2022 Deutsch ${candidate.quality}`,
            url: candidate.url,
            quality: `${candidate.quality} \u2022 ${candidate.url.includes(".m3u8") ? "HLS" : "MP4"}`,
            format: candidate.url.includes(".m3u8") ? "m3u8" : "mp4",
            language: "Deutsch",
            filename: fileName,
            headers: {
              "User-Agent": HEADERS["User-Agent"],
              "Referer": embedUrl
            }
            };
          });
        }).catch(() => []);
      });
    });
  }).catch(() => []);
}
function extractHoster(url, moviePageUrl, title) {
  if (getFirestreamSlug(url)) {
    return extractFirestream(url, moviePageUrl, title);
  }
  return Promise.resolve([]);
}
function getStreams(tmdbId, mediaType) {
  return getTmdbTitle(tmdbId, mediaType).then((title) => {
    if (!title) return [];
    const searchUrl = `${FILMPALAST_BASE}/search/title/${encodeURIComponent(title)}`;
    return fetch(searchUrl, { headers: HEADERS }).then((res) => res.text()).then((html) => {
      const searchMatches = html.match(/href=["'](?:\/\/)??(?:filmpalast\.to)?(\/stream\/[^"']+)["']/gi);
      if (!searchMatches) return [];
      const firstMatchPath = searchMatches[0].replace(/href=["']/, "").replace(/["']$/, "");
      const fullMovieUrl = firstMatchPath.startsWith("http") ? firstMatchPath : firstMatchPath.startsWith("//") ? `https:${firstMatchPath}` : `${FILMPALAST_BASE}${firstMatchPath}`;
      return fetch(fullMovieUrl, { headers: HEADERS }).then((res) => res.text()).then((movieHtml) => {
        const hosterUrls = [];
        const addHosterUrl = (url) => {
          if (url && !hosterUrls.includes(url)) hosterUrls.push(url);
        };
        const dataUrlReg = /data-player-url=["'](https?:\/\/[^"']+)["']/gi;
        let m;
        while ((m = dataUrlReg.exec(movieHtml)) !== null) {
          addHosterUrl(m[1]);
        }
        const hrefReg = /class=["'][^"']*iconPlay[^"']*["'][^>]*href=["'](https?:\/\/[^"']+)["']/gi;
        while ((m = hrefReg.exec(movieHtml)) !== null) {
          addHosterUrl(m[1]);
        }
        const hosterReg = /href=["'](https?:\/\/(?:voe\.sx|firestream\.to|odysseusa\.cc|vidsonic\.net|hxfile\.co|dood\.[a-z]+|streamtape\.com)\/[^"']+)["']/gi;
        while ((m = hosterReg.exec(movieHtml)) !== null) {
          addHosterUrl(m[1]);
        }
        return Promise.all(hosterUrls.map((url) => extractHoster(url, fullMovieUrl, title))).then((results) => [].concat.apply([], results));
      });
    }).catch((err) => {
      console.log("[Filmpalast] Error: " + err.message);
      return [];
    });
  });
}
if (typeof module !== "undefined") {
  module.exports = { getStreams };
}
