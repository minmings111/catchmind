import DrawingCanvas from "./DrawingCanvas.jsx";
import ChatPanel from "./ChatPanel.jsx";
import PlayerList from "./PlayerList.jsx";
import ScoreBoard from "./ScoreBoard.jsx";
import AiGauge from "./AiGauge.jsx";
import RoundResult from "./RoundResult.jsx";
import FinalResult from "./FinalResult.jsx";

export default function GameRoom({ socket, connected, state, playerId, messages, roundResult, error }) {
  const me = state.players.find((player) => player.id === playerId);
  const isHost = me?.isHost;
  const isDrawer = state.drawerId === playerId && state.gameStatus === "playing";
  const canStart = isHost && state.players.filter((player) => player.connected).length >= 2;
  const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`;
  const progress =
    state.gameStatus === "playing" ? Math.max(0, Math.min(100, (state.remainingSeconds / 45) * 100)) : 0;

  return (
    <main className="game-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">방 코드</p>
          <h1>{state.roomCode}</h1>
          <p className="share-line">초대 링크: {inviteUrl}</p>
        </div>
        <div className="round-meta">
          <span>{connected ? "연결됨" : "재연결 중"}</span>
          <strong>
            {state.gameStatus === "lobby"
              ? "로비"
              : state.gameStatus === "finished"
                ? "종료"
                : `${state.roundIndex + 1}/${state.totalRounds} 라운드`}
          </strong>
          <span className={state.remainingSeconds <= 10 && state.gameStatus === "playing" ? "timer danger" : "timer"}>
            {state.gameStatus === "playing" ? `${state.remainingSeconds}초` : "--"}
          </span>
        </div>
      </header>

      {error ? <div className="error banner">{error}</div> : null}

      <section className="game-grid">
        <div className="play-area">
          <div className="prompt-strip">
            <div>
              <span>{isDrawer ? "제시어" : "힌트"}</span>
              <strong>{state.prompt || "대기 중"}</strong>
            </div>
            <div>
              <span>출제자</span>
              <strong>{state.drawerName || "-"}</strong>
            </div>
          </div>
          <div className="timebar" aria-label="남은 시간">
            <span style={{ width: `${progress}%` }} />
          </div>
          <DrawingCanvas socket={socket} isDrawer={isDrawer} state={state} />
        </div>

        <aside className="side-panel">
          <AiGauge ai={state.ai} />
          <ChatPanel socket={socket} messages={messages} disabled={isDrawer || state.gameStatus !== "playing"} />
          <PlayerList players={state.players} />
          <ScoreBoard players={state.players} />
          {state.gameStatus === "lobby" ? (
            <button className="primary full" disabled={!canStart} onClick={() => socket.emit("game:start")}>
              게임 시작
            </button>
          ) : null}
        </aside>
      </section>

      {roundResult ? <RoundResult result={roundResult} /> : null}
      {state.gameStatus === "finished" ? (
        <FinalResult players={state.players} isHost={isHost} onRestart={() => socket.emit("game:start")} />
      ) : null}
    </main>
  );
}
