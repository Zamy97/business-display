const {
  knownShop,
  shopPin,
  setSessionCookie,
  clearSessionCookie,
  sendJson,
  readBody,
} = require('../../../_lib/shops');

module.exports = async function handler(req, res) {
  const shopId = String(req.query.id || '').toLowerCase();
  if (!shopId || !knownShop(shopId)) {
    return sendJson(res, 404, { error: 'Shop not found' });
  }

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
  if (!expected || pin !== expected) {
    return sendJson(res, 401, { error: 'Wrong PIN' });
  }

  setSessionCookie(res, shopId);
  return sendJson(res, 200, { ok: true });
};
