# Business Display

Angular kiosk dashboard for shop TVs — clock, prayer times, weather, world clocks, shop info, and a large **deal image** staff change from a phone.

First tenant: **Sunspire Coffee and Bake Shop** (Center Line, MI).

Same visual layout language as [house-display](https://github.com/Zamy97/house-display): landscape is a three-column mirror; portrait uses a top modules band + full-width deal hero below. Layout and size come from **Manage → Screen**, not from special URLs.

## Live URLs

| Page | URL |
|------|-----|
| Kiosk | https://business-display-six.vercel.app/sunspire |
| Phone manage | https://business-display-six.vercel.app/sunspire/manage |

Default staff PIN (override with `SUNSPIRE_PIN` on Vercel): **2468**

## Features

- Fullscreen mirror-style display (horizontal or vertical)
- **Display size** — Compact → Extra large (same steps as house-display); **Screen layout** Auto / Vertical / Horizontal
- **Deal hero** — active promo image from Vercel Blob; kiosk polls ~every 30s
- Clock, prayer times, weather + FX, world clocks, hours / Instagram / Google review QR
- **Manage** (`/sunspire/manage`) — PIN login, upload/activate deals, edit captions, shop setup, Screen size/layout, Instagram-story composer
- Shop config stored on the server (private Blob + `/api/shop`), not in the Pi browser

## What staff do

1. Open `/sunspire/manage` on a phone
2. Enter the PIN
3. Upload a JPG/PNG/WebP deal image (or use the story composer)
4. The kiosk at `/sunspire` picks it up within about 30 seconds

For a tall TV: Manage → **Screen** → Screen layout → **Vertical** → Save. Same URL on the Pi.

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

## Production build

```bash
npm run build
```

Output: `dist/business-display/browser/`

## Vercel env

| Variable | Purpose |
|----------|---------|
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob read/write token (required for uploads + saved config) |
| `SUNSPIRE_PIN` | Staff PIN for `/sunspire/manage` (default `2468`) |
| `SHOP_SESSION_SECRET` | Optional cookie signing secret |

Create a **private** Blob store in the Vercel project, then set `BLOB_READ_WRITE_TOKEN`. Media is served through the API proxy (not public Blob URLs).

## Deploy to Vercel

Repo includes `vercel.json` (build + SPA rewrites + `/api/shop`).

```bash
npx vercel --prod
```

Or import [Zamy97/business-display](https://github.com/Zamy97/business-display) in the Vercel dashboard.

After deploy:

- Display: `https://YOUR-APP.vercel.app/sunspire`
- Manage: `https://YOUR-APP.vercel.app/sunspire/manage`

## Raspberry Pi kiosk

Full steps: **[PI-SETUP.md](./PI-SETUP.md)**.

On the Pi, Chromium opens the hosted Sunspire URL full screen at desktop login. Nothing from this repo is installed on the Pi. Wi‑Fi stays on. Shop settings, layout, size, and deals are edited from a phone — the Pi only shows the page.

## Related

- Home kiosk (dua/hadith/ayah): [house-display](https://github.com/Zamy97/house-display)
- House display Pi playbook: [house-display/PI-SETUP.md](https://github.com/Zamy97/house-display/blob/main/PI-SETUP.md)
