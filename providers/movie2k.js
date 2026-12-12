"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://movie2k.cx";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };
async function getTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.title || data.name || data.original_title || null;
}
function absoluteUrl(url) {
  if (!url) return "";
  url = url.replace(/&amp;/gi, "&");
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}
function findPages(html, title) {
  const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const pages = [];
  const re = /<h2\b[^>]*>[\s\S]*?<a\b[^>]*href=["']((?:https?:\/\/[^"']+)?\/stream\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/h2>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const text = m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const normalized = text.replace(/^\[SERIE\]\s*/i, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!wanted || normalized.includes(wanted) || wanted.includes(normalized)) pages.push(absoluteUrl(m[1]));
  }
  return pages;
}
function decodeEpisodeId(value) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const encoded = String(value || "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  let output = "";
  let buffer = 0;
  let bits = 0;
  for (const char of encoded) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) continue;
    buffer = (buffer << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output += String.fromCharCode((buffer >> bits) & 255);
      buffer &= (1 << bits) - 1;
    }
  }
  return output;
}
function getEpisodeNumber(encodedId) {
  const match = decodeEpisodeId(encodedId).match(/-s(\d+)e(\d+)-/i);
  return match ? [Number(match[1]), Number(match[2])] : null;
}
function getAttribute(tag, name) {
  const match = tag.match(new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i"));
  return match ? match[1] || match[2] || match[3] || "" : "";
}
function getMediaFormat(url) {
  try {
    const parsed = new URL(url);
    if (
      /(?:^|\.)firestream\.to$/i.test(parsed.hostname) &&
      /^\/playback\/.+\/video\.m3u8$/i.test(parsed.pathname)
    ) return null;
    const match = parsed.pathname.match(/\.(m3u8|mp4|mpd)$/i);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}
function extractHosters(html, pageUrl, title, seasonNum, episodeNum) {
  const urls = [];
  const isEpisodeRequest = Number(seasonNum) > 0 && Number(episodeNum) > 0;
  const tables = [];
  const tableRe = /<table\b[^>]*data-episode-id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/table>/gi;
  let tableMatch;
  while ((tableMatch = tableRe.exec(html)) !== null) {
    tables.push({ id: tableMatch[1], html: tableMatch[2] });
  }
  let sourceHtml = html;
  if (isEpisodeRequest) {
    const selected = tables.find((table) => {
      const number = getEpisodeNumber(table.id);
      return number && number[0] === Number(seasonNum) && number[1] === Number(episodeNum);
    });
    if (!selected) return [];
    sourceHtml = selected.html;
  } else if (tables.length > 0) {
    return [];
  }

  const containers = [];
  const containerRe = /<div\b[^>]*id=["']tablemoviesindex2["'][^>]*>([\s\S]*?)<\/div>/gi;
  let containerMatch;
  while ((containerMatch = containerRe.exec(sourceHtml)) !== null) {
    containers.push(containerMatch[1]);
  }
  const htmlToParse = containers.length ? containers.join("\n") : sourceHtml;
  const anchorRe = /<a\b[^>]*>[\s\S]*?<\/a>/gi;
  let anchorMatch;
  while ((anchorMatch = anchorRe.exec(htmlToParse)) !== null) {
    const tag = anchorMatch[0];
    const onclick = getAttribute(tag, "onclick");
    const href = getAttribute(tag, "href");
    const mirror = onclick.match(/loadMirror\s*\(\s*['"]([^'"]+)['"]\s*\)/i);
    let url = mirror ? mirror[1] : /^https?:\/\//i.test(href) ? href : "";
    if (!url) continue;
    url = absoluteUrl(url);
    if (!/^https?:\/\//i.test(url) || /movie2k\.cx|youtube\.com/i.test(url) || urls.some((item) => item.url === url)) continue;
    const format = getMediaFormat(url);
    if (!format) continue;
    const label = tag.replace(/<[^>]*>/g, " ").trim();
    const hosterName = cleanHosterName(label, url);
    const quality = (tag.match(/alt=["']([^"']*(?:HD|SD|CAM)[^"']*)["']/i) || [])[1]
      || (label.match(/\b(?:2160|1440|1080|720|576|480|360)p?\b/i) || [])[0]
      || "Auto";
    urls.push({
      name: hosterName ? `Movie2k • ${hosterName}` : "Movie2k",
      title: `${title}${isEpisodeRequest ? ` S${seasonNum}E${episodeNum}` : ""} • Movie2k`,
      url,
      quality,
      format,
      language: "Deutsch",
      headers: { ...HEADERS, Referer: pageUrl }
    });
  }
  return urls;
}
function cleanHosterName(text, url) {
  const label = String(text || "").replace(/\s+/g, " ").trim();
  if (label && label.length < 40 && !/^(?:mirror|stream|watch|play)$/i.test(label)) return label;
  try {
    return url.match(/^https?:\/\/([^/?#]+)/i)[1].replace(/^www\./, "");
  } catch {
    return "";
  }
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  try {
    const title = await getTitle(tmdbId, mediaType);
    if (!title) return [];
    const search = await fetch(`${BASE}/search?q=${encodeURIComponent(title)}`, { headers: HEADERS });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const pages = findPages(await search.text(), title);
    if (!pages.length) return [];
    const pageUrl = pages.find((url) => {
      const isSeriesUrl = /[?&]type=(?:tv|series)\b/i.test(url);
      return Number(seasonNum) > 0 ? isSeriesUrl : !isSeriesUrl;
    }) || pages[0];
    const page = await fetch(pageUrl, { headers: HEADERS });
    if (!page.ok) throw new Error(`Title page returned ${page.status}`);
    return extractHosters(await page.text(), pageUrl, title, seasonNum, episodeNum);
  } catch (error) {
    console.log(`[Movie2k] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
