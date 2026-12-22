import type { WaveformPeaks } from './types';

/**
 * Downsamples mono PCM samples into min/max/RMS peak buckets for smooth Canvas waveform rendering.
 */
export function buildWaveformPeaks(
  samples: Float32Array,
  sampleRate: number,
  bucketsPerSecond = 100,
): WaveformPeaks {
  const durationSec = sampleRate > 0 ? samples.length / sampleRate : 0;
  const totalBuckets = Math.max(1, Math.ceil(durationSec * bucketsPerSecond));
  const samplesPerBucket = Math.max(1, samples.length / totalBuckets);

  const min = new Float32Array(totalBuckets);
  const max = new Float32Array(totalBuckets);
  const rms = new Float32Array(totalBuckets);

  for (let b = 0; b < totalBuckets; b += 1) {
    const start = Math.floor(b * samplesPerBucket);
    const end = Math.min(samples.length, Math.floor((b + 1) * samplesPerBucket));
    if (start >= end) continue;

    let lo = 1;
    let hi = -1;
    let sqSum = 0;
    const count = end - start;

    for (let i = start; i < end; i += 1) {
      const v = samples[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      sqSum += v * v;
    }

    min[b] = lo;
    max[b] = hi;
    rms[b] = Math.sqrt(sqSum / count);
  }

  return {
    sampleRate,
    durationSec,
    bucketsPerSecond,
    min,
    max,
    rms,
  };
}

/**
 * Finds the closest speech energy boundary (onset or offset) within a search window
 * so users can snap cue edges tightly to spoken phrases on the waveform.
 */
export function snapTimeToSpeechBoundary(
  peaks: WaveformPeaks,
  targetMs: number,
  mode: 'onset' | 'offset',
  searchWindowMs = 600,
  rmsThreshold = 0.08,
): number {
  const totalBuckets = peaks.rms.length;
  if (totalBuckets === 0) return targetMs;

  const centerBucket = Math.round((targetMs / 1000) * peaks.bucketsPerSecond);
  const radius = Math.max(1, Math.round((searchWindowMs / 1000) * peaks.bucketsPerSecond));
  const lo = Math.max(1, centerBucket - radius);
  const hi = Math.min(totalBuckets - 2, centerBucket + radius);

  let bestBucket = centerBucket;
  let bestDistance = Infinity;

  for (let b = lo; b <= hi; b += 1) {
    const prev = peaks.rms[b - 1];
    const cur = peaks.rms[b];
    const isTransition =
      mode === 'onset'
        ? prev < rmsThreshold && cur >= rmsThreshold
        : prev >= rmsThreshold && cur < rmsThreshold;

    if (isTransition) {
      const dist = Math.abs(b - centerBucket);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestBucket = b;
      }
    }
  }

  return Math.max(0, Math.round((bestBucket / peaks.bucketsPerSecond) * 1000));
}

/**
 * Encodes mono Float32Array PCM samples [-1, 1] into a standard 16-bit PCM RIFF/WAVE binary buffer.
 */
export function encodeMonoWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return buffer;
}
