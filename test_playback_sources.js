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
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "movie2k.cx/search?",
      body: '<h2><a href="/stream/die-odyssee--dHQzMzc2NDI1OC0wMDg2Y2">Die Odyssee</a></h2>'
    },
    {
      match: "/stream/die-odyssee--dHQzMzc2NDI1OC0wMDg2Y2",
      body: `<h1>Die Odyssee</h1><div id="tablemoviesindex2"><a href="#" onclick="return loadMirror('https://voe.sx/e/die-odyssee')">VOE</a></div>`
    }
  ]);
  const movie2kMovie = await require("./providers/movie2k").getStreams(2056785, "movie");
  assert.deepEqual(movie2kMovie, [], "Movie2k must not return a hoster webpage as a playable film stream");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "movie2k.cx/search?",
      body: '<h2><a href="/stream/die-odyssee--dHQzMzc2NDI1OC0wMDg2Y2">Die Odyssee</a></h2>'
    },
    {
      match: "/stream/die-odyssee--dHQzMzc2NDI1OC0wMDg2Y2",
      body: `<h1>Die Odyssee</h1><div id="tablemoviesindex2">
        <a href="#" onclick="return loadMirror('https://voe.sx/e/die-odyssee')">VOE</a>
        <a href="#" onclick="return loadMirror('https://cdn.example/die-odyssee-1080p.mp4?token=abc')">1080p</a>
      </div>`
    }
  ]);
  const movie2kDirect = await require("./providers/movie2k").getStreams(2056785, "movie");
  assert.equal(movie2kDirect.length, 1, "Movie2k should retain only direct media links");
  assert.equal(movie2kDirect[0].url, "https://cdn.example/die-odyssee-1080p.mp4?token=abc");
  assert.equal(movie2kDirect[0].format, "mp4");
  assert.equal(movie2kDirect[0].quality, "1080p");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "movie2k.cx/search?",
      body: '<h2><a href="/stream/die-odyssee--dHQzMzc2NDI1OC0wMDg2Y2">Die Odyssee</a></h2>'
    },
    {
      match: "/stream/die-odyssee--dHQzMzc2NDI1OC0wMDg2Y2",
      body: `<h1>Die Odyssee</h1><div id="tablemoviesindex2">
        <a href="#" onclick="return loadMirror('https://firestream.to/playback/1Jn0I3Idq-q0vXB5D-YpUsDF-swEJQkpc2wFpgw2Tzg/hd/video.m3u8')">Firestream</a>
      </div>`
    }
  ]);
  const firestream = await require("./providers/movie2k").getStreams(2056785, "movie");
  assert.equal(firestream.length, 1, "Movie2k should retain Firestream HLS links until a specific failure is confirmed");
  assert.equal(firestream[0].url, "https://firestream.to/playback/1Jn0I3Idq-q0vXB5D-YpUsDF-swEJQkpc2wFpgw2Tzg/hd/video.m3u8");
  assert.equal(firestream[0].format, "m3u8");

  installFetch([
    { match: "api.themoviedb.org/3/movie/2056785?", contentType: "application/json", body: JSON.stringify({ title: "Die Odyssee" }) },
    { match: "filmo.to/search?q=", body: '<a href="/movies/die-odyssee">Die Odyssee</a>' },
    { match: "filmo.to/movies/die-odyssee", body: '<div class="provider-chip" data-p="payload-a"></div><div class="provider-chip" data-p="payload-b"></div>' },
    { match: "filmo.to/n/resolved-a", body: '<script>var file="https://cdn.example/die-odyssee-1080p.m3u8"</script>' },
    { match: "filmo.to/n", contentType: "application/json", body: JSON.stringify({ x: "resolved-a" }) }
  ]);
  const filmoStreams = await require("./providers/filmo").getStreams(2056785, "movie");
  assert.equal(filmoStreams.length, 1, "Filmo should return an extracted direct media URL");
  assert.equal(filmoStreams[0].url, "https://cdn.example/die-odyssee-1080p.m3u8");
  assert.equal(filmoStreams[0].format, "m3u8");

  installFetch([
    { match: "api.themoviedb.org/3/movie/2056785?", contentType: "application/json", body: JSON.stringify({ title: "Die Odyssee" }) },
    { match: "megakino32.com/index.php?yg=token", body: "token" },
    { match: "megakino32.com/die-odyssee.html", body: '<iframe src="https://cdn.example/embed/die-odyssee"></iframe>' },
    { match: "cdn.example/embed/die-odyssee", body: '<script>const file="https://cdn.example/die-odyssee-1080p.mp4"</script>' },
    { match: "megakino32.com/", body: '<a href="/die-odyssee.html">Die Odyssee</a>' }
  ]);
  const megakinoStreams = await require("./providers/megakino").getStreams(2056785, "movie");
  assert.equal(megakinoStreams.length, 1, "MegaKino should extract direct media from its embed");
  assert.equal(megakinoStreams[0].url, "https://cdn.example/die-odyssee-1080p.mp4");
  assert.equal(megakinoStreams[0].format, "mp4");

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
        <table data-episode-id="${encodeEpisodeId(3, 8)}"><div id="tablemoviesindex2"><a href="#" onclick="return loadMirror('https://cdn.example/lanterns-s03e08.m3u8')">HLS</a></div></table>
        <table data-episode-id="${encodeEpisodeId(3, 9)}"><div id="tablemoviesindex2"><a href="#" onclick="return loadMirror('https://cdn.example/lanterns-s03e09.m3u8')">HLS</a></div></table>`
    }
  ]);
  const movie2kSeries = await require("./providers/movie2k").getStreams(26545992, "tv", 3, 9);
  assert.equal(movie2kSeries.length, 1, "Movie2k should select only the requested episode mirrors");
  assert.equal(movie2kSeries[0].url, "https://cdn.example/lanterns-s03e09.m3u8");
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
      body: '<meta content="PT23M42S" itemprop="duration"><video src="https://cdn.example/my-hero-episode-9-1080p.m3u8"></video>'
    }
  ]);
  const animeToastDirect = await require("./providers/animetoast").getStreams(30984, "tv", 3, 9);
  assert.equal(animeToastDirect.length, 1, "AnimeToast should retain direct media links for the selected episode");
  assert.equal(animeToastDirect[0].format, "m3u8");
  assert.equal(animeToastDirect[0].resolution, "1080p");
  assert.equal(animeToastDirect[0].duration, "23 min 42 sec");
  assert.equal(animeToastDirect[0].quality, "1080p • M3U8");
  assert.notEqual(animeToastDirect[0].quality, "Auto • Website");

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    { match: "anime-loads.org/search/page/1?", body: '<a href="/anime-series/my-hero">My Hero Academia</a>' },
    { match: "/anime-series/my-hero", body: '<a class="list-group-item" href="/episode-9">Ep. 9</a>' },
    { match: "/episode-9", body: '<iframe src="https://host.example/embed/9"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/animeloads").getStreams(30984, "tv", 1, 9), [],
    "AnimeLoads must not return hoster pages or episode pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "anime-base.net/api/search",
      contentType: "application/json",
      body: JSON.stringify({ series: [{ category: "anime", name: "My Hero Academia", nameSlug: "my-hero" }] })
    },
    { match: "anime-base.net/anime/my-hero", body: '<iframe src="https://host.example/embed/9"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/animebase").getStreams(30984, "tv", 1, 9), [],
    "AnimeBase must not return hoster pages or title pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Wildwood" })
    },
    { match: "flixfilmplus.de/browse?search=", body: '<a href="/wildwood">Wildwood</a>' },
    { match: "flixfilmplus.de/wildwood", body: '<iframe src="https://host.example/embed/wildwood"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/flixfilmplus").getStreams(2056785, "movie"), [],
    "FlixFilmPlus must not return hoster pages or title pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Wildwood" })
    },
    { match: "streamkiste.blog/streamkiste/?s=", body: '<a href="/streamkiste/wildwood">Wildwood</a>' },
    { match: "streamkiste.blog/streamkiste/wildwood", body: '<iframe src="https://host.example/embed/wildwood"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/streamkiste").getStreams(2056785, "movie"), [],
    "StreamKiste must not return hoster pages or title pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Wildwood", imdb_id: "tt2056785" })
    },
    { match: "getmoviez.cc/movies/tt2056785", body: '<iframe src="https://host.example/embed/wildwood"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/getmoviez").getStreams(2056785, "movie"), [],
    "GetMoviez must not return hoster pages or title pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/12345?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "kkiste.eu/data/browse/",
      contentType: "application/json",
      body: JSON.stringify({ movies: [{ _id: "movie-123", title: "Die Odyssee" }] })
    },
    {
      match: "kkiste.eu/data/watch/?_id=movie-123",
      contentType: "application/json",
      body: JSON.stringify({
        lang: "2",
        streams: [
          { stream: "https://cdn.example/odyssey-1080p.mp4", hoster: "CDN", release: "1080p" },
          { stream: "https://cdn.example/odyssey-1080p.mp4#duplicate", hoster: "CDN", release: "1080p" },
          { stream: "https://voe.sx/e/odyssey", hoster: "VOE", release: "HD" },
          { stream: "javascript:alert(1)", hoster: "Invalid", release: "HD" }
        ]
      })
    }
  ]);
  const kkiste = await require("./providers/kkiste").getStreams(12345, "movie");
  assert.equal(kkiste.length, 1, "Kkiste must deduplicate identical media URLs and omit non-media links");
  assert.equal(kkiste[0].url, "https://cdn.example/odyssey-1080p.mp4");
  assert.equal(kkiste[0].format, "mp4");

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "kkiste.eu/data/browse/",
      contentType: "application/json",
      body: JSON.stringify({ movies: [{ _id: "series-123", title: "My Hero Academia" }] })
    },
    {
      match: "kkiste.eu/data/watch/?_id=series-123",
      contentType: "application/json",
      body: JSON.stringify({
        streams: [
          { stream: "https://cdn.example/s03e08.m3u8", s: 3, e: 8 },
          { stream: "https://cdn.example/s03e09.m3u8", s: 3, e: 9 },
          { stream: "https://cdn.example/s03e10.m3u8", s: 3, e: 10 }
        ]
      })
    }
  ]);
  const kkisteEpisode = await require("./providers/kkiste").getStreams(30984, "tv", 3, 9);
  assert.equal(kkisteEpisode.length, 1, "Kkiste should return only the requested episode");
  assert.equal(kkisteEpisode[0].url, "https://cdn.example/s03e09.m3u8");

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
