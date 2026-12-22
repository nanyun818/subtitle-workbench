import { describe, expect, it } from 'vitest';
import {
  analyzeSubtitles,
  autoRepairSubtitles,
  fixSingleIssue,
  measureLineWidth,
  QA_PRESETS,
  smartWrapText,
} from '../src/core/diagnostics';
import { DEMO_PRIMARY_CUES } from '../src/core/demoMedia';

describe('broadcast QA diagnostics & auto-repair', () => {
  it('measures CJK characters with broadcast visual width weighting', () => {
    expect(measureLineWidth('Hello', 1.75)).toBe(5);
    expect(measureLineWidth('你好世界', 1.75)).toBe(7);
  });

  it('smart-wraps long single lines symmetrically near punctuation or spaces', () => {
    const longLine =
      'Every audio peak is decoded locally with Web Audio so private footage never leaves your device.';
    const wrapped = smartWrapText(longLine, 42, 2, 1.75);
    const lines = wrapped.split('\n');
    expect(lines).toHaveLength(2);
    expect(Math.abs(lines[0].length - lines[1].length)).toBeLessThan(16);

    const longCjk = '所有音频峰值均通过本地浏览器解码处理，绝对不会向任何远程服务器上传私有视频素材。';
    const wrappedCjk = smartWrapText(longCjk, 42, 2, 1.75);
    expect(wrappedCjk.split('\n')).toHaveLength(2);
  });

  it('detects overlap, micro-gap, high CPS, and long line in built-in demo script', () => {
    const report = analyzeSubtitles(DEMO_PRIMARY_CUES, QA_PRESETS.netflix);
    const codes = new Set(report.issues.map((i) => i.code));
    expect(codes.has('OVERLAP')).toBe(true);
    expect(codes.has('MICRO_GAP')).toBe(true);
    expect(codes.has('HIGH_CPS')).toBe(true);
    expect(codes.has('LINE_TOO_LONG')).toBe(true);
    expect(report.healthScore).toBeLessThan(90);
  });

  it('auto-repair eliminates overlaps, micro-gaps, and boosts QA health score', () => {
    const before = analyzeSubtitles(DEMO_PRIMARY_CUES, QA_PRESETS.netflix);
    const { cues: repaired, fixedCount } = autoRepairSubtitles(
      DEMO_PRIMARY_CUES,
      QA_PRESETS.netflix,
      25500,
    );
    const after = analyzeSubtitles(repaired, QA_PRESETS.netflix);

    expect(fixedCount).toBeGreaterThan(0);
    expect(after.errorCount).toBe(0);
    expect(after.issues.filter((i) => i.code === 'OVERLAP')).toHaveLength(0);
    expect(after.issues.filter((i) => i.code === 'MICRO_GAP')).toHaveLength(0);
    expect(after.healthScore).toBeGreaterThan(before.healthScore);
  });

  it('supports targeted single-issue repair', () => {
    const report = analyzeSubtitles(DEMO_PRIMARY_CUES, QA_PRESETS.netflix);
    const overlapIssue = report.issues.find((i) => i.code === 'OVERLAP');
    expect(overlapIssue).toBeDefined();

    const updated = fixSingleIssue(DEMO_PRIMARY_CUES, overlapIssue!, QA_PRESETS.netflix);
    const nextReport = analyzeSubtitles(updated, QA_PRESETS.netflix);
    expect(nextReport.issues.filter((i) => i.code === 'OVERLAP')).toHaveLength(0);
  });
});
