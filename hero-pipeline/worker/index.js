// matboss-hero: serves the call-proof hero's public files from the R2 bucket bound as BUCKET.
//
//   GET /manifest.json            the approved pairs (changes on every publish; cached 60 s)
//   GET /clips/<sha>.m4a          one statement (content-hashed name: cached for a year)
//   GET /music/<name>.(m4a|mp3)   the background track, once one is chosen
//
// Range requests are answered with 206 (Safari will not play audio without them), and CORS is open to the site so
// the page's Web Audio analyser may read the audio for the live waveform. Everything else is a 404.

const ALLOWED_ORIGINS = [
  /^https:\/\/(www\.)?matboss\.online$/,
  /^https:\/\/[a-z0-9-]+--[a-z0-9-]+\.netlify\.app$/,
  /^https:\/\/[a-z0-9-]+\.netlify\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];
const KEY = /^(manifest\.json|clips\/[a-f0-9]{16,64}\.m4a|music\/[A-Za-z0-9._-]+\.(m4a|mp3))$/;
const TYPES = { json: 'application/json; charset=utf-8', m4a: 'audio/mp4', mp3: 'audio/mpeg' };

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const ok = ALLOWED_ORIGINS.some((re) => re.test(origin));
  return {
    'Access-Control-Allow-Origin': ok ? origin : 'https://matboss.online',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, If-None-Match',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, ETag',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405, headers: { ...cors, Allow: 'GET, HEAD, OPTIONS' } });
    }
    const key = decodeURIComponent(new URL(request.url).pathname.replace(/^\/+/, ''));
    if (!KEY.test(key)) return new Response('Not found', { status: 404, headers: cors });

    const object = await env.BUCKET.get(key, { range: request.headers, onlyIf: request.headers });
    if (object === null) return new Response('Not found', { status: 404, headers: cors });

    const headers = new Headers(cors);
    headers.set('Content-Type', TYPES[key.split('.').pop()] || 'application/octet-stream');
    headers.set('ETag', object.httpEtag);
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Cache-Control', key === 'manifest.json'
      ? 'public, max-age=60, stale-while-revalidate=300'
      : 'public, max-age=31536000, immutable');
    headers.set('X-Content-Type-Options', 'nosniff');

    if (!('body' in object)) return new Response(null, { status: 304, headers }); // If-None-Match matched

    let status = 200;
    let start = 0;
    let end = object.size - 1;
    if (object.range && request.headers.has('Range')) {
      // R2's range object can carry every key with some of them undefined: test the types, not the keys.
      const r = object.range;
      if (typeof r.suffix === 'number') {
        start = Math.max(0, object.size - r.suffix);
      } else {
        start = typeof r.offset === 'number' ? r.offset : 0;
        if (typeof r.length === 'number') end = Math.min(object.size - 1, start + r.length - 1);
      }
      status = 206;
      headers.set('Content-Range', `bytes ${start}-${end}/${object.size}`);
    }
    headers.set('Content-Length', String(Math.max(0, end - start + 1)));
    return new Response(request.method === 'HEAD' ? null : object.body, { status, headers });
  },
};
