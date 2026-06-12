export default function PlayerList({ players }) {
  return (
    <section className="mini-panel">
      <h2>플레이어</h2>
      <ul className="player-list">
        {players.map((player) => (
          <li key={player.id}>
            <span className={player.connected ? "dot on" : "dot"} />
            <span>{player.nickname}</span>
            {player.isHost ? <em>방장</em> : null}
            {player.isDrawer ? <em>출제</em> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
