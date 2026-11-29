# PROJECT OVERWATCH

Local, installable PWA for public ADS-B aircraft situational awareness. Python backend (standard library only) aggregates public endpoints; browser renders a tactical-style map.

## Important limitations

- **Global means worldwide pan-and-query**, not a single complete worldwide feed. On each poll, the backend queries up to 250 NM around the current map centre. Pan/zoom to inspect other regions. Public endpoints do not provide unrestricted, complete global snapshots to anonymous users.
- **10 seconds is the polling interval, not a freshness guarantee.** Receiver coverage, upstream update intervals, source throttling, latency and aircraft reporting rates vary. Position age is shown per aircraft where supplied. Red symbols are over 60 seconds old or have unknown age.
- ADS-B coverage is incomplete. Aircraft without working/transmitting transponders, outside receiver coverage, or filtered by a provider will not appear. Military flags and aircraft metadata are best-effort.
- This is not certified, safety-critical, or operational flight-following software.
- Public API availability, schemas, rate limits and terms can change. This app is for personal, non-commercial use; check each provider's current terms before deployment or redistribution.

## Sources used

1. Airplanes.live: https://airplanes.live/api-docs/ (readsb-compatible point/radius endpoint)
2. ADSB.lol: https://www.adsb.lol/docs/open-data/api (anonymous API currently documents 500 requests/day/IP; ODbL 1.0)
3. adsb.fi: https://github.com/adsbfi/opendata (public endpoint; 1 request/second; personal non-commercial use; attribution required)

OpenSky is deliberately not polled every 10 seconds: anonymous state-vector resolution is 10 seconds and it has a limited daily credit budget. See https://openskynetwork.github.io/opensky-api/rest.html.

## Requirements

- Python 3.10 or newer
- Internet connection
- A modern browser
- No API keys and no Python packages required

## Run locally

### Windows
1. Extract the ZIP.
2. Open the extracted `project-overwatch` folder.
3. Double-click `start-windows.bat`.
4. Visit http://localhost:8080.

### macOS / Linux
```bash
cd project-overwatch
python3 server.py
```
Then visit http://localhost:8080.

Keep the terminal open while using the app. Stop with Ctrl+C.

## Install as a PWA

- **Android / Chrome:** open `http://<computer-LAN-IP>:8080` from the phone on the same network. For service workers and installation, use HTTPS or localhost. A plain HTTP LAN address is not considered a secure context. For phone-only use, run on the phone with Termux and open `http://localhost:8080`, or put the app behind a trusted HTTPS reverse proxy.
- **Desktop:** open `http://localhost:8080` in Chrome/Edge and use the install icon/address-bar install option.
- **iOS:** use Safari's Share → Add to Home Screen. For best PWA support serve over HTTPS.

The app shell is cached for offline launch after first successful load, but live aircraft data and map tiles require internet.

## Configuration

- Refresh interval: edit `REFRESH_MS` in `static/app.js` (default 10000).
- Search radius: edit `RADIUS_NM` in `static/app.js` (default 250; source maximum).
- Port: `PORT=8080 python3 server.py` (or set `PORT` in environment).
- No aircraft data is fabricated when a source fails; the feed panel reports failures.

## Data handling

The local server does not persist aircraft data or user searches. Requests are sent to the listed public providers from your machine. The map tile provider is CARTO using OpenStreetMap data; Leaflet is loaded from unpkg CDN.

## License and attribution

This project code is provided under the MIT License (see `LICENSE`). Provider data retains its own licensing and terms. The UI includes a public-data attribution notice; adsb.fi attribution is included here and must remain when using its data.

## Deploy as a public website (Render)

The app includes a `Dockerfile` and `render.yaml` for deployment to Render. You need a GitHub account and a Render account:

1. Create a new **public or private GitHub repository** named `project-overwatch`.
2. Upload the contents of this folder to the repository (the files must be at the repository root, including `Dockerfile` and `render.yaml`).
3. In Render, choose **New → Blueprint**, connect the GitHub repository, and deploy the `render.yaml` blueprint.
4. Render will provide an HTTPS `onrender.com` URL. Open it on Android Chrome. Use Chrome's ⋮ menu → **Install app** / **Add to Home screen** if you want an icon.

Render's free web services may sleep when idle and can take a little time to wake. Public aircraft providers may also throttle requests. Since the backend is shared by everyone using the public URL, frequent 10-second polling can hit provider rate limits; this deployment is best treated as a personal demo unless you add caching and request controls.
