export default function ScoreBoard({ players }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return (
    <section className="mini-panel">
      <h2>점수</h2>
      <ol className="score-list">
        {sorted.map((player) => (
          <li key={player.id}>
            <span>{player.nickname}</span>
            <strong>{player.score}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}
