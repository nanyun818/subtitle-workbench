import { buildWaveformPeaks, encodeMonoWav } from './waveform';
import type { SubtitleCue, WaveformPeaks } from './types';

/**
 * Built-in demo script with realistic broadcast QA flaws (an overlap, an overly long single line,
 * a high-CPS cue, and a tight micro-gap) so users can experience waveform dragging, QA auto-repair,
 * and bilingual alignment immediately with zero uploads or API keys.
 */
export const DEMO_PRIMARY_CUES: SubtitleCue[] = [
  {
    id: 'demo-1',
    startMs: 450,
    endMs: 3650,
    text: 'Welcome to Subtitle Workbench, a browser-native waveform timing studio.',
    speaker: 'Host',
  },
  {
    id: 'demo-2',
    startMs: 3420, // Intentional 230ms overlap with demo-1!
    endMs: 6550,
    text: 'Every audio peak is decoded locally with Web Audio so private footage never leaves your device.',
    speaker: 'Host',
  },
  {
    id: 'demo-3',
    startMs: 6600, // Intentional 50ms micro-gap (< 83ms Netflix rule)
    endMs: 9200,
    text: 'Drag any cue boundary directly on the canvas\nto lock dialogue tightly to speech onsets.',
    speaker: 'Host',
  },
  {
    id: 'demo-4',
    startMs: 9850,
    endMs: 11450, // Intentional high CPS (~29 CPS) with trailing silence available
    text: 'Broadcast QA flags overlaps, reading speed, and unbalanced line breaks instantly.',
    speaker: 'Narrator',
  },
  {
    id: 'demo-5',
    startMs: 13200,
    endMs: 16400,
    text: 'Import a second subtitle track to align bilingual\nEnglish and Chinese lines via Temporal IoU.',
    speaker: 'Narrator',
  },
  {
    id: 'demo-6',
    startMs: 17100,
    endMs: 20400,
    text: 'Need framerate sync? Shift offsets or stretch\n23.976 to 25 fps in a single click.',
    speaker: 'Host',
  },
  {
    id: 'demo-7',
    startMs: 21150,
    endMs: 24350,
    text: 'Export production-ready SRT, WebVTT, or dual-style\nASS scripts straight from your browser.',
    speaker: 'Host',
  },
];

export const DEMO_SECONDARY_ZH_SRT = `1
00:00:00,520 --> 00:00:03,600
欢迎使用 Subtitle Workbench，本地浏览器声波字幕精校工作台。

2
00:00:03,500 --> 00:00:06,520
所有音频峰值均通过 Web Audio 本地解码，私有素材零上传。

3
00:00:06,640 --> 00:00:09,180
在画布上直接拖拽字幕边缘，将时间轴精准对齐到语音起止点。

4
00:00:09,900 --> 00:00:12,300
广播级质检引擎实时标出时间重叠、超速语速与超长断行。

5
00:00:13,250 --> 00:00:16,380
导入第二语种轨道即可基于时间交并比自动对齐中英双语字幕。

6
00:00:17,150 --> 00:00:20,350
支持全局时间平移与 23.976 至 25 帧率线性漂移校准。

7
00:00:21,200 --> 00:00:24,300
一键导出标准 SRT、WebVTT 或带双轨样式的 ASS 字幕文件。
`;

export const DEMO_DURATION_SEC = 25.5;

/**
 * Generates a realistic, pleasant speech-cadence synthetic audio track whose syllable bursts
 * line up closely with the demo cues, creating rich visible waveform envelopes and playable audio.
 */
export function generateDemoAudioSamples(sampleRate = 22050): {
  samples: Float32Array;
  peaks: WaveformPeaks;
  wavBuffer: ArrayBuffer;
} {
  const totalSamples = Math.floor(DEMO_DURATION_SEC * sampleRate);
  const samples = new Float32Array(totalSamples);

  // Subtle warm studio noise floor (deterministic LCG so tests are repeatable)
  let seed = 0x51a7c3;
  const nextRand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 0xffffffff - 0.5;
  };

  // Speech phrases aligned with ideal cue windows (note cue 1 & 2 overlap in raw demo cues)
  const speechWindows: Array<{ start: number; end: number; baseFreq: number; syllables: number }> = [
    { start: 0.48, end: 3.32, baseFreq: 165, syllables: 10 },
    { start: 3.55, end: 6.45, baseFreq: 180, syllables: 12 },
    { start: 6.72, end: 9.15, baseFreq: 158, syllables: 9 },
    { start: 9.88, end: 12.45, baseFreq: 205, syllables: 11 },
    { start: 13.25, end: 16.32, baseFreq: 192, syllables: 12 },
    { start: 17.14, end: 20.32, baseFreq: 170, syllables: 11 },
    { start: 21.18, end: 24.28, baseFreq: 176, syllables: 11 },
  ];

  // Fill soft ambient bed
  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const pad = 0.012 * Math.sin(2 * Math.PI * 110 * t) + 0.008 * Math.sin(2 * Math.PI * 165 * t);
    samples[i] = pad + nextRand() * 0.006;
  }

  // Synthesize warm formant-like syllable pulses inside each speech window
  for (const win of speechWindows) {
    const startIdx = Math.floor(win.start * sampleRate);
    const endIdx = Math.min(totalSamples, Math.floor(win.end * sampleRate));
    const span = Math.max(1, endIdx - startIdx);

    for (let i = startIdx; i < endIdx; i += 1) {
      const localPos = (i - startIdx) / span; // 0..1
      const t = i / sampleRate;

      // Phrase envelope (smooth attack & release)
      const phraseEnv = Math.sin(Math.PI * Math.min(1, localPos * 8)) *
        Math.sin(Math.PI * Math.min(1, (1 - localPos) * 8));
      const smoothPhrase = Math.min(1, localPos * 14) * Math.min(1, (1 - localPos) * 12);

      // Syllable rhythm modulation
      const syllPhase = localPos * win.syllables * Math.PI;
      const syllableEnv = Math.pow(Math.abs(Math.sin(syllPhase)), 0.75);
      const emphasis = 0.65 + 0.35 * Math.sin(localPos * Math.PI * 3.2);

      // Pitch intonation contour (gentle rise and fall)
      const f0 = win.baseFreq * (1 + 0.14 * Math.sin(localPos * Math.PI * 2.1));
      const harmonic =
        0.55 * Math.sin(2 * Math.PI * f0 * t) +
        0.28 * Math.sin(2 * Math.PI * f0 * 2.0 * t + 0.4) +
        0.14 * Math.sin(2 * Math.PI * f0 * 3.0 * t + 0.9) +
        0.07 * Math.sin(2 * Math.PI * f0 * 5.0 * t);

      const amp = 0.46 * smoothPhrase * (0.2 + 0.8 * syllableEnv) * emphasis;
      const breath = nextRand() * 0.025 * Math.max(0, phraseEnv);
      samples[i] = Math.max(-0.95, Math.min(0.95, samples[i] + harmonic * amp + breath));
    }
  }

  const peaks = buildWaveformPeaks(samples, sampleRate, 100);
  const wavBuffer = encodeMonoWav(samples, sampleRate);
  return { samples, peaks, wavBuffer };
}
