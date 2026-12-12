"use strict";
const assert = require("node:assert/strict");

function installFetch(responses) {
  const calls = [];
  global.fetch = async (input) => {
    const url = typeof input === "string" ? input : input.url;
    calls.push(url);
    const match = responses.find((item) => url.includes(item.match));
    if (!match) throw new Error(`Unexpected request: ${url}`);
    return new Response(match.body, {
      status: match.status || 200,
      headers: { "content-type": match.contentType || "text/html" }
    });
  };
  return calls;
}

async function main() {
  let calls = installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "/andere-serien",
      body: '<a href="serie/Boku-no-Hero-Academia-My-Hero-Academia" title="Boku no Hero Academia">Boku no Hero Academia</a>'
    },
    {
      match: "/serie/Boku-no-Hero-Academia-My-Hero-Academia/3/de",
      body: '<a href="https://bs.cine.to/serie/Boku-no-Hero-Academia-My-Hero-Academia/3/9-All-for-One/de">Episode 9: All for One</a>'
    },
    {
      match: "/serie/Boku-no-Hero-Academia-My-Hero-Academia/3/9-All-for-One/de",
      body: '<iframe src="https://player.example/embed/episode"></iframe>'
    }
  ]);
  const burningSeries = await require("./providers/burningseries").getStreams(30984, "tv", 3, 9);
  assert.deepEqual(burningSeries, [], "BurningSeries must not advertise an HTML episode or embed page as playable media");
  assert.ok(calls.some((url) => url.includes("/serie/Boku-no-Hero-Academia-My-Hero-Academia/3/9-All-for-One/de")));

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "movie2k.cx/search?",
      body: '<h2><a href="/stream/my-hero-academia-2016">My Hero Academia</a></h2>'
    },
    {
      match: "/stream/my-hero-academia-2016",
      body: '<iframe src="https://player.example/embed/episode"></iframe>'
    }
  ]);
  const movie2k = await require("./providers/movie2k").getStreams(30984, "tv", 3, 9);
  assert.deepEqual(movie2k, [], "Movie2k must not advertise an HTML episode or embed page as playable media");

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "animetoast.cc/?s=",
      body: '<a href="/anime/my-hero-academia">My Hero Academia</a>'
    },
    {
      match: "/anime/my-hero-academia",
      body: '<a href="/episode/my-hero-academia-episode-9">Episode 9</a>'
    },
    {
      match: "/episode/my-hero-academia-episode-9",
      body: '<iframe src="https://player.example/embed/episode"></iframe>'
    }
  ]);
  const animeToast = await require("./providers/animetoast").getStreams(30984, "tv", 3, 9);
  assert.deepEqual(animeToast, [], "AnimeToast must not advertise an HTML page or hoster embed as playable media");

  const streamUrl = "https://cdn.example/episode.m3u8";
  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    { match: "link.aether.cx/tv/30984/3/9", contentType: "application/json", body: JSON.stringify({ stream: streamUrl }) },
    { match: "vidy.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "nebula.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "meridian.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "tiki.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "lul.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "fast.aether.cx/scrape?", contentType: "application/json", body: JSON.stringify({ streams: [{ url: streamUrl }] }) }
  ]);
  const aether = await require("./providers/aether").getStreams(30984, "tv", 3, 9);
  assert.ok(aether.length > 0, "Aether should return direct media URLs from provider APIs");
  assert.ok(aether.every((item) => item.url === streamUrl && item.format === "m3u8"));
  assert.ok(aether.every((item) => item.quality !== "Auto • Website"));

  console.log("Playback-source regression tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
