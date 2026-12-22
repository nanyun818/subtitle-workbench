import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { CueListEditor } from './components/CueListEditor';
import { HeaderBar } from './components/HeaderBar';
import { InspectorPanel } from './components/InspectorPanel';
import { MediaStage } from './components/MediaStage';
import { WaveformCanvas } from './components/WaveformCanvas';
import {
  alignBilingualTracks,
  clearSecondaryTrack,
  swapBilingualTracks,
} from './core/bilingual';
import {
  DEMO_DURATION_SEC,
  DEMO_PRIMARY_CUES,
  DEMO_SECONDARY_ZH_SRT,
  generateDemoAudioSamples,
} from './core/demoMedia';
import {
  analyzeSubtitles,
  autoRepairSubtitles,
  fixSingleIssue,
  QA_PRESETS,
  smartWrapText,
} from './core/diagnostics';
import { parseSubtitles, serializeSubtitles } from './core/formats';
import {
  convertFrameRate,
  insertCueAt,
  mergeCueWithNext,
  shiftCueTimings,
  sortCues,
  splitCueAtTime,
  syncTwoPointDrift,
} from './core/timeline';
import type {
  BilingualLayout,
  QaIssue,
  QaRules,
  SubtitleCue,
  SubtitleFormat,
  WaveformPeaks,
} from './core/types';
import { buildWaveformPeaks, snapTimeToSpeechBoundary } from './core/waveform';
import { useHistory } from './hooks/useHistory';

function triggerDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const initialDemo = useMemo(() => generateDemoAudioSamples(22050), []);

  const history = useHistory<SubtitleCue[]>(
    DEMO_PRIMARY_CUES.map((c) => ({ ...c })),
    80,
  );
  const cues = history.value;

  const [selectedCueId, setSelectedCueId] = useState<string | null>(
    DEMO_PRIMARY_CUES[0]?.id ?? null,
  );
  const [rules, setRules] = useState<QaRules>(QA_PRESETS.netflix);
  const [bilingualLayout, setBilingualLayout] = useState<BilingualLayout>('primary-top');
  const [mediaName, setMediaName] = useState('demo-narration-22kHz.wav (Built-in)');
  const [subtitleName, setSubtitleName] = useState('demo-documentary.srt');
  const [peaks, setPeaks] = useState<WaveformPeaks>(initialDemo.peaks);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [isVideo, setIsVideo] = useState(false);
  const [durationMs, setDurationMs] = useState(Math.round(DEMO_DURATION_SEC * 1000));
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lastAlignmentStats, setLastAlignmentStats] = useState<{
    matchedCount: number;
    unmatchedSecondaryCount: number;
    averageIoU: number;
  } | null>(null);

  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const activeUrlRef = useRef<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Create initial Blob URL for synthesized demo WAV
  useEffect(() => {
    const blob = new Blob([initialDemo.wavBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    activeUrlRef.current = url;
    setMediaUrl(url);
    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
      }
    };
  }, [initialDemo]);

  // Smooth 60fps playhead sync
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const el = mediaRef.current;
      if (el && !el.paused) {
        setCurrentTimeMs(Math.round(el.currentTime * 1000));
        rafId = requestAnimationFrame(tick);
      }
    };
    if (isPlaying) {
      rafId = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  // Bind native audio/video lifecycle events
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);
    const onLoadedMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDurationMs(Math.round(el.duration * 1000));
      }
    };
    const onTimeUpdate = () => {
      if (el.paused) {
        setCurrentTimeMs(Math.round(el.currentTime * 1000));
      }
    };
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);
    el.addEventListener('loadedmetadata', onLoadedMeta);
    el.addEventListener('timeupdate', onTimeUpdate);
    return () => {
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('loadedmetadata', onLoadedMeta);
      el.removeEventListener('timeupdate', onTimeUpdate);
    };
  }, [mediaUrl, isVideo]);

  const report = useMemo(() => analyzeSubtitles(cues, rules), [cues, rules]);

  const activeCues = useMemo(
    () => cues.filter((c) => currentTimeMs >= c.startMs && currentTimeMs <= c.endMs),
    [cues, currentTimeMs],
  );
  const activeCueIds = useMemo(() => new Set(activeCues.map((c) => c.id)), [activeCues]);
  const selectedCue = useMemo(
    () => cues.find((c) => c.id === selectedCueId) ?? null,
    [cues, selectedCueId],
  );

  const handleSeek = useCallback(
    (timeMs: number) => {
      const clamped = Math.max(0, Math.min(durationMs, Math.round(timeMs)));
      setCurrentTimeMs(clamped);
      if (mediaRef.current) {
        mediaRef.current.currentTime = clamped / 1000;
      }
    },
    [durationMs],
  );

  const handleTogglePlay = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {
        showToast('Audio playback blocked by browser until user interaction.');
      });
    } else {
      el.pause();
    }
  }, [showToast]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (mediaRef.current) mediaRef.current.muted = next;
      return next;
    });
  }, []);

  const handleChangeRate = useCallback((rate: number) => {
    setPlaybackRate(rate);
    if (mediaRef.current) mediaRef.current.playbackRate = rate;
  }, []);

  const handleImportMedia = useCallback(
    async (file: File) => {
      const nextUrl = URL.createObjectURL(file);
      if (activeUrlRef.current) URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = nextUrl;

      setIsVideo(file.type.startsWith('video/'));
      setMediaUrl(nextUrl);
      setMediaName(file.name);
      setCurrentTimeMs(0);
      setIsPlaying(false);
      showToast(`Decoding waveform for ${file.name}...`);

      try {
        const arrayBuffer = await file.arrayBuffer();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioCtx = new AudioCtx();
        const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
        const channel = decoded.getChannelData(0);
        const extracted = buildWaveformPeaks(channel, decoded.sampleRate, 100);
        setPeaks(extracted);
        setDurationMs(Math.round(decoded.duration * 1000));
        await audioCtx.close();
        showToast(`Loaded ${file.name} (${decoded.duration.toFixed(1)}s waveform ready)`);
      } catch {
        showToast(`Loaded ${file.name} (media playback ready; browser could not decode audio peaks)`);
      }
    },
    [showToast],
  );

  const handleImportSubtitle = useCallback(
    async (file: File) => {
      const text = await file.text();
      const { format, cues: parsed } = parseSubtitles(text, file.name);
      if (parsed.length === 0) {
        showToast(`Could not parse any cues from ${file.name}`);
        return;
      }
      history.set(sortCues(parsed), true);
      setSelectedCueId(parsed[0].id);
      setSubtitleName(file.name);
      setLastAlignmentStats(null);
      const maxEnd = Math.max(...parsed.map((c) => c.endMs));
      if (maxEnd > durationMs) setDurationMs(maxEnd + 2000);
      showToast(`Imported ${parsed.length} cues (${format.toUpperCase()}) from ${file.name}`);
    },
    [durationMs, history, showToast],
  );

  const applySecondaryAlignment = useCallback(
    (raw: string, label: string) => {
      const { cues: secondary } = parseSubtitles(raw, label);
      if (secondary.length === 0) {
        showToast('No cues detected in secondary track.');
        return;
      }
      const result = alignBilingualTracks(cues, secondary);
      history.set(result.cues, true);
      setLastAlignmentStats({
        matchedCount: result.matchedCount,
        unmatchedSecondaryCount: result.unmatchedSecondaryCount,
        averageIoU: result.averageIoU,
      });
      showToast(
        `Aligned ${result.matchedCount}/${cues.length} cues (Avg IoU ${Math.round(result.averageIoU * 100)}%)`,
      );
    },
    [cues, history, showToast],
  );

  const handleImportSecondary = useCallback(
    async (file: File) => {
      const text = await file.text();
      applySecondaryAlignment(text, file.name);
    },
    [applySecondaryAlignment],
  );

  const handleResetDemo = useCallback(() => {
    const fresh = DEMO_PRIMARY_CUES.map((c) => ({ ...c }));
    history.reset(fresh);
    setSelectedCueId(fresh[0].id);
    setSubtitleName('demo-documentary.srt');
    setMediaName('demo-narration-22kHz.wav (Built-in)');
    setPeaks(initialDemo.peaks);
    setDurationMs(Math.round(DEMO_DURATION_SEC * 1000));
    setIsVideo(false);
    setLastAlignmentStats(null);
    const blob = new Blob([initialDemo.wavBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    if (activeUrlRef.current) URL.revokeObjectURL(activeUrlRef.current);
    activeUrlRef.current = url;
    setMediaUrl(url);
    setCurrentTimeMs(0);
    setIsPlaying(false);
    showToast('Reset to built-in interactive demo project');
  }, [history, initialDemo, showToast]);

  const handleUpdateCue = useCallback(
    (cueId: string, patch: Partial<SubtitleCue>, recordHistory = true) => {
      history.set(
        (prev) => prev.map((c) => (c.id === cueId ? { ...c, ...patch } : c)),
        recordHistory,
      );
    },
    [history],
  );

  const handleUpdateCueTiming = useCallback(
    (cueId: string, startMs: number, endMs: number, commit: boolean) => {
      history.set(
        (prev) => {
          const updated = prev.map((c) => (c.id === cueId ? { ...c, startMs, endMs } : c));
          return commit ? sortCues(updated) : updated;
        },
        commit,
      );
    },
    [history],
  );

  const handleSplitAtPlayhead = useCallback(() => {
    if (!selectedCueId) return;
    const { cues: next, newCueId } = splitCueAtTime(cues, selectedCueId, currentTimeMs, rules.minGapMs);
    if (!newCueId) {
      showToast('Cue is too short to split.');
      return;
    }
    history.set(next, true);
    setSelectedCueId(newCueId);
    showToast('Split cue into two segments.');
  }, [cues, currentTimeMs, history, rules.minGapMs, selectedCueId, showToast]);

  const handleSnapSelectedToSpeech = useCallback(() => {
    if (!selectedCue) return;
    const snappedStart = snapTimeToSpeechBoundary(peaks, selectedCue.startMs, 'onset', 700, 0.08);
    const snappedEnd = snapTimeToSpeechBoundary(peaks, selectedCue.endMs, 'offset', 700, 0.08);
    if (snappedEnd <= snappedStart + 200) {
      showToast('No clear speech energy boundary found nearby.');
      return;
    }
    history.set(
      (prev) =>
        sortCues(
          prev.map((c) =>
            c.id === selectedCue.id ? { ...c, startMs: snappedStart, endMs: snappedEnd } : c,
          ),
        ),
      true,
    );
    showToast(`Snapped cue to speech window (${snappedStart}ms → ${snappedEnd}ms)`);
  }, [history, peaks, selectedCue, showToast]);

  const handleAutoFixAll = useCallback(() => {
    const { cues: repaired, fixedCount } = autoRepairSubtitles(cues, rules, durationMs);
    history.set(repaired, true);
    showToast(`Auto-repaired ${fixedCount} timing & formatting violations.`);
  }, [cues, durationMs, history, rules, showToast]);

  const handleFixIssue = useCallback(
    (issue: QaIssue) => {
      const repaired = fixSingleIssue(cues, issue, rules, durationMs);
      history.set(repaired, true);
      showToast(`Fixed ${issue.code} on cue #${issue.cueIndex + 1}`);
    },
    [cues, durationMs, history, rules, showToast],
  );

  const handleExport = useCallback(
    (format: SubtitleFormat) => {
      const base = subtitleName.replace(/\.(srt|vtt|ass|ssa)$/i, '') || 'subtitles';
      const output = serializeSubtitles(cues, {
        format,
        bilingualLayout,
        assTitle: base,
      });
      triggerDownload(`${base}.${format}`, output);
      showToast(`Exported ${base}.${format} (${cues.length} cues)`);
    },
    [bilingualLayout, cues, showToast, subtitleName],
  );

  // Global keyboard shortcuts (disabled when typing inside inputs/textareas)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) history.redo();
        else history.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        history.redo();
        return;
      }
      if (isEditing) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key.toLowerCase() === 'j') {
        handleSeek(currentTimeMs - 2000);
      } else if (e.key.toLowerCase() === 'l') {
        handleSeek(currentTimeMs + 2000);
      } else if (e.key === '[' && selectedCue) {
        if (currentTimeMs < selectedCue.endMs - 150) {
          handleUpdateCueTiming(selectedCue.id, currentTimeMs, selectedCue.endMs, true);
        }
      } else if (e.key === ']' && selectedCue) {
        if (currentTimeMs > selectedCue.startMs + 150) {
          handleUpdateCueTiming(selectedCue.id, selectedCue.startMs, currentTimeMs, true);
        }
      } else if (e.key.toLowerCase() === 's') {
        handleSplitAtPlayhead();
      } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const idx = cues.findIndex((c) => c.id === selectedCueId);
        if (idx !== -1) {
          const nextIdx =
            e.key === 'ArrowUp' ? Math.max(0, idx - 1) : Math.min(cues.length - 1, idx + 1);
          setSelectedCueId(cues[nextIdx].id);
          handleSeek(cues[nextIdx].startMs);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cues,
    currentTimeMs,
    handleSeek,
    handleSplitAtPlayhead,
    handleTogglePlay,
    handleUpdateCueTiming,
    history,
    selectedCue,
    selectedCueId,
  ]);

  const handleWindowDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      if (file.type.startsWith('audio/') || file.type.startsWith('video/')) {
        await handleImportMedia(file);
      } else if (/\.(srt|vtt|ass|ssa)$/i.test(file.name)) {
        await handleImportSubtitle(file);
      }
    }
  };

  return (
    <div
      className="relative flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={handleWindowDrop}
    >
      <HeaderBar
        mediaName={mediaName}
        subtitleName={subtitleName}
        cueCount={cues.length}
        healthScore={report.healthScore}
        errorCount={report.errorCount}
        warningCount={report.warningCount}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        bilingualLayout={bilingualLayout}
        onUndo={history.undo}
        onRedo={history.redo}
        onImportMedia={handleImportMedia}
        onImportSubtitle={handleImportSubtitle}
        onImportSecondary={handleImportSecondary}
        onResetDemo={handleResetDemo}
        onExport={handleExport}
        onChangeBilingualLayout={setBilingualLayout}
      />

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <MediaStage
            mediaUrl={mediaUrl}
            isVideo={isVideo}
            mediaRef={mediaRef}
            isPlaying={isPlaying}
            isMuted={isMuted}
            playbackRate={playbackRate}
            currentTimeMs={currentTimeMs}
            durationMs={durationMs}
            activeCues={activeCues}
            selectedCue={selectedCue}
            bilingualLayout={bilingualLayout}
            onTogglePlay={handleTogglePlay}
            onToggleMute={handleToggleMute}
            onSeekRelative={(delta) => handleSeek(currentTimeMs + delta)}
            onChangeRate={handleChangeRate}
            onSetCueStartToPlayhead={() => {
              if (selectedCue && currentTimeMs < selectedCue.endMs - 150) {
                handleUpdateCueTiming(selectedCue.id, currentTimeMs, selectedCue.endMs, true);
              }
            }}
            onSetCueEndToPlayhead={() => {
              if (selectedCue && currentTimeMs > selectedCue.startMs + 150) {
                handleUpdateCueTiming(selectedCue.id, selectedCue.startMs, currentTimeMs, true);
              }
            }}
            onSplitAtPlayhead={handleSplitAtPlayhead}
            onSnapSelectedToSpeech={handleSnapSelectedToSpeech}
          />

          <WaveformCanvas
            peaks={peaks}
            cues={cues}
            issues={report.issues}
            selectedCueId={selectedCueId}
            currentTimeMs={currentTimeMs}
            durationMs={durationMs}
            onSeek={handleSeek}
            onSelectCue={setSelectedCueId}
            onUpdateCueTiming={handleUpdateCueTiming}
            onInsertCueAt={(startMs) => {
              const { cues: next, created } = insertCueAt(cues, startMs);
              history.set(next, true);
              setSelectedCueId(created.id);
              showToast('Added new cue on waveform');
            }}
          />

          <CueListEditor
            cues={cues}
            selectedCueId={selectedCueId}
            activeCueIds={activeCueIds}
            metricsByCueId={report.metricsByCueId}
            issues={report.issues}
            rules={rules}
            onSelectCue={(id) => {
              setSelectedCueId(id);
              const found = cues.find((c) => c.id === id);
              if (found) handleSeek(found.startMs);
            }}
            onPlayCue={(cue) => {
              setSelectedCueId(cue.id);
              handleSeek(cue.startMs);
              if (mediaRef.current?.paused) {
                void mediaRef.current.play().catch(() => {});
              }
            }}
            onUpdateCue={handleUpdateCue}
            onSmartWrapCue={(id) => {
              const target = cues.find((c) => c.id === id);
              if (!target) return;
              const wrapped = smartWrapText(
                target.text,
                rules.maxCharsPerLine,
                rules.maxLines,
                rules.cjkCharWeight,
              );
              handleUpdateCue(id, { text: wrapped }, true);
            }}
            onMergeWithNext={(id) => {
              history.set(mergeCueWithNext(cues, id), true);
              showToast('Merged with next cue');
            }}
            onDeleteCue={(id) => {
              history.set(
                cues.filter((c) => c.id !== id),
                true,
              );
              if (selectedCueId === id) setSelectedCueId(null);
            }}
            onAddCue={() => {
              const { cues: next, created } = insertCueAt(cues, currentTimeMs);
              history.set(next, true);
              setSelectedCueId(created.id);
            }}
          />
        </div>

        <InspectorPanel
          report={report}
          rules={rules}
          lastAlignmentStats={lastAlignmentStats}
          onChangeRules={setRules}
          onAutoFixAll={handleAutoFixAll}
          onFixIssue={handleFixIssue}
          onFocusIssue={(issue) => {
            setSelectedCueId(issue.cueId);
            const found = cues.find((c) => c.id === issue.cueId);
            if (found) handleSeek(found.startMs);
          }}
          onLoadDemoBilingual={() => applySecondaryAlignment(DEMO_SECONDARY_ZH_SRT, 'demo-zh.srt')}
          onPasteSecondaryText={(raw) => applySecondaryAlignment(raw, 'pasted.srt')}
          onSwapTracks={() => {
            history.set(swapBilingualTracks(cues), true);
            showToast('Swapped primary & secondary tracks');
          }}
          onClearSecondary={() => {
            history.set(clearSecondaryTrack(cues), true);
            setLastAlignmentStats(null);
            showToast('Cleared secondary bilingual track');
          }}
          onShiftAll={(deltaMs) => {
            history.set(shiftCueTimings(cues, deltaMs), true);
            showToast(`Shifted all cues by ${deltaMs > 0 ? `+${deltaMs}` : deltaMs}ms`);
          }}
          onConvertFps={(fromFps, toFps) => {
            history.set(convertFrameRate(cues, fromFps, toFps), true);
            showToast(`Converted timing ${fromFps} → ${toFps} FPS`);
          }}
          onSyncTwoPoint={(o1, n1, o2, n2) => {
            history.set(syncTwoPointDrift(cues, o1, n1, o2, n2), true);
            showToast('Applied two-point linear drift calibration');
          }}
        />
      </main>

      {/* Drag & drop overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-cyan-400 bg-slate-900/90 px-12 py-10 text-center">
            <UploadCloud className="h-12 w-12 text-cyan-400" />
            <p className="text-base font-semibold text-white">
              Drop Audio / Video or SRT / VTT / ASS Files
            </p>
            <p className="text-xs text-slate-400">
              Processed 100% locally in your browser — zero uploads
            </p>
          </div>
        </div>
      )}

      {/* Toast notification */}
      {toast && (
        <div className="fixed right-4 bottom-4 z-40 rounded-lg border border-cyan-500/40 bg-slate-900/95 px-4 py-2 text-xs font-medium text-cyan-100 shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
