# Business Display

Angular kiosk dashboard for shop TVs — clock, prayer times, weather, world clocks, shop info, and a large **deal image** staff change from a phone.

First tenant: **Sunspire Coffee and Bake Shop** (Center Line, MI). More shops use the same deploy with a different URL + PIN — see **[NEW-SHOP.md](./NEW-SHOP.md)**.

Same visual layout language as [house-display](https://github.com/Zamy97/house-display). Layout and size come from **Manage → Settings**, not from special URLs.

## Live URLs (Sunspire)

| Page | URL |
|------|-----|
| Kiosk | https://business-display-six.vercel.app/sunspire |
| Phone manage | https://business-display-six.vercel.app/sunspire/manage |

Default staff PIN (override with `SUNSPIRE_PIN` on Vercel): **2468**

## Features

- Fullscreen mirror-style display (horizontal or vertical)
- **Display size** — Compact → Extra large; **layout** Auto / Vertical / Horizontal
- **Deal hero** — active promo from Vercel Blob; kiosk polls ~every 30s
- Clock, prayer, weather + FX, world clocks, hours / Instagram / Google review QR
- **Manage** — PIN login, deals, settings; phone-friendly
- Config per shop on the server (private Blob) — Pi only shows the page

## What staff do (any shop)

1. Open `https://YOUR-APP.vercel.app/{shop-id}/manage` on a phone  
2. Enter that shop’s PIN  
3. Post deals / edit Settings  
4. The TV at `/{shop-id}` updates within about 30 seconds  

No mouse on the Pi for day-to-day changes.

## Add another business

**[NEW-SHOP.md](./NEW-SHOP.md)** — register in `SHOPS_JSON`, point a Pi at `/{shop-id}`, give staff the manage link. No app code change required.

## Develop

```bash
cd business-display
npm install
npm start
```

Open http://localhost:4200/sunspire

```bash
npx vercel dev
```

## Vercel env

| Variable | Purpose |
|----------|---------|
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob read/write (uploads + config) |
| `SUNSPIRE_PIN` | PIN for `/sunspire/manage` (default `2468`) |
| `SHOPS_JSON` | Extra shops: `{ "oak-cafe": { "pin": "4821", "name": "Oak Cafe" } }` |
| `SHOP_SESSION_SECRET` | Optional cookie signing secret |

Create a **private** Blob store, then set `BLOB_READ_WRITE_TOKEN`.

## Deploy

```bash
npx vercel --prod
```

## Raspberry Pi kiosk

**[PI-SETUP.md](./PI-SETUP.md)** — Chromium kiosk to the shop’s URL. Wi‑Fi on; settings and deals from the phone.

## Related

- [house-display](https://github.com/Zamy97/house-display)
- [house-display/PI-SETUP.md](https://github.com/Zamy97/house-display/blob/main/PI-SETUP.md)
