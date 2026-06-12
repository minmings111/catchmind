export default function RoundResult({ result }) {
  return (
    <div className="modal-backdrop">
      <section className="result-modal">
        <p className="eyebrow">라운드 결과</p>
        <h2>{result.prompt}</h2>
        <p>{result.winnerName ? `${result.winnerName} 정답!` : "정답자가 없습니다."}</p>
        <p>최고 AI 일치율: {result.ai?.bestScore == null ? "--" : `${result.ai.bestScore}%`}</p>
      </section>
    </div>
  );
}
