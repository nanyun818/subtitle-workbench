import {
  formatAssTimecode,
  formatSrtTimecode,
  formatVttTimecode,
  parseTimecodeToMs,
} from './timecode';
import type { ExportOptions, SubtitleCue, SubtitleFormat } from './types';

let cueCounter = 1;

export function createCueId(prefix = 'cue'): string {
  cueCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${cueCounter.toString(36)}`;
}

export function stripBomAndNormalize(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

export function detectSubtitleFormat(content: string, filename?: string): SubtitleFormat {
  if (filename) {
    const lower = filename.toLowerCase();
    if (lower.endsWith('.ass') || lower.endsWith('.ssa')) return 'ass';
    if (lower.endsWith('.vtt')) return 'vtt';
    if (lower.endsWith('.srt')) return 'srt';
  }

  const clean = stripBomAndNormalize(content).trimStart();
  if (/^WEBVTT\b/i.test(clean)) return 'vtt';
  if (/^\[Script Info\]/im.test(clean) || /^Dialogue\s*:/im.test(clean)) return 'ass';
  return 'srt';
}

export function parseSrt(raw: string): SubtitleCue[] {
  const normalized = stripBomAndNormalize(raw).trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l, idx) => !(idx === 0 && l.trim() === ''));

    if (lines.length === 0) continue;

    let timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;

    const timeLine = lines[timeLineIdx];
    const parts = timeLine.split('-->');
    if (parts.length < 2) continue;

    const startMs = parseTimecodeToMs(parts[0].trim());
    const endToken = parts[1].trim().split(/\s+/)[0] ?? '';
    const endMs = parseTimecodeToMs(endToken);
    if (startMs === null || endMs === null) continue;

    const textLines = lines.slice(timeLineIdx + 1);
    const text = textLines.join('\n').trim();

    cues.push({
      id: createCueId('srt'),
      startMs,
      endMs,
      text,
    });
  }

  return cues;
}

export function parseVtt(raw: string): SubtitleCue[] {
  const normalized = stripBomAndNormalize(raw).trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    if (/^WEBVTT\b/i.test(trimmed)) continue;
    if (/^(NOTE|STYLE|REGION)\b/i.test(trimmed)) continue;

    const lines = block.split('\n').map((l) => l.trimEnd());
    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;

    const parts = lines[timeLineIdx].split('-->');
    if (parts.length < 2) continue;

    const startMs = parseTimecodeToMs(parts[0].trim());
    const endToken = parts[1].trim().split(/\s+/)[0] ?? '';
    const endMs = parseTimecodeToMs(endToken);
    if (startMs === null || endMs === null) continue;

    const text = lines
      .slice(timeLineIdx + 1)
      .join('\n')
      .replace(/<\/?c(?:\.[^>]*)?>/g, '')
      .trim();

    cues.push({
      id: createCueId('vtt'),
      startMs,
      endMs,
      text,
    });
  }

  return cues;
}

function cleanAssText(rawText: string): string {
  return rawText
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\N/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .trim();
}

export function parseAss(raw: string): SubtitleCue[] {
  const normalized = stripBomAndNormalize(raw);
  const lines = normalized.split('\n');

  let formatFields = [
    'Layer',
    'Start',
    'End',
    'Style',
    'Name',
    'MarginL',
    'MarginR',
    'MarginV',
    'Effect',
    'Text',
  ];
  let inEvents = false;
  const cues: SubtitleCue[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) continue;

    if (/^\[Events\]$/i.test(line)) {
      inEvents = true;
      continue;
    }
    if (line.startsWith('[') && line.endsWith(']')) {
      inEvents = false;
      continue;
    }

    if (inEvents && /^Format\s*:/i.test(line)) {
      formatFields = line
        .replace(/^Format\s*:/i, '')
        .split(',')
        .map((f) => f.trim());
      continue;
    }

    if (/^Dialogue\s*:/i.test(line)) {
      const payload = line.replace(/^Dialogue\s*:/i, '').trim();
      const fieldCount = formatFields.length;
      const parts: string[] = [];
      let cursor = 0;

      for (let i = 0; i < fieldCount - 1; i += 1) {
        const commaIdx = payload.indexOf(',', cursor);
        if (commaIdx === -1) break;
        parts.push(payload.slice(cursor, commaIdx).trim());
        cursor = commaIdx + 1;
      }
      parts.push(payload.slice(cursor));

      const startIdx = formatFields.findIndex((f) => f.toLowerCase() === 'start');
      const endIdx = formatFields.findIndex((f) => f.toLowerCase() === 'end');
      const styleIdx = formatFields.findIndex((f) => f.toLowerCase() === 'style');
      const nameIdx = formatFields.findIndex((f) => f.toLowerCase() === 'name');
      const textIdx = formatFields.findIndex((f) => f.toLowerCase() === 'text');

      const startMs = parseTimecodeToMs(parts[startIdx] ?? '');
      const endMs = parseTimecodeToMs(parts[endIdx] ?? '');
      if (startMs === null || endMs === null) continue;

      const text = cleanAssText(parts[textIdx] ?? '');
      const style = parts[styleIdx] || undefined;
      const speaker = parts[nameIdx] || undefined;

      cues.push({
        id: createCueId('ass'),
        startMs,
        endMs,
        text,
        style,
        speaker,
      });
    }
  }

  return cues;
}

export function parseSubtitles(
  raw: string,
  filename?: string,
): { format: SubtitleFormat; cues: SubtitleCue[] } {
  const format = detectSubtitleFormat(raw, filename);
  if (format === 'vtt') return { format, cues: parseVtt(raw) };
  if (format === 'ass') return { format, cues: parseAss(raw) };
  return { format, cues: parseSrt(raw) };
}

function composeCueText(cue: SubtitleCue, layout: ExportOptions['bilingualLayout']): string {
  const primary = cue.text.trim();
  const secondary = (cue.secondaryText ?? '').trim();

  if (layout === 'primary-only') return primary;
  if (layout === 'secondary-only') return secondary || primary;
  if (!secondary) return primary;
  if (!primary) return secondary;
  return layout === 'secondary-top' ? `${secondary}\n${primary}` : `${primary}\n${secondary}`;
}

export function serializeSrt(cues: SubtitleCue[], options: Omit<ExportOptions, 'format'>): string {
  const sorted = [...cues].sort((a, b) => a.startMs - b.startMs);
  return (
    sorted
      .map((cue, idx) => {
        const body = composeCueText(cue, options.bilingualLayout);
        return `${idx + 1}\n${formatSrtTimecode(cue.startMs)} --> ${formatSrtTimecode(cue.endMs)}\n${body}`;
      })
      .join('\n\n') + (sorted.length > 0 ? '\n' : '')
  );
}

export function serializeVtt(cues: SubtitleCue[], options: Omit<ExportOptions, 'format'>): string {
  const sorted = [...cues].sort((a, b) => a.startMs - b.startMs);
  const blocks = sorted.map((cue, idx) => {
    const body = composeCueText(cue, options.bilingualLayout);
    return `${idx + 1}\n${formatVttTimecode(cue.startMs)} --> ${formatVttTimecode(cue.endMs)}\n${body}`;
  });
  return `WEBVTT\n\n${blocks.join('\n\n')}${blocks.length > 0 ? '\n' : ''}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\n/g, '\\N');
}

export function serializeAss(cues: SubtitleCue[], options: Omit<ExportOptions, 'format'>): string {
  const title = options.assTitle || 'Subtitle Workbench Export';
  const playResX = options.assPlayResX ?? 1920;
  const playResY = options.assPlayResY ?? 1080;
  const primaryFont = options.assPrimaryFont || 'Inter';
  const secondaryFont = options.assSecondaryFont || 'Noto Sans SC';

  const header = [
    '[Script Info]',
    `Title: ${title}`,
    'ScriptType: v4.00+',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    `PlayResX: ${playResX}`,
    `PlayResY: ${playResY}`,
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${primaryFont},54,&H00FFFFFF,&H0000FFFF,&H00121826,&H80000000,-1,0,0,0,100,100,0,0,1,2.4,1.2,2,60,60,48,1`,
    `Style: Secondary,${secondaryFont},44,&H00A5F3FC,&H0000FFFF,&H000F172A,&H80000000,0,0,0,0,100,100,0,0,1,2.0,1.0,2,60,60,112,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const sorted = [...cues].sort((a, b) => a.startMs - b.startMs);
  const events: string[] = [];

  for (const cue of sorted) {
    const start = formatAssTimecode(cue.startMs);
    const end = formatAssTimecode(cue.endMs);
    const speaker = (cue.speaker ?? '').replace(/,/g, ' ');
    const primary = cue.text.trim();
    const secondary = (cue.secondaryText ?? '').trim();

    if (options.bilingualLayout === 'primary-only') {
      if (primary) {
        events.push(`Dialogue: 0,${start},${end},Default,${speaker},0,0,0,,${escapeAssText(primary)}`);
      }
    } else if (options.bilingualLayout === 'secondary-only') {
      const target = secondary || primary;
      if (target) {
        events.push(`Dialogue: 0,${start},${end},Secondary,${speaker},0,0,0,,${escapeAssText(target)}`);
      }
    } else if (options.bilingualLayout === 'secondary-top') {
      if (secondary) {
        events.push(`Dialogue: 0,${start},${end},Secondary,${speaker},0,0,0,,${escapeAssText(secondary)}`);
      }
      if (primary) {
        events.push(`Dialogue: 0,${start},${end},Default,${speaker},0,0,0,,${escapeAssText(primary)}`);
      }
    } else {
      if (primary) {
        events.push(`Dialogue: 0,${start},${end},Default,${speaker},0,0,0,,${escapeAssText(primary)}`);
      }
      if (secondary) {
        events.push(`Dialogue: 0,${start},${end},Secondary,${speaker},0,0,0,,${escapeAssText(secondary)}`);
      }
    }
  }

  return `${header.join('\n')}\n${events.join('\n')}\n`;
}

export function serializeSubtitles(cues: SubtitleCue[], options: ExportOptions): string {
  const { format, ...rest } = options;
  if (format === 'vtt') return serializeVtt(cues, rest);
  if (format === 'ass') return serializeAss(cues, rest);
  return serializeSrt(cues, rest);
}
