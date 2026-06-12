import { pickWord } from "./words.js";
import { AI_STATUSES } from "./aiJudge.js";

export const ROUND_SECONDS = 45;
export const TOTAL_ROUNDS = 7;
export const RECONNECT_GRACE_MS = 30_000;
export const AI_INTERVAL_MS = 10_000;
export const RESULT_DELAY_MS = 3500;

function now() {
  return Date.now();
}

export function normalizeRoomCode(value) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

export function normalizeAnswer(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, "")
    .toLowerCase();
}

function makeId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function makeRoomCode(existingCodes) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let code = "";
    for (let i = 0; i < 5; i += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!existingCodes.has(code)) return code;
  }
  throw new Error("방 코드를 만들 수 없습니다.");
}

function defaultAiState() {
  return {
    status: AI_STATUSES.IDLE,
    score: null,
    reason: "평가 전",
    bestScore: null,
    lastEvaluatedAt: 0,
    successfulEvaluations: 0,
    requestId: null,
  };
}

export class RoomManager {
  constructor({ io = null, aiJudge = null, randomWord = pickWord } = {}) {
    this.io = io;
    this.aiJudge = aiJudge;
    this.randomWord = randomWord;
    this.rooms = new Map();
  }

  createRoom({ nickname, sessionId, socketId }) {
    const roomCode = makeRoomCode(this.rooms);
    const room = this.#newRoom(roomCode);
    this.rooms.set(roomCode, room);
    return this.joinRoom({ roomCode, nickname, sessionId, socketId });
  }

  joinRoom({ roomCode, nickname, sessionId, socketId }) {
    const code = normalizeRoomCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) throw new Error("방을 찾을 수 없습니다.");
    if (!nickname?.trim()) throw new Error("닉네임을 입력하세요.");
    if (!sessionId) throw new Error("세션 정보가 없습니다.");

    const existing = [...room.players.values()].find((player) => player.sessionId === sessionId);
    if (existing) {
      existing.socketId = socketId;
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.nickname = nickname.trim().slice(0, 16);
      if (existing.cleanupTimer) {
        clearTimeout(existing.cleanupTimer);
        existing.cleanupTimer = null;
      }
      this.#assignHost(room);
      return { room, player: existing, reconnected: true };
    }

    const player = {
      id: makeId("p"),
      sessionId,
      socketId,
      nickname: nickname.trim().slice(0, 16),
      score: 0,
      connected: true,
      joinedAt: now(),
      disconnectedAt: null,
      isHost: room.players.size === 0,
      cleanupTimer: null,
    };
    room.players.set(player.id, player);
    if (!room.hostId) room.hostId = player.id;
    this.#assignHost(room);
    return { room, player, reconnected: false };
  }

  handleDisconnect(socketId) {
    const pair = this.findBySocket(socketId);
    if (!pair) return null;
    const { room, player } = pair;
    player.connected = false;
    player.disconnectedAt = now();
    if (player.cleanupTimer) clearTimeout(player.cleanupTimer);
    player.cleanupTimer = setTimeout(() => {
      room.players.delete(player.id);
      this.#assignHost(room);
      if (room.drawerId === player.id && room.gameStatus === "playing") {
        this.finishRound(room.roomCode, "drawer_left");
      }
      this.#deleteIfEmpty(room);
      this.broadcast(room);
    }, RECONNECT_GRACE_MS);
    this.#assignHost(room);
    this.broadcast(room);
    return { room, player };
  }

  findBySocket(socketId) {
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (player.socketId === socketId) return { room, player };
      }
    }
    return null;
  }

  startGame(roomCode, socketId) {
    const room = this.#getRoom(roomCode);
    const player = this.#playerBySocket(room, socketId);
    if (!player || room.hostId !== player.id) throw new Error("방장만 시작할 수 있습니다.");
    if (this.#connectedPlayers(room).length < 2) throw new Error("2명 이상이어야 시작할 수 있습니다.");
    room.roundIndex = 0;
    room.drawerCursor = -1;
    room.gameStatus = "playing";
    this.startRound(room);
    return room;
  }

  startRound(room) {
    this.#clearRoomTimers(room);
    const players = this.#connectedPlayers(room);
    if (players.length < 2) {
      room.gameStatus = "lobby";
      room.roundEndsAt = null;
      this.broadcast(room);
      return;
    }
    room.drawerCursor = (room.drawerCursor + 1) % players.length;
    room.drawerId = players[room.drawerCursor].id;
    room.prompt = this.randomWord();
    room.correctGuessers = [];
    room.latestSnapshot = null;
    room.ai = defaultAiState();
    room.roundId = makeId("r");
    room.roundEndsAt = now() + ROUND_SECONDS * 1000;
    room.gameStatus = "playing";
    this.io?.to(room.roomCode).emit("draw:clear");
    this.broadcast(room);

    room.tickTimer = setInterval(() => this.broadcast(room), 1000);
    room.roundTimer = setTimeout(() => this.finishRound(room.roomCode, "timeout"), ROUND_SECONDS * 1000);
  }

  receiveStroke(socketId, stroke) {
    const pair = this.findBySocket(socketId);
    if (!pair || !this.#canDraw(pair.room, pair.player)) return null;
    const safeStroke = {
      points: Array.isArray(stroke?.points) ? stroke.points.slice(0, 4) : [],
      color: String(stroke?.color ?? "#111111").slice(0, 24),
      size: Math.max(1, Math.min(40, Number(stroke?.size) || 4)),
      mode: ["erase", "paint"].includes(stroke?.mode) ? stroke.mode : "draw",
    };
    pair.room.ai.status = pair.room.ai.status === AI_STATUSES.IDLE ? AI_STATUSES.IDLE : pair.room.ai.status;
    this.io?.to(pair.room.roomCode).emit("draw:stroke", safeStroke);
    return safeStroke;
  }

  clearCanvas(socketId) {
    const pair = this.findBySocket(socketId);
    if (!pair || !this.#canDraw(pair.room, pair.player)) return false;
    pair.room.latestSnapshot = null;
    pair.room.ai = defaultAiState();
    this.io?.to(pair.room.roomCode).emit("draw:clear");
    this.broadcast(pair.room);
    return true;
  }

  saveSnapshot(socketId, imageDataUrl) {
    const pair = this.findBySocket(socketId);
    if (!pair || !this.#canDraw(pair.room, pair.player)) return false;
    if (typeof imageDataUrl === "string" && imageDataUrl.length <= 1_500_000) {
      pair.room.latestSnapshot = imageDataUrl;
      return true;
    }
    return false;
  }

  handleChat(socketId, text) {
    const pair = this.findBySocket(socketId);
    if (!pair || typeof text !== "string" || !text.trim()) return null;
    const { room, player } = pair;
    if (room.gameStatus !== "playing" || player.id === room.drawerId) return null;

    const clean = text.trim().slice(0, 120);
    if (normalizeAnswer(clean) === normalizeAnswer(room.prompt)) {
      if (!room.correctGuessers.includes(player.id)) {
        room.correctGuessers.push(player.id);
        player.score += 10;
        const drawer = room.players.get(room.drawerId);
        const aiPenalty = room.ai.successfulEvaluations > 0 && (room.ai.bestScore ?? 0) < 30;
        if (drawer && !aiPenalty) drawer.score += 5;
      }
      this.io?.to(room.roomCode).emit("chat:message", {
        type: "system",
        nickname: player.nickname,
        text: `${player.nickname} 정답!`,
      });
      this.finishRound(room.roomCode, "correct", player.id);
      return { correct: true };
    }

    const message = { type: "user", nickname: player.nickname, text: clean };
    this.io?.to(room.roomCode).emit("chat:message", message);
    return { correct: false, message };
  }

  async evaluate(socketId, imageDataUrl, { final = false } = {}) {
    const pair = this.findBySocket(socketId);
    if (!pair || !this.#canDraw(pair.room, pair.player)) return null;
    const { room } = pair;
    const current = now();
    if (!final && current - room.ai.lastEvaluatedAt < AI_INTERVAL_MS) return null;
    const requestId = makeId("ai");
    const roundId = room.roundId;
    room.ai.status = AI_STATUSES.EVALUATING;
    room.ai.lastEvaluatedAt = current;
    room.ai.requestId = requestId;
    this.broadcast(room);

    const result = await this.aiJudge?.({
      prompt: room.prompt,
      imageDataUrl,
      roundId,
    });
    const liveRoom = this.rooms.get(room.roomCode);
    if (!liveRoom || liveRoom.roundId !== roundId || liveRoom.ai.requestId !== requestId) return null;

    if (result?.status === AI_STATUSES.SCORED) {
      liveRoom.ai.status = AI_STATUSES.SCORED;
      liveRoom.ai.score = result.score;
      liveRoom.ai.reason = result.reason;
      liveRoom.ai.bestScore = Math.max(liveRoom.ai.bestScore ?? 0, result.score);
      liveRoom.ai.successfulEvaluations += 1;
    } else {
      liveRoom.ai.status = result?.status ?? AI_STATUSES.FAILED;
      liveRoom.ai.reason = result?.reason ?? "AI 평가에 실패했습니다.";
    }
    this.broadcast(liveRoom);
    return liveRoom.ai;
  }

  finishRound(roomCode, reason = "timeout", winnerId = null) {
    const room = this.rooms.get(roomCode);
    if (!room || room.gameStatus !== "playing") return null;
    this.#clearRoomTimers(room);
    room.gameStatus = "round_result";
    const result = {
      reason,
      prompt: room.prompt,
      winnerId,
      winnerName: winnerId ? room.players.get(winnerId)?.nickname : null,
      ai: room.ai,
      players: this.#publicPlayers(room),
      roundIndex: room.roundIndex,
      totalRounds: room.totalRounds,
    };
    this.io?.to(room.roomCode).emit("round:result", result);
    this.broadcast(room);
    room.resultTimer = setTimeout(() => {
      if (room.roundIndex + 1 >= room.totalRounds) {
        room.gameStatus = "finished";
        this.io?.to(room.roomCode).emit("game:finished", { players: this.#publicPlayers(room) });
        this.broadcast(room);
      } else {
        room.roundIndex += 1;
        this.startRound(room);
      }
    }, RESULT_DELAY_MS);
    return result;
  }

  broadcast(room) {
    if (!this.io) return;
    for (const player of room.players.values()) {
      if (player.connected && player.socketId) {
        this.io.to(player.socketId).emit("round:state", this.publicState(room, player.id));
      }
    }
  }

  publicState(room, viewerId = null) {
    const drawer = room.players.get(room.drawerId);
    const prompt = viewerId && viewerId === room.drawerId ? room.prompt : this.#maskPrompt(room.prompt);
    return {
      roomCode: room.roomCode,
      hostId: room.hostId,
      gameStatus: room.gameStatus,
      roundIndex: room.roundIndex,
      totalRounds: room.totalRounds,
      remainingSeconds: room.roundEndsAt ? Math.max(0, Math.ceil((room.roundEndsAt - now()) / 1000)) : 0,
      drawerId: room.drawerId,
      drawerName: drawer?.nickname ?? "",
      prompt,
      players: this.#publicPlayers(room),
      ai: room.ai,
      latestSnapshot: room.latestSnapshot,
    };
  }

  publicStateForSocket(socketId) {
    const pair = this.findBySocket(socketId);
    if (!pair) return null;
    return this.publicState(pair.room, pair.player.id);
  }

  #newRoom(roomCode) {
    return {
      roomCode,
      hostId: null,
      players: new Map(),
      gameStatus: "lobby",
      roundIndex: 0,
      totalRounds: TOTAL_ROUNDS,
      roundEndsAt: null,
      drawerId: null,
      drawerCursor: -1,
      prompt: "",
      correctGuessers: [],
      latestSnapshot: null,
      ai: defaultAiState(),
      roundId: null,
      tickTimer: null,
      roundTimer: null,
      resultTimer: null,
    };
  }

  #getRoom(roomCode) {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) throw new Error("방을 찾을 수 없습니다.");
    return room;
  }

  #playerBySocket(room, socketId) {
    return [...room.players.values()].find((player) => player.socketId === socketId);
  }

  #connectedPlayers(room) {
    return [...room.players.values()].filter((player) => player.connected);
  }

  #publicPlayers(room) {
    return [...room.players.values()].map((player) => ({
      id: player.id,
      nickname: player.nickname,
      score: player.score,
      connected: player.connected,
      isHost: room.hostId === player.id,
      isDrawer: room.drawerId === player.id,
    }));
  }

  #assignHost(room) {
    if (room.hostId && room.players.get(room.hostId)?.connected) {
      for (const player of room.players.values()) player.isHost = player.id === room.hostId;
      return;
    }
    const nextHost = this.#connectedPlayers(room).sort((a, b) => a.joinedAt - b.joinedAt)[0];
    room.hostId = nextHost?.id ?? null;
    for (const player of room.players.values()) player.isHost = player.id === room.hostId;
  }

  #canDraw(room, player) {
    return room.gameStatus === "playing" && player.connected && room.drawerId === player.id;
  }

  #maskPrompt(prompt) {
    if (!prompt) return "";
    return [...prompt].map(() => "＿").join(" ");
  }

  #clearRoomTimers(room) {
    if (room.tickTimer) clearInterval(room.tickTimer);
    if (room.roundTimer) clearTimeout(room.roundTimer);
    if (room.resultTimer) clearTimeout(room.resultTimer);
    room.tickTimer = null;
    room.roundTimer = null;
    room.resultTimer = null;
  }

  #deleteIfEmpty(room) {
    const hasLiveOrGrace = [...room.players.values()].some((player) => player.connected || player.cleanupTimer);
    if (!hasLiveOrGrace) {
      this.#clearRoomTimers(room);
      this.rooms.delete(room.roomCode);
    }
  }
}
