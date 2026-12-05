const {
  knownShop,
  getShop,
  saveShop,
  publicShop,
  isAuthed,
  sendJson,
  readBody,
} = require('../../_lib/shops');

module.exports = async function handler(req, res) {
  const shopId = String(req.query.id || '').toLowerCase();
  if (!shopId || !knownShop(shopId)) {
    return sendJson(res, 404, { error: 'Shop not found' });
  }

  if (req.method === 'GET') {
    const shop = await getShop(shopId);
    return sendJson(res, 200, { shop: publicShop(shop), authed: isAuthed(req, shopId) });
  }

  if (req.method === 'PATCH') {
    if (!isAuthed(req, shopId)) {
      return sendJson(res, 401, { error: 'PIN login required' });
    }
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

    try {
      const saved = await saveShop(shopId, next);
      return sendJson(res, 200, { shop: publicShop(saved) });
    } catch (error) {
      return sendJson(res, 500, { error: error.message || 'Save failed' });
    }
  }

  res.setHeader('Allow', 'GET, PATCH');
  return sendJson(res, 405, { error: 'Method not allowed' });
};
