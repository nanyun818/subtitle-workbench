import React, { useRef } from 'react';
import {
  AudioWaveform,
  Download,
  FileAudio,
  FileText,
  Languages,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import type { BilingualLayout, SubtitleFormat } from '../core/types';

interface HeaderBarProps {
  mediaName: string;
  subtitleName: string;
  cueCount: number;
  healthScore: number;
  errorCount: number;
  warningCount: number;
  canUndo: boolean;
  canRedo: boolean;
  bilingualLayout: BilingualLayout;
  onUndo: () => void;
  onRedo: () => void;
  onImportMedia: (file: File) => void;
  onImportSubtitle: (file: File) => void;
  onImportSecondary: (file: File) => void;
  onResetDemo: () => void;
  onExport: (format: SubtitleFormat) => void;
  onChangeBilingualLayout: (layout: BilingualLayout) => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  mediaName,
  subtitleName,
  cueCount,
  healthScore,
  errorCount,
  warningCount,
  canUndo,
  canRedo,
  bilingualLayout,
  onUndo,
  onRedo,
  onImportMedia,
  onImportSubtitle,
  onImportSecondary,
  onResetDemo,
  onExport,
  onChangeBilingualLayout,
}) => {
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const secInputRef = useRef<HTMLInputElement>(null);

  const scoreColor =
    errorCount > 0
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
      : warningCount > 0
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-4 py-2.5 backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 shadow-lg shadow-cyan-500/20">
          <AudioWaveform className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold tracking-tight text-white">Subtitle Workbench</h1>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
              Local Studio
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span className="truncate max-w-[160px]" title={mediaName}>
              {mediaName}
            </span>
            <span className="text-slate-600">•</span>
            <span className="truncate max-w-[160px]" title={subtitleName}>
              {subtitleName}
            </span>
            <span className="text-slate-600">•</span>
            <span>{cueCount} cues</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${scoreColor}`}
          title={`QA Health Score: ${healthScore}/100 (${errorCount} errors, ${warningCount} warnings)`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>QA {healthScore}%</span>
          {(errorCount > 0 || warningCount > 0) && (
            <span className="text-[11px] opacity-85">
              ({errorCount}E / {warningCount}W)
            </span>
          )}
        </div>

        <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="rounded p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="rounded p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <input
          ref={mediaInputRef}
          type="file"
          accept="audio/*,video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportMedia(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => mediaInputRef.current?.click()}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/60 hover:bg-slate-800"
        >
          <FileAudio className="h-3.5 w-3.5 text-cyan-400" />
          <span>Media</span>
        </button>

        <input
          ref={subInputRef}
          type="file"
          accept=".srt,.vtt,.ass,.ssa,text/plain"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportSubtitle(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => subInputRef.current?.click()}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-500/60 hover:bg-slate-800"
        >
          <FileText className="h-3.5 w-3.5 text-indigo-400" />
          <span>SRT/VTT/ASS</span>
        </button>

        <input
          ref={secInputRef}
          type="file"
          accept=".srt,.vtt,.ass,.ssa,text/plain"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportSecondary(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => secInputRef.current?.click()}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/60 hover:bg-slate-800"
          title="Import secondary language track for bilingual alignment"
        >
          <Languages className="h-3.5 w-3.5 text-emerald-400" />
          <span>+ Bilingual</span>
        </button>

        <button
          type="button"
          onClick={onResetDemo}
          className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
          title="Reset to built-in interactive demo"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Demo</span>
        </button>

        <div className="h-5 w-px bg-slate-800" />

        <select
          aria-label="Bilingual export layout"
          value={bilingualLayout}
          onChange={(e) => onChangeBilingualLayout(e.target.value as BilingualLayout)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
        >
          <option value="primary-top">Primary / Secondary</option>
          <option value="secondary-top">Secondary / Primary</option>
          <option value="primary-only">Primary Only</option>
          <option value="secondary-only">Secondary Only</option>
        </select>

        <div className="flex items-center overflow-hidden rounded-lg border border-cyan-500/40 bg-cyan-500/15">
          {(['srt', 'vtt', 'ass'] as SubtitleFormat[]).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => onExport(fmt)}
              className="flex items-center gap-1 border-r border-cyan-500/25 px-2.5 py-1.5 text-xs font-semibold uppercase text-cyan-200 transition last:border-r-0 hover:bg-cyan-500/30 hover:text-white"
              title={`Export .${fmt.toUpperCase()}`}
            >
              {fmt === 'srt' && <Download className="h-3 w-3" />}
              <span>.{fmt}</span>
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};
