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
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Wildwood" })
    },
    {
      match: "movie2k.cx/search?",
      body: '<h2><a href="/stream/wildwood-2026-dHQyMDU2Nzg1LTAwODZjZT">Wildwood</a></h2>'
    },
    {
      match: "/stream/wildwood-2026-dHQyMDU2Nzg1LTAwODZjZT",
      body: `<h1>Wildwood</h1><div id="tablemoviesindex2"><a href="#" onclick="return loadMirror('https://voe.sx/e/wildwood')">VOE</a></div>`
    }
  ]);
  const movie2kMovie = await require("./providers/movie2k").getStreams(2056785, "movie");
  assert.equal(movie2kMovie.length, 1, "Movie2k should extract film mirror URLs");
  assert.equal(movie2kMovie[0].url, "https://voe.sx/e/wildwood");
  assert.equal(movie2kMovie[0].format, "url");
  assert.notEqual(movie2kMovie[0].quality, "Auto • Website");

  const encodeEpisodeId = (season, episode) => Buffer.from(`tt26545992-s${season}e${episode}-`).toString("base64").replace(/=+$/, "");
  const seriesCalls = installFetch([
    {
      match: "api.themoviedb.org/3/tv/26545992?",
      contentType: "application/json",
      body: JSON.stringify({ name: "Lanterns" })
    },
    {
      match: "movie2k.cx/search?",
      body: '<h2><a href="/stream/lanterns-2026-dHQyNjU0NTk5Mi0wMDg2Y2?type=tv&amp;lang=de">Lanterns</a></h2>'
    },
    {
      match: "/stream/lanterns-2026-dHQyNjU0NTk5Mi0wMDg2Y2?type=tv&lang=de",
      body: `<h1>Lanterns</h1>
        <table data-episode-id="${encodeEpisodeId(3, 8)}"><div id="tablemoviesindex2"><a href="#" onclick="return loadMirror('https://voe.sx/e/lanterns-s03e08')">VOE</a></div></table>
        <table data-episode-id="${encodeEpisodeId(3, 9)}"><div id="tablemoviesindex2"><a href="#" onclick="return loadMirror('https://voe.sx/e/lanterns-s03e09')">VOE</a></div></table>`
    }
  ]);
  const movie2kSeries = await require("./providers/movie2k").getStreams(26545992, "tv", 3, 9);
  assert.equal(movie2kSeries.length, 1, "Movie2k should select only the requested episode mirrors");
  assert.equal(movie2kSeries[0].url, "https://voe.sx/e/lanterns-s03e09");
  assert.ok(seriesCalls.some((url) => url.includes("?type=tv&lang=de")));
  const missingMovie2kEpisode = await require("./providers/movie2k").getStreams(26545992, "tv", 3, 10);
  assert.deepEqual(missingMovie2kEpisode, [], "Movie2k should return no sources when the requested episode is absent");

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
      body: '<a href="/episode/my-hero-academia-s03-episode-9">S3 E9</a>'
    },
    {
      match: "/episode/my-hero-academia-s03-episode-9",
      body: '<video src="https://cdn.example/my-hero-episode-9.m3u8"></video>'
    }
  ]);
  const animeToastDirect = await require("./providers/animetoast").getStreams(30984, "tv", 3, 9);
  assert.equal(animeToastDirect.length, 1, "AnimeToast should retain direct media links for the selected episode");
  assert.equal(animeToastDirect[0].format, "m3u8");
  assert.notEqual(animeToastDirect[0].quality, "Auto • Website");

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
