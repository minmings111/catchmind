import { describe, expect, it, vi } from "vitest";
import { RoomManager, normalizeAnswer } from "../server/rooms.js";

function makeManager() {
  return new RoomManager({ randomWord: () => "사과" });
}

describe("room logic", () => {
  it("normalizes Korean answers by removing spaces", () => {
    expect(normalizeAnswer(" 사 과 ")).toBe("사과");
  });

  it("creates a room and assigns the first player as host", () => {
    const manager = makeManager();
    const { room, player } = manager.createRoom({
      nickname: "민",
      sessionId: "s1",
      socketId: "sock1",
    });
    expect(room.roomCode).toHaveLength(5);
    expect(room.hostId).toBe(player.id);
    expect(player.isHost).toBe(true);
  });

  it("rejects starting with one connected player", () => {
    const manager = makeManager();
    const { room } = manager.createRoom({ nickname: "민", sessionId: "s1", socketId: "sock1" });
    expect(() => manager.startGame(room.roomCode, "sock1")).toThrow("2명 이상");
  });

  it("replaces duplicate session with the newest socket", () => {
    const manager = makeManager();
    const { room, player } = manager.createRoom({ nickname: "민", sessionId: "s1", socketId: "old" });
    manager.joinRoom({ roomCode: room.roomCode, nickname: "민", sessionId: "s1", socketId: "new" });
    expect(room.players.get(player.id).socketId).toBe("new");
    expect(manager.findBySocket("old")).toBeNull();
  });

  it("starts a game and exposes the full prompt only to the drawer", () => {
    const manager = makeManager();
    const { room, player: first } = manager.createRoom({ nickname: "민", sessionId: "s1", socketId: "sock1" });
    const { player: second } = manager.joinRoom({
      roomCode: room.roomCode,
      nickname: "준",
      sessionId: "s2",
      socketId: "sock2",
    });
    manager.startGame(room.roomCode, "sock1");
    const drawerState = manager.publicState(room, room.drawerId);
    const guesserId = room.drawerId === first.id ? second.id : first.id;
    const guesserState = manager.publicState(room, guesserId);
    expect(drawerState.prompt).toBe("사과");
    expect(guesserState.prompt).toBe("＿ ＿");
  });

  it("scores correct guesses and withholds drawer bonus when AI score is too low", () => {
    vi.useFakeTimers();
    const manager = makeManager();
    const { room, player: first } = manager.createRoom({ nickname: "민", sessionId: "s1", socketId: "sock1" });
    const { player: second } = manager.joinRoom({
      roomCode: room.roomCode,
      nickname: "준",
      sessionId: "s2",
      socketId: "sock2",
    });
    manager.startGame(room.roomCode, "sock1");
    room.ai.successfulEvaluations = 1;
    room.ai.bestScore = 20;
    const drawer = room.players.get(room.drawerId);
    const guesser = room.drawerId === first.id ? second : first;
    manager.handleChat(guesser.socketId, "사과");
    expect(guesser.score).toBe(10);
    expect(drawer.score).toBe(0);
    vi.useRealTimers();
  });
});
