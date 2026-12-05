const crypto = require('crypto');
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
  if (process.env.SHOPS_JSON) {
    try {
      const parsed = JSON.parse(process.env.SHOPS_JSON);
      if (parsed?.[shopId]?.pin) return String(parsed[shopId].pin);
    } catch {
      // ignore
    }
  }
  if (shopId === 'sunspire') {
    return process.env.SUNSPIRE_PIN || process.env.SHOP_PIN || '2468';
  }
  return process.env.SHOP_PIN || '';
}

function knownShop(shopId) {
  return Boolean(DEFAULT_SHOPS[shopId] || shopPin(shopId));
}

function sessionSecret() {
  return process.env.SHOP_SESSION_SECRET || process.env.SUNSPIRE_PIN || 'business-display-dev';
}

function signSession(shopId, expMs) {
  const payload = Buffer.from(JSON.stringify({ shopId, exp: expMs })).toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token, shopId) {
  if (!token) return false;
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return false;
  const expected = crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  if (expected !== sig) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.shopId === shopId && Date.now() <= Number(data.exp);
  } catch {
    return false;
  }
}

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';').map((p) => p.trim())) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return '';
}

function setSessionCookie(res, shopId) {
  const token = signSession(shopId, Date.now() + 1000 * 60 * 60 * 24 * 30);
  const secure = process.env.VERCEL ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `bd_session_${shopId}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`
  );
}

function clearSessionCookie(res, shopId) {
  res.setHeader('Set-Cookie', `bd_session_${shopId}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function isAuthed(req, shopId) {
  return verifySession(readCookie(req, `bd_session_${shopId}`), shopId);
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
  } catch {
    const listed = await list({ prefix: path, limit: 5 });
    const hit = listed.blobs.find((b) => b.pathname === path);
    if (hit?.url) await del(hit.url);
    return put(path, body, options);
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
  const next = { ...config, id: shopId, updatedAt: new Date().toISOString() };
  await writeConfigBlob(shopId, next);
  return next;
}

function parsePath(req) {
  const fromUrl = String(req.url || '')
    .split('?')[0]
    .replace(/^\/api\/?/, '')
    .split('/')
    .filter(Boolean);
  if (fromUrl.length) return fromUrl;

  const raw = req.query.path ?? req.query.slug;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string' && raw.length) return raw.split('/').filter(Boolean);
  return [];
}

module.exports = async function handler(req, res) {
  const parts = parsePath(req);
  // Expect /api/shops/:shopId[/:action[/:fileId]]
  if (String(parts[0] || '').toLowerCase() !== 'shops') {
    return sendJson(res, 404, { error: 'Not found' });
  }
  const shopId = String(parts[1] || '').toLowerCase();
  const action = parts[2] || '';
  const fileId = parts[3] || '';

  if (!shopId || !knownShop(shopId)) {
    return sendJson(res, 404, { error: 'Shop not found' });
  }

  try {
    if (!action) {
      if (req.method === 'GET') {
        const shop = await getShop(shopId);
        return sendJson(res, 200, { shop, authed: isAuthed(req, shopId) });
      }
      if (req.method === 'PATCH') {
        if (!isAuthed(req, shopId)) return sendJson(res, 401, { error: 'PIN login required' });
        const raw = await readBody(req);
        let patch = {};
        try {
          patch = JSON.parse(raw.toString('utf8') || '{}');
        } catch {
          return sendJson(res, 400, { error: 'Invalid JSON' });
        }
        const shop = await getShop(shopId);
        const next = {
          ...shop,
          name: patch.name ?? shop.name,
          tagline: patch.tagline ?? shop.tagline,
          address: patch.address ?? shop.address,
          phone: patch.phone ?? shop.phone,
          timezone: patch.timezone ?? shop.timezone,
          timeFormat: patch.timeFormat ?? shop.timeFormat,
          coords: { ...shop.coords, ...(patch.coords || {}) },
          prayerMethod: patch.prayerMethod ?? shop.prayerMethod,
          asr: patch.asr ?? shop.asr,
          prayerShowSunrise:
            patch.prayerShowSunrise !== undefined ? !!patch.prayerShowSunrise : shop.prayerShowSunrise,
          openWeatherApiKey: patch.openWeatherApiKey ?? shop.openWeatherApiKey,
          weatherUnits: patch.weatherUnits ?? shop.weatherUnits,
          weatherMaxHourlies: patch.weatherMaxHourlies ?? shop.weatherMaxHourlies,
          weatherMaxDailies: patch.weatherMaxDailies ?? shop.weatherMaxDailies,
          weatherEffects:
            patch.weatherEffects !== undefined ? !!patch.weatherEffects : shop.weatherEffects,
          worldClocks: Array.isArray(patch.worldClocks) ? patch.worldClocks : shop.worldClocks,
          modules: { ...shop.modules, ...(patch.modules || {}) },
          rotateSeconds:
            patch.rotateSeconds !== undefined ? Number(patch.rotateSeconds) || 0 : shop.rotateSeconds,
          media: Array.isArray(patch.media) ? patch.media : shop.media,
        };
        const saved = await saveShop(shopId, next);
        return sendJson(res, 200, { shop: saved });
      }
      res.setHeader('Allow', 'GET, PATCH');
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    if (action === 'login') {
      if (req.method === 'DELETE') {
        clearSessionCookie(res, shopId);
        return sendJson(res, 200, { ok: true });
      }
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST, DELETE');
        return sendJson(res, 405, { error: 'Method not allowed' });
      }
      const raw = await readBody(req);
      let pin = '';
      try {
        pin = String(JSON.parse(raw.toString('utf8') || '{}').pin || '');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON' });
      }
      const expected = shopPin(shopId);
      if (!expected || pin !== expected) return sendJson(res, 401, { error: 'Wrong PIN' });
      setSessionCookie(res, shopId);
      return sendJson(res, 200, { ok: true });
    }

    if (action === 'media' && !fileId) {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { error: 'Method not allowed' });
      }
      if (!isAuthed(req, shopId)) return sendJson(res, 401, { error: 'PIN login required' });
      if (!process.env.BLOB_READ_WRITE_TOKEN) {
        return sendJson(res, 500, { error: 'BLOB_READ_WRITE_TOKEN is not set on the server' });
      }
      const raw = await readBody(req);
      let payload = {};
      try {
        payload = JSON.parse(raw.toString('utf8') || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON' });
      }
      const { filename, contentType, dataBase64, caption, activate } = payload;
      if (!filename || !dataBase64) {
        return sendJson(res, 400, { error: 'filename and dataBase64 are required' });
      }
      const safeName = String(filename)
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
      const id = `${Date.now()}-${safeName || 'deal'}`;
      const type = String(contentType || 'image/jpeg');
      if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(type)) {
        return sendJson(res, 400, { error: 'Only JPG, PNG, WebP, or GIF images are allowed' });
      }
      const buffer = Buffer.from(String(dataBase64).replace(/^data:[^;]+;base64,/, ''), 'base64');
      if (!buffer.length) return sendJson(res, 400, { error: 'Empty image data' });
      if (buffer.length > 8 * 1024 * 1024) {
        return sendJson(res, 400, { error: 'Image must be under 8MB' });
      }
      const blob = await put(`${mediaPrefix(shopId)}${id}`, buffer, {
        access: 'public',
        contentType: type,
        addRandomSuffix: false,
      });
      const shop = await getShop(shopId);
      const makeActive = activate !== false;
      const media = (shop.media || []).map((item) =>
        makeActive ? { ...item, active: false } : item
      );
      media.unshift({
        id,
        url: blob.url,
        caption: caption ? String(caption).slice(0, 120) : '',
        active: makeActive || media.every((m) => !m.active),
        createdAt: new Date().toISOString(),
      });
      const saved = await saveShop(shopId, { ...shop, media });
      return sendJson(res, 200, { shop: saved, media: saved.media[0] });
    }

    if (action === 'media' && fileId) {
      if (req.method !== 'DELETE') {
        res.setHeader('Allow', 'DELETE');
        return sendJson(res, 405, { error: 'Method not allowed' });
      }
      if (!isAuthed(req, shopId)) return sendJson(res, 401, { error: 'PIN login required' });
      const shop = await getShop(shopId);
      const target = (shop.media || []).find((m) => m.id === fileId);
      if (!target) return sendJson(res, 404, { error: 'Media not found' });
      if (process.env.BLOB_READ_WRITE_TOKEN) {
        try {
          await del(target.url);
        } catch {
          try {
            await del(`${mediaPrefix(shopId)}${fileId}`);
          } catch {
            // continue
          }
        }
      }
      let media = (shop.media || []).filter((m) => m.id !== fileId);
      if (media.length && !media.some((m) => m.active)) {
        media = media.map((m, i) => ({ ...m, active: i === 0 }));
      }
      const saved = await saveShop(shopId, { ...shop, media });
      return sendJson(res, 200, { shop: saved });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (error) {
    return sendJson(res, 500, { error: error.message || 'Server error' });
  }
};
