const crypto = require('crypto');
const { Readable } = require('stream');
const { list, put, del, get } = require('@vercel/blob');

const BLOB_ACCESS = 'private';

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
    hours: [
      { label: 'Mon–Fri', value: '6 AM – 7 PM' },
      { label: 'Sat–Sun', value: '8 AM – 7 PM' },
    ],
    googleReviewUrl:
      'https://www.google.com/maps/search/?api=1&query=Sunspire+Coffee+and+Bake+Shop+Center+Line+MI',
    instagramHandle: '',
    orientation: 'auto',
    displayScale: 1.4,
    modules: {
      clock: true,
      prayer: true,
      weather: true,
      worldClocks: true,
      hours: true,
      social: true,
    },
    media: [],
    rotateSeconds: 0,
    updatedAt: new Date(0).toISOString(),
  },
};

const DISPLAY_SCALE_OPTIONS = [1.0, 1.2, 1.4, 1.6, 1.8];

function snapDisplayScale(value) {
  const n = Number(value);
  if (DISPLAY_SCALE_OPTIONS.includes(n)) return n;
  if (!Number.isFinite(n)) return 1.4;
  return DISPLAY_SCALE_OPTIONS.reduce((best, cur) =>
    Math.abs(cur - n) < Math.abs(best - n) ? cur : best
  );
}

function normalizeOrientation(value) {
  if (value === 'vertical' || value === 'horizontal' || value === 'auto') return value;
  return 'auto';
}

function configPath(shopId) {
  return `shops/${shopId}/config.json`;
}

function mediaPrefix(shopId) {
  return `shops/${shopId}/media/`;
}

/** Optional multi-shop registry in Vercel env — no code change to add a tenant. */
function shopsRegistry() {
  if (!process.env.SHOPS_JSON) return {};
  try {
    const parsed = JSON.parse(process.env.SHOPS_JSON);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function shopRegistryEntry(shopId) {
  const entry = shopsRegistry()[shopId];
  return entry && typeof entry === 'object' ? entry : null;
}

function shopPin(shopId) {
  const entry = shopRegistryEntry(shopId);
  if (entry?.pin) return String(entry.pin);
  if (shopId === 'sunspire') {
    return process.env.SUNSPIRE_PIN || process.env.SHOP_PIN || '2468';
  }
  return '';
}

function knownShop(shopId) {
  return Boolean(DEFAULT_SHOPS[shopId] || shopPin(shopId));
}

/** Starter config for a shop that only exists in SHOPS_JSON (not in DEFAULT_SHOPS). */
function blankShopDefaults(shopId) {
  const entry = shopRegistryEntry(shopId) || {};
  const label =
    String(entry.name || '').trim() ||
    shopId
      .split(/[-_]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  return {
    id: shopId,
    name: label || shopId,
    tagline: String(entry.tagline || '').trim(),
    address: String(entry.address || '').trim(),
    phone: String(entry.phone || '').trim(),
    timezone: String(entry.timezone || 'America/Detroit').trim() || 'America/Detroit',
    timeFormat: 12,
    coords: {
      lat: Number.isFinite(Number(entry.lat)) ? Number(entry.lat) : 42.485,
      lon: Number.isFinite(Number(entry.lon)) ? Number(entry.lon) : -83.0277,
    },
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
    hours: [],
    googleReviewUrl: '',
    instagramHandle: '',
    orientation: 'auto',
    displayScale: 1.4,
    modules: {
      clock: true,
      prayer: true,
      weather: true,
      worldClocks: true,
      hours: true,
      social: true,
    },
    media: [],
    rotateSeconds: 0,
    updatedAt: new Date(0).toISOString(),
  };
}

function shopBase(shopId) {
  return DEFAULT_SHOPS[shopId] || (shopPin(shopId) ? blankShopDefaults(shopId) : null);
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

function blobConfigured() {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

function mediaPath(shopId, fileId) {
  return `${mediaPrefix(shopId)}${fileId}`;
}

function mediaProxyUrl(shopId, fileId, cacheKey) {
  const base = `/api/shops/${shopId}/media/${encodeURIComponent(fileId)}`;
  const bust = cacheKey ? `?v=${encodeURIComponent(String(cacheKey).replace(/\D/g, '').slice(-12) || '1')}` : '';
  return `${base}${bust}`;
}

function withProxyMediaUrls(shopId, shop) {
  const media = (shop.media || []).map((item) => ({
    ...item,
    // Bust browser cache so a failed/hung upload attempt can't stick a broken thumbnail.
    url: mediaProxyUrl(shopId, item.id, item.createdAt || item.id),
  }));
  return { ...shop, media };
}

async function readConfigBlob(shopId) {
  if (!blobConfigured()) return null;
  const path = configPath(shopId);
  try {
    const result = await get(path, { access: BLOB_ACCESS, useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    const chunks = [];
    for await (const chunk of Readable.fromWeb(result.stream)) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

async function writeConfigBlob(shopId, config) {
  if (!blobConfigured()) {
    throw new Error('Blob store is not connected (missing BLOB_STORE_ID)');
  }
  const body = JSON.stringify(config);
  const path = configPath(shopId);
  const options = {
    access: BLOB_ACCESS,
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
  };
  try {
    return await put(path, body, options);
  } catch {
    try {
      await del(path);
    } catch {
      // continue
    }
    return put(path, body, options);
  }
}

async function getShop(shopId) {
  const base = shopBase(shopId);
  if (!base) return null;
  const saved = await readConfigBlob(shopId);
  if (!saved) return structuredClone(base);
  return {
    ...base,
    ...saved,
    id: shopId,
    coords: { ...(base.coords || {}), ...(saved.coords || {}) },
    modules: { ...(base.modules || {}), ...(saved.modules || {}) },
    worldClocks: saved.worldClocks || base.worldClocks || [],
    hours: Array.isArray(saved.hours) ? saved.hours : base.hours || [],
    googleReviewUrl: saved.googleReviewUrl ?? base.googleReviewUrl ?? '',
    instagramHandle: saved.instagramHandle ?? base.instagramHandle ?? '',
    orientation: normalizeOrientation(saved.orientation ?? base.orientation),
    displayScale: snapDisplayScale(saved.displayScale ?? base.displayScale ?? 1.4),
    media: Array.isArray(saved.media) ? saved.media : [],
  };
}

async function streamPrivateBlob(res, pathname) {
  const result = await get(pathname, { access: BLOB_ACCESS, useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) {
    return sendJson(res, 404, { error: 'File not found' });
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', result.blob?.contentType || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=300');
  if (result.blob?.etag) res.setHeader('ETag', result.blob.etag);
  Readable.fromWeb(result.stream).pipe(res);
  return undefined;
}

function normalizeScheduleIso(value) {
  if (value == null || value === '') return undefined;
  const ms = Date.parse(String(value));
  if (Number.isNaN(ms)) return undefined;
  return new Date(ms).toISOString();
}

function sanitizeMediaForStorage(shopId, media) {
  return (Array.isArray(media) ? media : []).map((item) => {
    const startsAt = normalizeScheduleIso(item.startsAt);
    const endsAt = normalizeScheduleIso(item.endsAt);
    const next = {
      id: item.id,
      pathname: item.pathname || mediaPath(shopId, item.id),
      caption: item.caption ? String(item.caption).slice(0, 120) : '',
      active: !!item.active,
      createdAt: item.createdAt || new Date().toISOString(),
    };
    if (startsAt) next.startsAt = startsAt;
    if (endsAt) next.endsAt = endsAt;
    return next;
  });
}

async function saveShop(shopId, config) {
  const next = {
    ...config,
    id: shopId,
    media: sanitizeMediaForStorage(shopId, config.media),
    updatedAt: new Date().toISOString(),
  };
  await writeConfigBlob(shopId, next);
  return next;
}

function firstQuery(value) {
  if (Array.isArray(value)) return String(value[0] || '');
  if (value == null) return '';
  return String(value);
}

module.exports = async function handler(req, res) {
  // Routed via vercel.json rewrites from /api/shops/:shopId/...
  const shopId = firstQuery(req.query.shopId).toLowerCase();
  const action = firstQuery(req.query.action);
  const fileId = firstQuery(req.query.fileId);

  if (!shopId || !knownShop(shopId)) {
    return sendJson(res, 404, { error: 'Shop not found' });
  }

  try {
    if (!action) {
      if (req.method === 'GET') {
        const shop = withProxyMediaUrls(shopId, await getShop(shopId));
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
          timeFormat: Number(patch.timeFormat ?? shop.timeFormat) === 24 ? 24 : 12,
          coords: {
            lat: Number(
              patch.coords?.lat !== undefined && patch.coords?.lat !== null && patch.coords?.lat !== ''
                ? patch.coords.lat
                : shop.coords?.lat
            ),
            lon: Number(
              patch.coords?.lon !== undefined && patch.coords?.lon !== null && patch.coords?.lon !== ''
                ? patch.coords.lon
                : shop.coords?.lon
            ),
          },
          prayerMethod: patch.prayerMethod ?? shop.prayerMethod,
          asr:
            patch.asr !== undefined
              ? patch.asr === 'Standard'
                ? 'Standard'
                : 'Hanafi'
              : shop.asr === 'Standard'
                ? 'Standard'
                : 'Hanafi',
          prayerShowSunrise:
            patch.prayerShowSunrise !== undefined ? !!patch.prayerShowSunrise : shop.prayerShowSunrise,
          openWeatherApiKey: patch.openWeatherApiKey ?? shop.openWeatherApiKey,
          weatherUnits: patch.weatherUnits ?? shop.weatherUnits,
          weatherMaxHourlies: patch.weatherMaxHourlies ?? shop.weatherMaxHourlies,
          weatherMaxDailies: patch.weatherMaxDailies ?? shop.weatherMaxDailies,
          weatherEffects:
            patch.weatherEffects !== undefined ? !!patch.weatherEffects : shop.weatherEffects,
          worldClocks: Array.isArray(patch.worldClocks) ? patch.worldClocks : shop.worldClocks,
          hours: Array.isArray(patch.hours)
            ? patch.hours
                .map((row) => ({
                  label: String(row?.label || '').slice(0, 40),
                  value: String(row?.value || '').slice(0, 40),
                }))
                .filter((row) => row.label || row.value)
                .slice(0, 14)
            : shop.hours,
          googleReviewUrl:
            patch.googleReviewUrl !== undefined
              ? String(patch.googleReviewUrl || '').trim().slice(0, 500)
              : shop.googleReviewUrl,
          instagramHandle:
            patch.instagramHandle !== undefined
              ? String(patch.instagramHandle || '')
                  .trim()
                  .replace(/^@+/, '')
                  .slice(0, 64)
              : shop.instagramHandle,
          modules: { ...shop.modules, ...(patch.modules || {}) },
          orientation:
            patch.orientation !== undefined
              ? normalizeOrientation(patch.orientation)
              : normalizeOrientation(shop.orientation),
          displayScale:
            patch.displayScale !== undefined
              ? snapDisplayScale(patch.displayScale)
              : snapDisplayScale(shop.displayScale ?? 1.4),
          rotateSeconds:
            patch.rotateSeconds !== undefined ? Number(patch.rotateSeconds) || 0 : shop.rotateSeconds,
          media: Array.isArray(patch.media) ? patch.media : shop.media,
        };
        const saved = withProxyMediaUrls(shopId, await saveShop(shopId, next));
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
      if (!blobConfigured()) {
        return sendJson(res, 500, { error: 'Blob store is not connected on the server' });
      }
      const raw = await readBody(req);
      let payload = {};
      try {
        payload = JSON.parse(raw.toString('utf8') || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON' });
      }
      const { filename, contentType, dataBase64, caption, activate, startsAt, endsAt, replaceId } =
        payload;
      if (!filename || !dataBase64) {
        return sendJson(res, 400, { error: 'filename and dataBase64 are required' });
      }
      const safeName = String(filename)
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
      const type = String(contentType || 'image/jpeg');
      if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(type)) {
        return sendJson(res, 400, { error: 'Only JPG, PNG, WebP, or GIF images are allowed' });
      }
      const buffer = Buffer.from(String(dataBase64).replace(/^data:[^;]+;base64,/, ''), 'base64');
      if (!buffer.length) return sendJson(res, 400, { error: 'Empty image data' });
      if (buffer.length > 8 * 1024 * 1024) {
        return sendJson(res, 400, { error: 'Image must be under 8MB' });
      }

      const shop = await getShop(shopId);
      const scheduledStart = normalizeScheduleIso(startsAt);
      const scheduledEnd = normalizeScheduleIso(endsAt);
      const replaceKey = replaceId ? String(replaceId) : '';
      const existing = replaceKey
        ? (shop.media || []).find((item) => item.id === replaceKey)
        : null;

      if (replaceKey && !existing) {
        return sendJson(res, 404, { error: 'Deal not found' });
      }

      if (existing) {
        const pathname = existing.pathname || mediaPath(shopId, existing.id);
        try {
          await del(pathname);
        } catch {
          // continue
        }
        await put(pathname, buffer, {
          access: BLOB_ACCESS,
          contentType: type,
          addRandomSuffix: false,
          allowOverwrite: true,
        });
        const makeActive = activate !== false;
        // Replacing a photo does not kick other live deals off (needed for rotation).
        const media = (shop.media || []).map((item) => {
          if (item.id !== existing.id) return item;
          const next = {
            ...item,
            pathname,
            caption:
              caption !== undefined ? String(caption || '').slice(0, 120) : item.caption || '',
            active: makeActive || item.active,
          };
          if (scheduledStart) next.startsAt = scheduledStart;
          else delete next.startsAt;
          if (scheduledEnd) next.endsAt = scheduledEnd;
          else delete next.endsAt;
          return next;
        });
        const saved = withProxyMediaUrls(shopId, await saveShop(shopId, { ...shop, media }));
        const updated = saved.media.find((item) => item.id === existing.id) || saved.media[0];
        return sendJson(res, 200, { shop: saved, media: updated });
      }

      const id = `${Date.now()}-${safeName || 'deal'}`;
      const pathname = mediaPath(shopId, id);
      await put(pathname, buffer, {
        access: BLOB_ACCESS,
        contentType: type,
        addRandomSuffix: false,
      });
      const makeActive = activate !== false;
      const media = [...(shop.media || [])];
      media.unshift({
        id,
        pathname,
        caption: caption ? String(caption).slice(0, 120) : '',
        active: makeActive || media.every((m) => !m.active),
        createdAt: new Date().toISOString(),
        ...(scheduledStart ? { startsAt: scheduledStart } : {}),
        ...(scheduledEnd ? { endsAt: scheduledEnd } : {}),
      });
      const saved = withProxyMediaUrls(shopId, await saveShop(shopId, { ...shop, media }));
      return sendJson(res, 200, { shop: saved, media: saved.media[0] });
    }

    if (action === 'media' && fileId) {
      if (req.method === 'GET' || req.method === 'HEAD') {
        let decodedId = fileId;
        try {
          decodedId = decodeURIComponent(fileId);
        } catch {
          return sendJson(res, 400, { error: 'Invalid file id' });
        }
        if (!decodedId || decodedId.includes('/') || decodedId.includes('\\') || decodedId.includes('..')) {
          return sendJson(res, 400, { error: 'Invalid file id' });
        }
        const pathname = mediaPath(shopId, decodedId);
        if (req.method === 'HEAD') {
          const result = await get(pathname, { access: BLOB_ACCESS, useCache: false });
          if (!result || result.statusCode !== 200) {
            return sendJson(res, 404, { error: 'File not found' });
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', result.blob?.contentType || 'image/jpeg');
          res.setHeader('Cache-Control', 'private, max-age=300');
          res.end();
          return undefined;
        }
        return streamPrivateBlob(res, pathname);
      }
      if (req.method !== 'DELETE') {
        res.setHeader('Allow', 'GET, HEAD, DELETE');
        return sendJson(res, 405, { error: 'Method not allowed' });
      }
      if (!isAuthed(req, shopId)) return sendJson(res, 401, { error: 'PIN login required' });
      const shop = await getShop(shopId);
      const target = (shop.media || []).find((m) => m.id === fileId);
      if (!target) return sendJson(res, 404, { error: 'Media not found' });
      if (blobConfigured()) {
        try {
          await del(target.pathname || mediaPath(shopId, fileId));
        } catch {
          // continue
        }
      }
      let media = (shop.media || []).filter((m) => m.id !== fileId);
      if (media.length && !media.some((m) => m.active)) {
        media = media.map((m, i) => ({ ...m, active: i === 0 }));
      }
      const saved = withProxyMediaUrls(shopId, await saveShop(shopId, { ...shop, media }));
      return sendJson(res, 200, { shop: saved });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (error) {
    return sendJson(res, 500, { error: error.message || 'Server error' });
  }
};
