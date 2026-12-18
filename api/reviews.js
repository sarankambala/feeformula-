/**
 * Vercel Serverless Function: /api/reviews
 * Supports:
 *  1. Google Sheets Apps Script Web App (GOOGLE_APPS_SCRIPT_URL) — reads & writes Status/Remarks directly in your Google Sheet
 *  2. Upstash Redis / Vercel KV (KV_REST_API_URL / UPSTASH_REDIS_REST_URL)
 */

const REDIS_KEY = 'apdpms_formula_reviews_v1';

function getRedisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ''), token };
}

async function redisGet(config) {
  const res = await fetch(`${config.url}/get/${REDIS_KEY}`, {
    headers: { Authorization: `Bearer ${config.token}` },
  });
  if (!res.ok) throw new Error(`Redis GET failed: ${res.status}`);
  const data = await res.json();
  if (!data.result) return {};
  return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
}

async function redisSet(config, reviewsObj) {
  const res = await fetch(`${config.url}/set/${REDIS_KEY}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(JSON.stringify(reviewsObj)),
  });
  if (!res.ok) throw new Error(`Redis SET failed: ${res.status}`);
  return true;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // 1. Google Sheets Apps Script backend (preferred if configured)
  const appsScriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
  if (appsScriptUrl) {
    try {
      if (req.method === 'GET') {
        const gsRes = await fetch(appsScriptUrl, { redirect: 'follow' });
        const data = await gsRes.json();
        return res.status(200).json({ synced: true, reviews: data.reviews || {} });
      }
      if (req.method === 'POST') {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        const gsRes = await fetch(appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviews: body?.reviews || {} }),
          redirect: 'follow',
        });
        const data = await gsRes.json();
        return res.status(200).json({ synced: true, reviews: data.reviews || {} });
      }
      return res.status(405).json({ error: 'Method not allowed' });
    } catch (err) {
      return res.status(500).json({ synced: false, error: err.message });
    }
  }

  // 2. Upstash Redis / Vercel KV fallback
  const config = getRedisConfig();
  if (!config) {
    return res.status(200).json({
      synced: false,
      reason: 'Shared database not configured.',
      reviews: {},
    });
  }

  try {
    if (req.method === 'GET') {
      const reviews = await redisGet(config);
      return res.status(200).json({ synced: true, reviews });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const incoming = body?.reviews;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        return res.status(400).json({ error: 'Invalid reviews payload' });
      }

      const existing = await redisGet(config);
      const merged = { ...existing, ...incoming };
      await redisSet(config, merged);

      return res.status(200).json({ synced: true, reviews: merged });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ synced: false, error: err.message });
  }
}
