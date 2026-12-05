# Business Display

Kiosk display for shops — time, prayer times, weather, world clocks, and a large **deal image** area staff can change from a phone.

First tenant: **Sunspire Coffee and Bake Shop** (Center Line, MI).

## URLs

| Page | Path |
|------|------|
| Kiosk display | `/sunspire` |
| Phone manage dashboard | `/sunspire/manage` |

Default staff PIN (override in Vercel env): `2468`

## What staff do

1. Open `/sunspire/manage` on a phone
2. Enter the PIN
3. Upload a JPG/PNG/WebP deal image (ChatGPT art is fine)
4. The kiosk at `/sunspire` picks it up within about 30 seconds

## Develop

```bash
cd business-display
npm install
npm start
```

Open http://localhost:4200/sunspire

API routes live under `/api` and need Vercel (or `vercel dev`) plus Blob credentials for uploads.

```bash
npx vercel dev
```

## Vercel env

| Variable | Purpose |
|----------|---------|
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob read/write token (required for uploads + saved config) |
| `SUNSPIRE_PIN` | Staff PIN for `/sunspire/manage` (default `2468`) |
| `SHOP_SESSION_SECRET` | Optional cookie signing secret |

Create a Blob store in the Vercel project, then set `BLOB_READ_WRITE_TOKEN`.

## Production build

```bash
npm run build
```

Output: `dist/business-display/browser/`

## Deploy on Vercel

1. Import [Zamy97/business-display](https://github.com/Zamy97/business-display) in the Vercel dashboard
2. Framework preset: Other (uses `vercel.json`)
3. Create a **Blob** store for the project and copy `BLOB_READ_WRITE_TOKEN` into env
4. Set `SUNSPIRE_PIN` (and optionally `SHOP_SESSION_SECRET`)
5. Deploy

After deploy:

- Display: `https://YOUR-APP.vercel.app/sunspire`
- Manage: `https://YOUR-APP.vercel.app/sunspire/manage`

## Raspberry Pi kiosk

Point Chromium kiosk at the deployed URL ending in `/sunspire` (same idea as house-display). Full notes: [PI-SETUP.md](./PI-SETUP.md).

## Related

- Home kiosk (dua/hadith/ayah): [house-display](https://github.com/Zamy97/house-display)
