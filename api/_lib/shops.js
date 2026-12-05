const { list, put, del } = require('@vercel/blob');

const DEFAULT_SHOPS = {
  sunspire: {
    id: 'sunspire',
    name: 'Sunspire Coffee and Bake Shop',
    tagline: 'Your bright spot of the day',
    address: '24420 Van Dyke Ave, Center Line, MI 48015',
    phone: '(586) 210-8660',
    timezone: 'America/Detroit',
    timeFormat: 12,
    coords: { lat: 42.485, lon: -83.0277 },
    prayerMethod: 'ISNA',
    asr: 'Hanafi',
    prayerShowSunrise: true,
    openWeatherApiKey: '',
    weatherUnits: 'imperial',
    weatherMaxHourlies: 2,
    weatherMaxDailies: 4,
    weatherEffects: true,
    worldClocks: [
      { title: 'Makkah', timezone: 'Asia/Riyadh', flag: 'sa' },
      { title: 'Dhaka', timezone: 'Asia/Dhaka', flag: 'bd' },
    ],
    modules: {
      clock: true,
      prayer: true,
      weather: true,
      worldClocks: true,
    },
    media: [],
    rotateSeconds: 20,
    updatedAt: new Date(0).toISOString(),
  },
};

function configPath(shopId) {
  return `shops/${shopId}/config.json`;
}

function mediaPrefix(shopId) {
  return `shops/${shopId}/media/`;
}

function shopPin(shopId) {
  const map = {
    sunspire: process.env.SUNSPIRE_PIN || process.env.SHOP_PIN || '2468',
  };
  if (process.env.SHOPS_JSON) {
    try {
      const parsed = JSON.parse(process.env.SHOPS_JSON);
      if (parsed?.[shopId]?.pin) return String(parsed[shopId].pin);
    } catch {
      // ignore bad env
    }
  }
  return map[shopId] || process.env.SHOP_PIN || '';
}

function knownShop(shopId) {
  return Boolean(DEFAULT_SHOPS[shopId] || shopPin(shopId));
}

function publicShop(shop) {
  const { ...rest } = shop;
  return rest;
}

async function readConfigBlob(shopId) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  const path = configPath(shopId);
  const listed = await list({ prefix: path, limit: 5 });
  const hit = listed.blobs.find((b) => b.pathname === path);
  if (!hit) return null;
  const res = await fetch(hit.url, { cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}

async function writeConfigBlob(shopId, config) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not set');
  }
  const body = JSON.stringify(config);
  const path = configPath(shopId);
  const options = {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  };
  try {
    return await put(path, body, options);
  } catch (error) {
    const listed = await list({ prefix: path, limit: 5 });
    const hit = listed.blobs.find((b) => b.pathname === path);
    if (hit?.url) {
      await del(hit.url);
    }
    return put(path, body, { ...options, allowOverwrite: true });
  }
}

async function getShop(shopId) {
  const base = DEFAULT_SHOPS[shopId];
  if (!base && !shopPin(shopId)) return null;
  const saved = await readConfigBlob(shopId);
  if (!saved) return structuredClone(base || { id: shopId, media: [], modules: {} });
  return {
    ...(base || {}),
    ...saved,
    id: shopId,
    coords: { ...(base?.coords || {}), ...(saved.coords || {}) },
    modules: { ...(base?.modules || {}), ...(saved.modules || {}) },
    worldClocks: saved.worldClocks || base?.worldClocks || [],
    media: Array.isArray(saved.media) ? saved.media : [],
  };
}

async function saveShop(shopId, config) {
  const next = {
    ...config,
    id: shopId,
    updatedAt: new Date().toISOString(),
  };
  await writeConfigBlob(shopId, next);
  return next;
}

function sessionSecret() {
  return process.env.SHOP_SESSION_SECRET || process.env.SUNSPIRE_PIN || 'business-display-dev';
}

function signSession(shopId, expMs) {
  const crypto = require('crypto');
  const payload = Buffer.from(JSON.stringify({ shopId, exp: expMs })).toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token, shopId) {
  if (!token) return false;
  const crypto = require('crypto');
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return false;
  const expected = crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  if (expected !== sig) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.shopId !== shopId) return false;
    if (Date.now() > Number(data.exp)) return false;
    return true;
  } catch {
    return false;
  }
}

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  const parts = raw.split(';').map((p) => p.trim());
  for (const part of parts) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return '';
}

function setSessionCookie(res, shopId) {
  const token = signSession(shopId, Date.now() + 1000 * 60 * 60 * 24 * 30);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `bd_session_${shopId}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`
  );
}

function clearSessionCookie(res, shopId) {
  res.setHeader('Set-Cookie', `bd_session_${shopId}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function isAuthed(req, shopId) {
  const token = readCookie(req, `bd_session_${shopId}`);
  return verifySession(token, shopId);
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

module.exports = {
  DEFAULT_SHOPS,
  knownShop,
  shopPin,
  publicShop,
  getShop,
  saveShop,
  mediaPrefix,
  setSessionCookie,
  clearSessionCookie,
  isAuthed,
  sendJson,
  readBody,
  put,
  del,
  list,
};
