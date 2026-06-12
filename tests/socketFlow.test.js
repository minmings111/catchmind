import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { io as Client } from "socket.io-client";
import { createApp } from "../server/index.js";

function waitFor(socket, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), 1500);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function waitForMatching(socket, event, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for matching ${event}`));
    }, 1500);
    const handler = (payload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

describe("socket flow", () => {
  let server;
  let io;
  let port;
  let url;
  let clients;

  beforeEach(async () => {
    const app = createApp({
      aiJudge: async () => ({ status: "scored", score: 75, reason: "테스트 평가" }),
      randomWord: () => "사과",
    });
    server = app.server;
    io = app.io;
    clients = [];
    await new Promise((resolve) => server.listen(0, resolve));
    port = server.address().port;
    url = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const client of clients) client.disconnect();
    await new Promise((resolve) => io.close(resolve));
    await new Promise((resolve) => server.close(resolve));
  });

  function connectClient() {
    const client = Client(url, { forceNew: true });
    clients.push(client);
    return client;
  }

  it("creates, joins, starts, and handles a correct answer", async () => {
    const host = connectClient();
    const guest = connectClient();
    await Promise.all([waitFor(host, "connect"), waitFor(guest, "connect")]);

    host.emit("room:create", { nickname: "민", sessionId: "s1" });
    const created = await waitFor(host, "room:joined");
    expect(created.roomCode).toHaveLength(5);

    guest.emit("room:join", { roomCode: created.roomCode, nickname: "준", sessionId: "s2" });
    await waitFor(guest, "room:joined");

    const hostPlaying = waitForMatching(host, "round:state", (state) => state.gameStatus === "playing");
    const guestPlaying = waitForMatching(guest, "round:state", (state) => state.gameStatus === "playing");
    host.emit("game:start");
    const [hostState, guestState] = await Promise.all([hostPlaying, guestPlaying]);
    expect(hostState.gameStatus).toBe("playing");
    expect(guestState.gameStatus).toBe("playing");
    expect(guestState.players.find((player) => player.id === created.playerId)?.isHost).toBe(true);
    expect(guestState.players.find((player) => player.nickname === "준")?.isHost).toBe(false);

    const drawerIsHost = hostState.drawerId === created.playerId;
    const guesser = drawerIsHost ? guest : host;
    const resultEvent = waitFor(guesser, "round:result");
    guesser.emit("chat:message", { text: "사과" });
    const result = await resultEvent;
    expect(result.prompt).toBe("사과");
    expect(result.winnerName).toBeTruthy();
  });

  it("keeps the newest socket for duplicate sessions", async () => {
    const first = connectClient();
    const second = connectClient();
    await Promise.all([waitFor(first, "connect"), waitFor(second, "connect")]);

    first.emit("room:create", { nickname: "민", sessionId: "same" });
    const created = await waitFor(first, "room:joined");
    second.emit("room:join", { roomCode: created.roomCode, nickname: "민", sessionId: "same" });
    const joined = await waitFor(second, "room:joined");
    expect(joined.playerId).toBe(created.playerId);
  });
});
