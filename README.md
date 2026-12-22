# Subtitle Workbench

> **Browser-native SRT / WebVTT / ASS waveform subtitle studio with draggable Canvas timing, speech-energy snapping, Temporal IoU bilingual track alignment, and broadcast QA auto-repair.**
>
> **浏览器全本地 SRT / WebVTT / ASS 音视频字幕声波精校与双语对齐工作台 —— 支持高分 Canvas 波形拖拽、语音能量自动吸附、时间交并比（IoU）中英双语轨道合并与广播级质检一键修复。**

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![React 19](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev/)
[![Vitest](https://img.shields.io/badge/Tests-25%20passed-10b981.svg)](https://vitest.dev/)

---

## Why Subtitle Workbench? / 为什么做它？

Editing subtitles for podcasts, tech talks, or bilingual videos usually forces a painful choice between heavy desktop tools and cloud editors that require uploading private footage. **Subtitle Workbench** runs 100% locally in your browser using the **Web Audio API** and **HTML5 Canvas**:

- **Instant Out-of-the-Box Studio Demo**：Opens with a procedurally synthesized 25.5s speech-cadence WAV audio track and a realistic documentary script containing intentional broadcast defects (time overlap, micro-gap, high CPS, long single line) plus a built-in Chinese translation track — no API keys or file uploads required to try every feature.
- **Drop Real Local Media & Subtitles**：Drag any local `.mp4` / `.webm` / `.wav` / `.mp3` / `.m4a` and `.srt` / `.vtt` / `.ass` file directly onto the window. Audio peaks are decoded in-memory via `AudioContext.decodeAudioData`.
- **Interactive High-DPI Canvas Waveform**：Zoom from 20px/s to 240px/s, scrub the playhead, drag cue edges to trim, drag cue bodies to slide, double-click empty space to add a cue, or click **Snap Speech** to lock boundaries onto actual RMS speech onset/offset energy.
- **Broadcast QA & Deterministic Auto-Repair**：Switch between **Netflix**, **BBC**, **TED**, **CJK Broadcast**, or **Custom** standards. Computes CJK-weighted CPS (Characters Per Second) and CPL (Characters Per Line), catches overlaps, micro-gaps, invalid ranges, and symmetrically wraps long lines near natural punctuation — with full **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`).
- **Temporal IoU Bilingual Track Aligner**：Import or paste a second language track to align bilingual subtitles automatically via Intersection-over-Union + midpoint proximity fallback, preview both tracks on the 16:9 Program Monitor, and export dual-style `.ass` (`Default` + `Secondary`), `.srt`, or `.vtt`.
- **Precision Timecode Calibration**：Global millisecond shifts, framerate conversion (`23.976` ↔ `24` ↔ `25` ↔ `29.97` ↔ `30` FPS), two-point linear drift stretching, cue splitting at playhead (`S`), and adjacent cue merging.

---

## Architecture / 核心架构

```mermaid
flowchart LR
    subgraph Input["Local Media & Subtitle Inputs (Zero Upload)"]
        M["Audio / Video File\n(WAV/MP3/MP4/WebM)\nor Built-in Demo WAV"]
        S1["Primary Subtitles\n(SRT / WebVTT / ASS)"]
        S2["Secondary Language Track\n(SRT / WebVTT / ASS)"]
    end

    subgraph Engine["TypeScript Core Engine (src/core)"]
        WA["Web Audio Decoder &\nPeak Pyramid (min/max/RMS)"]
        FP["Multi-Format Parser &\nStyled Serializer"]
        BI["Bilingual Aligner\n(Temporal IoU + Proximity)"]
        QA["Broadcast QA Engine\n(CJK CPS/CPL, Smart Wrap, Auto-Fix)"]
        TL["Timeline Ops\n(Shift, FPS, 2-Point Drift, Split/Merge)"]
    end

    subgraph Studio["React 19 Studio UI (src/components)"]
        PM["16:9 Program Monitor &\nDual-Track Overlay"]
        WC["High-DPI Canvas Waveform\n(Drag Edges / Speech Snap)"]
        CL["Inline Bilingual Cue Editor &\nUndo/Redo History"]
        IN["Inspector\n(QA / Bilingual / Sync / Keys)"]
    end

    subgraph Export["Production Export"]
        OUT["Download .SRT / .VTT /\nDual-Style .ASS"]
    end

    M --> WA --> WC
    M --> PM
    S1 --> FP --> CL
    S2 --> FP --> BI --> CL
    CL <--> QA
    CL <--> TL
    CL <--> WC
    CL --> PM
    QA --> IN
    BI --> IN
    TL --> IN
    CL --> FP --> OUT
```

---

## Quick Start / 快速开始

### Prerequisites
- Node.js `>= 20`
- `pnpm` (recommended) or `npm`

### Run Locally

```bash
git clone https://github.com/nanyun818/subtitle-workbench.git
cd subtitle-workbench
pnpm install
pnpm dev
```

Open the local Vite URL in your browser and hit **`Space`** to play the built-in interactive waveform demo immediately.

### Build & Test

```bash
pnpm run build
pnpm test
```

---

## Keyboard Shortcuts / 快捷键

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause media playback |
| `J` / `L` | Seek backward / forward 2 seconds |
| `[` / `]` | Set selected cue In / Out boundary to playhead |
| `S` | Split selected cue at playhead (both primary & secondary tracks) |
| `Alt + ↑ / ↓` | Jump to previous / next subtitle cue |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo timeline edits |
| `Double-click` on Canvas | Insert a new cue at clicked timestamp |

---

## Verified Build & Test Output / 真实构建与单测实录

```text
> subtitle-workbench@0.1.0 build
> tsc -b && vite build

vite v6.4.6 building for production...
✓ 1642 modules transformed.
dist/index.html                   0.56 kB │ gzip:  0.37 kB
dist/assets/index-BwtUwpmj.css   40.79 kB │ gzip:  7.21 kB
dist/assets/index-BPQ0SMPC.js   310.48 kB │ gzip: 95.14 kB
✓ built in 14.01s

> subtitle-workbench@0.1.0 test
> vitest run

 ✓ tests/diagnostics.test.ts (5 tests)
 ✓ tests/bilingual.test.ts (3 tests)
 ✓ tests/formats.test.ts (8 tests)
 ✓ tests/timeline.test.ts (5 tests)
 ✓ tests/waveform.test.ts (3 tests)
 ✓ tests/app.test.tsx (1 test)

 Test Files  6 passed (6)
      Tests  25 passed (25)
```

---

## Tech Stack / 技术栈

- **UI & Build**: React 19 + TypeScript 5.9 + Vite 6 + Tailwind CSS 4 + Lucide Icons
- **Media & Graphics**: Web Audio API (`AudioContext.decodeAudioData`) + High-DPI HTML5 Canvas + 16-bit PCM WAV Encoder
- **Validation & Testing**: Zod 3 + Vitest 3 + React Testing Library + jsdom

---

## License

[MIT](./LICENSE) © 2026 [nanyun818](https://github.com/nanyun818)
