# LinkUp media platform

## Current call architecture

The meeting UI now publishes audio/video to a LiveKit SFU. The Node backend
issues short-lived LiveKit participant tokens and configures each room for a
maximum of four participants. Socket.IO remains responsible for in-call chat;
it no longer relays WebRTC SDP or ICE messages.

For signed-in users, meeting history stores cumulative call duration per room.
The client refreshes duration every 15 seconds and finalizes it when the call
ends or the page is closing. Guests can join, but do not have account history.

## Local configuration

1. Copy `Backend/.env.example` to `Backend/.env` and set MongoDB, JWT, and
   LiveKit server credentials.
2. Copy `linkup-frontend/.env.example` to `linkup-frontend/.env`.
3. Use a LiveKit Cloud project or a reachable LiveKit server. The client must
   be able to reach its WebSocket endpoint and media UDP/TCP ports.

## Scaling path

- Start with four-person rooms and measure concurrent rooms, join success,
  time to first audio/video, packet loss, jitter, round-trip time, reconnects,
  SFU CPU, and SFU egress.
- Use LiveKit adaptive stream and dynacast to avoid receiving or publishing
  video layers that the current layout does not need.
- Add TURN relay coverage and regional media placement for restrictive
  networks and geographically distant users.
- Keep API and Socket.IO state externalized before running multiple backend
  replicas. Current chat history is process-local and intentionally limited
  to the active room's last 100 messages.
- Load test expected peak concurrency before choosing server sizes or adding
  regional nodes. Four participants per room is not itself a concurrency
  capacity guarantee.

## Floating call window

The meeting page exposes standard video Picture-in-Picture where supported.
Browser support differs. A richer always-on-top mini meeting window needs the
Document Picture-in-Picture API, and consistent native desktop behavior needs
a desktop app or browser-specific integration.
