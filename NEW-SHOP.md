# Add a new shop (no code change)

Same hosted app for every business. Each shop gets its own URL, PIN, Blob config, and Pi kiosk. Staff never need a mouse on the Pi after setup — they use the phone manage page.

## 1. Pick a shop id

Short lowercase slug, letters/numbers/hyphens only.

Examples: `oak-cafe`, `centerline-bakery`, `masjid-bookshop`

Avoid spaces. This becomes the path: `/oak-cafe` and `/oak-cafe/manage`.

## 2. Register the shop in Vercel

In the Vercel project → **Settings → Environment Variables**, set (or edit) `SHOPS_JSON`:

```json
{
  "sunspire": { "pin": "2468" },
  "oak-cafe": {
    "pin": "4821",
    "name": "Oak Cafe",
    "tagline": "Coffee & sweets",
    "address": "123 Main St, City, MI",
    "phone": "(555) 555-0100",
    "lat": 42.5,
    "lon": -83.0,
    "timezone": "America/Detroit"
  }
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `pin` | **yes** | Staff unlock PIN for `/shop-id/manage` |
| `name` | no | Shown until they edit Settings |
| `tagline`, `address`, `phone` | no | Optional starters |
| `lat`, `lon` | no | Prayer/weather location (defaults near Center Line) |
| `timezone` | no | Default `America/Detroit` |

Redeploy (or wait for the next deploy) so the API picks up the env change.

Sunspire can stay on `SUNSPIRE_PIN` alone; putting it in `SHOPS_JSON` is optional.

## 3. Give staff their links

Replace `YOUR-APP` with the production host (e.g. `business-display-six.vercel.app`):

| | URL |
| --- | --- |
| TV / Pi | `https://YOUR-APP.vercel.app/oak-cafe` |
| Phone manage | `https://YOUR-APP.vercel.app/oak-cafe/manage` |

PIN = the `pin` from `SHOPS_JSON`.

## 4. Set up their Pi

Follow **[PI-SETUP.md](./PI-SETUP.md)** with one change: set the kiosk `URL` to that shop’s TV link, not Sunspire.

```bash
URL="https://business-display-six.vercel.app/oak-cafe"
```

Hostname tip: `oak-cafe-display` so you can tell Pis apart.

## 5. First login checklist (phone)

1. Open `/oak-cafe/manage` → enter PIN  
2. **Settings** → shop name, hours, review link, Instagram  
3. TV size / layout, prayer lat/lon, OpenWeather key  
4. **Save & return**  
5. **Deals** → Post a deal → confirm it shows on the TV (~30s)

No Pi keyboard needed for those steps.

## 6. What stays separate

| | Sunspire | New shop |
| --- | --- | --- |
| Config Blob | `shops/sunspire/config.json` | `shops/oak-cafe/config.json` |
| Deal images | `shops/sunspire/media/…` | `shops/oak-cafe/media/…` |
| Session cookie | `bd_session_sunspire` | `bd_session_oak-cafe` |
| PIN | `SUNSPIRE_PIN` or registry | registry `pin` only |

## Troubleshooting

| Issue | Fix |
| --- | --- |
| Manage says shop not found | `SHOPS_JSON` missing that id / pin; redeploy after env change |
| Wrong PIN | Check the `pin` value for that id in `SHOPS_JSON` |
| Empty TV name | Set `name` in `SHOPS_JSON` or fill Settings once |
| Pi shows another shop | Kiosk URL still points at `/sunspire` — update the start script |

## Quick copy block

```text
Shop id: ____________________
PIN: ________________________

TV:     https://business-display-six.vercel.app/________
Manage: https://business-display-six.vercel.app/________/manage

Pi hostname: ________________
SHOPS_JSON updated: [ ]   Redeployed: [ ]
First Settings saved: [ ]   First deal live: [ ]
```
