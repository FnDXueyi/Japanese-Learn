/**
 * Limau Kana — Cloudflare Worker (Static Assets + Edge-Cached Natural Japanese TTS)
 * Static files are served directly by Cloudflare Assets; only /api/tts invokes this Worker.
 */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/tts") {
      return handleTts(request, url, ctx);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};

async function handleTts(request, url, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const rawText = (url.searchParams.get("q") || "").trim();
  if (!rawText || rawText.length > 180) {
    return new Response("Invalid query", { status: 400 });
  }

  // Edge cache lookup for instant repeat audio playback
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  const upstreamUrl =
    "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ja&q=" +
    encodeURIComponent(rawText);

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "audio/mpeg, audio/*;q=0.9, */*;q=0.5",
      },
    });

    if (!upstream.ok) {
      return new Response("TTS upstream unavailable", { status: 502 });
    }

    const audioBytes = await upstream.arrayBuffer();
    const response = new Response(audioBytes, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=604800, immutable",
        "Access-Control-Allow-Origin": "*",
      },
    });

    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch {
    return new Response("TTS error", { status: 502 });
  }
}
