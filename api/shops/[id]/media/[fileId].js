const {
  knownShop,
  getShop,
  saveShop,
  publicShop,
  isAuthed,
  mediaPrefix,
  sendJson,
  del,
} = require('../../../../_lib/shops');

module.exports = async function handler(req, res) {
  const shopId = String(req.query.id || '').toLowerCase();
  const fileId = String(req.query.fileId || '');
  if (!shopId || !knownShop(shopId)) {
    return sendJson(res, 404, { error: 'Shop not found' });
  }
  if (!fileId) {
    return sendJson(res, 400, { error: 'Missing file id' });
  }

  if (req.method !== 'DELETE') {
    res.setHeader('Allow', 'DELETE');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  if (!isAuthed(req, shopId)) {
    return sendJson(res, 401, { error: 'PIN login required' });
  }

  try {
    const shop = await getShop(shopId);
    const target = (shop.media || []).find((m) => m.id === fileId);
    if (!target) {
      return sendJson(res, 404, { error: 'Media not found' });
    }

    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        await del(target.url);
      } catch {
        try {
          await del(`${mediaPrefix(shopId)}${fileId}`);
        } catch {
          // config update still proceeds
        }
      }
    }

    let media = (shop.media || []).filter((m) => m.id !== fileId);
    if (media.length && !media.some((m) => m.active)) {
      media = media.map((m, i) => ({ ...m, active: i === 0 }));
    }
    const saved = await saveShop(shopId, { ...shop, media });
    return sendJson(res, 200, { shop: publicShop(saved) });
  } catch (error) {
    return sendJson(res, 500, { error: error.message || 'Delete failed' });
  }
};
