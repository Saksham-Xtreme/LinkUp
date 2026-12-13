import { Server } from "socket.io";

const ROOM_CODE_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;
const MAX_CHAT_HISTORY = 100;
const chatHistory = new Map();

export const connectToSocket = (server) => {
  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL,
      methods: ["GET", "POST"],
      credentials: true,
    },
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000 },
  });

  io.on("connection", (socket) => {
    socket.on("join-call", (roomCode) => {
      if (typeof roomCode !== "string" || !ROOM_CODE_PATTERN.test(roomCode)) return;

      const oldRoom = socket.data.meetingRoom;
      if (oldRoom === roomCode) return;
      if (oldRoom) socket.leave(`meeting:${oldRoom}`);

      const room = `meeting:${roomCode}`;
      const clients = Array.from(io.sockets.adapter.rooms.get(room) || []);
      socket.data.meetingRoom = roomCode;
      socket.join(room);

      for (const clientId of clients) {
        io.to(clientId).emit("user-joined", socket.id, [...clients, socket.id]);
      }
      socket.emit("user-joined", socket.id, [...clients, socket.id]);

      for (const entry of chatHistory.get(roomCode) || []) {
        socket.emit("chat-message", entry.data, entry.sender, entry.senderId);
      }
    });

    socket.on("chat-message", (data, sender) => {
      const roomCode = socket.data.meetingRoom;
      if (!roomCode || typeof data !== "string") return;
      const cleanMessage = data.trim().slice(0, 2000);
      const cleanSender = typeof sender === "string"
        ? sender.trim().replace(/[<>\u0000-\u001f\u007f]/g, "").slice(0, 48)
        : "Guest";
      if (!cleanMessage) return;

      const history = chatHistory.get(roomCode) || [];
      history.push({ data: cleanMessage, sender: cleanSender || "Guest", senderId: socket.id });
      if (history.length > MAX_CHAT_HISTORY) history.splice(0, history.length - MAX_CHAT_HISTORY);
      chatHistory.set(roomCode, history);
      io.to(`meeting:${roomCode}`).emit("chat-message", cleanMessage, cleanSender || "Guest", socket.id);
    });

    socket.on("disconnect", () => {
      const roomCode = socket.data.meetingRoom;
      if (!roomCode) return;
      const room = `meeting:${roomCode}`;
      socket.to(room).emit("user-left", socket.id);
      const remaining = io.sockets.adapter.rooms.get(room);
      if (!remaining || remaining.size === 0) chatHistory.delete(roomCode);
    });
  });

  return io;
};
