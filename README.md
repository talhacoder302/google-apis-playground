# google-apis-playground

A hands-on playground for exploring Google APIs (Maps, Contacts, Calendar, Drive and more) with practical MERN examples (MongoDB, Express, React, Node), starting with Google Maps Platform.

## Layout

Each Google service lives in its own folder at the repo root, with a `backend/` (Express) and a `frontend/` (Vite + React) inside:

```
<service>/
  backend/    Express API that talks to Google (keys stay here)
  frontend/   Vite + React UI that talks to the backend
  README.md   Setup, which Google Cloud APIs to enable, and the endpoints
```

## Services

| Service | Folder | Backend port | Frontend port | Status |
| --- | --- | --- | --- | --- |
| Google Maps Platform | [`/maps`](maps/) | 5001 | 5173 | Geocoding, reverse geocoding, Places search, interactive map, search history |
| Contacts (People API) | `/contacts` | 5002 | 5174 | Planned |
| Auth (Google sign-in / OAuth 2.0) | [`/auth`](auth/) | 5003 | 5175 | Sign in with Google, profile, users in MongoDB, sessions, token refresh, incremental scopes |

Each service gets a fixed port so several can run at once.

## Requirements

- Node.js 20 or newer
- MongoDB (local or Atlas), optional for services that store history
- A Google Cloud project with the APIs listed in each service's README

## Secrets

Every backend has a `.env.example`. Copy it to `.env` and fill it in. `.env` files are ignored by git, so keys are never committed.

## Shared code

There is no `/shared` folder yet. It will be added once a second service needs common code. The first candidate is the Google OAuth code in `auth/backend/src/lib` (token storage, refresh and scope checks), which Contacts, Calendar and Drive will reuse; see the [Auth README](auth/README.md#reusing-this-in-other-services).
