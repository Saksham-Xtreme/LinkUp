import { Router } from "express";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { AccessToken, RoomServiceClient } from "livekit-server-sdk";

const router = Router();
const MAX_PARTICIPANTS = 4;
const ROOM_CODE_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

function getRoomService() {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    throw new Error("LiveKit is not configured");
  }

  const httpUrl = LIVEKIT_URL.replace(/^ws(s?):\/\//, "http$1://");
  return new RoomServiceClient(httpUrl, LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
}

router.post("/token", async (req, res) => {
  const { roomCode, displayName } = req.body ?? {};
  if (typeof roomCode !== "string" || !ROOM_CODE_PATTERN.test(roomCode)) {
    return res.status(400).json({ message: "Enter a valid meeting code." });
  }

  let account = null;
  const authorization = req.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    try {
      account = jwt.verify(authorization.slice(7), process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ message: "Your session has expired. Sign in again." });
    }
  }

  const safeName = String(account?.name || displayName || "Guest")
    .trim()
    .replace(/[<>\u0000-\u001f\u007f]/g, "")
    .slice(0, 48) || "Guest";
  const identity = `p_${randomUUID()}`;

  try {
    const service = getRoomService();
    let existingRooms = await service.listRooms([roomCode]);
    if (existingRooms[0]?.numParticipants >= MAX_PARTICIPANTS) {
      return res.status(409).json({ message: "This meeting is full. Ask the host for another link." });
    }
    if (existingRooms.length === 0) {
      try {
        const room = await service.createRoom({
          name: roomCode,
          emptyTimeout: 300,
          maxParticipants: MAX_PARTICIPANTS,
        });
        existingRooms = [room];
      } catch (createError) {
        // Two people can request a token at the same time. Accept the race only
        // when the other request successfully created this room first.
        existingRooms = await service.listRooms([roomCode]);
        if (existingRooms.length === 0) throw createError;
        if (existingRooms[0].numParticipants >= MAX_PARTICIPANTS) {
          return res.status(409).json({ message: "This meeting is full. Ask the host for another link." });
        }
      }
    }

    const participantToken = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      { identity, name: safeName, ttl: "2h" },
    );
    participantToken.addGrant({
      roomJoin: true,
      room: roomCode,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    return res.json({
      serverUrl: process.env.LIVEKIT_URL,
      participantToken: await participantToken.toJwt(),
      participant: { identity, name: safeName },
      maxParticipants: MAX_PARTICIPANTS,
    });
  } catch (error) {
    console.error("Meeting token creation failed:", error);
    return res.status(503).json({ message: "Meetings are temporarily unavailable." });
  }
});

export default router;
