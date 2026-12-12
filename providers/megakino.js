"use strict";
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  "Referer": "https://megakino32.com/"
};
function getTmdbTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  return fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`).then((res) => res.json()).then((data) => data.title || data.name || data.original_title).catch(() => null);
}
function getHosterName(url) {
  if (url.includes("voe.sx") || url.includes("voe")) return "VOE HD";
  if (url.includes("gxplayer")) return "GXPlayer HD";
  if (url.includes("streamtape")) return "Streamtape HD";
  if (url.includes("dood")) return "Doodstream HD";
  return "Hoster Stream HD";
}
function getStreams(tmdbId, mediaType) {
  return getTmdbTitle(tmdbId, mediaType).then((title) => {
    if (!title) return [];
    return fetch("https://megakino32.com/index.php?yg=token", { headers: HEADERS }).then((tokenRes) => {
      const cookie = tokenRes.headers.get("set-cookie") || "";
      const reqHeaders = __spreadProps(__spreadValues({}, HEADERS), { "Cookie": cookie });
      return fetch("https://megakino32.com/", {
        method: "POST",
        headers: __spreadProps(__spreadValues({}, reqHeaders), { "Content-Type": "application/x-www-form-urlencoded" }),
        body: `do=search&subaction=search&story=${encodeURIComponent(title)}`
      }).then((res) => res.text()).then((html) => {
        const relMatches = html.match(/href=["'](\/[^"']+\.html)["']/gi) || [];
        if (relMatches.length === 0) return [];
        const cleanTitle = title.toLowerCase().replace(/[^a-z0-9]/gi, "");
        const matchingRel = relMatches.find((m) => m.toLowerCase().replace(/[^a-z0-9]/gi, "").includes(cleanTitle)) || relMatches[0];
        const moviePageUrl = "https://megakino32.com" + matchingRel.replace(/href=["']/, "").replace(/["']$/, "");
        return fetch(moviePageUrl, { headers: reqHeaders }).then((res) => res.text()).then((movieHtml) => {
          const streams = [];
          const iframeMatches = movieHtml.match(/<iframe[^>]+(?:src|data-src)=["']([^"']+)["']/gi);
          if (iframeMatches) {
            iframeMatches.forEach((iframeTag) => {
              const srcMatch = iframeTag.match(/(?:src|data-src)=["']([^"']+)["']/i);
              if (srcMatch && srcMatch[1] && !srcMatch[1].includes("youtube.com")) {
                const hoster = getHosterName(srcMatch[1]);
                streams.push({
                  name: `Megakino \u2022 ${hoster}`,
                  title: `${title} \u2022 Deutsch 1080p`,
                  url: srcMatch[1],
                  quality: "Auto • HLS",
                  format: "m3u8",
                  language: "Deutsch",
                  headers: {
                    "User-Agent": HEADERS["User-Agent"],
                    "Referer": moviePageUrl,
                    "Cookie": cookie
                  }
                });
              }
            });
          }
          return streams;
        });
      });
    }).catch((err) => {
      console.log("[Megakino] Error: " + err.message);
      return [];
    });
  });
}
if (typeof module !== "undefined") {
  module.exports = { getStreams };
}
