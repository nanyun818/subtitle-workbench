import React from 'react';
import {
  Magnet,
  Pause,
  Play,
  Scissors,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatSrtTimecode } from '../core/timecode';
import type { BilingualLayout, SubtitleCue } from '../core/types';

interface MediaStageProps {
  mediaUrl: string | null;
  isVideo: boolean;
  mediaRef: React.RefObject<HTMLVideoElement | HTMLAudioElement | null>;
  isPlaying: boolean;
  isMuted: boolean;
  playbackRate: number;
  currentTimeMs: number;
  durationMs: number;
  activeCues: SubtitleCue[];
  selectedCue: SubtitleCue | null;
  bilingualLayout: BilingualLayout;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSeekRelative: (deltaMs: number) => void;
  onChangeRate: (rate: number) => void;
  onSetCueStartToPlayhead: () => void;
  onSetCueEndToPlayhead: () => void;
  onSplitAtPlayhead: () => void;
  onSnapSelectedToSpeech: () => void;
}

export const MediaStage: React.FC<MediaStageProps> = ({
  mediaUrl,
  isVideo,
  mediaRef,
  isPlaying,
  isMuted,
  playbackRate,
  currentTimeMs,
  durationMs,
  activeCues,
  selectedCue,
  bilingualLayout,
  onTogglePlay,
  onToggleMute,
  onSeekRelative,
  onChangeRate,
  onSetCueStartToPlayhead,
  onSetCueEndToPlayhead,
  onSplitAtPlayhead,
  onSnapSelectedToSpeech,
}) => {
  const renderOverlayLines = (cue: SubtitleCue) => {
    const primary = cue.text.trim();
    const secondary = cue.secondaryText?.trim();
    if (bilingualLayout === 'primary-only') {
      return <p className="whitespace-pre-line text-base font-semibold text-white">{primary}</p>;
    }
    if (bilingualLayout === 'secondary-only') {
      return (
        <p className="whitespace-pre-line text-base font-semibold text-cyan-200">
          {secondary || primary}
        </p>
      );
    }
    if (bilingualLayout === 'secondary-top') {
      return (
        <>
          {secondary && (
            <p className="whitespace-pre-line text-sm font-medium text-cyan-200">{secondary}</p>
          )}
          <p className="whitespace-pre-line text-base font-semibold text-white">{primary}</p>
        </>
      );
    }
    return (
      <>
        <p className="whitespace-pre-line text-base font-semibold text-white">{primary}</p>
        {secondary && (
          <p className="mt-0.5 whitespace-pre-line text-sm font-medium text-cyan-200">{secondary}</p>
        )}
      </>
    );
  };

  return (
    <section className="flex flex-col border-b border-slate-800 bg-slate-950">
      <div className="relative flex h-44 items-center justify-center overflow-hidden bg-gradient-to-b from-slate-900 via-slate-950 to-black px-4">
        {mediaUrl && isVideo ? (
          <video
            ref={mediaRef as React.RefObject<HTMLVideoElement>}
            src={mediaUrl}
            className="h-full w-full object-contain"
            playsInline
          />
        ) : (
          <>
            {mediaUrl && (
              <audio ref={mediaRef as React.RefObject<HTMLAudioElement>} src={mediaUrl} preload="auto" />
            )}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-25">
              <div className="h-32 w-96 rounded-full bg-gradient-to-r from-cyan-500/40 via-indigo-500/40 to-emerald-500/40 blur-3xl" />
            </div>
            <div className="pointer-events-none absolute top-3 left-4 flex items-center gap-2 text-[11px] font-mono text-slate-500">
              <span
                className={`h-2 w-2 rounded-full ${isPlaying ? 'animate-pulse bg-emerald-400' : 'bg-slate-600'}`}
              />
              <span>PROGRAM MONITOR • 16:9 SAFE AREA</span>
            </div>
            <div className="pointer-events-none absolute top-3 right-4 font-mono text-xs text-slate-400">
              {formatSrtTimecode(currentTimeMs)} / {formatSrtTimecode(durationMs)}
            </div>
          </>
        )}

        {/* Live broadcast subtitle preview overlay */}
        <div className="pointer-events-none absolute inset-x-6 bottom-4 flex flex-col items-center gap-1.5 text-center">
          {activeCues.length > 0 ? (
            activeCues.map((cue) => (
              <div
                key={cue.id}
                className="max-w-2xl rounded-lg bg-black/75 px-4 py-2 shadow-xl ring-1 ring-white/10 backdrop-blur-sm"
              >
                {renderOverlayLines(cue)}
              </div>
            ))
          ) : (
            <div className="rounded-md border border-dashed border-slate-800 bg-slate-950/60 px-3 py-1 text-xs text-slate-500">
              No active subtitle at {formatSrtTimecode(currentTimeMs)}
            </div>
          )}
        </div>
      </div>

      {/* Transport & quick timing toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-slate-900/70 px-4 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSeekRelative(-2000)}
            className="rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
            title="Seek back 2s (J)"
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25 transition hover:bg-cyan-400"
            title="Play / Pause (Space)"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onSeekRelative(2000)}
            className="rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
            title="Seek forward 2s (L)"
          >
            <SkipForward className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="ml-1 rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            title="Mute / Unmute"
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <div className="ml-2 flex items-center rounded-md border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
            {[0.75, 1, 1.25, 1.5].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => onChangeRate(rate)}
                className={`rounded px-1.5 py-0.5 font-mono transition ${
                  playbackRate === rate
                    ? 'bg-cyan-500/25 text-cyan-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            disabled={!selectedCue}
            onClick={onSetCueStartToPlayhead}
            className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 font-mono text-[11px] text-slate-200 transition hover:border-cyan-500/60 disabled:opacity-40"
            title="Set selected cue start to playhead ([)"
          >
            [ Set In
          </button>
          <button
            type="button"
            disabled={!selectedCue}
            onClick={onSetCueEndToPlayhead}
            className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 font-mono text-[11px] text-slate-200 transition hover:border-cyan-500/60 disabled:opacity-40"
            title="Set selected cue end to playhead (])"
          >
            Set Out ]
          </button>
          <button
            type="button"
            disabled={!selectedCue}
            onClick={onSnapSelectedToSpeech}
            className="flex items-center gap-1 rounded-md border border-indigo-500/40 bg-indigo-500/15 px-2 py-1 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/25 disabled:opacity-40"
            title="Snap selected cue boundaries to nearest speech energy onset & offset"
          >
            <Magnet className="h-3.5 w-3.5" />
            <span>Snap Speech</span>
          </button>
          <button
            type="button"
            disabled={!selectedCue}
            onClick={onSplitAtPlayhead}
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-amber-500/60 disabled:opacity-40"
            title="Split selected cue at playhead (S)"
          >
            <Scissors className="h-3.5 w-3.5 text-amber-400" />
            <span>Split</span>
          </button>
        </div>
      </div>
    </section>
  );
};
