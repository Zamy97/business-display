# Business Display — Pi kiosk (Sunspire)

Same pattern as house-display: the Pi only runs Chromium in kiosk mode. Nothing from this repo is installed on the Pi.

## 1. Deploy the site

Deploy `business-display` to Vercel. Set:

- `BLOB_READ_WRITE_TOKEN` from a Vercel Blob store
- `SUNSPIRE_PIN` (the PIN staff type on their phones)

Kiosk URL:

```text
https://YOUR-DEPLOYMENT.vercel.app/sunspire
```

Manage URL (phones):

```text
https://YOUR-DEPLOYMENT.vercel.app/sunspire/manage
```

## 2. Kiosk script

Use the same Chromium kiosk approach as house-display, but open the Sunspire path:

```bash
#!/usr/bin/env bash
set -euo pipefail
PROFILE_DIR="$HOME/.config/business-display-kiosk/chromium"
mkdir -p "$PROFILE_DIR"
URL="https://YOUR-DEPLOYMENT.vercel.app/sunspire"
CHROMIUM="$(command -v chromium || command -v chromium-browser)"
exec "$CHROMIUM" \
  --kiosk \
  --app="$URL" \
  --user-data-dir="$PROFILE_DIR" \
  --noerrdialogs \
  --disable-infobars \
  --check-for-update-interval=31536000
```

Save as `~/bin/business-display-kiosk.sh`, `chmod +x` it, and autostart it on desktop login.

## 3. Weather

In `/sunspire/manage` → **Shop setup**, paste the OpenWeather API key and confirm Center Line coordinates. Save. Every Pi for that shop reads the same server config.

## 4. Reload

After a deploy, restart Chromium on the Pi (or reboot). Deal image uploads do **not** need a Pi reload — the display polls every 30 seconds.
