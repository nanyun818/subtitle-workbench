import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Merge,
  Play,
  Plus,
  Search,
  Trash2,
  WrapText,
} from 'lucide-react';
import { formatSrtTimecode, parseTimecodeToMs } from '../core/timecode';
import type { CueMetrics, QaIssue, QaRules, SubtitleCue } from '../core/types';

interface CueListEditorProps {
  cues: SubtitleCue[];
  selectedCueId: string | null;
  activeCueIds: Set<string>;
  metricsByCueId: Record<string, CueMetrics>;
  issues: QaIssue[];
  rules: QaRules;
  onSelectCue: (cueId: string) => void;
  onPlayCue: (cue: SubtitleCue) => void;
  onUpdateCue: (cueId: string, patch: Partial<SubtitleCue>, recordHistory?: boolean) => void;
  onSmartWrapCue: (cueId: string) => void;
  onMergeWithNext: (cueId: string) => void;
  onDeleteCue: (cueId: string) => void;
  onAddCue: () => void;
}

export const CueListEditor: React.FC<CueListEditorProps> = ({
  cues,
  selectedCueId,
  activeCueIds,
  metricsByCueId,
  issues,
  rules,
  onSelectCue,
  onPlayCue,
  onUpdateCue,
  onSmartWrapCue,
  onMergeWithNext,
  onDeleteCue,
  onAddCue,
}) => {
  const [query, setQuery] = useState('');
  const [onlyIssues, setOnlyIssues] = useState(false);

  const issuesByCueId = useMemo(() => {
    const map = new Map<string, QaIssue[]>();
    for (const issue of issues) {
      const list = map.get(issue.cueId) ?? [];
      list.push(issue);
      map.set(issue.cueId, list);
    }
    return map;
  }, [issues]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cues
      .map((cue, index) => ({ cue, index }))
      .filter(({ cue }) => {
        if (onlyIssues && !issuesByCueId.has(cue.id)) return false;
        if (!q) return true;
        return (
          cue.text.toLowerCase().includes(q) ||
          (cue.secondaryText ?? '').toLowerCase().includes(q) ||
          (cue.speaker ?? '').toLowerCase().includes(q)
        );
      });
  }, [cues, issuesByCueId, onlyIssues, query]);

  const handleTimeBlur = (cue: SubtitleCue, field: 'startMs' | 'endMs', raw: string) => {
    const parsed = parseTimecodeToMs(raw);
    if (parsed === null || parsed === cue[field]) return;
    onUpdateCue(cue.id, { [field]: parsed }, true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/50 px-4 py-2">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter dialogue or speaker..."
              className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pr-3 pl-8 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyIssues((v) => !v)}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              onlyIssues
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Issues ({issuesByCueId.size})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onAddCue}
          className="flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Cue</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
        {filtered.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs text-slate-500">
            No matching subtitle cues.
          </div>
        ) : (
          filtered.map(({ cue, index }) => {
            const isSelected = cue.id === selectedCueId;
            const isPlayingNow = activeCueIds.has(cue.id);
            const metrics = metricsByCueId[cue.id];
            const cueIssues = issuesByCueId.get(cue.id) ?? [];
            const hasError = cueIssues.some((it) => it.severity === 'error');
            const hasWarn = cueIssues.some((it) => it.severity === 'warning');

            return (
              <div
                key={cue.id}
                onClick={() => onSelectCue(cue.id)}
                className={`group px-4 py-2.5 transition ${
                  isSelected
                    ? 'bg-slate-900/95 ring-1 ring-inset ring-cyan-500/40'
                    : isPlayingNow
                      ? 'bg-cyan-950/25'
                      : 'hover:bg-slate-900/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex h-5 min-w-[28px] items-center justify-center rounded px-1.5 font-mono text-[11px] font-bold ${
                        hasError
                          ? 'bg-rose-500/20 text-rose-300'
                          : hasWarn
                            ? 'bg-amber-500/20 text-amber-300'
                            : isSelected
                              ? 'bg-cyan-500/25 text-cyan-200'
                              : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      #{index + 1}
                    </span>

                    <div className="flex items-center gap-1 font-mono text-[11px]">
                      <input
                        aria-label={`Cue ${index + 1} start`}
                        key={`${cue.id}-start-${cue.startMs}`}
                        defaultValue={formatSrtTimecode(cue.startMs)}
                        onBlur={(e) => handleTimeBlur(cue, 'startMs', e.target.value)}
                        className="w-[92px] rounded border border-slate-800 bg-slate-950 px-1.5 py-0.5 text-slate-200 focus:border-cyan-500 focus:outline-none"
                      />
                      <span className="text-slate-600">→</span>
                      <input
                        aria-label={`Cue ${index + 1} end`}
                        key={`${cue.id}-end-${cue.endMs}`}
                        defaultValue={formatSrtTimecode(cue.endMs)}
                        onBlur={(e) => handleTimeBlur(cue, 'endMs', e.target.value)}
                        className="w-[92px] rounded border border-slate-800 bg-slate-950 px-1.5 py-0.5 text-slate-200 focus:border-cyan-500 focus:outline-none"
                      />
                    </div>

                    {metrics && (
                      <div className="flex items-center gap-1.5 font-mono text-[10px]">
                        <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-slate-400">
                          {(metrics.durationMs / 1000).toFixed(2)}s
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 ${
                            metrics.cps > rules.maxCps
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-800/80 text-slate-400'
                          }`}
                        >
                          {metrics.cps} CPS
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 ${
                            metrics.maxLineWidth > rules.maxCharsPerLine
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-800/80 text-slate-400'
                          }`}
                        >
                          {Math.ceil(metrics.maxLineWidth)} CPL
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 opacity-75 transition group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayCue(cue);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-cyan-300"
                      title="Play from cue start"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSmartWrapCue(cue.id);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-indigo-300"
                      title="Smart balanced line wrap"
                    >
                      <WrapText className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index >= cues.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMergeWithNext(cue.id);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-emerald-300 disabled:opacity-30"
                      title="Merge with next cue"
                    >
                      <Merge className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCue(cue.id);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                      title="Delete cue"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-1.5 sm:grid-cols-2">
                  <textarea
                    rows={2}
                    value={cue.text}
                    onChange={(e) => onUpdateCue(cue.id, { text: e.target.value }, false)}
                    onBlur={(e) => onUpdateCue(cue.id, { text: e.target.value }, true)}
                    placeholder="Primary subtitle text..."
                    className="w-full resize-none rounded-md border border-slate-800 bg-slate-950/90 px-2.5 py-1.5 text-xs leading-relaxed text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={cue.secondaryText ?? ''}
                    onChange={(e) =>
                      onUpdateCue(cue.id, { secondaryText: e.target.value || undefined }, false)
                    }
                    onBlur={(e) =>
                      onUpdateCue(cue.id, { secondaryText: e.target.value || undefined }, true)
                    }
                    placeholder="Secondary bilingual line (optional)..."
                    className="w-full resize-none rounded-md border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-xs leading-relaxed text-cyan-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                {cueIssues.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {cueIssues.map((it) => (
                      <span
                        key={it.id}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          it.severity === 'error'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {it.message}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
