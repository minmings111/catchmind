const PALETTE = [
  "#111827",
  "#ffffff",
  "#ef4444",
  "#f97316",
  "#facc15",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
];

export default function ToolBar({ tool, setTool, color, setColor, size, setSize, onClear, disabled }) {
  return (
    <div className="toolbar" aria-label="그림 도구">
      <div className="tool-row">
        <button className={tool === "draw" ? "active" : ""} disabled={disabled} onClick={() => setTool("draw")}>
          펜
        </button>
        <button className={tool === "paint" ? "active" : ""} disabled={disabled} onClick={() => setTool("paint")}>
          색칠
        </button>
        <button className={tool === "erase" ? "active" : ""} disabled={disabled} onClick={() => setTool("erase")}>
          지우개
        </button>
        <button disabled={disabled} onClick={onClear}>
          전체 지우기
        </button>
      </div>
      <div className="palette-row" aria-label="색상 팔레트">
        {PALETTE.map((swatch) => (
          <button
            key={swatch}
            className={swatch.toLowerCase() === color.toLowerCase() ? "swatch selected" : "swatch"}
            disabled={disabled}
            style={{ backgroundColor: swatch }}
            title={swatch}
            onClick={() => setColor(swatch)}
          />
        ))}
        <input disabled={disabled} type="color" value={color} onChange={(event) => setColor(event.target.value)} />
      </div>
      <label className="size-control">
        굵기
        <input
          disabled={disabled}
          type="range"
          min="2"
          max="28"
          value={size}
          onChange={(event) => setSize(Number(event.target.value))}
        />
      </label>
    </div>
  );
}
