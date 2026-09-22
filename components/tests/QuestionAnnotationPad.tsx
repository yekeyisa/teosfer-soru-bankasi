"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, PenLine, RotateCcw, Trash2, X } from "lucide-react";

type Point = { x: number; y: number };
type Stroke = { points: Point[]; color: string; width: number; eraser?: boolean };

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
  const [eraser, setEraser] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);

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

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  };

  const startDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = getPoint(event);
    setIsDrawing(true);
    setStrokes((current) => [...current, { points: [point], color, width: eraser ? 22 : 3, eraser }]);
  };

  const draw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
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
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setIsDrawing(false);
  };

  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Soru üzerine çizim">
      <div ref={containerRef} className="absolute inset-0 bg-white/10 backdrop-blur-[0.2px] dark:bg-slate-950/5">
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

      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center px-3 pt-[calc(.75rem+env(safe-area-inset-top))]">
        <div className="pointer-events-auto flex max-w-full items-center gap-1.5 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]/95 p-2 shadow-lg backdrop-blur">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-[var(--ts-text)] hover:bg-[var(--ts-surface-soft)]"
          >
            <X size={18} /> Bitti
          </button>
          <span className="mx-0.5 h-7 w-px bg-[var(--ts-border)]" />
          <button type="button" onClick={() => setEraser(false)} aria-label="Kalem" className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${!eraser ? "bg-[var(--ts-brand)] text-white" : "text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)]"}`}><PenLine size={18} /></button>
          <button type="button" onClick={() => setEraser(true)} aria-label="Silgi" className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${eraser ? "bg-[var(--ts-brand)] text-white" : "text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)]"}`}><Eraser size={18} /></button>
          <button type="button" onClick={() => setStrokes((current) => current.slice(0, -1))} disabled={strokes.length === 0} aria-label="Geri al" className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--ts-text-secondary)] hover:bg-[var(--ts-surface-soft)] disabled:opacity-35"><RotateCcw size={18} /></button>
          <button type="button" onClick={() => setStrokes([])} disabled={strokes.length === 0} aria-label="Temizle" className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 disabled:opacity-35 dark:hover:bg-rose-500/10"><Trash2 size={18} /></button>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-[var(--ts-border)] bg-[var(--ts-surface)]/95 px-4 py-3 shadow-lg backdrop-blur">
          <span className="text-xs font-bold text-[var(--ts-text-secondary)]">Renk</span>
          {COLORS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => { setColor(item); setEraser(false); }}
              aria-label={`${item} renk`}
              className={`h-8 w-8 rounded-full border-2 ${color === item && !eraser ? "border-white ring-2 ring-[var(--ts-brand)]" : "border-white/80 ring-1 ring-slate-200 dark:ring-slate-700"}`}
              style={{ backgroundColor: item }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
