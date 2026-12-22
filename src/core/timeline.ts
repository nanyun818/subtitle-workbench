import { createCueId } from './formats';
import { clampMs } from './timecode';
import type { SubtitleCue } from './types';

export function sortCues(cues: SubtitleCue[]): SubtitleCue[] {
  return [...cues].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
}

/**
 * Shift all cues (or a selected subset) by `deltaMs`.
 */
export function shiftCueTimings(
  cues: SubtitleCue[],
  deltaMs: number,
  targetIds?: Set<string>,
): SubtitleCue[] {
  return cues.map((cue) => {
    if (targetIds && !targetIds.has(cue.id)) return cue;
    const duration = Math.max(100, cue.endMs - cue.startMs);
    const nextStart = clampMs(cue.startMs + deltaMs);
    const nextEnd = Math.max(nextStart + duration, clampMs(cue.endMs + deltaMs));
    return { ...cue, startMs: nextStart, endMs: nextEnd };
  });
}

/**
 * Convert subtitle timings between frame rates (e.g. 23.976 -> 25.000 PAL speedup).
 */
export function convertFrameRate(
  cues: SubtitleCue[],
  sourceFps: number,
  targetFps: number,
): SubtitleCue[] {
  if (sourceFps <= 0 || targetFps <= 0 || sourceFps === targetFps) return cues;
  const ratio = sourceFps / targetFps;
  return cues.map((cue) => {
    const startMs = clampMs(cue.startMs * ratio);
    const endMs = Math.max(startMs + 100, clampMs(cue.endMs * ratio));
    return { ...cue, startMs, endMs };
  });
}

/**
 * Two-point linear drift synchronization.
 * Maps anchor point A (oldStart1 -> newStart1) and B (oldStart2 -> newStart2)
 * via affine transform t' = newStart1 + (t - oldStart1) * scale.
 */
export function syncTwoPointDrift(
  cues: SubtitleCue[],
  oldAnchor1Ms: number,
  newAnchor1Ms: number,
  oldAnchor2Ms: number,
  newAnchor2Ms: number,
): SubtitleCue[] {
  const oldSpan = oldAnchor2Ms - oldAnchor1Ms;
  const newSpan = newAnchor2Ms - newAnchor1Ms;
  if (Math.abs(oldSpan) < 100 || newSpan <= 0) {
    return shiftCueTimings(cues, newAnchor1Ms - oldAnchor1Ms);
  }
  const scale = newSpan / oldSpan;
  const mapPoint = (t: number) => clampMs(newAnchor1Ms + (t - oldAnchor1Ms) * scale);

  return cues.map((cue) => {
    const startMs = mapPoint(cue.startMs);
    const endMs = Math.max(startMs + 100, mapPoint(cue.endMs));
    return { ...cue, startMs, endMs };
  });
}

function splitTextProportionally(text: string, ratio: number): [string, string] {
  const clean = text.trim();
  if (!clean) return ['', ''];

  // If already multi-line, split on line break when close to 2 lines
  const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 2) {
    return [lines[0], lines[1]];
  }

  const single = lines.join(' ');
  const targetIdx = Math.max(1, Math.min(single.length - 1, Math.round(single.length * ratio)));

  // Look for nearest space or punctuation within +-12 chars
  let bestIdx = targetIdx;
  let bestDist = Infinity;
  for (let i = Math.max(1, targetIdx - 12); i <= Math.min(single.length - 1, targetIdx + 12); i += 1) {
    const ch = single[i];
    if (ch === ' ' || /[，。！？、；,.!?;:]/.test(ch)) {
      const dist = Math.abs(i - targetIdx);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = ch === ' ' ? i : i + 1;
      }
    }
  }

  return [single.slice(0, bestIdx).trim(), single.slice(bestIdx).trim()];
}

/**
 * Split a cue into two sequential cues at `splitMs` (or midpoint if out of bounds).
 */
export function splitCueAtTime(
  cues: SubtitleCue[],
  cueId: string,
  splitMs?: number,
  gapMs = 60,
): { cues: SubtitleCue[]; newCueId: string | null } {
  const idx = cues.findIndex((c) => c.id === cueId);
  if (idx === -1) return { cues, newCueId: null };

  const target = cues[idx];
  const duration = target.endMs - target.startMs;
  if (duration < 300) return { cues, newCueId: null };

  const pivot =
    splitMs !== undefined && splitMs > target.startMs + 120 && splitMs < target.endMs - 120
      ? Math.round(splitMs)
      : Math.round(target.startMs + duration / 2);

  const ratio = (pivot - target.startMs) / duration;
  const [textA, textB] = splitTextProportionally(target.text, ratio);
  const [secA, secB] = target.secondaryText
    ? splitTextProportionally(target.secondaryText, ratio)
    : [undefined, undefined];

  const halfGap = Math.floor(gapMs / 2);
  const firstEnd = Math.max(target.startMs + 100, pivot - halfGap);
  const secondStart = Math.min(target.endMs - 100, pivot + halfGap);
  const newCueId = createCueId('split');

  const firstCue: SubtitleCue = {
    ...target,
    endMs: firstEnd,
    text: textA,
    secondaryText: secA,
  };
  const secondCue: SubtitleCue = {
    ...target,
    id: newCueId,
    startMs: secondStart,
    text: textB,
    secondaryText: secB,
  };

  const next = [...cues.slice(0, idx), firstCue, secondCue, ...cues.slice(idx + 1)];
  return { cues: next, newCueId };
}

/**
 * Merge a cue with its immediately following cue.
 */
export function mergeCueWithNext(cues: SubtitleCue[], cueId: string): SubtitleCue[] {
  const idx = cues.findIndex((c) => c.id === cueId);
  if (idx === -1 || idx >= cues.length - 1) return cues;

  const first = cues[idx];
  const second = cues[idx + 1];
  const mergedPrimary = [first.text.trim(), second.text.trim()].filter(Boolean).join('\n');
  const mergedSecondary = [first.secondaryText?.trim(), second.secondaryText?.trim()]
    .filter(Boolean)
    .join('\n');

  const merged: SubtitleCue = {
    ...first,
    startMs: Math.min(first.startMs, second.startMs),
    endMs: Math.max(first.endMs, second.endMs),
    text: mergedPrimary,
    secondaryText: mergedSecondary || undefined,
  };

  return [...cues.slice(0, idx), merged, ...cues.slice(idx + 2)];
}

export function insertCueAt(
  cues: SubtitleCue[],
  startMs: number,
  defaultDurationMs = 2000,
): { cues: SubtitleCue[]; created: SubtitleCue } {
  const sorted = sortCues(cues);
  const safeStart = clampMs(startMs);
  const nextCue = sorted.find((c) => c.startMs > safeStart);
  const endMs = nextCue
    ? Math.max(safeStart + 500, Math.min(safeStart + defaultDurationMs, nextCue.startMs - 80))
    : safeStart + defaultDurationMs;

  const created: SubtitleCue = {
    id: createCueId('new'),
    startMs: safeStart,
    endMs,
    text: 'New subtitle line',
  };

  return {
    cues: sortCues([...sorted, created]),
    created,
  };
}
