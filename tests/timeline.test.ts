import { describe, expect, it } from 'vitest';
import {
  convertFrameRate,
  insertCueAt,
  mergeCueWithNext,
  shiftCueTimings,
  splitCueAtTime,
  syncTwoPointDrift,
} from '../src/core/timeline';
import type { SubtitleCue } from '../src/core/types';

const SAMPLE_CUES: SubtitleCue[] = [
  {
    id: 'a',
    startMs: 1000,
    endMs: 4000,
    text: 'First half of sentence. Second half here.',
    secondaryText: '前半句内容。后半句内容。',
  },
  {
    id: 'b',
    startMs: 5000,
    endMs: 8000,
    text: 'Next line',
    secondaryText: '下一行字幕',
  },
];

describe('timeline operations', () => {
  it('shifts timings forward and clamps negative starts at 0', () => {
    const plus = shiftCueTimings(SAMPLE_CUES, 500);
    expect(plus[0].startMs).toBe(1500);
    expect(plus[0].endMs).toBe(4500);

    const minus = shiftCueTimings(SAMPLE_CUES, -2000);
    expect(minus[0].startMs).toBe(0);
    expect(minus[0].endMs).toBe(3000);
  });

  it('converts framerates accurately (23.976 -> 25 fps)', () => {
    const converted = convertFrameRate(SAMPLE_CUES, 23.976, 25);
    expect(converted[0].startMs).toBe(Math.round((1000 * 23.976) / 25));
    expect(converted[1].endMs).toBe(Math.round((8000 * 23.976) / 25));
  });

  it('applies two-point affine drift resync accurately', () => {
    const synced = syncTwoPointDrift(SAMPLE_CUES, 1000, 2000, 8000, 16000);
    // scale = 14000 / 7000 = 2.0
    expect(synced[0].startMs).toBe(2000);
    expect(synced[0].endMs).toBe(8000);
    expect(synced[1].endMs).toBe(16000);
  });

  it('splits a cue proportionally at playhead across both bilingual tracks', () => {
    const { cues, newCueId } = splitCueAtTime(SAMPLE_CUES, 'a', 2500, 60);
    expect(newCueId).not.toBeNull();
    expect(cues).toHaveLength(3);
    expect(cues[0].endMs).toBe(2470);
    expect(cues[1].startMs).toBe(2530);
    expect(cues[0].text.length).toBeGreaterThan(0);
    expect(cues[1].text.length).toBeGreaterThan(0);
    expect(cues[0].secondaryText).toBeTruthy();
    expect(cues[1].secondaryText).toBeTruthy();
  });

  it('merges adjacent cues and inserts new cues without colliding with next cue', () => {
    const merged = mergeCueWithNext(SAMPLE_CUES, 'a');
    expect(merged).toHaveLength(1);
    expect(merged[0].startMs).toBe(1000);
    expect(merged[0].endMs).toBe(8000);
    expect(merged[0].text).toContain('Next line');

    const { cues, created } = insertCueAt(SAMPLE_CUES, 4200, 2000);
    expect(cues).toHaveLength(3);
    expect(created.startMs).toBe(4200);
    expect(created.endMs).toBe(4920); // respects 80ms gap before cue 'b' at 5000ms
  });
});
