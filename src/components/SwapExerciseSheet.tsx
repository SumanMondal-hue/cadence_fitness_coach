import React, { useEffect, useState } from "react";
import { Icon } from "./Icon";
import type { ActiveExercise, SwapReplacement } from "../types";

interface SwapExerciseSheetProps {
  exercise: ActiveExercise | null;
  onClose: () => void;
  onFetchReplacements: (
    exercise: ActiveExercise,
    reason: string,
    customNote: string
  ) => Promise<SwapReplacement[]>;
  onSelectReplacement: (exerciseId: string, replacement: SwapReplacement) => void;
}

const SWAP_REASONS = ["Equipment taken", "Joint pain", "Too tired"] as const;

export const SwapExerciseSheet: React.FC<SwapExerciseSheetProps> = ({
  exercise,
  onClose,
  onFetchReplacements,
  onSelectReplacement,
}) => {
  const [selectedReason, setSelectedReason] = useState<string>("Equipment taken");
  const [customNote, setCustomNote] = useState<string>("");
  const [replacements, setReplacements] = useState<SwapReplacement[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadSuggestions = async (
    target: ActiveExercise,
    reason: string,
    note: string
  ) => {
    setLoading(true);
    setError(null);
    try {
      const items = await onFetchReplacements(target, reason, note);
      setReplacements(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load replacements.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!exercise) return;
    setSelectedReason("Equipment taken");
    setCustomNote("");
    setReplacements([]);
    loadSuggestions(exercise, "Equipment taken", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise?.id]);

  if (!exercise) return null;

  const handleSelectReason = (reason: string) => {
    setSelectedReason(reason);
    loadSuggestions(exercise, reason, customNote);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadSuggestions(exercise, selectedReason, customNote);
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
        aria-labelledby="swap-title"
        className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-lg md:max-h-[88vh] z-50 rounded-t-[20px] md:rounded-[20px] bg-surface-low border-t md:border border-outline-subtle px-4 pt-3 pb-6 max-h-[90vh] overflow-y-auto flex flex-col gap-4"
      >
        <div className="w-10 h-1 rounded-full bg-outline mx-auto md:hidden shrink-0" aria-hidden="true" />

        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="swap-title"
              className="font-headline text-[20px] font-semibold text-on-surface"
            >
              Swap Exercise
            </h2>
            <p className="font-body text-[13px] text-on-surface-muted mt-0.5">
              Replacing {exercise.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close swap exercise"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-high shrink-0"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </header>

        {/* Quick Reason Chips */}
        <div className="flex flex-col gap-2">
          <span className="font-label text-[12px] font-medium text-on-surface-muted">
            Why are you swapping?
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {SWAP_REASONS.map((reason) => {
              const active = selectedReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectReason(reason)}
                  className={`inline-flex items-center min-h-[36px] px-3 py-1 rounded-full font-label text-[12px] font-medium whitespace-nowrap transition-colors duration-100 ${
                    active
                      ? "bg-accent-muted border border-accent text-on-accent-muted"
                      : "bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-high"
                  }`}
                >
                  {reason}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCustomSubmit} className="flex items-center gap-2 mt-1">
            <input
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Optional note (e.g. only dumbbells up to 40)"
              className="flex-1 min-h-[40px] rounded-[12px] bg-surface-card border border-outline-subtle px-3 py-2 font-body text-[13px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={loading}
              className="min-h-[40px] px-3.5 rounded-[12px] bg-surface-high border border-outline-subtle text-on-surface font-label text-[12px] font-medium hover:bg-surface-highest disabled:opacity-50"
            >
              Refresh
            </button>
          </form>
        </div>

        {/* AI-Suggested Replacement Cards */}
        <div className="flex flex-col gap-3">
          <span className="font-label text-[12px] font-medium text-on-surface-muted">
            AI-Suggested Replacements
          </span>

          {loading && (
            <div className="rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
              <span className="font-body text-[14px] text-on-surface-muted">
                Finding tailored replacements...
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-[12px] bg-danger-container/60 border border-danger/40 p-3 text-[13px] text-on-danger-container">
              {error}
            </div>
          )}

          {!loading &&
            replacements.map((rep, idx) => (
              <article
                key={`${rep.name}-${idx}`}
                className="w-full rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex flex-col gap-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-title text-[16px] font-semibold text-on-surface">
                      {rep.name}
                    </h3>
                    <span className="font-metric text-[12px] text-on-surface-muted px-2 py-0.5 rounded-full bg-surface-high tabular-nums">
                      {rep.sets} × {rep.reps}
                    </span>
                  </div>
                  <p className="font-body text-[13px] text-on-surface-muted text-pretty">
                    {rep.rationale || rep.cue}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectReplacement(exercise.id, rep);
                    onClose();
                  }}
                  className={`inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-full font-label text-[14px] font-semibold transition-colors duration-100 shrink-0 ${
                    idx === 0
                      ? "bg-accent text-on-accent hover:bg-on-accent-muted"
                      : "bg-surface-high border border-outline-subtle text-on-surface hover:bg-surface-highest"
                  }`}
                >
                  Select
                </button>
              </article>
            ))}
        </div>
      </section>
    </>
  );
};
