import React, { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import type { ActiveExercise, FormCheckResult } from "../types";

interface FormCheckSheetProps {
  exercise: ActiveExercise | null;
  onClose: () => void;
  onAnalyzeVideo: (file: File, exerciseName?: string) => Promise<FormCheckResult>;
}

export const FormCheckSheet: React.FC<FormCheckSheetProps> = ({
  exercise,
  onClose,
  onAnalyzeVideo,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<FormCheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setResult(null);
    setError(null);
    setLoading(false);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [exercise?.id]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!exercise) return null;

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setResult(null);

    if (file.size > 15 * 1024 * 1024) {
      setError(
        `Clip is ${(file.size / (1024 * 1024)).toFixed(
          1
        )} MB. Please choose a short clip under 15 MB so upload and analysis stay fast.`
      );
      return;
    }

    const objUrl = URL.createObjectURL(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objUrl;
    });

    setLoading(true);
    try {
      const feedback = await onAnalyzeVideo(file, exercise.name);
      setResult(feedback);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze clip.");
    } finally {
      setLoading(false);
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
        aria-labelledby="form-check-sheet-title"
        className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-lg md:max-h-[88vh] z-50 rounded-t-[20px] md:rounded-[20px] bg-surface-low border-t md:border border-outline-subtle px-4 pt-3 pb-6 max-h-[90vh] overflow-y-auto flex flex-col gap-4"
      >
        <div className="w-10 h-1 rounded-full bg-outline mx-auto md:hidden shrink-0" aria-hidden="true" />

        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-accent-muted text-on-accent-muted font-label text-[12px]">
              <Icon name="videocam" className="text-[14px]" />
              <span>AI Form Check</span>
            </span>
            <h2
              id="form-check-sheet-title"
              className="font-headline text-[20px] font-semibold text-on-surface mt-1 truncate"
            >
              {exercise.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close form check"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-high shrink-0"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </header>

        <input
          ref={fileRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={handleFilePick}
        />

        {previewUrl ? (
          <div className="w-full aspect-video rounded-[16px] overflow-hidden bg-surface-lowest border border-outline-subtle">
            <video
              src={previewUrl}
              controls
              playsInline
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full aspect-video rounded-[16px] bg-surface-card border border-dashed border-outline flex flex-col items-center justify-center gap-2 hover:bg-surface-high transition-colors"
          >
            <span className="w-12 h-12 rounded-full bg-accent-muted text-accent flex items-center justify-center">
              <Icon name="videocam" className="text-[24px]" />
            </span>
            <span className="font-title text-[15px] font-semibold text-on-surface">
              Upload or Record Your Set
            </span>
            <span className="font-body text-[12px] text-on-surface-muted">
              Short clip under 15 MB · Checked against your injury guardrails
            </span>
          </button>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[12px] bg-danger-container/60 border border-danger/40 p-3 flex items-start gap-2"
          >
            <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
            <p className="font-body text-[13px] text-on-danger-container">{error}</p>
          </div>
        )}

        {loading && (
          <div className="rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
            <span className="font-body text-[14px] text-on-surface-muted">
              Analyzing bar path, tempo, and joint alignment...
            </span>
          </div>
        )}

        {result && (
          <article className="rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-title text-[14px] font-semibold text-on-surface">
                {result.exercise_detected}
              </h3>
            </div>
            <p className="font-body text-[13px] text-on-surface-muted">
              {result.summary}
            </p>
            <ul className="flex flex-col gap-2">
              {result.cues.map((cue, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span
                    className={`px-1.5 py-0.5 rounded-[6px] font-metric text-[12px] tabular-nums shrink-0 ${
                      cue.status === "fix"
                        ? "bg-danger-container/70 text-on-danger-container"
                        : "bg-accent-muted text-on-accent-muted"
                    }`}
                  >
                    {cue.timestamp}
                  </span>
                  <span className="font-body text-[13px] leading-[18px] text-on-surface">
                    {cue.observation}
                  </span>
                </li>
              ))}
            </ul>
            {result.next_set_fix && (
              <div className="rounded-[10px] bg-surface-low border border-outline-subtle px-3 py-2 flex items-start gap-2">
                <Icon name="lightbulb" className="text-[16px] text-accent mt-0.5 shrink-0" />
                <p className="font-body text-[13px] text-on-surface">
                  <span className="font-semibold">Next set: </span>
                  {result.next_set_fix}
                </p>
              </div>
            )}
          </article>
        )}

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-accent text-on-accent font-label text-[14px] font-semibold hover:bg-on-accent-muted transition-colors disabled:opacity-50"
        >
          <Icon name="upload" className="text-[18px]" />
          <span>{previewUrl ? "Upload Another Clip" : "Select Video Clip"}</span>
        </button>
      </section>
    </>
  );
};
