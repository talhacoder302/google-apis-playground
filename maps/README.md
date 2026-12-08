# Maps (Google Maps Platform)

Geocoding, reverse geocoding and Places search through an Express backend, shown on an interactive React map. Searches are saved to MongoDB when it is available.

| Part | Path | Port |
| --- | --- | --- |
| Backend (Express) | `maps/backend` | 5001 |
| Frontend (Vite + React) | `maps/frontend` | 5173 |

## What it does

- **Places search**: text search such as "coffee near Louvre", with numbered pins and an info window per place.
- **Geocoding**: turn an address into coordinates.
- **Reverse geocoding**: click anywhere on the map to get the addresses at that point.
- **Search history**: every search is saved in MongoDB and can be replayed from the sidebar. Without MongoDB the app still works and history is simply off.

## 1. Google Cloud setup

1. Create (or pick) a project in the [Google Cloud console](https://console.cloud.google.com/) and attach a billing account. Maps Platform needs billing even within the free monthly usage.
2. Enable these APIs under **APIs & Services → Library**:
   - **Maps JavaScript API** (the map in the browser)
   - **Geocoding API** (geocoding and reverse geocoding)
   - **Places API (New)** (text search)
3. Create **two** API keys under **APIs & Services → Credentials**:

| Key | Used by | Application restriction | API restriction |
| --- | --- | --- | --- |
| Server key | `maps/backend/.env` → `GOOGLE_MAPS_SERVER_KEY` | None for local dev; IP addresses in production | Geocoding API, Places API (New) |
| Browser key | `maps/frontend/.env` → `VITE_GOOGLE_MAPS_BROWSER_KEY` | Websites: `http://localhost:5173/*` (plus your real domain later) | Maps JavaScript API |

Why two keys: anything in the frontend ships to the browser and anyone can read it. The browser key is locked to your site's referrer and to the map only, so a leaked copy is of little use. The server key never leaves the backend.

4. Optional: create a **Map ID** under **Maps Platform → Map Management** (type JavaScript, vector) and put it in `VITE_GOOGLE_MAPS_MAP_ID`. Advanced Markers need a Map ID; without one the app uses Google's `DEMO_MAP_ID`, which is fine for development.

## 2. Run it

You need Node.js 20+ and, for history, MongoDB (a local `mongod` or a free Atlas cluster).

```bash
# Backend
cd maps/backend
cp .env.example .env      # fill in GOOGLE_MAPS_SERVER_KEY (and MONGODB_URI if not local)
npm install
npm run dev               # http://localhost:5001

# Frontend, in a second terminal
cd maps/frontend
cp .env.example .env      # fill in VITE_GOOGLE_MAPS_BROWSER_KEY
npm install
npm run dev               # http://localhost:5173
```

The Vite dev server proxies `/api` to the backend on port 5001, so the frontend never sees the server key.

Check the backend with `curl http://localhost:5001/api/health`. It reports whether the Google key is set and whether history (MongoDB) is on.

## Backend API

| Method | Path | Query | Google API |
| --- | --- | --- | --- |
| GET | `/api/health` | | |
| GET | `/api/geocode` | `address` | Geocoding |
| GET | `/api/geocode/reverse` | `lat`, `lng` | Geocoding |
| GET | `/api/places/search` | `query`, optional `lat` + `lng` to bias results nearby | Places API (New) Text Search |
| GET | `/api/history` | optional `limit` (1 to 100, default 20) | |
| DELETE | `/api/history` | | |

Results come back as `{ "results": [...] }` with a common shape: `placeId`, `address`, `location: { lat, lng }`, plus `name`, `rating`, `ratingCount`, `type` and `mapsUrl` for places. Errors come back as `{ "error": "..." }`.

## Code map

```
backend/src/
  server.js           Express app, routes, error handler
  config.js           Reads .env
  lib/googleMaps.js   Calls to the Geocoding and Places APIs
  lib/db.js           Optional MongoDB connection
  lib/history.js      Saves searches when MongoDB is connected
  models/Search.js    Mongoose model for search history
  routes/             geocode, places, history
frontend/src/
  App.jsx             Sidebar, results list and map (@vis.gl/react-google-maps)
  api.js              Calls to the backend
```

## Costs

Each geocode, reverse geocode and Places text search is a billable request. Google gives a free monthly allowance per API; check the current [pricing](https://developers.google.com/maps/billing-and-pricing/pricing) and set a budget alert on the billing account. The Places field mask in `lib/googleMaps.js` asks only for the fields the app shows, which keeps requests in a lower price tier.

## Ideas for next steps

Directions and Routes API, Places Autocomplete, Place Details and photos, Distance Matrix, Static Maps, Street View.
