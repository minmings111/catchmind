export default function FinalResult({ players, isHost, onRestart }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return (
    <div className="modal-backdrop">
      <section className="result-modal">
        <p className="eyebrow">최종 결과</p>
        <h2>{sorted[0]?.nickname ?? "승자 없음"}</h2>
        <ol className="score-list final">
          {sorted.map((player) => (
            <li key={player.id}>
              <span>{player.nickname}</span>
              <strong>{player.score}</strong>
            </li>
          ))}
        </ol>
        {isHost ? (
          <button className="primary full" onClick={onRestart}>
            새 게임 시작
          </button>
        ) : null}
      </section>
    </div>
  );
}
