import { describe, expect, it } from 'vitest';
import {
  detectSubtitleFormat,
  parseAss,
  parseSrt,
  parseSubtitles,
  parseVtt,
  serializeSubtitles,
} from '../src/core/formats';
import {
  formatAssTimecode,
  formatSrtTimecode,
  formatVttTimecode,
  parseTimecodeToMs,
  snapToFrameMs,
} from '../src/core/timecode';

describe('timecode utilities', () => {
  it('parses SRT, VTT short/long, and ASS timecodes accurately', () => {
    expect(parseTimecodeToMs('00:01:23,456')).toBe(83456);
    expect(parseTimecodeToMs('01:23.456')).toBe(83456);
    expect(parseTimecodeToMs('1:02:03.45')).toBe(3723450);
    expect(parseTimecodeToMs('invalid')).toBeNull();
  });

  it('formats timecodes across SRT, VTT, and ASS', () => {
    expect(formatSrtTimecode(83456)).toBe('00:01:23,456');
    expect(formatVttTimecode(83456)).toBe('00:01:23.456');
    expect(formatAssTimecode(3723454)).toBe('1:02:03.45');
  });

  it('snaps timestamps cleanly to frame boundaries', () => {
    expect(snapToFrameMs(1010, 25)).toBe(1000);
    expect(snapToFrameMs(1030, 25)).toBe(1040);
  });
});

describe('multi-format subtitle parser & serializer', () => {
  it('auto-detects SRT, VTT, and ASS from content and filenames', () => {
    expect(detectSubtitleFormat('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHi')).toBe('vtt');
    expect(detectSubtitleFormat('[Script Info]\nTitle: Demo')).toBe('ass');
    expect(detectSubtitleFormat('1\n00:00:01,000 --> 00:00:02,000\nHello')).toBe('srt');
    expect(detectSubtitleFormat('anything', 'episode.ass')).toBe('ass');
  });

  it('parses SRT with BOM, CRLF, and multi-line cues', () => {
    const raw =
      '\uFEFF1\r\n00:00:01,250 --> 00:00:03,750\r\nLine one\r\nLine two\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,500\r\nSecond cue\r\n';
    const cues = parseSrt(raw);
    expect(cues).toHaveLength(2);
    expect(cues[0].startMs).toBe(1250);
    expect(cues[0].endMs).toBe(3750);
    expect(cues[0].text).toBe('Line one\nLine two');
    expect(cues[1].text).toBe('Second cue');
  });

  it('parses WebVTT with NOTE blocks, cue settings, and short timestamps', () => {
    const raw = `WEBVTT

NOTE This comment should be ignored

intro
00:01.500 --> 00:04.250 align:start position:10%
<c.cyan>Hello</c> WebVTT!

00:05.000 --> 00:07.100
Second line`;
    const cues = parseVtt(raw);
    expect(cues).toHaveLength(2);
    expect(cues[0].startMs).toBe(1500);
    expect(cues[0].endMs).toBe(4250);
    expect(cues[0].text).toBe('Hello WebVTT!');
  });

  it('parses ASS Dialogue events with commas in text and strips override tags', () => {
    const raw = `[Script Info]
Title: Test
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.20,0:00:04.50,Default,Alice,0,0,0,,{\\an8}Hello, world!\\NSecond line`;
    const cues = parseAss(raw);
    expect(cues).toHaveLength(1);
    expect(cues[0].startMs).toBe(1200);
    expect(cues[0].endMs).toBe(4500);
    expect(cues[0].speaker).toBe('Alice');
    expect(cues[0].text).toBe('Hello, world!\nSecond line');
  });

  it('round-trips bilingual cues through SRT, VTT, and dual-style ASS export', () => {
    const sample = [
      {
        id: 'c1',
        startMs: 1000,
        endMs: 3500,
        text: 'Hello Studio',
        secondaryText: '你好工作台',
        speaker: 'Host',
      },
    ];

    const srt = serializeSubtitles(sample, { format: 'srt', bilingualLayout: 'primary-top' });
    expect(srt).toContain('00:00:01,000 --> 00:00:03,500');
    expect(srt).toContain('Hello Studio\n你好工作台');
    expect(parseSubtitles(srt, 'out.srt').cues[0].text).toBe('Hello Studio\n你好工作台');

    const vtt = serializeSubtitles(sample, { format: 'vtt', bilingualLayout: 'secondary-top' });
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('你好工作台\nHello Studio');

    const ass = serializeSubtitles(sample, { format: 'ass', bilingualLayout: 'primary-top' });
    expect(ass).toContain('Style: Default,');
    expect(ass).toContain('Style: Secondary,');
    expect(ass).toContain('Dialogue: 0,0:00:01.00,0:00:03.50,Default,Host,0,0,0,,Hello Studio');
    expect(ass).toContain('Dialogue: 0,0:00:01.00,0:00:03.50,Secondary,Host,0,0,0,,你好工作台');
    expect(parseAss(ass)).toHaveLength(2);
  });
});
