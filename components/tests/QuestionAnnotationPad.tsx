"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Eraser, GripVertical, PenLine, RotateCcw, Trash2, X } from "lucide-react";

type Point = { x: number; y: number };
type Stroke = { points: Point[]; color: string; width: number; eraser?: boolean };
type Tool = "none" | "pen" | "eraser";

type Props = {
  storageKey: string;
  onClose?: () => void;
};

/**
 * Aktif temaya göre otomatik kontrast sağlayan varsayılan kalem renkleri:
 * - Aydınlık mod: koyu lacivert/siyah (#0F172A)
 * - Karanlık mod: beyaz/açık gri (#F1F5F9)
 */
const DEFAULT_PEN_TOKEN = "theme-default";
const DEFAULT_LIGHT_PEN_COLOR = "#0F172A";
const DEFAULT_DARK_PEN_COLOR = "#F1F5F9";

const LIGHT_ACCENT_COLORS = ["#1D4ED8", "#0F766E", "#B45309"] as const;
const DARK_ACCENT_COLORS = ["#60A5FA", "#2DD4BF", "#FBBF24"] as const;

const LEGACY_DEFAULT_COLORS = new Set([
  "#0F172A",
  "#172033",
  "#1E293B",
  "#F1F5F9",
  "#F8FAFC",
  "#FFFFFF",
]);

function readIsDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  const root = document.documentElement;
  return root.classList.contains("dark") || root.dataset.theme === "dark";
}

function subscribeDarkTheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }

  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  });

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === "theme") {
      onStoreChange();
    }
  };

  window.addEventListener("teosfer:theme-change", onStoreChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    observer.disconnect();
    window.removeEventListener("teosfer:theme-change", onStoreChange);
    window.removeEventListener("storage", handleStorage);
  };
}

function getDefaultPenColor(isDark: boolean): string {
  return isDark ? DEFAULT_DARK_PEN_COLOR : DEFAULT_LIGHT_PEN_COLOR;
}

function resolveStrokeColor(rawColor: string, isDark: boolean): string {
  if (!rawColor || rawColor === DEFAULT_PEN_TOKEN) {
    return getDefaultPenColor(isDark);
  }

  const normalized = rawColor.toUpperCase();
  if (LEGACY_DEFAULT_COLORS.has(normalized)) {
    return getDefaultPenColor(isDark);
  }

  if (isDark) {
    const lightIdx = LIGHT_ACCENT_COLORS.findIndex(
      (c) => c.toUpperCase() === normalized
    );
    if (lightIdx !== -1) return DARK_ACCENT_COLORS[lightIdx];
  } else {
    const darkIdx = DARK_ACCENT_COLORS.findIndex(
      (c) => c.toUpperCase() === normalized
    );
    if (darkIdx !== -1) return LIGHT_ACCENT_COLORS[darkIdx];
  }

  return rawColor;
}

function drawStroke(
  context: CanvasRenderingContext2D,
  stroke: Stroke,
  width: number,
  height: number,
  isDark: boolean
) {
  if (stroke.points.length === 0) return;

  context.save();
  context.globalCompositeOperation = stroke.eraser
    ? "destination-out"
    : "source-over";
  const resolvedColor = resolveStrokeColor(stroke.color, isDark);
  context.strokeStyle = resolvedColor;
  context.fillStyle = resolvedColor;
  context.lineWidth = stroke.width;
  context.lineCap = "round";
  context.lineJoin = "round";

  const first = stroke.points[0];
  if (stroke.points.length === 1) {
    context.beginPath();
    context.arc(
      first.x * width,
      first.y * height,
      stroke.width / 2,
      0,
      Math.PI * 2
    );
    context.fill();
  } else {
    context.beginPath();
    context.moveTo(first.x * width, first.y * height);
    for (let i = 1; i < stroke.points.length; i += 1) {
      const point = stroke.points[i];
      context.lineTo(point.x * width, point.y * height);
    }
    context.stroke();
  }

  context.restore();
}

function drawStrokeSegment(
  context: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  stroke: Stroke,
  width: number,
  height: number,
  isDark: boolean
) {
  context.save();
  context.globalCompositeOperation = stroke.eraser
    ? "destination-out"
    : "source-over";
  context.strokeStyle = resolveStrokeColor(stroke.color, isDark);
  context.lineWidth = stroke.width;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(from.x * width, from.y * height);
  context.lineTo(to.x * width, to.y * height);
  context.stroke();
  context.restore();
}

export default function QuestionAnnotationPad({ storageKey, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const drawingPointerRef = useRef<number | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const draggingRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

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

  const isDark = useSyncExternalStore(
    subscribeDarkTheme,
    readIsDarkTheme,
    () => false
  );
  const [colorIndex, setColorIndex] = useState<number>(0);
  const [tool, setTool] = useState<Tool>("pen");
  const [closed, setClosed] = useState(false);
  const [toolbarPosition, setToolbarPosition] = useState<Point | null>(null);
  const [paletteAbove, setPaletteAbove] = useState(false);

  const defaultPenSwatch = getDefaultPenColor(isDark);
  const accentSwatches = isDark ? DARK_ACCENT_COLORS : LIGHT_ACCENT_COLORS;
  const palette = [
    { token: DEFAULT_PEN_TOKEN, swatch: defaultPenSwatch, label: "Varsayılan kontrast kalem" },
    { token: accentSwatches[0], swatch: accentSwatches[0], label: "Mavi kalem" },
    { token: accentSwatches[1], swatch: accentSwatches[1], label: "Turkuaz kalem" },
    { token: accentSwatches[2], swatch: accentSwatches[2], label: "Kehribar kalem" },
  ] as const;

  const activeColorToken = palette[colorIndex]?.token ?? DEFAULT_PEN_TOKEN;

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const targetWidth = Math.max(1, Math.floor(rect.width * ratio));
    const targetHeight = Math.max(1, Math.floor(rect.height * ratio));

    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    }

    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);

    for (const stroke of strokes) {
      drawStroke(context, stroke, rect.width, rect.height, isDark);
    }

    if (activeStrokeRef.current) {
      drawStroke(
        context,
        activeStrokeRef.current,
        rect.width,
        rect.height,
        isDark
      );
    }
  }, [strokes, isDark]);

  const redrawRef = useRef(redraw);
  useEffect(() => {
    redrawRef.current = redraw;
    redraw();
  }, [redraw]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      redrawRef.current();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const persistStrokes = useCallback(
    (nextStrokes: Stroke[]) => {
      try {
        if (nextStrokes.length === 0) {
          window.localStorage.removeItem(storageKey);
        } else {
          window.localStorage.setItem(storageKey, JSON.stringify(nextStrokes));
        }
      } catch {
        // Çizim cihazda tutulamazsa soru çözümü kesilmez.
      }
    },
    [storageKey]
  );

  const computeClampedPosition = useCallback((x: number, y: number) => {
    const width = toolbarRef.current?.offsetWidth ?? 0;
    const height = toolbarRef.current?.offsetHeight ?? 40;
    const clampedX = Math.max(8, Math.min(x, window.innerWidth - width - 8));
    const clampedY = Math.max(8, Math.min(y, window.innerHeight - height - 8));
    const shouldPlaceAbove = clampedY + height + 64 > window.innerHeight - 8;
    return { point: { x: clampedX, y: clampedY }, shouldPlaceAbove };
  }, []);

  useEffect(() => {
    const keepToolbarInView = () => {
      setToolbarPosition((current) => {
        if (!current) return null;
        const { point, shouldPlaceAbove } = computeClampedPosition(
          current.x,
          current.y
        );
        setPaletteAbove(shouldPlaceAbove);
        return point.x === current.x && point.y === current.y ? current : point;
      });
    };
    window.addEventListener("resize", keepToolbarInView);
    return () => window.removeEventListener("resize", keepToolbarInView);
  }, [computeClampedPosition]);

  const commitActiveStroke = useCallback(() => {
    const pointerId = drawingPointerRef.current;
    const canvas = canvasRef.current;
    if (pointerId !== null && canvas?.hasPointerCapture(pointerId)) {
      canvas.releasePointerCapture(pointerId);
    }
    drawingPointerRef.current = null;

    const finishedStroke = activeStrokeRef.current;
    activeStrokeRef.current = null;

    if (finishedStroke && finishedStroke.points.length > 0) {
      setStrokes((current) => {
        const nextStrokes = [...current, finishedStroke];
        persistStrokes(nextStrokes);
        return nextStrokes;
      });
    }
  }, [persistStrokes]);

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(
        1,
        Math.max(0, (event.clientX - rect.left) / Math.max(1, rect.width))
      ),
      y: Math.min(
        1,
        Math.max(0, (event.clientY - rect.top) / Math.max(1, rect.height))
      ),
    };
  };

  const startDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === "none" || closed || drawingPointerRef.current !== null) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingPointerRef.current = event.pointerId;

    const point = getPoint(event);
    const stroke: Stroke = {
      points: [point],
      color: activeColorToken,
      width: tool === "eraser" ? 22 : 3,
      eraser: tool === "eraser",
    };
    activeStrokeRef.current = stroke;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && container && context) {
      const rect = container.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawStroke(context, stroke, rect.width, rect.height, isDark);
    }
  };

  const draw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerRef.current !== event.pointerId) return;
    const stroke = activeStrokeRef.current;
    if (!stroke || stroke.points.length === 0) return;

    const nextPoint = getPoint(event);
    const prevPoint = stroke.points[stroke.points.length - 1];
    stroke.points.push(nextPoint);

    const canvas = canvasRef.current;
    const container = containerRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && container && context) {
      const rect = container.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawStrokeSegment(
        context,
        prevPoint,
        nextPoint,
        stroke,
        rect.width,
        rect.height,
        isDark
      );
    }
  };

  const stopDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingPointerRef.current !== event.pointerId) return;
    commitActiveStroke();
  };

  const toggleTool = (selected: Exclude<Tool, "none">) => {
    commitActiveStroke();
    setTool((current) => (current === selected ? "none" : selected));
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
    const { point, shouldPlaceAbove } = computeClampedPosition(
      rect.left,
      rect.top
    );
    setPaletteAbove(shouldPlaceAbove);
    setToolbarPosition(point);
  };

  const dragToolbar = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const { point, shouldPlaceAbove } = computeClampedPosition(
      event.clientX - drag.offsetX,
      event.clientY - drag.offsetY
    );
    setPaletteAbove(shouldPlaceAbove);
    setToolbarPosition(point);
  };

  const stopDragging = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (draggingRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    draggingRef.current = null;
  };

  const finish = () => {
    commitActiveStroke();
    setClosed(true);
    onClose?.();
  };

  if (closed) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[90]"
      role="region"
      aria-label="Soru üzerine çizim"
    >
      <div
        ref={containerRef}
        className={`absolute inset-0 ${
          tool === "none" ? "pointer-events-none" : "pointer-events-auto"
        }`}
      >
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
        className="pointer-events-auto absolute flex w-max max-w-[calc(100vw-1rem)] items-center gap-1 overflow-visible rounded-xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_94%,transparent)] p-1 shadow-lg backdrop-blur"
        style={
          toolbarPosition
            ? { left: toolbarPosition.x, top: toolbarPosition.y }
            : {
                left: "50%",
                top: "calc(0.75rem + env(safe-area-inset-top))",
                transform: "translateX(-50%)",
              }
        }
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
          className="inline-flex h-10 w-9 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-[var(--ts-text-secondary)] hover:bg-black/[0.04] active:cursor-grabbing dark:hover:bg-white/[0.06]"
        >
          <GripVertical size={17} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={finish}
          aria-label="Çizim araçlarını kapat"
          title="Bitti"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--foreground)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
        >
          <X size={17} strokeWidth={1.5} />
        </button>
        <span
          className="h-6 w-px shrink-0 bg-[var(--border)]"
          aria-hidden="true"
        />
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => toggleTool("pen")}
            aria-label="Kalem"
            aria-pressed={tool === "pen"}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
              tool === "pen"
                ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
                : "text-[var(--ts-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
            }`}
          >
            <PenLine size={17} strokeWidth={1.5} />
          </button>
          {tool === "pen" && (
            <div
              role="group"
              aria-label="Kalem renkleri"
              className={`pointer-events-auto absolute left-1/2 z-[91] flex -translate-x-1/2 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-lg ${
                paletteAbove ? "bottom-full mb-2" : "top-full mt-2"
              }`}
            >
              {palette.map((item, idx) => (
                <button
                  key={item.token}
                  type="button"
                  onClick={() => setColorIndex(idx)}
                  aria-label={item.label}
                  aria-pressed={colorIndex === idx}
                  className={`h-7 w-7 shrink-0 rounded-full border-2 transition ${
                    colorIndex === idx
                      ? "border-[var(--surface)] ring-2 ring-[var(--foreground)]"
                      : "border-[var(--surface)] ring-1 ring-[var(--border-strong)]"
                  }`}
                  style={{ backgroundColor: item.swatch }}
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
          className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
            tool === "eraser"
              ? "bg-black/[0.08] text-[var(--foreground)] dark:bg-white/[0.12]"
              : "text-[var(--ts-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
          }`}
        >
          <Eraser size={17} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() =>
            setStrokes((current) => {
              const nextStrokes = current.slice(0, -1);
              persistStrokes(nextStrokes);
              return nextStrokes;
            })
          }
          disabled={strokes.length === 0}
          aria-label="Geri al"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--ts-text-secondary)] hover:bg-black/[0.04] disabled:opacity-35 dark:hover:bg-white/[0.06]"
        >
          <RotateCcw size={17} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() => {
            setStrokes([]);
            persistStrokes([]);
          }}
          disabled={strokes.length === 0}
          aria-label="Temizle"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--ts-danger)] hover:bg-rose-500/10 disabled:opacity-35"
        >
          <Trash2 size={17} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
