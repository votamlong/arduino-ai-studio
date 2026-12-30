/**
 * Cloudflare Worker Proxy cho Gemini API (Interactions API v1) — Arduino AI Studio
 * Tác giả & Bản quyền: thầy Võ Tâm Long — ĐT: 0366504862
 *
 * Triển khai miễn phí trên Cloudflare Workers Free để giấu GEMINI_API_KEY:
 *   cd worker
 *   npx wrangler secret put GEMINI_API_KEY
 *   npx wrangler deploy
 */

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1/interactions';

function corsHeaders(origin, allowedOrigin) {
  const allow = allowedOrigin && allowedOrigin !== '*' ? allowedOrigin : origin || '*';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '*';
    const headers = corsHeaders(origin, env.ALLOWED_ORIGIN);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== 'POST') {
      return new Response(
        JSON.stringify({ error: 'Method Not Allowed. Chỉ hỗ trợ POST JSON.' }),
        { status: 405, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({
          error: 'Worker chưa cài GEMINI_API_KEY. Hãy chạy: wrangler secret put GEMINI_API_KEY',
        }),
        { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }

    try {
      const body = await request.json();
      const payload = {
        model: typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'gemini-helium',
        input: body.input,
        store: false,
      };
      if (body.system_instruction) payload.system_instruction = body.system_instruction;
      if (body.response_format) payload.response_format = body.response_format;

      const upstream = await fetch(GEMINI_INTERACTIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify(payload),
      });

      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: {
          ...headers,
          'Content-Type': 'application/json; charset=utf-8',
        },
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: `Proxy Error: ${err instanceof Error ? err.message : String(err)}` }),
        { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }
  },
};
