const {
  knownShop,
  getShop,
  saveShop,
  publicShop,
  isAuthed,
  mediaPrefix,
  sendJson,
  readBody,
  put,
} = require('../../../_lib/shops');

module.exports = async function handler(req, res) {
  const shopId = String(req.query.id || '').toLowerCase();
  if (!shopId || !knownShop(shopId)) {
    return sendJson(res, 404, { error: 'Shop not found' });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  if (!isAuthed(req, shopId)) {
    return sendJson(res, 401, { error: 'PIN login required' });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return sendJson(res, 500, {
      error: 'BLOB_READ_WRITE_TOKEN is not set on the server',
    });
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
  if (!buffer.length) {
    return sendJson(res, 400, { error: 'Empty image data' });
  }
  if (buffer.length > 8 * 1024 * 1024) {
    return sendJson(res, 400, { error: 'Image must be under 8MB' });
  }

  try {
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
    return sendJson(res, 200, { shop: publicShop(saved), media: saved.media[0] });
  } catch (error) {
    return sendJson(res, 500, { error: error.message || 'Upload failed' });
  }
};
