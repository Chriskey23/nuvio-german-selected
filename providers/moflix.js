"use strict";
const CryptoJS = require("crypto-js");
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://moflix-stream.xyz";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (X11; Linux x86_64; rv:158.0) Gecko/20100101 Firefox/158.0",
  "Referer": `${BASE}/`
};

async function getJson(url, headers = {}) {
  const response = await fetch(url, { headers: { ...HEADERS, ...headers } });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

async function getTitle(tmdbId, mediaType) {
  const type = mediaType === "movie" || mediaType === "film" ? "movie" : "tv";
  const data = await getJson(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  return data.title || data.name || data.original_title || null;
}

function normalized(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function pickTitle(results, title) {
  const wanted = normalized(title);
  const titles = (Array.isArray(results) ? results : []).filter((item) =>
    item && item.model_type === "title" && item.id != null && item.name
  );
  return titles.find((item) => normalized(item.name) === wanted)
    || titles.find((item) => {
      const candidate = normalized(item.name);
      return candidate.length > 3 && (candidate.includes(wanted) || wanted.includes(candidate));
    })
    || null;
}

function getMediaFormat(value) {
  try {
    const pathname = new URL(value).pathname;
    const match = pathname.match(/\.(m3u8|mp4|mpd)$/i);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

function mediaUrls(value, baseUrl) {
  const source = String(value || "")
    .replace(/\\\//g, "/")
    .replace(/\\u0026/gi, "&")
    .replace(/&amp;/gi, "&");
  const candidates = [];
  const regex = /(?:https?:)?\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:[?#][^"'\\\s<>]*)?/gi;
  let match;
  while ((match = regex.exec(source)) !== null) {
    let url = match[0];
    if (url.startsWith("//")) url = `https:${url}`;
    if (!getMediaFormat(url) || candidates.includes(url)) continue;
    candidates.push(url);
  }
  const relativeRegex = /(?:src|file)\s*[:=]\s*["'](\/[^"']+\.(?:m3u8|mp4|mpd)(?:[?#][^"']*)?)["']/gi;
  while ((match = relativeRegex.exec(source)) !== null) {
    const url = new URL(match[1], baseUrl).href;
    if (getMediaFormat(url) && !candidates.includes(url)) candidates.push(url);
  }
  return candidates;
}

function unpack(text) {
  const packed = (String(text || "").match(/eval\(function\(p,a,c,k,e,[\s\S]*?\.split\('\|'\)[^)]*\)\)/) || [])[0];
  const match = packed && packed.match(/\}\s*\('([\s\S]*)',\s*(.*?),\s*(\d+),\s*'([\s\S]*?)'\.split\('\|'\)/);
  if (!match) return null;
  const payload = match[1].replace(/\\'/g, "'");
  const radix = parseInt(match[2], 10) || 36;
  const symbols = match[4].split("|");
  if (symbols.length !== Number(match[3])) return null;
  const alphabet = radix > 36
    ? (radix <= 62
      ? "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
      : " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~").slice(0, radix)
    : null;
  const unbase = (word) => alphabet
    ? word.split("").reverse().reduce((sum, char, index) => sum + Math.pow(radix, index) * alphabet.indexOf(char), 0)
    : parseInt(word, radix);
  return payload.replace(/\b\w+\b/g, (word) => symbols[unbase(word)] || word);
}

function extractQuality(value) {
  const match = String(value || "").match(/(?:^|\D)(2160|1440|1080|720|576|480|360)p?(?:\D|$)/i);
  return match ? `${match[1]}p` : "Auto";
}

function streamResult(url, title, video, referer, host) {
  const format = getMediaFormat(url);
  if (!format) return null;
  const quality = extractQuality(video.quality || url);
  return {
    name: host ? `Moflix • ${host}` : "Moflix",
    title: `${title} • ${quality} • Moflix`,
    url,
    quality: `${quality} • ${format.toUpperCase()}`,
    format,
    language: "Deutsch",
    headers: { ...HEADERS, Referer: referer }
  };
}

function base64UrlBytes(value) {
  let base64 = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) base64 += "=";
  const wordArray = CryptoJS.enc.Base64.parse(base64);
  const bytes = new Uint8Array(wordArray.sigBytes);
  for (let i = 0; i < wordArray.sigBytes; i++) {
    bytes[i] = (wordArray.words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xff;
  }
  return bytes;
}

function concatBytes(first, second) {
  const result = new Uint8Array(first.length + second.length);
  result.set(first);
  result.set(second, first.length);
  return result;
}

async function fetchEmbed(url, referer) {
  const response = await fetch(url, { headers: { ...HEADERS, Referer: referer } });
  if (!response.ok) throw new Error(`Embed returned HTTP ${response.status}`);
  return { html: await response.text(), finalUrl: response.url || url };
}

async function resolveVidStack(url, title, video) {
  const parsed = new URL(url);
  const id = url.split("#").pop().split("/").filter(Boolean).pop()
    || parsed.pathname.split("/").filter(Boolean).pop();
  if (!id) return [];
  const response = await fetch(`${parsed.origin}/api/v1/video?id=${encodeURIComponent(id)}`, {
    headers: HEADERS
  });
  if (!response.ok) throw new Error(`VidStack returned HTTP ${response.status}`);
  const body = await response.text();
  const key = CryptoJS.enc.Utf8.parse("kiemtienmua911ca");
  for (const ivValue of ["1234567890oiuytr", "0123456789abcdef"]) {
    try {
      const decoded = CryptoJS.AES.decrypt(
        CryptoJS.lib.CipherParams.create({ ciphertext: CryptoJS.enc.Hex.parse(String(body).trim()) }),
        key,
        { iv: CryptoJS.enc.Utf8.parse(ivValue), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
      ).toString(CryptoJS.enc.Latin1);
      const source = (decoded.match(/"source"\s*:\s*"([^"]+)"/) || [])[1];
      if (!source) continue;
      const streamUrl = source.replace(/\\\//g, "/").replace(/\\u0026/gi, "&");
      const result = streamResult(streamUrl, title, video, url, parsed.hostname);
      if (result) return [result];
    } catch {}
  }
  return [];
}

async function resolveByseSX(url, title, video) {
  const parsed = new URL(url);
  const code = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() || "");
  if (!code) return [];

  const detailsResponse = await fetch(`${parsed.origin}/api/videos/${encodeURIComponent(code)}/embed/details`, {
    headers: HEADERS
  });
  if (!detailsResponse.ok) throw new Error(`ByseSX details returned HTTP ${detailsResponse.status}`);
  const details = await detailsResponse.json();
  if (!details.embed_frame_url) throw new Error("ByseSX details did not include an embed frame URL");

  const frameUrl = details.embed_frame_url;
  const frame = new URL(frameUrl);
  const frameCode = decodeURIComponent(frame.pathname.split("/").filter(Boolean).pop() || "");
  if (!frameCode) throw new Error("ByseSX embed frame URL did not include a video code");

  const playbackResponse = await fetch(
    `${frame.origin}/api/videos/${encodeURIComponent(frameCode)}/embed/playback`,
    {
      headers: {
        ...HEADERS,
        Accept: "*/*",
        "Accept-Language": "en-US,en;q=0.5",
        Referer: frameUrl,
        "X-Embed-Parent": url
      }
    }
  );
  if (!playbackResponse.ok) throw new Error(`ByseSX playback returned HTTP ${playbackResponse.status}`);
  const playbackData = await playbackResponse.json();
  const playback = playbackData.playback;
  if (!playback || !Array.isArray(playback.key_parts) || playback.key_parts.length < 2) {
    throw new Error("ByseSX playback response is missing its decryption data");
  }

  const keyBytes = concatBytes(base64UrlBytes(playback.key_parts[0]), base64UrlBytes(playback.key_parts[1]));
  const ivBytes = base64UrlBytes(playback.iv);
  const encryptedBytes = base64UrlBytes(playback.payload);
  const cryptoKey = await globalThis.crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["decrypt"]);
  const clearBytes = await globalThis.crypto.subtle.decrypt(
    { name: "AES-GCM", iv: ivBytes },
    cryptoKey,
    encryptedBytes
  );
  const decrypted = JSON.parse(new TextDecoder().decode(clearBytes));
  const source = decrypted.sources && decrypted.sources[0] && decrypted.sources[0].url;
  if (!source) throw new Error("ByseSX decrypted response did not contain a video source");

  const result = streamResult(source, title, video, `${parsed.origin}/`, parsed.hostname);
  return result ? [result] : [];
}

async function resolveEmbed(url, title, video) {
  const format = getMediaFormat(url);
  if (format) {
    const result = streamResult(url, title, video, `${BASE}/`, new URL(url).hostname);
    return result ? [result] : [];
  }

  const host = new URL(url).hostname.toLowerCase();
  if (host === "moflix.upns.xyz" || host === "moflix.rpmplay.xyz") {
    return resolveVidStack(url, title, video);
  }
  if (host === "moflix-stream.link") {
    return resolveByseSX(url, title, video);
  }

  let embedUrl = url;
  if (host === "moflix-stream.click") {
    embedUrl = url.replace(/\/(d|download|file|f)\//i, "/v/");
  }
  const { html, finalUrl } = await fetchEmbed(embedUrl, `${BASE}/`);
  const decoded = unpack(html) || "";
  const sources = `${decoded}\n${html}`;
  const results = [];
  for (const mediaUrl of mediaUrls(sources, finalUrl)) {
    const result = streamResult(mediaUrl, title, video, finalUrl, host);
    if (result && !results.some((item) => item.url === result.url)) results.push(result);
  }
  return results;
}

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const isMovie = mediaType === "movie" || mediaType === "film";
    if (!isMovie && (season == null || episode == null)) return [];
    const title = await getTitle(tmdbId, mediaType);
    if (!title) return [];

    const search = await getJson(`${BASE}/api/v1/search/${encodeURIComponent(title)}?loader=searchPage`);
    const match = pickTitle(search.results, title);
    if (!match) return [];

    const details = await getJson(`${BASE}/api/v1/titles/${encodeURIComponent(match.id)}?loader=titlePage`);
    const item = details.title;
    if (!item || item.id == null) return [];

    let videos;
    if (item.is_series) {
      if (isMovie) return [];
      const response = await getJson(
        `${BASE}/api/v1/titles/${encodeURIComponent(item.id)}/seasons/${encodeURIComponent(season)}/episodes/${encodeURIComponent(episode)}?loader=episodePage`
      );
      videos = response.episode && response.episode.videos;
    } else {
      if (!isMovie) return [];
      videos = item.videos;
    }

    const fullVideos = Array.isArray(videos)
      ? videos.filter((video) => video && String(video.category || "").toLowerCase() === "full" && video.src)
      : [];
    const streams = await Promise.all(fullVideos.map(async (video) => {
      try {
        return await resolveEmbed(new URL(video.src, `${BASE}/`).href, item.name || title, video);
      } catch (error) {
        console.error(`[Moflix] ${video.src}: ${error.message}`);
        return [];
      }
    }));
    return [].concat(...streams);
  } catch (error) {
    console.error(`[Moflix] ${error.message}`);
    return [];
  }
}

if (typeof module !== "undefined") module.exports = { getStreams };
