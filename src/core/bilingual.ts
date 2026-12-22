import type { AlignmentSummary, SubtitleCue } from './types';

export function computeTemporalIoU(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): number {
  const interStart = Math.max(aStart, bStart);
  const interEnd = Math.min(aEnd, bEnd);
  const intersection = Math.max(0, interEnd - interStart);
  if (intersection === 0) return 0;

  const union = Math.max(aEnd, bEnd) - Math.min(aStart, bStart);
  return union > 0 ? intersection / union : 0;
}

/**
 * Aligns a secondary language subtitle track onto the primary cue timeline.
 *
 * Strategy:
 * 1. For each secondary cue, find the primary cue maximizing Temporal IoU.
 * 2. If IoU is 0, fall back to nearest midpoint distance within `maxProximityMs`.
 * 3. Multiple secondary cues mapping to one primary cue are concatenated cleanly in chronological order.
 */
export function alignBilingualTracks(
  primaryCues: SubtitleCue[],
  secondaryCues: SubtitleCue[],
  options?: { minIoU?: number; maxProximityMs?: number },
): AlignmentSummary {
  const minIoU = options?.minIoU ?? 0.08;
  const maxProximityMs = options?.maxProximityMs ?? 1200;

  if (primaryCues.length === 0) {
    return {
      matchedCount: 0,
      unmatchedSecondaryCount: secondaryCues.length,
      averageIoU: 0,
      cues: [],
    };
  }

  const buckets = new Map<string, Array<{ startMs: number; text: string; iou: number }>>();
  let unmatchedSecondaryCount = 0;
  let iouSum = 0;
  let matchedSecondary = 0;

  for (const sec of secondaryCues) {
    const secText = sec.text.trim();
    if (!secText) continue;

    let bestPrimary: SubtitleCue | null = null;
    let bestIoU = 0;

    for (const pri of primaryCues) {
      const iou = computeTemporalIoU(pri.startMs, pri.endMs, sec.startMs, sec.endMs);
      if (iou > bestIoU) {
        bestIoU = iou;
        bestPrimary = pri;
      }
    }

    if (bestPrimary && bestIoU >= minIoU) {
      const list = buckets.get(bestPrimary.id) ?? [];
      list.push({ startMs: sec.startMs, text: secText, iou: bestIoU });
      buckets.set(bestPrimary.id, list);
      iouSum += bestIoU;
      matchedSecondary += 1;
      continue;
    }

    // Proximity midpoint fallback
    const secMid = (sec.startMs + sec.endMs) / 2;
    let nearestPrimary: SubtitleCue | null = null;
    let nearestDist = Infinity;

    for (const pri of primaryCues) {
      const priMid = (pri.startMs + pri.endMs) / 2;
      const dist = Math.abs(priMid - secMid);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestPrimary = pri;
      }
    }

    if (nearestPrimary && nearestDist <= maxProximityMs) {
      const list = buckets.get(nearestPrimary.id) ?? [];
      list.push({ startMs: sec.startMs, text: secText, iou: 0 });
      buckets.set(nearestPrimary.id, list);
      matchedSecondary += 1;
    } else {
      unmatchedSecondaryCount += 1;
    }
  }

  let matchedCount = 0;
  const merged = primaryCues.map((pri) => {
    const items = buckets.get(pri.id);
    if (!items || items.length === 0) {
      return { ...pri };
    }
    matchedCount += 1;
    items.sort((a, b) => a.startMs - b.startMs);
    return {
      ...pri,
      secondaryText: items.map((it) => it.text).join('\n'),
    };
  });

  return {
    matchedCount,
    unmatchedSecondaryCount,
    averageIoU: matchedSecondary > 0 ? Number((iouSum / matchedSecondary).toFixed(3)) : 0,
    cues: merged,
  };
}

export function swapBilingualTracks(cues: SubtitleCue[]): SubtitleCue[] {
  return cues.map((cue) => {
    if (!cue.secondaryText?.trim()) return cue;
    return {
      ...cue,
      text: cue.secondaryText,
      secondaryText: cue.text,
    };
  });
}

export function clearSecondaryTrack(cues: SubtitleCue[]): SubtitleCue[] {
  return cues.map((cue) => ({ ...cue, secondaryText: undefined }));
}
