import { describe, expect, it } from 'vitest';
import {
  alignBilingualTracks,
  clearSecondaryTrack,
  computeTemporalIoU,
  swapBilingualTracks,
} from '../src/core/bilingual';
import { DEMO_PRIMARY_CUES, DEMO_SECONDARY_ZH_SRT } from '../src/core/demoMedia';
import { parseSrt } from '../src/core/formats';

describe('bilingual Temporal IoU aligner', () => {
  it('computes exact temporal Intersection-over-Union', () => {
    expect(computeTemporalIoU(1000, 3000, 1000, 3000)).toBe(1);
    expect(computeTemporalIoU(1000, 3000, 2000, 4000)).toBeCloseTo(1 / 3, 5);
    expect(computeTemporalIoU(1000, 2000, 3000, 4000)).toBe(0);
  });

  it('aligns all 7 built-in Chinese cues onto the English demo timeline with high IoU', () => {
    const zhCues = parseSrt(DEMO_SECONDARY_ZH_SRT);
    const result = alignBilingualTracks(DEMO_PRIMARY_CUES, zhCues);

    expect(result.matchedCount).toBe(DEMO_PRIMARY_CUES.length);
    expect(result.unmatchedSecondaryCount).toBe(0);
    expect(result.averageIoU).toBeGreaterThan(0.75);
    expect(result.cues[0].secondaryText).toContain('Subtitle Workbench');
  });

  it('swaps and clears secondary tracks cleanly', () => {
    const zhCues = parseSrt(DEMO_SECONDARY_ZH_SRT);
    const aligned = alignBilingualTracks(DEMO_PRIMARY_CUES, zhCues).cues;

    const swapped = swapBilingualTracks(aligned);
    expect(swapped[0].text).toContain('欢迎使用');
    expect(swapped[0].secondaryText).toContain('Welcome to Subtitle Workbench');

    const cleared = clearSecondaryTrack(swapped);
    expect(cleared.every((c) => c.secondaryText === undefined)).toBe(true);
  });
});
