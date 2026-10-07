"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, GripVertical, PenLine, RotateCcw, Trash2, X } from "lucide-react";

type Point = { x: number; y: number };
type Stroke = { points: Point[]; color: string; width: number; eraser?: boolean };
type Tool = "none" | "pen" | "eraser";

type Props = {
  storageKey: string;
  onClose?: () => void;
};

const COLORS = ["#172033", "#1657C8", "#0F8F91", "#D97706"];

function drawStroke(context: CanvasRenderingContext2D, stroke: Stroke, width: number, height: number) {
  if (stroke.points.length === 0) return;

  context.save();
  context.globalCompositeOperation = stroke.eraser ? "destination-out" : "source-over";
  context.strokeStyle = stroke.color;
  context.lineWidth = stroke.width;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();

  const first = stroke.points[0];
  context.moveTo(first.x * width, first.y * height);
  for (const point of stroke.points.slice(1)) context.lineTo(point.x * width, point.y * height);
  if (stroke.points.length === 1) context.arc(first.x * width, first.y * height, stroke.width / 2, 0, Math.PI * 2);

  context.stroke();
  context.restore();
}

export default function QuestionAnnotationPad({ storageKey, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const drawingPointerRef = useRef<number | null>(null);
  const draggingRef = useRef<{ pointerId: number; offsetX: number; offsetY: number } | null>(null);

  const [strokes, setStrokes] = useState<Stroke[]>(() => {
    if (typeof window === "undefined") return [];

    try {
      const saved = window.localStorage.getItem(storageKey);
      if (!saved) return [];

      const parsed = JSON.parse(saved) as Stroke[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [color, setColor] = useState(COLORS[0]);
  const [tool, setTool] = useState<Tool>("none");
  const [closed, setClosed] = useState(false);
  const [toolbarPosition, setToolbarPosition] = useState<Point | null>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    for (const stroke of strokes) drawStroke(context, stroke, rect.width, rect.height);
  }, [strokes]);

  useEffect(() => {
    try {
      if (strokes.length === 0) window.localStorage.removeItem(storageKey);
      else window.localStorage.setItem(storageKey, JSON.stringify(strokes));
    } catch {
      // Çizim cihazda tutulamazsa soru çözümü kesilmez.
    }
  }, [strokes, storageKey]);

  useEffect(() => {
    redraw();
    const observer = new ResizeObserver(redraw);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [redraw]);

  const clampToolbarPosition = useCallback((x: number, y: number): Point => {
    const width = toolbarRef.current?.offsetWidth ?? 0;
    const height = toolbarRef.current?.offsetHeight ?? 0;
    return {
      x: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    };
  }, []);

  useEffect(() => {
    const keepToolbarInView = () => {
      setToolbarPosition((current) => {
        if (!current) return null;
        const next = clampToolbarPosition(current.x, current.y);
        return next.x === current.x && next.y === current.y ? current : next;
      });
    };
    window.addEventListener("resize", keepToolbarInView);
    return () => window.removeEventListener("resize", keepToolbarInView);
  }, [clampToolbarPosition]);

  const stopActiveDrawing = () => {
    const pointerId = drawingPointerRef.current;
    const canvas = canvasRef.current;
    if (pointerId !== null && canvas?.hasPointerCapture(pointerId)) {
      canvas.releasePointerCapture(pointerId);
    }
    drawingPointerRef.current = null;
  };

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  };

  const startDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === "none" || closed || drawingPointerRef.current !== null) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingPointerRef.current = event.pointerId;
    const point = getPoint(event);
    setStrokes((current) => [...current, { points: [point], color, width: tool === "eraser" ? 22 : 3, eraser: tool === "eraser" }]);
  };

  const draw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerRef.current !== event.pointerId) return;
    const point = getPoint(event);
    setStrokes((current) => {
      if (current.length === 0) return current;
      const next = current.slice();
      const last = next[next.length - 1];
      next[next.length - 1] = { ...last, points: [...last.points, point] };
      return next;
    });
  };

  const stopDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerRef.current !== event.pointerId) return;
    stopActiveDrawing();
  };

  const toggleTool = (selected: Exclude<Tool, "none">) => {
    stopActiveDrawing();
    setTool((current) => current === selected ? "none" : selected);
  };

  const startDragging = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const rect = toolbarRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
    };
    setToolbarPosition({ x: rect.left, y: rect.top });
  };

  const dragToolbar = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setToolbarPosition(clampToolbarPosition(event.clientX - drag.offsetX, event.clientY - drag.offsetY));
  };

  const stopDragging = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (draggingRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    draggingRef.current = null;
  };

  const finish = () => {
    stopActiveDrawing();
    setClosed(true);
    onClose?.();
  };

  if (closed) return null;

  const paletteAbove = toolbarPosition !== null &&
    typeof window !== "undefined" &&
    toolbarPosition.y + (toolbarRef.current?.offsetHeight ?? 40) + 64 > window.innerHeight - 8;

  return (
    <div className="pointer-events-none fixed inset-0 z-[90]" role="region" aria-label="Soru üzerine çizim">
      <div ref={containerRef} className={`absolute inset-0 ${tool === "none" ? "invisible pointer-events-none" : "pointer-events-auto"}`}>
        <canvas
          ref={canvasRef}
          onPointerDown={startDrawing}
          onPointerMove={draw}
          onPointerUp={stopDrawing}
          onPointerCancel={stopDrawing}
          className="block h-full w-full cursor-crosshair touch-none"
          aria-label="Soru üzerine çizim alanı"
        />
      </div>

      <div
        ref={toolbarRef}
        className="pointer-events-auto absolute flex w-max max-w-[calc(100vw-1rem)] items-center gap-1 overflow-visible rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)]/95 p-1 shadow-lg backdrop-blur"
        style={toolbarPosition
          ? { left: toolbarPosition.x, top: toolbarPosition.y }
          : { left: "50%", top: "calc(0.75rem + env(safe-area-inset-top))", transform: "translateX(-50%)" }}
        role="toolbar"
        aria-label="Çizim araçları"
      >
        <button
          type="button"
          onPointerDown={startDragging}
          onPointerMove={dragToolbar}
          onPointerUp={stopDragging}
          onPointerCancel={stopDragging}
          aria-label="Araç çubuğunu taşı"
          title="Araç çubuğunu taşı"
          className="inline-flex h-10 w-9 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] active:cursor-grabbing"
        >
          <GripVertical size={17} />
        </button>
        <button
          type="button"
          onClick={finish}
          aria-label="Çizim araçlarını kapat"
          title="Bitti"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
        >
          <X size={17} />
        </button>
        <span className="h-6 w-px shrink-0 bg-[var(--ts-border)]" aria-hidden="true" />
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => toggleTool("pen")}
            aria-label="Kalem"
            aria-pressed={tool === "pen"}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${tool === "pen" ? "bg-[var(--ts-brand)] text-white" : "text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)]"}`}
          >
            <PenLine size={17} />
          </button>
          {tool === "pen" && (
            <div
              role="group"
              aria-label="Kalem renkleri"
              className={`pointer-events-auto absolute left-1/2 z-[91] flex -translate-x-1/2 gap-1 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] p-2 shadow-lg ${paletteAbove ? "bottom-full mb-2" : "top-full mt-2"}`}
            >
              {COLORS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setColor(item)}
                  aria-label={`${item} renk`}
                  aria-pressed={color === item}
                  className={`h-7 w-7 shrink-0 rounded-full border-2 ${color === item ? "border-white ring-2 ring-[var(--ts-brand)]" : "border-white/80 ring-1 ring-slate-200 dark:ring-slate-700"}`}
                  style={{ backgroundColor: item }}
                />
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => toggleTool("eraser")}
          aria-label="Silgi"
          aria-pressed={tool === "eraser"}
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tool === "eraser" ? "bg-[var(--ts-brand)] text-white" : "text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)]"}`}
        >
          <Eraser size={17} />
        </button>
        <button
          type="button"
          onClick={() => setStrokes((current) => current.slice(0, -1))}
          disabled={strokes.length === 0}
          aria-label="Geri al"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] disabled:opacity-35"
        >
          <RotateCcw size={17} />
        </button>
        <button
          type="button"
          onClick={() => setStrokes([])}
          disabled={strokes.length === 0}
          aria-label="Temizle"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-35 dark:hover:bg-rose-500/10"
        >
          <Trash2 size={17} />
        </button>
      </div>
    </div>
  );
}
