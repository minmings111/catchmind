import { useState } from "react";

export default function EntryScreen({
  connected,
  defaultNickname,
  defaultRoomCode,
  hasInviteRoom,
  error,
  onCreate,
  onJoin,
}) {
  const [nickname, setNickname] = useState(defaultNickname);
  const [roomCode, setRoomCode] = useState(defaultRoomCode);
  const canSubmit = connected && nickname.trim().length > 0;

  return (
    <main className="entry-shell">
      <section className="entry-panel">
        <div>
          <p className="eyebrow">AI Catchmind</p>
          <h1>그림으로 말하고 AI가 눈치챕니다</h1>
        </div>
        <label>
          닉네임
          <input
            value={nickname}
            maxLength={16}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="닉네임"
          />
        </label>
        {hasInviteRoom && roomCode ? (
          <p className="invite-note">초대받은 방 코드가 입력되어 있습니다. 닉네임을 넣고 참가를 누르세요.</p>
        ) : null}
        <div className="join-row">
          <label>
            방 코드
            <input
              value={roomCode}
              maxLength={8}
              onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
              placeholder="ABCDE"
            />
          </label>
          <button className="primary" disabled={!canSubmit || !roomCode.trim()} onClick={() => onJoin(nickname, roomCode)}>
            참가
          </button>
        </div>
        <button className="secondary" disabled={!canSubmit} onClick={() => onCreate(nickname)}>
          새 방 만들기
        </button>
        <p className={connected ? "status ok" : "status"}>{connected ? "서버 연결됨" : "서버 연결 중..."}</p>
        {error ? <p className="error">{error}</p> : null}
      </section>
    </main>
  );
}
