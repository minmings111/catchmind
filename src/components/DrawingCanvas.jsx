import { useEffect, useRef, useState } from "react";
import ToolBar from "./ToolBar.jsx";

function drawSegment(ctx, stroke) {
  const [from, to] = stroke.points || [];
  if (!from || !to) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = stroke.mode === "paint" ? (stroke.size || 4) * 2.4 : stroke.size || 4;
  ctx.globalCompositeOperation = stroke.mode === "erase" ? "destination-out" : "source-over";
  ctx.globalAlpha = stroke.mode === "paint" ? 0.72 : 1;
  ctx.strokeStyle = stroke.color || "#111";
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

function isMostlyEmpty(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const width = canvas.width;
  const height = canvas.height;
  const data = ctx.getImageData(0, 0, width, height).data;
  let sampled = 0;
  let ink = 0;
  for (let i = 0; i < data.length; i += 4 * 40) {
    sampled += 1;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a > 20 && (r < 245 || g < 245 || b < 245)) ink += 1;
  }
  return sampled === 0 || ink / sampled < 0.01;
}

export default function DrawingCanvas({ socket, isDrawer, state }) {
  const canvasRef = useRef(null);
  const lastPoint = useRef(null);
  const drawing = useRef(false);
  const lastAppliedSnapshot = useRef(null);
  const [tool, setTool] = useState("draw");
  const [color, setColor] = useState("#111827");
  const [size, setSize] = useState(5);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  function clearCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    lastAppliedSnapshot.current = null;
  }

  function applySnapshot(imageDataUrl) {
    if (!imageDataUrl || isDrawer || drawing.current || imageDataUrl === lastAppliedSnapshot.current) return;
    const image = new Image();
    image.onload = () => {
      if (isDrawer || drawing.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      lastAppliedSnapshot.current = imageDataUrl;
    };
    image.src = imageDataUrl;
  }

  function canvasToPngDataUrl(canvas) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        if (!blob) {
          resolve(canvas.toDataURL("image/png"));
          return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      }, "image/png");
    });
  }

  useEffect(() => {
    function handleStroke(stroke) {
      if (isDrawer) return;
      drawSegment(canvasRef.current.getContext("2d"), stroke);
    }
    function handleClear() {
      clearCanvas();
    }
    function handleSnapshot({ imageDataUrl }) {
      applySnapshot(imageDataUrl);
    }
    socket.on("draw:stroke", handleStroke);
    socket.on("draw:clear", handleClear);
    socket.on("draw:snapshot", handleSnapshot);
    return () => {
      socket.off("draw:stroke", handleStroke);
      socket.off("draw:clear", handleClear);
      socket.off("draw:snapshot", handleSnapshot);
    };
  }, [socket, isDrawer]);

  useEffect(() => {
    applySnapshot(state.latestSnapshot);
  }, [state.latestSnapshot, isDrawer]);

  useEffect(() => {
    if (!isDrawer || state.gameStatus !== "playing") return undefined;
    const snapshotTimer = setInterval(async () => {
      if (drawing.current) return;
      socket.emit("draw:snapshot", { imageDataUrl: await canvasToPngDataUrl(canvasRef.current) });
    }, 2500);
    const aiTimer = setInterval(async () => {
      if (drawing.current) return;
      const canvas = canvasRef.current;
      const tooEmpty = isMostlyEmpty(canvas);
      socket.emit("ai:evaluate", {
        tooEmpty,
        imageDataUrl: tooEmpty ? null : await canvasToPngDataUrl(canvas),
      });
    }, 10000);
    return () => {
      clearInterval(snapshotTimer);
      clearInterval(aiTimer);
    };
  }, [isDrawer, socket, state.gameStatus, state.roundIndex]);

  function pointFromEvent(event) {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvasRef.current.width,
      y: ((event.clientY - rect.top) / rect.height) * canvasRef.current.height,
    };
  }

  function start(event) {
    if (!isDrawer) return;
    drawing.current = true;
    lastPoint.current = pointFromEvent(event);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    if (!isDrawer || !drawing.current) return;
    const next = pointFromEvent(event);
    const stroke = { points: [lastPoint.current, next], color, size, mode: tool };
    drawSegment(canvasRef.current.getContext("2d"), stroke);
    socket.emit("draw:stroke", stroke);
    lastPoint.current = next;
  }

  function stop() {
    drawing.current = false;
    lastPoint.current = null;
  }

  function clear() {
    socket.emit("draw:clear");
  }

  return (
    <div className="canvas-wrap">
      <canvas
        ref={canvasRef}
        width="960"
        height="600"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
      />
      <ToolBar
        disabled={!isDrawer}
        tool={tool}
        setTool={setTool}
        color={color}
        setColor={setColor}
        size={size}
        setSize={setSize}
        onClear={clear}
      />
    </div>
  );
}
