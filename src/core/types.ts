import { z } from 'zod';

export const SubtitleFormatSchema = z.enum(['srt', 'vtt', 'ass']);
export type SubtitleFormat = z.infer<typeof SubtitleFormatSchema>;

export const SubtitleCueSchema = z.object({
  id: z.string().min(1),
  startMs: z.number().int().min(0),
  endMs: z.number().int().min(0),
  text: z.string(),
  secondaryText: z.string().optional(),
  style: z.string().optional(),
  speaker: z.string().optional(),
});

export type SubtitleCue = z.infer<typeof SubtitleCueSchema>;

export const QaPresetNameSchema = z.enum(['netflix', 'bbc', 'ted', 'cjk-broadcast', 'custom']);
export type QaPresetName = z.infer<typeof QaPresetNameSchema>;

export const QaRulesSchema = z.object({
  preset: QaPresetNameSchema,
  maxCps: z.number().min(8).max(40),
  cjkCharWeight: z.number().min(1).max(3),
  maxCharsPerLine: z.number().int().min(16).max(80),
  maxLines: z.number().int().min(1).max(4),
  minDurationMs: z.number().int().min(200).max(3000),
  maxDurationMs: z.number().int().min(2000).max(15000),
  minGapMs: z.number().int().min(0).max(500),
  snapMicroGapBelowMs: z.number().int().min(0).max(500),
});

export type QaRules = z.infer<typeof QaRulesSchema>;

export type QaSeverity = 'error' | 'warning';

export type QaIssueCode =
  | 'INVALID_RANGE'
  | 'EMPTY_TEXT'
  | 'OVERLAP'
  | 'TOO_SHORT'
  | 'TOO_LONG'
  | 'HIGH_CPS'
  | 'LINE_TOO_LONG'
  | 'TOO_MANY_LINES'
  | 'MICRO_GAP';

export interface QaIssue {
  id: string;
  cueId: string;
  cueIndex: number;
  code: QaIssueCode;
  severity: QaSeverity;
  message: string;
  detail: string;
  autoFixable: boolean;
}

export interface CueMetrics {
  durationMs: number;
  weightedChars: number;
  cps: number;
  lineCount: number;
  maxLineWidth: number;
}

export interface QaReport {
  issues: QaIssue[];
  errorCount: number;
  warningCount: number;
  healthScore: number;
  metricsByCueId: Record<string, CueMetrics>;
}

export const BilingualLayoutSchema = z.enum([
  'primary-top',
  'secondary-top',
  'primary-only',
  'secondary-only',
]);
export type BilingualLayout = z.infer<typeof BilingualLayoutSchema>;

export interface ExportOptions {
  format: SubtitleFormat;
  bilingualLayout: BilingualLayout;
  assTitle?: string;
  assPrimaryFont?: string;
  assSecondaryFont?: string;
  assPlayResX?: number;
  assPlayResY?: number;
}

export interface WaveformPeaks {
  sampleRate: number;
  durationSec: number;
  bucketsPerSecond: number;
  min: Float32Array;
  max: Float32Array;
  rms: Float32Array;
}

export interface AlignmentSummary {
  matchedCount: number;
  unmatchedSecondaryCount: number;
  averageIoU: number;
  cues: SubtitleCue[];
}
