import type {
  CueMetrics,
  QaIssue,
  QaPresetName,
  QaReport,
  QaRules,
  SubtitleCue,
} from './types';

export const QA_PRESETS: Record<Exclude<QaPresetName, 'custom'>, QaRules> = {
  netflix: {
    preset: 'netflix',
    maxCps: 20,
    cjkCharWeight: 1.75,
    maxCharsPerLine: 42,
    maxLines: 2,
    minDurationMs: 833,
    maxDurationMs: 7000,
    minGapMs: 83,
    snapMicroGapBelowMs: 140,
  },
  bbc: {
    preset: 'bbc',
    maxCps: 17,
    cjkCharWeight: 1.75,
    maxCharsPerLine: 37,
    maxLines: 2,
    minDurationMs: 1000,
    maxDurationMs: 6000,
    minGapMs: 80,
    snapMicroGapBelowMs: 120,
  },
  ted: {
    preset: 'ted',
    maxCps: 21,
    cjkCharWeight: 1.6,
    maxCharsPerLine: 42,
    maxLines: 2,
    minDurationMs: 1000,
    maxDurationMs: 7000,
    minGapMs: 42,
    snapMicroGapBelowMs: 100,
  },
  'cjk-broadcast': {
    preset: 'cjk-broadcast',
    maxCps: 18,
    cjkCharWeight: 2.0,
    maxCharsPerLine: 32,
    maxLines: 2,
    minDurationMs: 800,
    maxDurationMs: 6500,
    minGapMs: 60,
    snapMicroGapBelowMs: 120,
  },
};

const CJK_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/;

export function stripMarkupForCounting(text: string): string {
  return text.replace(/<[^>]+>/g, '').replace(/\{[^}]+\}/g, '');
}

export function measureLineWidth(line: string, cjkWeight = 1.75): number {
  const clean = stripMarkupForCounting(line).trim();
  let width = 0;
  for (const ch of clean) {
    if (CJK_REGEX.test(ch)) {
      width += cjkWeight;
    } else {
      width += 1;
    }
  }
  return Number(width.toFixed(2));
}

export function measureWeightedChars(text: string, cjkWeight = 1.75): number {
  const clean = stripMarkupForCounting(text).replace(/\s+/g, ' ').trim();
  let total = 0;
  for (const ch of clean) {
    if (ch === '\n') continue;
    total += CJK_REGEX.test(ch) ? cjkWeight : 1;
  }
  return Number(total.toFixed(2));
}

export function computeCueMetrics(cue: SubtitleCue, rules: QaRules): CueMetrics {
  const durationMs = Math.max(0, cue.endMs - cue.startMs);
  const lines = cue.text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const weightedChars = measureWeightedChars(cue.text, rules.cjkCharWeight);
  const cps = durationMs > 0 ? Number((weightedChars / (durationMs / 1000)).toFixed(1)) : 0;
  const maxLineWidth =
    lines.length > 0
      ? Math.max(...lines.map((l) => measureLineWidth(l, rules.cjkCharWeight)))
      : 0;

  return {
    durationMs,
    weightedChars,
    cps,
    lineCount: lines.length,
    maxLineWidth,
  };
}

/**
 * Symmetrically wraps a subtitle cue to satisfy maxCharsPerLine and maxLines,
 * preferring balanced splits at punctuation, spaces, or natural CJK boundaries.
 */
export function smartWrapText(
  text: string,
  maxCharsPerLine: number,
  maxLines = 2,
  cjkWeight = 1.75,
): string {
  const collapsed = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!collapsed) return '';
  const totalWidth = measureLineWidth(collapsed, cjkWeight);
  if (totalWidth <= maxCharsPerLine) return collapsed;

  const isPredominantlyCjk = (() => {
    let cjk = 0;
    let total = 0;
    for (const ch of collapsed) {
      if (/\s/.test(ch)) continue;
      total += 1;
      if (CJK_REGEX.test(ch)) cjk += 1;
    }
    return total > 0 && cjk / total >= 0.4;
  })();

  if (maxLines === 2) {
    // Find the best balanced split point closest to 50% width with punctuation bonus
    const candidates: Array<{ idx: number; score: number }> = [];
    const target = totalWidth / 2;

    if (isPredominantlyCjk) {
      let leftW = 0;
      for (let i = 0; i < collapsed.length - 1; i += 1) {
        const ch = collapsed[i];
        leftW += CJK_REGEX.test(ch) ? cjkWeight : 1;
        const rightW = totalWidth - leftW;
        if (leftW > maxCharsPerLine || rightW > maxCharsPerLine) continue;
        const punctuationBonus = /[，。！？、；：,.!?;:\s]/.test(ch) ? -3 : 0;
        const balancePenalty = Math.abs(leftW - target);
        candidates.push({ idx: i + 1, score: balancePenalty + punctuationBonus });
      }
    } else {
      for (let i = 0; i < collapsed.length; i += 1) {
        if (collapsed[i] !== ' ') continue;
        const left = collapsed.slice(0, i).trim();
        const right = collapsed.slice(i + 1).trim();
        const leftW = measureLineWidth(left, cjkWeight);
        const rightW = measureLineWidth(right, cjkWeight);
        if (leftW > maxCharsPerLine || rightW > maxCharsPerLine) continue;
        const prevChar = left[left.length - 1] ?? '';
        const punctuationBonus = /[,.;:!?—–-]/.test(prevChar) ? -3.5 : 0;
        const balancePenalty = Math.abs(leftW - target);
        candidates.push({ idx: i, score: balancePenalty + punctuationBonus });
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.score - b.score);
      const splitAt = candidates[0].idx;
      const line1 = collapsed.slice(0, splitAt).trim();
      const line2 = collapsed.slice(splitAt).trim();
      return `${line1}\n${line2}`;
    }
  }

  // Greedy balanced wrap fallback for long strings or >2 lines
  const tokens = isPredominantlyCjk ? Array.from(collapsed) : collapsed.split(' ');
  const sep = isPredominantlyCjk ? '' : ' ';
  const lines: string[] = [];
  let current = '';

  for (const token of tokens) {
    const candidate = current ? `${current}${sep}${token}` : token;
    if (measureLineWidth(candidate, cjkWeight) <= maxCharsPerLine || !current) {
      current = candidate;
    } else {
      lines.push(current.trim());
      current = token;
    }
  }
  if (current.trim()) lines.push(current.trim());

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines - 1);
    const tail = lines.slice(maxLines - 1).join(sep).trim();
    kept.push(tail);
    return kept.join('\n');
  }
  return lines.join('\n');
}

export function analyzeSubtitles(cues: SubtitleCue[], rules: QaRules): QaReport {
  const issues: QaIssue[] = [];
  const metricsByCueId: Record<string, CueMetrics> = {};

  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    const metrics = computeCueMetrics(cue, rules);
    metricsByCueId[cue.id] = metrics;

    if (cue.endMs <= cue.startMs) {
      issues.push({
        id: `${cue.id}-invalid-range`,
        cueId: cue.id,
        cueIndex: i,
        code: 'INVALID_RANGE',
        severity: 'error',
        message: 'End time must be after start time',
        detail: `${cue.startMs}ms → ${cue.endMs}ms`,
        autoFixable: true,
      });
    }

    if (!cue.text.trim()) {
      issues.push({
        id: `${cue.id}-empty`,
        cueId: cue.id,
        cueIndex: i,
        code: 'EMPTY_TEXT',
        severity: 'warning',
        message: 'Cue contains empty primary text',
        detail: 'Add dialogue text or remove this cue',
        autoFixable: false,
      });
    }

    if (metrics.durationMs > 0 && metrics.durationMs < rules.minDurationMs) {
      issues.push({
        id: `${cue.id}-too-short`,
        cueId: cue.id,
        cueIndex: i,
        code: 'TOO_SHORT',
        severity: 'warning',
        message: `Duration ${(metrics.durationMs / 1000).toFixed(2)}s < min ${(rules.minDurationMs / 1000).toFixed(2)}s`,
        detail: 'Extend out-point to improve viewer readability',
        autoFixable: true,
      });
    }

    if (metrics.durationMs > rules.maxDurationMs) {
      issues.push({
        id: `${cue.id}-too-long`,
        cueId: cue.id,
        cueIndex: i,
        code: 'TOO_LONG',
        severity: 'warning',
        message: `Duration ${(metrics.durationMs / 1000).toFixed(2)}s > max ${(rules.maxDurationMs / 1000).toFixed(2)}s`,
        detail: 'Consider splitting this cue into two segments',
        autoFixable: false,
      });
    }

    if (metrics.cps > rules.maxCps) {
      issues.push({
        id: `${cue.id}-high-cps`,
        cueId: cue.id,
        cueIndex: i,
        code: 'HIGH_CPS',
        severity: 'warning',
        message: `Reading speed ${metrics.cps} CPS exceeds ${rules.maxCps} CPS`,
        detail: `${metrics.weightedChars} weighted chars in ${(metrics.durationMs / 1000).toFixed(2)}s`,
        autoFixable: true,
      });
    }

    if (metrics.maxLineWidth > rules.maxCharsPerLine) {
      issues.push({
        id: `${cue.id}-line-long`,
        cueId: cue.id,
        cueIndex: i,
        code: 'LINE_TOO_LONG',
        severity: 'warning',
        message: `Line width ${Math.ceil(metrics.maxLineWidth)} > limit ${rules.maxCharsPerLine}`,
        detail: 'Auto-wrap into balanced lines',
        autoFixable: true,
      });
    }

    if (metrics.lineCount > rules.maxLines) {
      issues.push({
        id: `${cue.id}-too-many-lines`,
        cueId: cue.id,
        cueIndex: i,
        code: 'TOO_MANY_LINES',
        severity: 'warning',
        message: `${metrics.lineCount} lines exceed max ${rules.maxLines}`,
        detail: 'Reflow text into fewer lines',
        autoFixable: true,
      });
    }

    if (i < cues.length - 1) {
      const next = cues[i + 1];
      const gap = next.startMs - cue.endMs;
      if (gap < 0) {
        issues.push({
          id: `${cue.id}-overlap`,
          cueId: cue.id,
          cueIndex: i,
          code: 'OVERLAP',
          severity: 'error',
          message: `Overlaps cue #${i + 2} by ${Math.abs(gap)}ms`,
          detail: `Trim cue #${i + 1} end to leave a ${rules.minGapMs}ms gap`,
          autoFixable: true,
        });
      } else if (gap < rules.minGapMs) {
        issues.push({
          id: `${cue.id}-micro-gap`,
          cueId: cue.id,
          cueIndex: i,
          code: 'MICRO_GAP',
          severity: 'warning',
          message: `Tight gap (${gap}ms) before cue #${i + 2} (< ${rules.minGapMs}ms)`,
          detail: `Snap gap to ${rules.minGapMs}ms to prevent subtitle flicker`,
          autoFixable: true,
        });
      }
    }
  }

  const errorCount = issues.filter((it) => it.severity === 'error').length;
  const warningCount = issues.filter((it) => it.severity === 'warning').length;
  const penalty = errorCount * 14 + warningCount * 5;
  const healthScore = cues.length === 0 ? 100 : Math.max(0, Math.min(100, 100 - penalty));

  return {
    issues,
    errorCount,
    warningCount,
    healthScore,
    metricsByCueId,
  };
}

/**
 * Deterministic one-click QA repair pass:
 * 1. Sort cues chronologically & repair invalid ranges.
 * 2. Smart-wrap overly long lines / excess line counts.
 * 3. Extend short / high-CPS cues into available trailing silence without colliding with next cue.
 * 4. Resolve overlaps and micro-gaps to enforce `rules.minGapMs`.
 */
export function autoRepairSubtitles(
  cues: SubtitleCue[],
  rules: QaRules,
  mediaDurationMs?: number,
): { cues: SubtitleCue[]; fixedCount: number } {
  if (cues.length === 0) return { cues: [], fixedCount: 0 };

  let fixedCount = 0;
  const next: SubtitleCue[] = [...cues]
    .sort((a, b) => a.startMs - b.startMs)
    .map((c) => ({ ...c }));

  // Step 1: Invalid range & smart line wrapping
  for (const cue of next) {
    if (cue.endMs <= cue.startMs) {
      cue.endMs = cue.startMs + Math.max(rules.minDurationMs, 1200);
      fixedCount += 1;
    }

    const metrics = computeCueMetrics(cue, rules);
    if (metrics.maxLineWidth > rules.maxCharsPerLine || metrics.lineCount > rules.maxLines) {
      const wrapped = smartWrapText(
        cue.text,
        rules.maxCharsPerLine,
        rules.maxLines,
        rules.cjkCharWeight,
      );
      if (wrapped !== cue.text) {
        cue.text = wrapped;
        fixedCount += 1;
      }
    }
  }

  // Step 2: Resolve overlaps & micro-gaps first so trailing headroom is accurate
  for (let i = 0; i < next.length - 1; i += 1) {
    const cur = next[i];
    const following = next[i + 1];
    const maxAllowedEnd = following.startMs - rules.minGapMs;

    if (cur.endMs > maxAllowedEnd) {
      if (maxAllowedEnd > cur.startMs + 250) {
        cur.endMs = maxAllowedEnd;
      } else {
        const midpoint = Math.floor((cur.startMs + following.endMs) / 2);
        const targetEnd = Math.max(cur.startMs + 250, midpoint - Math.floor(rules.minGapMs / 2));
        cur.endMs = targetEnd;
        following.startMs = Math.min(
          Math.max(following.startMs, targetEnd + rules.minGapMs),
          Math.max(targetEnd + rules.minGapMs, following.endMs - 250),
        );
        if (following.endMs <= following.startMs) {
          following.endMs = following.startMs + rules.minDurationMs;
        }
      }
      fixedCount += 1;
    }
  }

  // Step 3: Extend short or high-CPS cues into available trailing space
  for (let i = 0; i < next.length; i += 1) {
    const cur = next[i];
    const metrics = computeCueMetrics(cur, rules);
    const neededForMin = rules.minDurationMs;
    const neededForCps =
      metrics.weightedChars > 0
        ? Math.ceil((metrics.weightedChars / rules.maxCps) * 1000) + 50
        : rules.minDurationMs;
    const targetDuration = Math.min(
      rules.maxDurationMs,
      Math.max(metrics.durationMs, neededForMin, neededForCps),
    );

    if (targetDuration > metrics.durationMs) {
      const ceiling =
        i < next.length - 1
          ? next[i + 1].startMs - rules.minGapMs
          : mediaDurationMs
            ? Math.max(cur.endMs, mediaDurationMs)
            : cur.startMs + targetDuration;

      const candidateEnd = Math.min(cur.startMs + targetDuration, ceiling);
      if (candidateEnd > cur.endMs + 20) {
        cur.endMs = Math.round(candidateEnd);
        fixedCount += 1;
      }
    }
  }

  return { cues: next, fixedCount };
}

export function fixSingleIssue(
  cues: SubtitleCue[],
  issue: QaIssue,
  rules: QaRules,
  mediaDurationMs?: number,
): SubtitleCue[] {
  const copy = cues.map((c) => ({ ...c }));
  const idx = copy.findIndex((c) => c.id === issue.cueId);
  if (idx === -1) return copy;

  const cur = copy[idx];
  switch (issue.code) {
    case 'INVALID_RANGE':
      cur.endMs = cur.startMs + Math.max(rules.minDurationMs, 1200);
      break;
    case 'LINE_TOO_LONG':
    case 'TOO_MANY_LINES':
      cur.text = smartWrapText(
        cur.text,
        rules.maxCharsPerLine,
        rules.maxLines,
        rules.cjkCharWeight,
      );
      break;
    case 'OVERLAP':
    case 'MICRO_GAP': {
      const nextCue = copy[idx + 1];
      if (nextCue) {
        const targetEnd = nextCue.startMs - rules.minGapMs;
        if (targetEnd > cur.startMs + 200) {
          cur.endMs = targetEnd;
        } else {
          nextCue.startMs = cur.endMs + rules.minGapMs;
          if (nextCue.endMs <= nextCue.startMs) {
            nextCue.endMs = nextCue.startMs + rules.minDurationMs;
          }
        }
      }
      break;
    }
    case 'TOO_SHORT':
    case 'HIGH_CPS': {
      const metrics = computeCueMetrics(cur, rules);
      const neededCps = Math.ceil((metrics.weightedChars / rules.maxCps) * 1000) + 50;
      const desired = Math.min(rules.maxDurationMs, Math.max(rules.minDurationMs, neededCps));
      const ceiling =
        idx < copy.length - 1
          ? copy[idx + 1].startMs - rules.minGapMs
          : mediaDurationMs
            ? Math.max(cur.endMs, mediaDurationMs)
            : cur.startMs + desired;
      cur.endMs = Math.max(cur.endMs, Math.min(cur.startMs + desired, ceiling));
      break;
    }
    default:
      break;
  }
  return copy;
}
