import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { Server } from "socket.io";
import { evaluateDrawing, AI_STATUSES } from "./aiJudge.js";
import { RoomManager } from "./rooms.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp({ aiJudge = evaluateDrawing, randomWord } = {}) {
  const app = express();
  const server = http.createServer(app);
  const clientOrigin = process.env.CLIENT_ORIGIN;
  const devOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];
  const allowedOrigins = clientOrigin ? [clientOrigin, ...devOrigins] : devOrigins;
  const isDev = process.env.NODE_ENV !== "production";
  const io = new Server(server, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV === "test" || isDev) {
          callback(null, true);
          return;
        }
        callback(new Error("CORS origin is not allowed"));
      },
      credentials: true,
    },
  });
  const rooms = new RoomManager({ io, aiJudge, randomWord });

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  io.on("connection", (socket) => {
    function emitState() {
      const state = rooms.publicStateForSocket(socket.id);
      if (state) socket.emit("round:state", state);
    }

    function handleError(error) {
      socket.emit("room:error", { message: error.message || "요청을 처리하지 못했습니다." });
    }

    socket.on("room:create", (payload = {}) => {
      try {
        const { room, player } = rooms.createRoom({ ...payload, socketId: socket.id });
        socket.join(room.roomCode);
        socket.emit("room:joined", { roomCode: room.roomCode, playerId: player.id });
        rooms.broadcast(room);
        emitState();
      } catch (error) {
        handleError(error);
      }
    });

    socket.on("room:join", (payload = {}) => {
      try {
        const { room, player } = rooms.joinRoom({ ...payload, socketId: socket.id });
        socket.join(room.roomCode);
        socket.emit("room:joined", { roomCode: room.roomCode, playerId: player.id });
        if (room.latestSnapshot) socket.emit("draw:snapshot", { imageDataUrl: room.latestSnapshot });
        rooms.broadcast(room);
        emitState();
      } catch (error) {
        handleError(error);
      }
    });

    socket.on("game:start", () => {
      try {
        const pair = rooms.findBySocket(socket.id);
        if (!pair) throw new Error("방에 먼저 입장하세요.");
        rooms.startGame(pair.room.roomCode, socket.id);
      } catch (error) {
        handleError(error);
      }
    });

    socket.on("draw:stroke", (payload) => {
      rooms.receiveStroke(socket.id, payload);
    });

    socket.on("draw:clear", () => {
      rooms.clearCanvas(socket.id);
    });

    socket.on("draw:snapshot", ({ imageDataUrl } = {}) => {
      rooms.saveSnapshot(socket.id, imageDataUrl);
    });

    socket.on("chat:message", ({ text } = {}) => {
      rooms.handleChat(socket.id, text);
    });

    socket.on("ai:evaluate", async ({ imageDataUrl, tooEmpty } = {}) => {
      const pair = rooms.findBySocket(socket.id);
      if (!pair) return;
      if (tooEmpty) {
        pair.room.ai.status = AI_STATUSES.TOO_EMPTY;
        pair.room.ai.reason = "그림이 아직 부족합니다.";
        rooms.broadcast(pair.room);
        return;
      }
      await rooms.evaluate(socket.id, imageDataUrl);
    });

    socket.on("disconnect", () => {
      rooms.handleDisconnect(socket.id);
    });
  });

  const distPath = path.resolve(__dirname, "../dist");
  app.use(express.static(distPath));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(distPath, "index.html"), (error) => {
      if (error) res.status(404).send("Build the client with npm run build.");
    });
  });

  return { app, server, io, rooms };
}

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || "0.0.0.0";
  const { server } = createApp();
  server.listen(port, host, () => {
    console.log(`AI Catchmind server listening on http://${host}:${port}`);
  });
}
