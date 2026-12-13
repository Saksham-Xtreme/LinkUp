# LinkUp — Real-Time Video Meetings and Messaging

LinkUp is a full-stack communication app for creating and joining small video meetings, sharing screens, chatting, and keeping a history of calls. It combines a React client with an Express API, MongoDB, Socket.IO, and LiveKit Cloud for SFU-based audio and video.

## 1. Project Overview

### Problem

People need a simple way to meet and communicate across devices without installing a dedicated desktop client. A dependable meeting experience also needs room links, clear media controls, and an easy way to return to recent calls.

### Solution

LinkUp provides a browser-based meeting lobby and call room. Guests can join with a meeting code and display name. Signed-in users can use account features and see saved meeting history. LiveKit carries the real-time audio/video streams, while the backend issues scoped participant tokens and Socket.IO supports in-call messaging.

### Project Goals

- Make starting or joining a small meeting straightforward.
- Keep LiveKit server credentials on the backend.
- Support real-time audio, video, screen sharing, and in-call chat.
- Persist user accounts and meeting history with MongoDB.
- Provide a responsive interface for desktop and mobile browsers.

## 2. Scope and Features

| Feature | Description |
|---|---|
| Meeting lobby | Create or join a room using a six-character meeting code |
| Guest access | Join with a display name without signing in |
| Authentication | Account registration/login and Google OAuth configuration |
| SFU video meetings | LiveKit room connection with support configured for up to four participants |
| Media controls | Toggle camera and microphone; view connection state/quality |
| Screen sharing | Share and stop presenting during a meeting |
| In-call chat | Exchange messages through Socket.IO while in a room |
| Meeting history | Save signed-in meeting visits and call duration |
| Convenience | Invite link copying, call timer, and browser picture-in-picture where supported |

LinkUp is a small-group meeting project. Its four-person room limit is an application setting, not a claim of Google Meet scale or service-level reliability.

## 3. Technology Stack

| Layer | Technology | Role |
|---|---|---|
| Frontend | React 19, Vite | Browser application and production build |
| UI | Material UI, CSS Modules | Interface components and meeting layout |
| Routing | React Router | Client-side page navigation |
| API client | Fetch, Axios | REST communication with the backend |
| Backend | Node.js, Express 5 | REST endpoints and application server |
| Realtime messaging | Socket.IO | In-call chat events |
| Meeting media | LiveKit Cloud, LiveKit SDKs | SFU media transport and room tokens |
| Database | MongoDB, Mongoose | Accounts and meeting history |
| Authentication | JWT, Passport, Google OAuth 2.0 | Session tokens and Google sign-in |
| Hosting | Vercel, Render, MongoDB Atlas, LiveKit Cloud | Deployment services (when configured) |

## 4. System Architecture

```mermaid
flowchart LR
    U[Meeting participant] --> WEB[React + Vite frontend]
    WEB -->|REST: login, history, room token| API[Express API]
    API <--> DB[(MongoDB)]
    API -->|signed participant token| WEB
    WEB <-->|WebRTC media| LK[LiveKit SFU]
    WEB <-->|Socket.IO chat| API
    WEB -->|Google OAuth redirect| AUTH[Google OAuth]
    AUTH --> API
```

### Request and Media Flow

1. The browser sends a room code and display name to `POST /api/v1/meetings/token`.
2. The backend validates the room code, checks/creates the LiveKit room, and signs a short-lived participant token using server-only credentials.
3. The browser connects directly to LiveKit using the returned server URL and participant token. Audio/video media does not flow through the Express server.
4. The frontend opens a Socket.IO connection to the backend for chat.
5. Authenticated meeting visits and duration updates are stored through the user history API and MongoDB.

## 5. Repository Structure

```text
Video-Confrencing/
├── Backend/
│   ├── src/
│   │   ├── app.js                    # Express, MongoDB and Socket.IO startup
│   │   ├── config/passport.js        # Google OAuth strategy
│   │   ├── controllers/              # Socket chat handlers and user operations
│   │   ├── models/                   # Mongoose user and meeting schemas
│   │   ├── routes/                   # Auth, user and meeting endpoints
│   │   └── migrations/               # Meeting history index migration
│   ├── package.json
│   └── README.md
├── linkup-frontend/
│   ├── src/
│   │   ├── components/               # Shared UI and route guard
│   │   ├── contexts/                 # Authentication context
│   │   ├── pages/                    # Landing, auth, home, meeting room
│   │   └── styles/                   # Global and component styles
│   ├── package.json
│   └── README.md
├── deploy/                           # Optional local LiveKit compose config
└── README.md
```

## 6. API and Realtime Routes

The backend is mounted under `/api/v1` for application APIs.

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/v1/users/register` | Register an account |
| `POST` | `/api/v1/users/login` | Log in and receive an auth token |
| `POST` | `/api/v1/users/add_to_history` | Add a meeting visit to signed-in history |
| `GET` | `/api/v1/users/get_history` | Read signed-in meeting history |
| `POST` | `/api/v1/users/update_history_duration` | Update/complete a meeting duration record |
| `POST` | `/api/v1/meetings/token` | Validate room request and issue a LiveKit participant token |
| `GET` | `/auth/google` | Start Google OAuth |
| `GET` | `/auth/google/callback` | Complete Google OAuth |

The LiveKit endpoint is **POST-only**; opening it as a browser URL sends a GET request and will return “Cannot GET”. Socket.IO connects to the backend origin and uses `join-call` and `chat-message` events.

## 7. Environment Variables

Create `Backend/.env` for local backend configuration:

```env
PORT=8000
MONGO_URI=mongodb_connection_string
JWT_SECRET=long_random_secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
SERVER_URL=http://localhost:8000
GOOGLE_CLIENT_ID=google_oauth_client_id
GOOGLE_CLIENT_SECRET=google_oauth_client_secret
LIVEKIT_URL=wss://your-livekit-project.livekit.cloud
LIVEKIT_API_KEY=server_api_key
LIVEKIT_API_SECRET=server_api_secret
```

Create `linkup-frontend/.env`:

```env
VITE_BACKEND_URL=http://localhost:8000
```

Keep backend secrets in the backend environment only. Never add real `.env` files, LiveKit API secrets, JWT secrets, or database credentials to Git or frontend `VITE_` variables. Configure production variables in the hosting provider dashboard. The LiveKit URL, API key, and API secret must belong to the same LiveKit project.

## 8. Local Setup

### Prerequisites

- Node.js and npm
- MongoDB connection string (local MongoDB or MongoDB Atlas)
- LiveKit Cloud project credentials for real meetings
- Google OAuth credentials if Google sign-in is needed

### Start the backend

```bash
cd Backend
npm install
# Create .env using the variables above
npm run dev
```

The backend listens on `http://localhost:8000` by default.

### Start the frontend

In another terminal:

```bash
cd linkup-frontend
npm install
# Create .env with VITE_BACKEND_URL
npm run dev
```

Vite prints the local frontend address, usually `http://localhost:5173`.

### Existing database migration

For an existing database that has the old meeting-history index, run the migration once before deploying the current history behavior:

```bash
cd Backend
npm run migrate:meeting-history
```

## 9. Production Deployment

Typical deployment responsibilities:

| Component | Example host |
|---|---|
| React frontend | Vercel |
| Express API and Socket.IO | Render |
| Persistent data | MongoDB Atlas |
| SFU media | LiveKit Cloud |

Set `VITE_BACKEND_URL` to the deployed backend origin in the frontend build environment. On the backend set `CLIENT_URL` to the exact frontend origin and configure the MongoDB, JWT, OAuth, and LiveKit variables. Redeploy/restart the backend after changing its environment variables. Configure the Google OAuth callback URL to `${SERVER_URL}/auth/google/callback`.

For local LiveKit evaluation, the repository includes an optional Compose configuration under `deploy/`. The provided local configuration is for development; public calls require a reachable LiveKit deployment with suitable network and TURN configuration.

## 10. Security and Privacy Notes

- LiveKit API credentials and JWT signing secrets are backend-only.
- Participant tokens are generated by the backend with a room-scoped grant and a limited lifetime.
- Meeting codes are identifiers, not user authentication; use appropriate account and room controls for sensitive meetings.
- Browser camera and microphone access requires user permission and a secure context in deployed environments.
- Socket.IO chat history is held in backend memory and is bounded; it is not durable chat storage.
- Do not log participant JWTs, API secrets, or user credentials.
- Review CORS origins and OAuth callback settings before deployment.

## 11. Current Limitations

- The meeting route caps rooms at four participants.
- Socket.IO chat history is in-memory and can be lost when the backend restarts; it is not a persistent message archive.
- Audio/video reliability depends on browser permissions, client network conditions, and the configured LiveKit service.
- This repository does not provide a production reliability or capacity guarantee.

## 12. Useful Commands

```bash
# Backend
cd Backend && npm run dev

# Frontend development
cd linkup-frontend && npm run dev

# Frontend production build
cd linkup-frontend && npm run build

# Frontend lint
cd linkup-frontend && npm run lint
```

## 13. Project Information

| Attribute | Details |
|---|---|
| Name | LinkUp |
| Category | Video conferencing and real-time messaging |
| Architecture | React frontend + Node.js API + MongoDB + LiveKit SFU |
| Meeting transport | LiveKit WebRTC SFU |
| Chat transport | Socket.IO |
| Repository | [Saksham-Xtreme/LinkUp](https://github.com/Saksham-Xtreme/LinkUp) |

LinkUp is built to make small-group conversations easy to start, join, and return to.
