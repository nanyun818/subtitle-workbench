import { describe, expect, it } from 'vitest';
import { DEMO_DURATION_SEC, generateDemoAudioSamples } from '../src/core/demoMedia';
import {
  buildWaveformPeaks,
  encodeMonoWav,
  snapTimeToSpeechBoundary,
} from '../src/core/waveform';

describe('waveform peaks, speech snapping & WAV encoder', () => {
  it('extracts valid min/max/RMS peak buckets from PCM data', () => {
    const sr = 8000;
    const samples = new Float32Array(sr * 2); // 2 seconds
    for (let i = sr; i < sr * 2; i += 1) {
      samples[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr);
    }

    const peaks = buildWaveformPeaks(samples, sr, 50);
    expect(peaks.durationSec).toBeCloseTo(2, 2);
    expect(peaks.rms.length).toBe(100);
    // First second silent, second second active
    expect(peaks.rms[10]).toBeLessThan(0.01);
    expect(peaks.rms[75]).toBeGreaterThan(0.25);

    const snappedOnset = snapTimeToSpeechBoundary(peaks, 850, 'onset', 400, 0.1);
    expect(snappedOnset).toBeGreaterThanOrEqual(960);
    expect(snappedOnset).toBeLessThanOrEqual(1060);
  });

  it('encodes valid 16-bit PCM RIFF/WAVE binary headers', () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const buf = encodeMonoWav(samples, 22050);
    const view = new DataView(buf);
    const magic = String.fromCharCode(
      view.getUint8(0),
      view.getUint8(1),
      view.getUint8(2),
      view.getUint8(3),
    );
    const wave = String.fromCharCode(
      view.getUint8(8),
      view.getUint8(9),
      view.getUint8(10),
      view.getUint8(11),
    );
    expect(magic).toBe('RIFF');
    expect(wave).toBe('WAVE');
    expect(view.getUint32(24, true)).toBe(22050);
    expect(view.getUint16(34, true)).toBe(16);
    expect(buf.byteLength).toBe(44 + samples.length * 2);
  });

  it('generates deterministic playable demo audio synchronized to demo duration', () => {
    const demo = generateDemoAudioSamples(11025);
    expect(demo.peaks.durationSec).toBeCloseTo(DEMO_DURATION_SEC, 1);
    expect(demo.wavBuffer.byteLength).toBeGreaterThan(44);
    // Ensure speech bursts produce meaningful energy peaks
    let maxRms = 0;
    for (let i = 0; i < demo.peaks.rms.length; i += 1) {
      if (demo.peaks.rms[i] > maxRms) maxRms = demo.peaks.rms[i];
    }
    expect(maxRms).toBeGreaterThan(0.12);
  });
});
