import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Clock,
  Keyboard,
  Languages,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { QA_PRESETS } from '../core/diagnostics';
import type { QaIssue, QaPresetName, QaReport, QaRules } from '../core/types';

type InspectorTab = 'qa' | 'bilingual' | 'timing' | 'shortcuts';

interface InspectorPanelProps {
  report: QaReport;
  rules: QaRules;
  lastAlignmentStats: { matchedCount: number; unmatchedSecondaryCount: number; averageIoU: number } | null;
  onChangeRules: (rules: QaRules) => void;
  onAutoFixAll: () => void;
  onFixIssue: (issue: QaIssue) => void;
  onFocusIssue: (issue: QaIssue) => void;
  onLoadDemoBilingual: () => void;
  onPasteSecondaryText: (raw: string) => void;
  onSwapTracks: () => void;
  onClearSecondary: () => void;
  onShiftAll: (deltaMs: number) => void;
  onConvertFps: (fromFps: number, toFps: number) => void;
  onSyncTwoPoint: (old1: number, new1: number, old2: number, new2: number) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  report,
  rules,
  lastAlignmentStats,
  onChangeRules,
  onAutoFixAll,
  onFixIssue,
  onFocusIssue,
  onLoadDemoBilingual,
  onPasteSecondaryText,
  onSwapTracks,
  onClearSecondary,
  onShiftAll,
  onConvertFps,
  onSyncTwoPoint,
}) => {
  const [tab, setTab] = useState<InspectorTab>('qa');
  const [pasteText, setPasteText] = useState('');
  const [shiftMs, setShiftMs] = useState(250);
  const [fromFps, setFromFps] = useState(23.976);
  const [toFps, setToFps] = useState(25);
  const [oldA1, setOldA1] = useState(500);
  const [newA1, setNewA1] = useState(500);
  const [oldA2, setOldA2] = useState(24000);
  const [newA2, setNewA2] = useState(25000);

  const handlePresetChange = (preset: QaPresetName) => {
    if (preset === 'custom') {
      onChangeRules({ ...rules, preset: 'custom' });
      return;
    }
    onChangeRules(QA_PRESETS[preset]);
  };

  return (
    <aside className="flex w-full shrink-0 flex-col border-t border-slate-800 bg-slate-900/80 lg:w-[340px] lg:border-t-0 lg:border-l">
      {/* Tab strip */}
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/70 text-[11px] font-medium">
        {[
          { id: 'qa' as const, label: 'QA', icon: ShieldAlert, badge: report.issues.length },
          { id: 'bilingual' as const, label: 'Bilingual', icon: Languages },
          { id: 'timing' as const, label: 'Sync', icon: Clock },
          { id: 'shortcuts' as const, label: 'Keys', icon: Keyboard },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center justify-center gap-1 border-b-2 px-2 py-2.5 transition ${
                active
                  ? 'border-cyan-400 bg-slate-900 text-cyan-200'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="rounded-full bg-rose-500/25 px-1.5 text-[10px] text-rose-300">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {tab === 'qa' && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">Broadcast QA Standard</span>
                <select
                  aria-label="QA preset"
                  value={rules.preset}
                  onChange={(e) => handlePresetChange(e.target.value as QaPresetName)}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-cyan-200 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="netflix">Netflix (20 CPS / 42 CPL)</option>
                  <option value="bbc">BBC (17 CPS / 37 CPL)</option>
                  <option value="ted">TED (21 CPS / 42 CPL)</option>
                  <option value="cjk-broadcast">CJK Broadcast (18 CPS / 32 CPL)</option>
                  <option value="custom">Custom</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <label className="flex flex-col gap-1 text-slate-400">
                  <span>Max CPS</span>
                  <input
                    type="number"
                    min={10}
                    max={35}
                    value={rules.maxCps}
                    onChange={(e) =>
                      onChangeRules({ ...rules, preset: 'custom', maxCps: Number(e.target.value) || 20 })
                    }
                    className="rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-slate-400">
                  <span>Max CPL</span>
                  <input
                    type="number"
                    min={20}
                    max={70}
                    value={rules.maxCharsPerLine}
                    onChange={(e) =>
                      onChangeRules({
                        ...rules,
                        preset: 'custom',
                        maxCharsPerLine: Number(e.target.value) || 42,
                      })
                    }
                    className="rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-slate-400">
                  <span>Min Gap ms</span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={rules.minGapMs}
                    onChange={(e) =>
                      onChangeRules({ ...rules, preset: 'custom', minGapMs: Number(e.target.value) || 0 })
                    }
                    className="rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={report.issues.length === 0}
                onClick={onAutoFixAll}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-500 px-3 py-2 text-xs font-semibold text-slate-950 shadow-md shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Auto-Fix All Issues ({report.issues.filter((i) => i.autoFixable).length})</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Detected Issues</span>
                <span className="font-mono">{report.healthScore}/100</span>
              </div>

              {report.issues.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center text-xs text-emerald-300">
                  All cues pass the active {rules.preset.toUpperCase()} broadcast QA rules!
                </div>
              ) : (
                report.issues.map((issue) => (
                  <div
                    key={issue.id}
                    onClick={() => onFocusIssue(issue)}
                    className={`cursor-pointer rounded-lg border p-2.5 transition hover:brightness-110 ${
                      issue.severity === 'error'
                        ? 'border-rose-500/35 bg-rose-500/10'
                        : 'border-amber-500/35 bg-amber-500/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                          <span className="font-mono text-[11px] opacity-80">#{issue.cueIndex + 1}</span>
                          <span>{issue.message}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">{issue.detail}</p>
                      </div>
                      {issue.autoFixable && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onFixIssue(issue);
                          }}
                          className="shrink-0 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-cyan-300 hover:border-cyan-400"
                        >
                          <Wrench className="inline h-3 w-3 mr-0.5" />
                          Fix
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {tab === 'bilingual' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-200">Temporal IoU Track Aligner</h3>
              <p className="text-[11px] leading-relaxed text-slate-400">
                Align a second language SRT/VTT/ASS track onto your primary timeline using Intersection-over-Union + midpoint proximity matching.
              </p>

              <button
                type="button"
                onClick={onLoadDemoBilingual}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Languages className="h-3.5 w-3.5" />
                <span>Align Built-in Chinese (ZH) Demo Track</span>
              </button>

              {lastAlignmentStats && (
                <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-900 p-2 text-center font-mono text-[11px]">
                  <div>
                    <div className="text-emerald-300 font-bold">{lastAlignmentStats.matchedCount}</div>
                    <div className="text-[10px] text-slate-500">Matched</div>
                  </div>
                  <div>
                    <div className="text-cyan-300 font-bold">
                      {Math.round(lastAlignmentStats.averageIoU * 100)}%
                    </div>
                    <div className="text-[10px] text-slate-500">Avg IoU</div>
                  </div>
                  <div>
                    <div className="text-amber-300 font-bold">
                      {lastAlignmentStats.unmatchedSecondaryCount}
                    </div>
                    <div className="text-[10px] text-slate-500">Unmatched</div>
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onSwapTracks}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 py-1.5 text-xs text-slate-200 hover:border-cyan-500/50"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Swap L1/L2</span>
                </button>
                <button
                  type="button"
                  onClick={onClearSecondary}
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-rose-300 hover:border-rose-500/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2">
              <label className="text-xs font-semibold text-slate-200">
                Or Paste Secondary SRT / VTT / ASS
              </label>
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste secondary track timestamps here..."
                className="w-full rounded-lg border border-slate-800 bg-slate-900 p-2 font-mono text-[11px] text-slate-200 focus:border-cyan-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={() => {
                  onPasteSecondaryText(pasteText);
                  setPasteText('');
                }}
                className="w-full rounded-lg bg-cyan-500/20 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-40"
              >
                Parse & Align Pasted Track
              </button>
            </div>
          </div>
        )}

        {tab === 'timing' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-200">Global Time Shift</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {[-500, -100, 100, 500].map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => onShiftAll(ms)}
                    className="rounded border border-slate-700 bg-slate-900 py-1 font-mono text-[11px] text-slate-200 hover:border-cyan-500"
                  >
                    {ms > 0 ? `+${ms}` : ms}ms
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={shiftMs}
                  onChange={(e) => setShiftMs(Number(e.target.value) || 0)}
                  className="flex-1 rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => onShiftAll(shiftMs)}
                  className="rounded bg-cyan-500/20 px-3 py-1 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
                >
                  Apply ms
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-200">Framerate Conversion</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex flex-col gap-1 text-slate-400">
                  <span>Source FPS</span>
                  <select
                    value={fromFps}
                    onChange={(e) => setFromFps(Number(e.target.value))}
                    className="rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                  >
                    <option value={23.976}>23.976</option>
                    <option value={24}>24.000</option>
                    <option value={25}>25.000</option>
                    <option value={29.97}>29.970</option>
                    <option value={30}>30.000</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-slate-400">
                  <span>Target FPS</span>
                  <select
                    value={toFps}
                    onChange={(e) => setToFps(Number(e.target.value))}
                    className="rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                  >
                    <option value={23.976}>23.976</option>
                    <option value={24}>24.000</option>
                    <option value={25}>25.000</option>
                    <option value={29.97}>29.970</option>
                    <option value={30}>30.000</option>
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={() => onConvertFps(fromFps, toFps)}
                className="w-full rounded-lg border border-indigo-500/40 bg-indigo-500/15 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
              >
                Convert {fromFps} → {toFps} FPS
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">Two-Point Linear Drift Resync</h3>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                <label className="text-slate-400">
                  Old First (ms)
                  <input
                    type="number"
                    value={oldA1}
                    onChange={(e) => setOldA1(Number(e.target.value) || 0)}
                    className="mt-0.5 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                </label>
                <label className="text-slate-400">
                  New First (ms)
                  <input
                    type="number"
                    value={newA1}
                    onChange={(e) => setNewA1(Number(e.target.value) || 0)}
                    className="mt-0.5 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                </label>
                <label className="text-slate-400">
                  Old Last (ms)
                  <input
                    type="number"
                    value={oldA2}
                    onChange={(e) => setOldA2(Number(e.target.value) || 0)}
                    className="mt-0.5 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                </label>
                <label className="text-slate-400">
                  New Last (ms)
                  <input
                    type="number"
                    value={newA2}
                    onChange={(e) => setNewA2(Number(e.target.value) || 0)}
                    className="mt-0.5 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 text-slate-100"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => onSyncTwoPoint(oldA1, newA1, oldA2, newA2)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-500"
              >
                Apply Linear Drift Stretch
              </button>
            </div>
          </div>
        )}

        {tab === 'shortcuts' && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2 text-xs">
            <h3 className="font-semibold text-slate-200">Pro Keyboard Shortcuts</h3>
            {[
              ['Space', 'Play / Pause media'],
              ['J / L', 'Seek backward / forward 2s'],
              ['[ / ]', 'Set cue In / Out to playhead'],
              ['S', 'Split selected cue at playhead'],
              ['Alt + ↑ / ↓', 'Select previous / next cue'],
              ['Ctrl + Z / Y', 'Undo / Redo timeline edits'],
              ['Double-click', 'Insert cue on waveform'],
            ].map(([key, desc]) => (
              <div key={key} className="flex items-center justify-between border-b border-slate-800/70 py-1.5 last:border-b-0">
                <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                  {key}
                </kbd>
                <span className="text-slate-400">{desc}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
