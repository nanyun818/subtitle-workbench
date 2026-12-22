import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { formatCompactTime } from '../core/timecode';
import type { QaIssue, SubtitleCue, WaveformPeaks } from '../core/types';

interface WaveformCanvasProps {
  peaks: WaveformPeaks;
  cues: SubtitleCue[];
  issues: QaIssue[];
  selectedCueId: string | null;
  currentTimeMs: number;
  durationMs: number;
  onSeek: (timeMs: number) => void;
  onSelectCue: (cueId: string) => void;
  onUpdateCueTiming: (cueId: string, startMs: number, endMs: number, commit: boolean) => void;
  onInsertCueAt: (startMs: number) => void;
}

type DragMode = 'move' | 'resize-left' | 'resize-right' | 'scrub';

interface DragState {
  mode: DragMode;
  cueId?: string;
  startX: number;
  initialStartMs: number;
  initialEndMs: number;
  lastStartMs: number;
  lastEndMs: number;
}

const RULER_HEIGHT = 24;
const CANVAS_HEIGHT = 148;
const HANDLE_PX = 8;

export const WaveformCanvas: React.FC<WaveformCanvasProps> = ({
  peaks,
  cues,
  issues,
  selectedCueId,
  currentTimeMs,
  durationMs,
  onSeek,
  onSelectCue,
  onUpdateCueTiming,
  onInsertCueAt,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pxPerSec, setPxPerSec] = useState(92);
  const [autoFollow, setAutoFollow] = useState(true);
  const [cursorStyle, setCursorStyle] = useState<string>('cursor-crosshair');
  const dragRef = useRef<DragState | null>(null);

  const totalDurationSec = Math.max(durationMs / 1000, peaks.durationSec, 5);
  const totalWidth = Math.max(820, Math.ceil(totalDurationSec * pxPerSec) + 80);

  const severityByCueId = useMemo(() => {
    const map = new Map<string, 'error' | 'warning'>();
    for (const issue of issues) {
      const prev = map.get(issue.cueId);
      if (issue.severity === 'error' || !prev) {
        map.set(issue.cueId, issue.severity);
      }
    }
    return map;
  }, [issues]);

  const xToMs = useCallback(
    (x: number) => Math.max(0, Math.round((x / pxPerSec) * 1000)),
    [pxPerSec],
  );

  const msToX = useCallback((ms: number) => (ms / 1000) * pxPerSec, [pxPerSec]);

  // Keep playhead in view during playback
  useEffect(() => {
    if (!autoFollow || !scrollRef.current || dragRef.current) return;
    const container = scrollRef.current;
    const playX = msToX(currentTimeMs);
    const left = container.scrollLeft;
    const right = left + container.clientWidth;
    if (playX < left + 40 || playX > right - 80) {
      container.scrollLeft = Math.max(0, playX - container.clientWidth * 0.25);
    }
  }, [autoFollow, currentTimeMs, msToX]);

  // Render high-DPI waveform + cue blocks + playhead
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(totalWidth * dpr);
    canvas.height = Math.floor(CANVAS_HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, totalWidth, CANVAS_HEIGHT);

    // Ruler strip
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, totalWidth, RULER_HEIGHT);
    ctx.strokeStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, RULER_HEIGHT + 0.5);
    ctx.lineTo(totalWidth, RULER_HEIGHT + 0.5);
    ctx.stroke();

    // Adaptive ruler ticks
    const majorStepSec = pxPerSec >= 130 ? 1 : pxPerSec >= 55 ? 2 : 5;
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#1e293b';

    for (let sec = 0; sec <= totalDurationSec + 1; sec += majorStepSec) {
      const x = Math.round(sec * pxPerSec) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, RULER_HEIGHT - 8);
      ctx.lineTo(x, CANVAS_HEIGHT);
      ctx.stroke();
      ctx.fillText(formatCompactTime(sec * 1000), x + 4, 15);
    }

    // Center line
    const waveTop = RULER_HEIGHT + 6;
    const waveHeight = CANVAS_HEIGHT - waveTop - 10;
    const midY = waveTop + waveHeight / 2;
    ctx.strokeStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(totalWidth, midY);
    ctx.stroke();

    // Waveform peaks (min/max envelope + bright RMS core)
    const buckets = peaks.rms.length;
    if (buckets > 0) {
      const barWidth = Math.max(1, pxPerSec / peaks.bucketsPerSecond);
      const halfH = waveHeight * 0.44;

      for (let b = 0; b < buckets; b += 1) {
        const x = (b / peaks.bucketsPerSecond) * pxPerSec;
        if (x > totalWidth) break;

        const peakHi = Math.max(0.015, Math.abs(peaks.max[b]));
        const peakLo = Math.max(0.015, Math.abs(peaks.min[b]));
        const rmsVal = peaks.rms[b];

        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.fillRect(x, midY - peakHi * halfH, Math.max(1, barWidth - 0.3), (peakHi + peakLo) * halfH);

        ctx.fillStyle = 'rgba(34, 211, 238, 0.72)';
        const rmsH = Math.max(1, rmsVal * halfH * 1.45);
        ctx.fillRect(x, midY - rmsH, Math.max(1, barWidth - 0.3), rmsH * 2);
      }
    }

    // Cue regions
    for (let i = 0; i < cues.length; i += 1) {
      const cue = cues[i];
      const x1 = msToX(cue.startMs);
      const x2 = Math.max(x1 + 6, msToX(cue.endMs));
      const w = x2 - x1;
      const isSelected = cue.id === selectedCueId;
      const sev = severityByCueId.get(cue.id);

      let fill = 'rgba(56, 189, 248, 0.16)';
      let stroke = 'rgba(56, 189, 248, 0.65)';
      let labelBg = '#0ea5e9';

      if (sev === 'error') {
        fill = 'rgba(244, 63, 94, 0.22)';
        stroke = 'rgba(244, 63, 94, 0.85)';
        labelBg = '#f43f5e';
      } else if (sev === 'warning') {
        fill = 'rgba(245, 158, 11, 0.2)';
        stroke = 'rgba(245, 158, 11, 0.8)';
        labelBg = '#f59e0b';
      }

      if (isSelected) {
        fill = sev === 'error' ? 'rgba(244, 63, 94, 0.32)' : 'rgba(16, 185, 129, 0.28)';
        stroke = sev === 'error' ? '#fb7185' : '#34d399';
        labelBg = sev === 'error' ? '#e11d48' : '#10b981';
      }

      const top = RULER_HEIGHT + 4;
      const h = CANVAS_HEIGHT - top - 6;

      ctx.fillStyle = fill;
      ctx.fillRect(x1, top, w, h);

      ctx.strokeStyle = stroke;
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(x1 + 0.5, top + 0.5, Math.max(2, w - 1), h - 1);
      ctx.lineWidth = 1;

      // Edge resize grips
      ctx.fillStyle = stroke;
      ctx.fillRect(x1, top, 3, h);
      ctx.fillRect(x2 - 3, top, 3, h);

      // Compact index + text pill
      if (w > 26) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x1 + 4, top + 2, w - 8, 22);
        ctx.clip();

        ctx.fillStyle = labelBg;
        ctx.fillRect(x1 + 4, top + 4, 22, 14);
        ctx.fillStyle = '#020617';
        ctx.font = 'bold 10px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText(`#${i + 1}`, x1 + 6, top + 14);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
        const singleLine = cue.text.replace(/\n+/g, ' / ');
        ctx.fillText(singleLine, x1 + 30, top + 15);
        ctx.restore();
      }
    }

    // Playhead
    const playX = msToX(currentTimeMs);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, CANVAS_HEIGHT);
    ctx.stroke();

    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(playX - 6, 0);
    ctx.lineTo(playX + 6, 0);
    ctx.lineTo(playX, 9);
    ctx.closePath();
    ctx.fill();
  }, [cues, currentTimeMs, msToX, peaks, pxPerSec, selectedCueId, severityByCueId, totalDurationSec, totalWidth]);

  const hitTestCue = (x: number, y: number): { cue: SubtitleCue; mode: DragMode } | null => {
    if (y <= RULER_HEIGHT) return null;
    for (let i = cues.length - 1; i >= 0; i -= 1) {
      const cue = cues[i];
      const x1 = msToX(cue.startMs);
      const x2 = Math.max(x1 + 6, msToX(cue.endMs));
      if (x >= x1 - 3 && x <= x2 + 3) {
        if (Math.abs(x - x1) <= HANDLE_PX) return { cue, mode: 'resize-left' };
        if (Math.abs(x - x2) <= HANDLE_PX) return { cue, mode: 'resize-right' };
        return { cue, mode: 'move' };
      }
    }
    return null;
  };

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    const hit = hitTestCue(x, y);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (hit) {
      onSelectCue(hit.cue.id);
      dragRef.current = {
        mode: hit.mode,
        cueId: hit.cue.id,
        startX: x,
        initialStartMs: hit.cue.startMs,
        initialEndMs: hit.cue.endMs,
        lastStartMs: hit.cue.startMs,
        lastEndMs: hit.cue.endMs,
      };
    } else {
      dragRef.current = {
        mode: 'scrub',
        startX: x,
        initialStartMs: xToMs(x),
        initialEndMs: xToMs(x),
        lastStartMs: xToMs(x),
        lastEndMs: xToMs(x),
      };
      onSeek(xToMs(x));
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    const drag = dragRef.current;

    if (!drag) {
      const hit = hitTestCue(x, y);
      if (!hit) setCursorStyle('cursor-crosshair');
      else if (hit.mode === 'move') setCursorStyle('cursor-grab');
      else setCursorStyle('cursor-ew-resize');
      return;
    }

    if (drag.mode === 'scrub') {
      onSeek(xToMs(x));
      return;
    }

    if (!drag.cueId) return;
    const deltaMs = Math.round(((x - drag.startX) / pxPerSec) * 1000);
    let nextStart = drag.initialStartMs;
    let nextEnd = drag.initialEndMs;

    if (drag.mode === 'move') {
      const len = drag.initialEndMs - drag.initialStartMs;
      nextStart = Math.max(0, drag.initialStartMs + deltaMs);
      nextEnd = nextStart + len;
    } else if (drag.mode === 'resize-left') {
      nextStart = Math.max(0, Math.min(drag.initialEndMs - 150, drag.initialStartMs + deltaMs));
    } else if (drag.mode === 'resize-right') {
      nextEnd = Math.max(drag.initialStartMs + 150, drag.initialEndMs + deltaMs);
    }

    drag.lastStartMs = nextStart;
    drag.lastEndMs = nextEnd;
    onUpdateCueTiming(drag.cueId, nextStart, nextEnd, false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag && drag.cueId && drag.mode !== 'scrub') {
      if (drag.lastStartMs !== drag.initialStartMs || drag.lastEndMs !== drag.initialEndMs) {
        onUpdateCueTiming(drag.cueId, drag.lastStartMs, drag.lastEndMs, true);
      }
    }
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e);
    const hit = hitTestCue(x, y);
    if (hit) {
      onSeek(hit.cue.startMs);
    } else if (y > RULER_HEIGHT) {
      onInsertCueAt(xToMs(x));
    }
  };

  const fitToView = () => {
    const width = scrollRef.current?.clientWidth ?? 900;
    const fitPx = Math.max(24, Math.min(240, Math.floor((width - 40) / totalDurationSec)));
    setPxPerSec(fitPx);
  };

  return (
    <section className="flex flex-col border-b border-slate-800 bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-800/80 bg-slate-900/60 px-4 py-1.5 text-xs">
        <div className="flex items-center gap-3 text-slate-400">
          <span className="font-semibold text-slate-200">Waveform Timeline</span>
          <span className="hidden sm:inline text-[11px] text-slate-500">
            Drag edges to trim • Drag body to slide • Double-click empty space to add cue
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <input
              type="checkbox"
              checked={autoFollow}
              onChange={(e) => setAutoFollow(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Follow</span>
          </label>
          <button
            type="button"
            onClick={() => setPxPerSec((v) => Math.max(20, v - 20))}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <input
            aria-label="Waveform zoom"
            type="range"
            min={20}
            max={240}
            step={4}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="w-20 accent-cyan-500"
          />
          <button
            type="button"
            onClick={() => setPxPerSec((v) => Math.min(240, v + 20))}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={fitToView}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Fit waveform to viewport"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="overflow-x-auto overflow-y-hidden bg-[#070b14]">
        <canvas
          ref={canvasRef}
          style={{ width: `${totalWidth}px`, height: `${CANVAS_HEIGHT}px` }}
          className={`block select-none ${cursorStyle}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onDoubleClick={handleDoubleClick}
        />
      </div>
    </section>
  );
};
