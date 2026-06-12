import { useEffect, useMemo, useState } from "react";
import { createSocket } from "./socket.js";
import EntryScreen from "./components/EntryScreen.jsx";
import GameRoom from "./components/GameRoom.jsx";

function getSessionId() {
  const existing = localStorage.getItem("catchmind.sessionId");
  if (existing) return existing;
  const next = `s_${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
  localStorage.setItem("catchmind.sessionId", next);
  return next;
}

function getInitialRoomCode() {
  const params = new URLSearchParams(window.location.search);
  return params.get("room") || localStorage.getItem("catchmind.roomCode") || "";
}

export default function App() {
  const socket = useMemo(() => createSocket(), []);
  const [connected, setConnected] = useState(false);
  const [sessionId] = useState(getSessionId);
  const [nickname, setNickname] = useState(localStorage.getItem("catchmind.nickname") || "");
  const [roomCode, setRoomCode] = useState(getInitialRoomCode);
  const [playerId, setPlayerId] = useState(null);
  const [state, setState] = useState(null);
  const [messages, setMessages] = useState([]);
  const [roundResult, setRoundResult] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    socket.connect();
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("room:joined", ({ roomCode: joinedCode, playerId: joinedPlayerId }) => {
      setRoomCode(joinedCode);
      setPlayerId(joinedPlayerId);
      localStorage.setItem("catchmind.roomCode", joinedCode);
      const url = new URL(window.location.href);
      url.searchParams.set("room", joinedCode);
      window.history.replaceState(null, "", url);
      setError("");
    });
    socket.on("round:state", (nextState) => {
      setState(nextState);
      if (nextState.gameStatus === "playing") setRoundResult(null);
    });
    socket.on("chat:message", (message) => {
      setMessages((current) => [...current.slice(-80), { ...message, id: crypto.randomUUID?.() ?? Date.now() }]);
    });
    socket.on("round:result", (result) => setRoundResult(result));
    socket.on("game:finished", () => setRoundResult(null));
    socket.on("room:error", ({ message }) => setError(message));
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [socket]);

  function rememberName(name) {
    setNickname(name);
    localStorage.setItem("catchmind.nickname", name);
  }

  function createRoom(name) {
    rememberName(name);
    socket.emit("room:create", { nickname: name, sessionId });
  }

  function joinRoom(name, code) {
    rememberName(name);
    localStorage.setItem("catchmind.roomCode", code);
    socket.emit("room:join", { nickname: name, roomCode: code, sessionId });
  }

  if (!state) {
    return (
      <EntryScreen
        connected={connected}
        defaultNickname={nickname}
        defaultRoomCode={roomCode}
        hasInviteRoom={new URLSearchParams(window.location.search).has("room")}
        error={error}
        onCreate={createRoom}
        onJoin={joinRoom}
      />
    );
  }

  return (
    <GameRoom
      socket={socket}
      connected={connected}
      state={state}
      playerId={playerId}
      messages={messages}
      roundResult={roundResult}
      error={error}
    />
  );
}
