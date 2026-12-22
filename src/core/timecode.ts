/**
 * High-precision timecode parsing and formatting across SRT, WebVTT, and ASS/SSA.
 */

const SRT_VTT_RE = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/;
const ASS_RE = /^(\d{1,2}):(\d{1,2}):(\d{1,2})[.](\d{1,2})$/;

export function clampMs(ms: number): number {
  if (!Number.isFinite(ms)) return 0;
  return Math.max(0, Math.round(ms));
}

export function parseTimecodeToMs(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const assMatch = ASS_RE.exec(trimmed);
  if (assMatch) {
    const hours = Number(assMatch[1]);
    const minutes = Number(assMatch[2]);
    const seconds = Number(assMatch[3]);
    const centiseconds = Number(assMatch[4].padEnd(2, '0'));
    return ((hours * 60 + minutes) * 60 + seconds) * 1000 + centiseconds * 10;
  }

  const match = SRT_VTT_RE.exec(trimmed);
  if (!match) return null;

  const hours = match[1] !== undefined ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = match[4] !== undefined ? Number(match[4].padEnd(3, '0')) : 0;

  if (minutes >= 60 || seconds >= 60) {
    return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
  }
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
}

function splitMs(ms: number): { h: number; m: number; s: number; rem: number } {
  const safe = clampMs(ms);
  const totalSeconds = Math.floor(safe / 1000);
  const rem = safe % 1000;
  const s = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const m = totalMinutes % 60;
  const h = Math.floor(totalMinutes / 60);
  return { h, m, s, rem };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

export function formatSrtTimecode(ms: number): string {
  const { h, m, s, rem } = splitMs(ms);
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(rem)}`;
}

export function formatVttTimecode(ms: number): string {
  const { h, m, s, rem } = splitMs(ms);
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}.${pad3(rem)}`;
}

export function formatAssTimecode(ms: number): string {
  const safe = clampMs(ms);
  const roundedCs = Math.round(safe / 10);
  const cs = roundedCs % 100;
  const totalSec = Math.floor(roundedCs / 100);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  return `${h}:${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

export function formatCompactTime(ms: number): string {
  const { h, m, s, rem } = splitMs(ms);
  const tenths = Math.floor(rem / 100);
  if (h > 0) {
    return `${h}:${pad2(m)}:${pad2(s)}.${tenths}`;
  }
  return `${pad2(m)}:${pad2(s)}.${tenths}`;
}

export function snapToFrameMs(ms: number, fps: number): number {
  if (!Number.isFinite(fps) || fps <= 0) return clampMs(ms);
  const frameDuration = 1000 / fps;
  return clampMs(Math.round(ms / frameDuration) * frameDuration);
}
