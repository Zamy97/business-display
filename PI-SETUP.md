# Raspberry Pi setup — Business display (Sunspire)

Step-by-step for a **shop kiosk** on a **Raspberry Pi**. Chromium opens the hosted site full screen when the desktop logs in.

Use this every time you set up a new shop screen so you do not have to dig up commands again.

| Piece | URL |
| --- | --- |
| Kiosk (landscape TV) | [business-display-six.vercel.app/sunspire](https://business-display-six.vercel.app/sunspire) |
| Kiosk (portrait / tall) | […/sunspire?layout=vertical](https://business-display-six.vercel.app/sunspire?layout=vertical) |
| Staff phone manage | […/sunspire/manage](https://business-display-six.vercel.app/sunspire/manage) |

Nothing from this repo is installed on the Pi. The Pi needs Wi‑Fi. Shop config, weather key, hours, and deal images live on the server (Vercel Blob) — change them from a phone at `/sunspire/manage`. The kiosk polls every ~30 seconds.

Default staff PIN: **2468** (override with `SUNSPIRE_PIN` in Vercel).

Official kiosk notes: [How to use a Raspberry Pi in kiosk mode](https://www.raspberrypi.com/tutorials/how-to-use-a-raspberry-pi-in-kiosk-mode/)

Source: [github.com/Zamy97/business-display](https://github.com/Zamy97/business-display)

---

## What you need

- Raspberry Pi 4 (2GB+; **4GB recommended**)
- Official USB-C power supply
- MicroSD card (16GB+, 32GB fine)
- HDMI display / TV / monitor (wide or tall)
- Keyboard + mouse for the first setup (can remove later)
- Wi‑Fi
- A phone for staff to upload deals and edit shop info

Run `whoami` and `echo $HOME` on the Pi before Part B. The commands below use that printed home.

---

## Part A — Prepare the Pi

### A1. Flash the OS

1. On your laptop, install [Raspberry Pi Imager](https://www.raspberrypi.com/software/).
2. Choose **Raspberry Pi OS (64-bit) with Desktop**.
3. Open **OS Customisation** (gear icon) and set:
   - Hostname (e.g. `sunspire-display`)
   - Username + password
   - Wi‑Fi SSID / password
   - Locale / timezone for the shop
   - Enable **SSH** if you want remote setup
4. Write the image to the SD card.

### A2. First boot

1. Insert the SD card, connect HDMI + keyboard/mouse + power.
2. Finish the first-boot wizard if it appears.
3. Update packages:

```bash
sudo apt update
sudo apt full-upgrade -y
sudo reboot
```

### A3. Auto-login + no screen blanking

```bash
sudo raspi-config
```

Then:

1. **System Options → Boot / Auto Login → Desktop Autologin**
2. **Display Options → Screen Blanking → No**
3. Finish and reboot if asked.

### A4. Install Chromium

```bash
sudo apt install -y chromium
```

On some images the browser package is `chromium-browser` instead of `chromium`:

```bash
sudo apt install -y chromium-browser
```

Confirm:

```bash
chromium --version || chromium-browser --version
```

---

## Part B — Business display (kiosk)

These steps only tell Chromium to open the Sunspire URL full screen at login.

### B1. Find this Pi's user and home

```bash
whoami
echo $HOME
```

`whoami` prints the user. `echo $HOME` prints the home folder. The later commands use that same path.

### B2. Choose the kiosk URL

**Landscape / wide TV** (default — layout follows screen shape):

```text
https://business-display-six.vercel.app/sunspire
```

**Portrait / tall screen** (force vertical like house-display’s tall layout):

```text
https://business-display-six.vercel.app/sunspire?layout=vertical
```

Use one URL in the script below. You can change it later and reboot.

### B3. Start script

```bash
mkdir -p "$(echo $HOME)/bin"
nano "$(echo $HOME)/bin/business-display-kiosk.sh"
```

Paste (set `URL` to the landscape or vertical link from B2):

```bash
#!/usr/bin/env bash
URL="https://business-display-six.vercel.app/sunspire"

# Login sometimes has no $HOME. Look up the same path echo $HOME prints.
if [[ -z "${HOME}" || ! -d "${HOME}" ]]; then
  HOME="$(getent passwd "$(whoami)" | cut -d: -f6)"
  export HOME
fi

PROFILE_DIR="$HOME/.config/business-display-kiosk/chromium"
mkdir -p "$PROFILE_DIR"

# Only one browser should open if login starts this twice.
exec 9>"$HOME/.config/business-display-kiosk/kiosk.lock"
flock -n 9 || exit 0

if command -v chromium >/dev/null 2>&1; then
  CHROMIUM=chromium
else
  CHROMIUM=chromium-browser
fi

while true; do
  "$CHROMIUM" \
    --kiosk "$URL" \
    --app="$URL" \
    --user-data-dir="$PROFILE_DIR" \
    --no-first-run \
    --no-default-browser-check \
    --disable-session-crashed-bubble \
    --disable-infobars \
    --disable-translate \
    --ozone-platform-hint=auto \
    --autoplay-policy=no-user-gesture-required || true
  sleep 3
done
```

For a tall monitor, change the `URL=` line to:

```bash
URL="https://business-display-six.vercel.app/sunspire?layout=vertical"
```

```bash
chmod +x "$(echo $HOME)/bin/business-display-kiosk.sh"
```

### B4. Autostart on desktop login

```bash
mkdir -p "$(echo $HOME)/.config/autostart"
cat > "$(echo $HOME)/.config/autostart/business-display-kiosk.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Business Display
Comment=Full-screen Sunspire shop display
Exec=$(echo $HOME)/bin/business-display-kiosk.sh
Terminal=false
X-GNOME-Autostart-enabled=true
EOF
```

`echo $HOME` is filled in when you run this, so the saved file contains the real path, such as `/home/pi/bin/business-display-kiosk.sh`.

### B5. labwc autostart (Bookworm / Trixie)

Some Pi OS versions start programs from labwc instead of (or in addition to) the desktop file. Add the same script there:

```bash
mkdir -p "$(echo $HOME)/.config/labwc"
nano "$(echo $HOME)/.config/labwc/autostart"
```

Add:

```bash
"$(echo $HOME)/bin/business-display-kiosk.sh" &
```

Then reboot:

```bash
sudo reboot
```

The browser should open full screen on the TV.

### B6. Leave the kiosk (desktop access)

To use the desktop temporarily, stop the script, then close Chromium:

```bash
pkill -f business-display-kiosk.sh
pkill -f business-display-kiosk/chromium
```

Reboot brings the display back. To stop autostart for good:

```bash
rm "$(echo $HOME)/.config/autostart/business-display-kiosk.desktop"
```

---

## Part C — Shop setup (from a phone)

Config is **not** saved on the Pi. Staff use the manage page.

1. On a phone, open [business-display-six.vercel.app/sunspire/manage](https://business-display-six.vercel.app/sunspire/manage).
2. Enter the PIN (**2468** unless you set `SUNSPIRE_PIN` on Vercel).
3. **Shop setup** — name, hours, address, Instagram, Google review link.
4. **Screen** — Display size (Compact → Extra large), Screen layout (Auto / Vertical / Horizontal), module toggles, OpenWeather key + lat/lon.
5. **Deals** — upload a JPG/PNG/WebP, set caption, activate. Optional Instagram-story composer for phone posts.
6. The kiosk picks up new deals and screen/shop edits within about **30 seconds**. No Pi reboot needed for content or size changes.

After a **code deploy** to Vercel, restart Chromium on the Pi (or reboot) so it loads the new app bundle.

On the kiosk itself, the faint ✎ in the top-right corner also opens manage (useful with a mouse during setup).

---

## Part D — Per-shop checklist (print / copy)

```text
Shop name: ____________________
Date installed: ________________

Pi username: ___________________
Hostname: ______________________

Kiosk URL:
  [ ] https://business-display-six.vercel.app/sunspire
  [ ] https://business-display-six.vercel.app/sunspire?layout=vertical

Manage URL: https://business-display-six.vercel.app/sunspire/manage
PIN set in Vercel: [ ] yes   (default 2468)

OpenWeather key saved in manage: [ ] yes
Hours / address / Instagram OK: [ ] yes
Test deal uploaded + visible on TV: [ ] yes

Auto-login: [ ] yes
Screen blanking off: [ ] yes
Reboot test OK: [ ] yes
```

---

## Useful commands (cheat sheet)

```bash
# Who am I / home path
whoami
echo $HOME

# See desktop autostart entry
cat "$(echo $HOME)/.config/autostart/business-display-kiosk.desktop"

# Restart kiosk by hand (from the Pi desktop, not plain SSH)
"$(echo $HOME)/bin/business-display-kiosk.sh"

# Stop kiosk
pkill -f business-display-kiosk.sh
pkill -f business-display-kiosk/chromium
```

---

## If something looks wrong

| What you see | What to do |
| --- | --- |
| Black screen / no browser after reboot | Confirm **Desktop Autologin**. Check `$(echo $HOME)/.config/autostart/business-display-kiosk.desktop`. If that file is correct and Chromium still does not open, add the start-script path to `$(echo $HOME)/.config/labwc/autostart`. |
| Browser opens then closes | On the Pi desktop, run `"$(echo $HOME)/bin/business-display-kiosk.sh"` and read the errors. Confirm Chromium is installed. |
| Ctrl+W / Alt+F4 reopens the browser | Expected — the kiosk loop restarts Chromium. |
| Screen goes dark | `raspi-config` → Screen Blanking → No |
| Blank page | The Pi needs Wi‑Fi. Open the Vercel URL in a normal browser first. |
| Wrong layout on a tall screen | Use `?layout=vertical` in the kiosk `URL`, then reboot (or restart the script). |
| Deal / hours not updating | Wait ~30s; confirm manage save succeeded; check phone and TV are both on `/sunspire` for the same shop. |
| Weather missing | In manage → Shop setup, paste OpenWeather key and correct lat/lon, Save. |
| Manage PIN rejected | Check Vercel env `SUNSPIRE_PIN`; default is `2468`. |
| Username / paths wrong | Replace paths with your real home (`echo $HOME`). |

---

## Suggested order for a new shop screen

1. Part A — flash, update, auto-login, blanking off, Chromium  
2. Part B — kiosk script + autostart → reboot → confirm full-screen display  
3. Part C — phone manage: shop info, weather key, first deal  
4. Part D — fill the checklist, reboot once more, confirm deal still shows  

That is the full repeatable setup for a Sunspire (or next shop) Pi kiosk.
