import React, { useState } from "react";
import { Icon } from "./Icon";
import { ExerciseThumbnail } from "./ExerciseThumbnail";
import type { ActiveExercise } from "../types";

interface ExerciseVideoSheetProps {
  exercise: ActiveExercise | null;
  onClose: () => void;
  onSaveCustomVideoUrl: (exerciseId: string, url: string) => void;
  onAskCoach: (exercise: ActiveExercise, question: string) => Promise<string>;
  onOpenFormCheck: (exercise: ActiveExercise) => void;
}

function toYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "");
      return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
    }
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return `https://www.youtube-nocookie.com/embed/${v}?rel=0`;
      if (u.pathname.startsWith("/shorts/")) {
        const id = u.pathname.split("/shorts/")[1]?.split("/")[0];
        return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
      }
      if (u.pathname.startsWith("/embed/")) {
        return rawUrl;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export const ExerciseVideoSheet: React.FC<ExerciseVideoSheetProps> = ({
  exercise,
  onClose,
  onSaveCustomVideoUrl,
  onAskCoach,
  onOpenFormCheck,
}) => {
  const [showEmbedPlayer, setShowEmbedPlayer] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlDraft, setUrlDraft] = useState("");
  const [question, setQuestion] = useState("");
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);

  if (!exercise) return null;

  const youtubeSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    exercise.demo_query || `${exercise.name} proper form`
  )}`;
  const youtubeEmbedSearchUrl = `https://www.youtube-nocookie.com/embed?listType=search&list=${encodeURIComponent(
    exercise.demo_query || `${exercise.name} proper form`
  )}`;

  const safeCustomUrl = (() => {
    if (!exercise.custom_video_url) return null;
    try {
      const parsed = new URL(exercise.custom_video_url.trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:"
        ? parsed.href
        : null;
    } catch {
      return null;
    }
  })();

  const customEmbed = safeCustomUrl ? toYouTubeEmbedUrl(safeCustomUrl) : null;
  const isDirectVideo =
    Boolean(safeCustomUrl) && /\.(mp4|webm|mov)(\?|$)/i.test(safeCustomUrl!);

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlDraft.trim()) return;
    onSaveCustomVideoUrl(exercise.id, urlDraft.trim());
    setShowEmbedPlayer(true);
    setShowUrlInput(false);
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || qaLoading) return;
    setQuestion("");
    setQaError(null);
    setQaLoading(true);
    try {
      const answer = await onAskCoach(exercise, q);
      setQaHistory((prev) => [...prev, { q, a: answer }]);
    } catch (err) {
      setQaError(err instanceof Error ? err.message : "Could not reach coach.");
    } finally {
      setQaLoading(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-surface-lowest/80"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="video-sheet-title"
        className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-lg md:max-h-[88vh] z-50 rounded-t-[20px] md:rounded-[20px] bg-surface-low border-t md:border border-outline-subtle px-4 pt-3 pb-6 max-h-[90vh] overflow-y-auto flex flex-col gap-3.5"
      >
        <div className="w-10 h-1 rounded-full bg-outline mx-auto md:hidden shrink-0" aria-hidden="true" />

        {/* Header */}
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="video-sheet-title"
              className="font-headline text-[20px] font-semibold text-on-surface truncate"
            >
              {exercise.name}
            </h2>
            <p className="font-metric text-[12px] text-on-surface-muted tabular-nums">
              {exercise.sets} × {exercise.reps} · Form Demo &amp; Cues
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close exercise video"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-high transition-colors shrink-0"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </header>

        {/* 16:9 Exercise Demo Area */}
        <div className="relative w-full aspect-video rounded-[16px] overflow-hidden bg-surface-lowest border border-outline-subtle">
          {isDirectVideo && safeCustomUrl ? (
            <video
              src={safeCustomUrl}
              controls
              loop
              playsInline
              className="w-full h-full object-cover"
            />
          ) : customEmbed ? (
            <iframe
              src={customEmbed}
              title={`${exercise.name} demo`}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : showEmbedPlayer ? (
            <iframe
              src={youtubeEmbedSearchUrl}
              title={`${exercise.name} demo search`}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div
              onClick={() => setShowEmbedPlayer(true)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setShowEmbedPlayer(true);
              }}
              className="w-full h-full cursor-pointer relative"
            >
              <ExerciseThumbnail name={exercise.name} size="lg" className="w-full h-full border-0" />
              <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-lowest/85 text-accent font-metric text-[11px]">
                  <Icon name="smart_display" className="text-[14px]" />
                  <span>DEMO PLAYER</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-lowest/85 text-on-surface-muted font-metric text-[11px] truncate max-w-[60%]">
                  {exercise.demo_query}
                </span>
              </div>
              <div className="absolute bottom-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full bg-surface-lowest/90 border border-outline-subtle text-on-surface font-label text-[12px]">
                  Tap to load YouTube demo
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Demo Quick Links: Open in YouTube or Paste Custom URL */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <a
            href={youtubeSearchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-full bg-surface-card border border-outline-subtle text-on-surface font-label text-[12px] hover:bg-surface-high transition-colors"
          >
            <Icon name="open_in_new" className="text-[15px] text-accent" />
            <span>Open Demo on YouTube</span>
          </a>

          <button
            type="button"
            onClick={() => {
              setUrlDraft(exercise.custom_video_url || "");
              setShowUrlInput((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-full bg-surface-card border border-outline-subtle text-on-surface-muted hover:text-on-surface font-label text-[12px] transition-colors"
          >
            <Icon name="link" className="text-[15px]" />
            <span>{showUrlInput ? "Hide URL" : "Paste Video URL"}</span>
          </button>
        </div>

        {showUrlInput && (
          <form onSubmit={handleSaveUrl} className="flex items-center gap-2">
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="Paste YouTube or .mp4 link..."
              className="flex-1 min-h-[40px] rounded-[12px] bg-surface-card border border-outline-subtle px-3 py-2 font-body text-[13px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-[12px] bg-accent text-on-accent font-label text-[12px] font-semibold"
            >
              Load
            </button>
          </form>
        )}

        {/* 3 Scannable Key Cues */}
        <div className="flex flex-col gap-1.5">
          <h3 className="font-title text-[14px] font-semibold text-on-surface">
            Key Cues
          </h3>
          <ul className="flex flex-col gap-1.5">
            {exercise.key_cues.slice(0, 3).map((cue, idx) => {
              const isAvoid =
                cue.toLowerCase().startsWith("avoid") || idx === 2;
              return (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-[10px] bg-surface-card border border-outline-subtle px-3 py-2"
                >
                  <Icon
                    name={isAvoid ? "error" : "check_circle"}
                    className={`text-[18px] mt-0.5 shrink-0 ${
                      isAvoid ? "text-danger" : "text-accent"
                    }`}
                  />
                  <span className="font-body text-[13px] leading-[18px] text-on-surface text-pretty">
                    {cue}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Scoped Follow-Up Q&A Results */}
        {qaHistory.length > 0 && (
          <div className="flex flex-col gap-2">
            {qaHistory.map((item, i) => (
              <div
                key={i}
                className="rounded-[12px] bg-surface-card border border-outline-subtle p-3 flex flex-col gap-1.5"
              >
                <p className="font-label text-[12px] text-accent">
                  Q: {item.q}
                </p>
                <p className="font-body text-[13px] leading-[19px] text-on-surface">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        )}

        {qaError && (
          <p className="font-body text-[12px] text-danger">{qaError}</p>
        )}

        {/* Dual Bottom Actions */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFormCheck(exercise);
            }}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-surface-high border border-outline-subtle text-on-surface font-label text-[14px] font-semibold hover:bg-surface-highest transition-colors"
          >
            <Icon name="videocam" className="text-[18px] text-accent" />
            <span>Upload My Set for Form Check</span>
          </button>

          <form
            onSubmit={handleAsk}
            className="flex items-center gap-1 rounded-full bg-surface-card border border-outline-subtle pl-4 pr-1.5 py-1.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask coach about this exercise..."
              aria-label="Ask coach about this exercise"
              className="flex-1 bg-transparent border-0 p-0 font-body text-[14px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:ring-0"
            />
            <button
              type="submit"
              disabled={qaLoading || !question.trim()}
              aria-label="Send question"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-accent text-on-accent hover:bg-on-accent-muted transition-colors shrink-0 disabled:opacity-40"
            >
              <Icon
                name={qaLoading ? "hourglass_top" : "arrow_upward"}
                className="text-[20px]"
              />
            </button>
          </form>
        </div>
      </section>
    </>
  );
};
