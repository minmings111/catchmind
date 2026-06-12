const STATUS_TEXT = {
  idle: "평가 전",
  drawing_too_empty: "그림 부족",
  evaluating: "평가 중",
  scored: "평가 완료",
  failed: "평가 실패",
  not_configured: "AI 미설정",
};

export default function AiGauge({ ai }) {
  const score = ai?.score ?? 0;
  return (
    <section className="ai-panel">
      <div className="ai-head">
        <span>AI 일치율</span>
        <strong>{ai?.score == null ? "--" : `${score}%`}</strong>
      </div>
      <div className="meter">
        <span style={{ width: `${score}%` }} />
      </div>
      <p>
        {STATUS_TEXT[ai?.status] || "대기"} · {ai?.reason || "평가 전"}
      </p>
    </section>
  );
}
