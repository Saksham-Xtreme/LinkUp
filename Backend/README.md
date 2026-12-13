# 🚀 LinkUp Backend

The backend of **LinkUp** is a Node.js and Express server for authentication, room tokens, meeting history, and Socket.IO chat.

## 🛠️ Features
* **Authentication & Authorization:** Secure user registration, login, and JWT-based session verification.
* **Google OAuth 2.0 Integration:** Third-party SSO via Passport.js configuration.
* **SFU Room Access:** Issues short-lived LiveKit participant tokens and configures rooms for up to four people.
* **Real-time Chat Rooms:** Socket.IO broadcasts in-call messages with bounded, in-memory room history.
* **Database Management:** MongoDB schema design for persistent user details and meeting history metadata.

## 📂 Directory Structure

```text
Backend/
├── src/
│   ├── app.js                 # Express application & HTTP server initialization
│   ├── config/
│   │   └── passport.js        # Passport.js strategy configuration for Google OAuth
│   ├── controllers/
│   │   ├── socketManger.js    # Socket.IO in-call chat rooms
│   │   └── users.controller.js# User registration, login, profile, and history routes
│   ├── init/
│   │   └── data.js            # Initial seed data for test environments
│   ├── models/
│   │   ├── meeting.model.js   # MongoDB Mongoose schema for meetings
│   │   └── users.model.js     # MongoDB Mongoose schema for user accounts
│   └── routes/
│       ├── auth.routes.js     # Google OAuth endpoints
│       ├── meetings.routes.js # LiveKit room tokens and participant grants
│       └── users.routes.js    # Registration, login, and meeting history endpoints
├── package.json               # Backend script definitions and dependencies
└── .env                       # Local environment configurations (not tracked by Git)
```

## ⚡ Setup & Installation

### 1. Configure Environment Variables
Create a `.env` file in the root of the `Backend/` directory with the following variables:
```env
PORT=8000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret_key
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
LIVEKIT_URL=wss://your-livekit-host
LIVEKIT_API_KEY=your_livekit_api_key
LIVEKIT_API_SECRET=your_livekit_api_secret
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Run the Server
* **Development Mode (with hot-reload):**
  ```bash
  npm run dev
  ```
* **Production Mode:**
  ```bash
  npm start
  ```

### 4. Run a local LiveKit SFU
Copy `.env.example` to `.env`. In a second terminal, from the project root run:
```bash
docker compose -f deploy/livekit.compose.yml up -d
```
The compose file uses development-only credentials and is for local evaluation.
For public calls, point the backend at LiveKit Cloud or a production deployment
with an announced public address, open media ports, and TURN relay coverage.

Before deploying this version to an existing database, run
`npm run migrate:meeting-history` once from `Backend/`. It replaces the old
globally unique meeting-code index with a per-user history index.
