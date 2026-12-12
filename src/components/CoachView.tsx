import React, { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { ExerciseThumbnail } from "./ExerciseThumbnail";
import { WeeklyPreviewCard } from "./WeeklyPreviewCard";
import { addDaysISO, formatHeaderDate, formatMonthDay, getTodayISO } from "../storage";
import { calculateWorkoutStreaks } from "../utils/calendar";
import type {
  ChatMessage,
  CoachAttachedContext,
  TemporaryContextItem,
  WeeklyScheduleDay,
  WeightUnit,
  WorkoutHistoryEntry,
  WorkoutProposal,
} from "../types";

interface CoachViewProps {
  unit: WeightUnit;
  onToggleUnit: () => void;
  onOpenMemory: () => void;
  onOpenCalendar: () => void;
  userDisplayName?: string;
  userPhotoUrl?: string;
  isGuest?: boolean;
  activeTempContext: TemporaryContextItem[];
  onDismissTempContext: (id: string) => void;
  onAddTempContext: (items: Array<{ note: string; event_date: string; expires_at: string }>) => void;
  messages: ChatMessage[];
  isCoachLoading: boolean;
  errorBanner: string | null;
  onClearError: () => void;
  onSendMessage: (text: string, attachedContext?: CoachAttachedContext | null) => Promise<void>;
  onUploadFormCheckVideo: (file: File) => Promise<void>;
  onLockProposal: (proposal: WorkoutProposal) => void;
  lockedProposalIds: string[];
  workoutHistory: WorkoutHistoryEntry[];
  onViewDayInWorkouts: (day: WeeklyScheduleDay) => void;
  attachedContext: CoachAttachedContext | null;
  onDismissAttachedContext: () => void;
}

const SLEEP_OPTIONS = ["<6h", "6–7h", "8h+"] as const;
const SORENESS_OPTIONS = ["Fresh", "Upper sore", "Lower sore", "Fatigued"] as const;
const TIME_OPTIONS = ["30m", "45m", "60m+"] as const;
const EXPIRY_DAYS_OPTIONS = [
  { label: "2 days", days: 2 },
  { label: "3 days", days: 3 },
  { label: "5 days", days: 5 },
];

export const CoachView: React.FC<CoachViewProps> = ({
  unit,
  onToggleUnit,
  onOpenMemory,
  onOpenCalendar,
  userDisplayName,
  userPhotoUrl,
  isGuest,
  activeTempContext,
  onDismissTempContext,
  onAddTempContext,
  messages,
  isCoachLoading,
  errorBanner,
  onClearError,
  onSendMessage,
  onUploadFormCheckVideo,
  onLockProposal,
  lockedProposalIds,
  workoutHistory,
  onViewDayInWorkouts,
  attachedContext,
  onDismissAttachedContext,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [inputText, setInputText] = useState("");
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [sleepChoice, setSleepChoice] = useState<string>("6–7h");
  const [sorenessChoice, setSorenessChoice] = useState<string>("Fresh");
  const [timeChoice, setTimeChoice] = useState<string>("45m");
  const [sportNote, setSportNote] = useState("");
  const [sportExpiryDays, setSportExpiryDays] = useState<number>(3);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const todayISO = getTodayISO();
  const headerDateLabel = formatHeaderDate(todayISO);
  const streaks = calculateWorkoutStreaks(workoutHistory, todayISO);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isCoachLoading]);

  useEffect(() => {
    if (attachedContext?.id) {
      chatInputRef.current?.focus();
    }
  }, [attachedContext?.id]);

  const handleSubmitChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isCoachLoading) return;
    setInputText("");
    await onSendMessage(trimmed, attachedContext);
  };

  const handleQuickPrompt = async (prompt: string) => {
    if (isCoachLoading) return;
    setInputText("");
    await onSendMessage(prompt, attachedContext);
  };

  const quickPrompts = attachedContext
    ? attachedContext.kind === "weekly"
      ? [
          "Swap training days this week",
          "Switch to a 3-day split",
          "Reduce weekly volume",
          "Shift focus toward upper body",
        ]
      : (attachedContext.exercises?.length ?? 0) === 0
      ? [
          "Turn into a 25m mobility flow",
          "Swap to light upper body",
          "Add a 15m core finisher",
        ]
      : [
          `Shorten ${attachedContext.dayShort || "this"} to 30 min`,
          "Swap an exercise for joint comfort",
          "Lower intensity for fatigue",
          "Increase hypertrophy volume",
        ]
    : [
        "Show my weekly preview",
        "Show today's workout",
        "What's my schedule for the week?",
        "Feeling sore",
      ];

  const inputPlaceholder = attachedContext
    ? attachedContext.kind === "weekly"
      ? "Ask to adjust your weekly schedule..."
      : attachedContext.kind === "active_workout"
      ? `Ask to modify ${attachedContext.sessionTitle || "this workout"}...`
      : `Ask to modify ${attachedContext.dayShort ? `${attachedContext.dayShort}'s ` : ""}${attachedContext.sessionTitle || "session"}...`
    : "Ask your coach or adjust today...";

  const attachedHelperText = attachedContext
    ? attachedContext.kind === "weekly"
      ? "Modifying your 7-day schedule · Send changes or tap × to clear"
      : attachedContext.kind === "active_workout"
      ? "Modifying your in-progress workout · Send changes or tap × to clear"
      : "Modifying this scheduled session · Send changes or tap × to clear"
    : null;

  const handleCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCoachLoading) return;

    const newContextItems: Array<{ note: string; event_date: string; expires_at: string }> = [];

    if (sleepChoice === "<6h") {
      newContextItems.push({
        note: "<6h sleep",
        event_date: todayISO,
        expires_at: addDaysISO(todayISO, 1),
      });
    } else if (sleepChoice) {
      newContextItems.push({
        note: `${sleepChoice} sleep`,
        event_date: todayISO,
        expires_at: addDaysISO(todayISO, 1),
      });
    }

    if (sorenessChoice && sorenessChoice !== "Fresh") {
      newContextItems.push({
        note: sorenessChoice,
        event_date: todayISO,
        expires_at: addDaysISO(todayISO, 2),
      });
    }

    if (sportNote.trim()) {
      newContextItems.push({
        note: sportNote.trim(),
        event_date: addDaysISO(todayISO, sportExpiryDays),
        expires_at: addDaysISO(todayISO, sportExpiryDays),
      });
    }

    if (newContextItems.length > 0) {
      onAddTempContext(newContextItems);
    }

    const summaryParts = [
      `Daily check-in: Sleep ${sleepChoice}`,
      `Readiness: ${sorenessChoice}`,
      `Available time: ${timeChoice}`,
      sportNote.trim()
        ? `Upcoming sport/event: ${sportNote.trim()} (in ${sportExpiryDays} days)`
        : null,
      "Please plan today's workout tailored to this.",
    ].filter(Boolean);

    setCheckInOpen(false);
    setSportNote("");
    await onSendMessage(summaryParts.join(". "));
  };

  const handleVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await onUploadFormCheckVideo(file);
  };

  const handleVoiceInput = () => {
    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setVoiceNotice("Voice dictation is not supported in this browser. Type your message instead.");
      setTimeout(() => setVoiceNotice(null), 3500);
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor() as {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      recognition.lang = "en-US";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setIsListening(true);
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-surface">
      {/* Sticky Top App Header & Active Context Strip */}
      <header className="sticky top-0 z-30 bg-surface-low border-b border-outline-subtle">
        <div className="max-w-3xl mx-auto w-full">
          <div className="px-3 sm:px-4 pt-3 pb-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            {/* Row 1 (mobile): Brand + Profile */}
            <div className="flex items-center justify-between gap-2 sm:justify-start sm:gap-3 min-w-0">
              <span className="font-headline text-[19px] sm:text-[20px] leading-[26px] font-semibold text-on-surface tracking-tight whitespace-nowrap shrink-0">
                Cadence
              </span>

              {/* Desktop inline Calendar button */}
              <button
                type="button"
                onClick={onOpenCalendar}
                aria-label={`Open workout calendar, ${headerDateLabel}, ${streaks.currentStreak} day streak`}
                className="hidden sm:inline-flex pixel-btn-accent items-center gap-1.5 min-h-[36px] px-3 py-1 text-on-surface font-metric text-[12px] leading-[16px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Icon name="calendar_today" className="text-[14px] text-accent shrink-0" />
                <span className="text-on-surface">{headerDateLabel}</span>
                {streaks.completedToday && (
                  <Icon
                    name="check_circle"
                    filled
                    className="text-[14px] text-accent shrink-0"
                  />
                )}
                {streaks.currentStreak > 0 && (
                  <span className="text-accent tabular-nums">
                    · {streaks.currentStreak}d
                  </span>
                )}
              </button>

              {/* Mobile-only Profile trigger aligned right on Row 1 */}
              <button
                type="button"
                onClick={onOpenMemory}
                aria-label="Open profile, memory and history"
                className="inline-flex sm:hidden pixel-btn items-center gap-1.5 min-h-[36px] pl-1.5 pr-2 py-1 text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0 cursor-pointer"
              >
                {userPhotoUrl && !avatarFailed ? (
                  <img
                    src={userPhotoUrl}
                    alt={userDisplayName || "Profile"}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-6 h-6 rounded-[3px] object-cover border border-outline-subtle shrink-0"
                  />
                ) : (
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-[3px] bg-accent-muted text-on-accent-muted font-metric text-[11px] font-bold shrink-0">
                    {isGuest
                      ? "G"
                      : (userDisplayName || "A").trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <Icon name="history" className="text-[16px] text-on-surface-muted shrink-0" />
              </button>
            </div>

            {/* Row 2 (mobile): Calendar & lbs/kg cleanly separated with zero overlap */}
            <div className="flex items-center justify-between gap-2 sm:justify-end sm:gap-2.5 shrink-0">
              {/* Mobile inline Calendar button */}
              <button
                type="button"
                onClick={onOpenCalendar}
                aria-label={`Open workout calendar, ${headerDateLabel}, ${streaks.currentStreak} day streak`}
                className="inline-flex sm:hidden pixel-btn-accent items-center gap-1.5 min-h-[36px] px-2.5 py-1 text-on-surface font-metric text-[12px] leading-[16px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap min-w-0 cursor-pointer"
              >
                <Icon name="calendar_today" className="text-[14px] text-accent shrink-0" />
                <span className="text-on-surface truncate">{headerDateLabel}</span>
                {streaks.completedToday && (
                  <Icon
                    name="check_circle"
                    filled
                    className="text-[14px] text-accent shrink-0"
                  />
                )}
                {streaks.currentStreak > 0 && (
                  <span className="text-accent tabular-nums shrink-0">
                    · {streaks.currentStreak}d
                  </span>
                )}
              </button>

              {/* Quick lbs / kg Pixel Unit Toggle */}
              <button
                type="button"
                onClick={onToggleUnit}
                aria-label={`Switch weight unit, currently ${unit}`}
                className="pixel-btn inline-flex items-center justify-center min-h-[36px] px-3 py-1 text-on-surface font-metric text-[12px] leading-[16px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className={unit === "lbs" ? "text-accent font-bold" : "text-on-surface-muted font-medium"}>
                  lbs
                </span>
                <span className="mx-1.5 text-outline">/</span>
                <span className={unit === "kg" ? "text-accent font-bold" : "text-on-surface-muted font-medium"}>
                  kg
                </span>
              </button>

              {/* Desktop Profile & Memory Drawer Trigger */}
              <button
                type="button"
                onClick={onOpenMemory}
                aria-label="Open profile, memory and history"
                className="hidden sm:inline-flex pixel-btn items-center gap-2 min-h-[36px] pl-1.5 pr-2.5 py-1 text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0 cursor-pointer"
              >
                {userPhotoUrl && !avatarFailed ? (
                  <img
                    src={userPhotoUrl}
                    alt={userDisplayName || "Profile"}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-6 h-6 rounded-[3px] object-cover border border-outline-subtle shrink-0"
                  />
                ) : (
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-[3px] bg-accent-muted text-on-accent-muted font-metric text-[11px] font-bold shrink-0">
                    {isGuest
                      ? "G"
                      : (userDisplayName || "A").trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="font-label text-[12px] font-medium text-on-surface max-w-[96px] truncate">
                  {isGuest ? "Guest" : userDisplayName?.split(" ")[0] || "Profile"}
                </span>
                <Icon name="history" className="text-[16px] text-on-surface-muted shrink-0" />
              </button>
            </div>
          </div>

          {/* Active Context Strip */}
          {activeTempContext.length > 0 && (
            <div
              className="px-4 pb-3 flex items-center gap-2 overflow-x-auto no-scrollbar"
              aria-label="Active life context"
            >
              {activeTempContext.map((item, index) => {
                const isHighlight = index === 0;
                const expLabel =
                  item.expires_at === todayISO
                    ? "Today"
                    : `Exp ${formatMonthDay(item.expires_at)}`;
                return (
                  <span
                    key={item.id}
                    className={`inline-flex items-center gap-1 min-h-[32px] pl-3 pr-1 py-1 rounded-full border font-label text-[12px] font-medium whitespace-nowrap shrink-0 ${
                      isHighlight
                        ? "bg-info-container border-outline-subtle text-on-info-container"
                        : "bg-surface-card border-outline-subtle text-on-surface"
                    }`}
                  >
                    <span>
                      {item.note} · {expLabel}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${item.note}`}
                      onClick={() => onDismissTempContext(item.id)}
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full transition-colors duration-100 ${
                        isHighlight
                          ? "text-on-info-container hover:bg-surface-highest"
                          : "text-on-surface-muted hover:text-on-surface hover:bg-surface-high"
                      }`}
                    >
                      <Icon name="close" className="text-[14px]" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* Main Feed */}
      <main
        className={`flex-1 max-w-3xl mx-auto w-full px-4 pt-4 flex flex-col gap-4 ${
          attachedContext ? "pb-60" : "pb-48"
        }`}
      >
        {/* Error Banner */}
        {errorBanner && (
          <div
            role="alert"
            className="rounded-lg bg-danger-container/60 border border-danger/40 px-4 py-3 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2 min-w-0">
              <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
              <p className="font-body text-[13px] text-on-danger-container">{errorBanner}</p>
            </div>
            <button
              type="button"
              onClick={onClearError}
              aria-label="Dismiss error"
              className="text-on-danger-container hover:text-on-surface shrink-0"
            >
              <Icon name="close" className="text-[16px]" />
            </button>
          </div>
        )}

        {voiceNotice && (
          <div className="rounded-lg bg-surface-card border border-outline-subtle px-4 py-2.5 text-[13px] text-on-surface-muted">
            {voiceNotice}
          </div>
        )}

        {/* Collapsible Quick Daily Check-In Card */}
        <section
          aria-label="Quick Daily Check-In"
          className="rounded-[16px] bg-surface-card border border-outline-subtle overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setCheckInOpen((prev) => !prev)}
            aria-expanded={checkInOpen}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-surface-high/50 transition-colors duration-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-accent-muted text-on-accent-muted shrink-0">
                <Icon name="bolt" className="text-[18px]" />
              </span>
              <div className="min-w-0">
                <h2 className="font-title text-[14px] font-semibold text-on-surface">
                  Quick Daily Check-In
                </h2>
                <p className="font-body text-[12px] text-on-surface-muted truncate">
                  {checkInOpen
                    ? "Log sleep, soreness & time to tailor today's plan"
                    : `${sleepChoice} sleep · ${sorenessChoice} · ${timeChoice}`}
                </p>
              </div>
            </div>
            <Icon
              name={checkInOpen ? "expand_less" : "expand_more"}
              className="text-[20px] text-on-surface-muted shrink-0"
            />
          </button>

          {checkInOpen && (
            <form
              onSubmit={handleCheckInSubmit}
              className="px-4 pb-4 pt-2 border-t border-outline-subtle flex flex-col gap-3.5"
            >
              {/* Sleep */}
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-medium text-on-surface-muted">
                  Sleep
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {SLEEP_OPTIONS.map((opt) => {
                    const active = sleepChoice === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSleepChoice(opt)}
                        className={`min-h-[36px] px-3 py-1 rounded-full font-label text-[12px] font-medium border transition-colors duration-100 ${
                          active
                            ? "bg-accent-muted border-accent text-on-accent-muted"
                            : "bg-surface-low border-outline-subtle text-on-surface hover:bg-surface-high"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Energy / Soreness */}
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-medium text-on-surface-muted">
                  Energy &amp; Soreness
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {SORENESS_OPTIONS.map((opt) => {
                    const active = sorenessChoice === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSorenessChoice(opt)}
                        className={`min-h-[36px] px-3 py-1 rounded-full font-label text-[12px] font-medium border transition-colors duration-100 ${
                          active
                            ? "bg-accent-muted border-accent text-on-accent-muted"
                            : "bg-surface-low border-outline-subtle text-on-surface hover:bg-surface-high"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time */}
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-medium text-on-surface-muted">
                  Available Time
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {TIME_OPTIONS.map((opt) => {
                    const active = timeChoice === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setTimeChoice(opt)}
                        className={`min-h-[36px] px-3 py-1 rounded-full font-label text-[12px] font-medium border transition-colors duration-100 ${
                          active
                            ? "bg-accent-muted border-accent text-on-accent-muted"
                            : "bg-surface-low border-outline-subtle text-on-surface hover:bg-surface-high"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Upcoming Sport / Event */}
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-medium text-on-surface-muted">
                  Upcoming Sport / Event (optional)
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={sportNote}
                    onChange={(e) => setSportNote(e.target.value)}
                    placeholder="e.g. Sunday pickup soccer"
                    className="flex-1 min-h-[40px] rounded-[12px] bg-surface-low border border-outline-subtle px-3 py-2 font-body text-[14px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
                  />
                  <select
                    aria-label="Auto-expiry timeframe"
                    value={sportExpiryDays}
                    onChange={(e) => setSportExpiryDays(Number(e.target.value))}
                    className="min-h-[40px] rounded-[12px] bg-surface-low border border-outline-subtle px-2.5 py-2 font-metric text-[12px] text-on-surface focus:outline-none focus:border-accent"
                  >
                    {EXPIRY_DAYS_OPTIONS.map((opt) => (
                      <option key={opt.days} value={opt.days}>
                        Exp {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={isCoachLoading}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-accent text-on-accent font-label text-[14px] font-semibold hover:bg-on-accent-muted active:scale-[0.98] transition-all duration-100 disabled:opacity-50"
              >
                <Icon name="check" className="text-[18px]" />
                <span>Log Check-In &amp; Plan Today</span>
              </button>
            </form>
          )}
        </section>

        {/* Chat Feed */}
        {messages.map((msg) => {
          if (msg.role === "user") {
            return (
              <div key={msg.id} className="flex justify-end">
                {msg.video_preview ? (
                  <div className="max-w-[85%] rounded-[16px] rounded-br-[6px] bg-surface-high p-2 border border-outline-subtle flex flex-col gap-1.5">
                    {msg.video_preview.url ? (
                      <div className="relative w-60 aspect-video rounded-[12px] overflow-hidden bg-surface-lowest border border-outline-subtle">
                        <video
                          src={msg.video_preview.url}
                          controls
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="relative w-56 aspect-video rounded-[12px] overflow-hidden bg-surface-lowest border border-outline-subtle">
                        <ExerciseThumbnail
                          name="Incline Dumbbell Press"
                          size="lg"
                          className="w-full h-full border-0"
                        />
                        <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-surface-lowest/85 text-on-surface font-metric text-[12px] tabular-nums">
                          {msg.video_preview.label}
                        </span>
                      </div>
                    )}
                    {msg.text && (
                      <p className="px-2 pb-1 font-body text-[14px] text-on-surface text-pretty">
                        {msg.text}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="max-w-[85%] rounded-[16px] rounded-br-[6px] bg-surface-high px-4 py-3 border border-outline-subtle">
                    {msg.attached_context_label && (
                      <p className="font-label text-[11px] font-semibold text-accent mb-1 flex items-center gap-1">
                        <Icon name="tune" className="text-[13px]" />
                        <span>{msg.attached_context_label}</span>
                      </p>
                    )}
                    <p className="font-body text-[15px] leading-[22px] text-on-surface text-pretty">
                      {msg.text}
                    </p>
                  </div>
                )}
              </div>
            );
          }

          const isLocked =
            msg.workout_proposal && lockedProposalIds.includes(msg.workout_proposal.id);

          return (
            <div key={msg.id} className="flex flex-col items-start gap-3">
              {msg.text && (
                <div className="max-w-[90%] rounded-[16px] rounded-bl-[6px] bg-surface-low px-4 py-3 border border-outline-subtle">
                  <p className="font-body text-[15px] leading-[22px] text-on-surface text-pretty">
                    {msg.text}
                  </p>
                  {msg.extracted_badges && msg.extracted_badges.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-outline-subtle flex items-center gap-1.5 flex-wrap">
                      <Icon name="memory" className="text-[14px] text-accent" />
                      <span className="font-label text-[12px] text-on-surface-muted">
                        Saved to memory: {msg.extracted_badges.join(" · ")}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Structured Workout Proposal Card */}
              {msg.workout_proposal && (
                <article className="w-full rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3">
                  <header className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-headline text-[20px] leading-[26px] font-semibold text-on-surface text-balance">
                        {msg.workout_proposal.title}
                      </h3>
                      <p className="font-metric text-[12px] text-on-surface-muted mt-1 tabular-nums">
                        {msg.workout_proposal.duration_min} min ·{" "}
                        {msg.workout_proposal.exercises.length} exercises
                      </p>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-accent-muted text-on-accent-muted font-label text-[12px] font-medium whitespace-nowrap">
                      Today’s Plan
                    </span>
                  </header>

                  <ul className="divide-y divide-outline-subtle border-y border-outline-subtle">
                    {msg.workout_proposal.exercises.map((ex, idx) => (
                      <li
                        key={`${ex.name}-${idx}`}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <span className="font-body text-[15px] text-on-surface">
                          {ex.name}
                        </span>
                        <span className="font-metric text-[12px] text-on-surface-muted tabular-nums shrink-0">
                          {ex.sets} × {ex.reps}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <footer>
                    <button
                      type="button"
                      onClick={() => onLockProposal(msg.workout_proposal!)}
                      className={`w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-full font-label text-[14px] font-semibold transition-all duration-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isLocked
                          ? "bg-accent-muted border border-accent text-on-accent-muted"
                          : "bg-accent text-on-accent hover:bg-on-accent-muted"
                      }`}
                    >
                      <Icon name={isLocked ? "check_circle" : "lock"} className="text-[20px]" />
                      <span>
                        {isLocked ? "Locked In · Open Workout" : "Lock In Workout"}
                      </span>
                    </button>
                  </footer>
                </article>
              )}

              {/* Weekly Preview Card */}
              {msg.weekly_preview && (
                <WeeklyPreviewCard
                  weekly={msg.weekly_preview}
                  onLockProposal={onLockProposal}
                  onViewDayAsToday={onViewDayInWorkouts}
                />
              )}

              {/* Form Check Feedback Card */}
              {msg.form_check && (
                <article className="w-full max-w-[95%] rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3">
                  <header className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Icon name="videocam" className="text-[16px] text-accent" />
                      <h3 className="font-title text-[14px] font-semibold text-on-surface">
                        Form Check · {msg.form_check.exercise_detected}
                      </h3>
                    </div>
                  </header>
                  <p className="font-body text-[13px] text-on-surface-muted">
                    {msg.form_check.summary}
                  </p>
                  <ul className="flex flex-col gap-2">
                    {msg.form_check.cues.map((cue, idx) => (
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
                        <span className="font-body text-[13px] leading-[18px] text-on-surface text-pretty">
                          {cue.observation}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {msg.form_check.next_set_fix && (
                    <div className="rounded-[10px] bg-surface-low border border-outline-subtle px-3 py-2 flex items-start gap-2">
                      <Icon name="lightbulb" className="text-[16px] text-accent mt-0.5 shrink-0" />
                      <p className="font-body text-[13px] text-on-surface">
                        <span className="font-semibold">Next set: </span>
                        {msg.form_check.next_set_fix}
                      </p>
                    </div>
                  )}
                </article>
              )}
            </div>
          );
        })}

        {isCoachLoading && (
          <div className="flex items-start">
            <div className="rounded-[16px] rounded-bl-[6px] bg-surface-low px-4 py-3 border border-outline-subtle flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
              <span className="font-body text-[14px] text-on-surface-muted">
                Coach is thinking...
              </span>
            </div>
          </div>
        )}

        <div ref={feedEndRef} />
      </main>

      {/* Hidden Video File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleVideoFileChange}
      />

      {/* Fixed Bottom Dock (Quick Prompts + Attached Context Chip + Input Bar — sits right above Persistent Nav) */}
      <div className="fixed bottom-[64px] inset-x-0 z-20 bg-surface-low border-t border-outline-subtle">
        <div className="max-w-3xl mx-auto w-full">
          {/* Quick-prompt suggestion buttons */}
          <div className="px-4 pt-2 pb-1.5 flex items-center gap-2.5 overflow-x-auto no-scrollbar">
            {quickPrompts.map((label) => (
              <button
                key={label}
                type="button"
                disabled={isCoachLoading}
                onClick={() => handleQuickPrompt(label)}
                className={`inline-flex items-center min-h-[36px] px-3 py-1 font-label text-[12px] font-medium whitespace-nowrap disabled:opacity-50 shrink-0 cursor-pointer ${
                  attachedContext
                    ? "pixel-btn-accent text-on-surface"
                    : "pixel-btn text-on-surface"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Attached Workout / Schedule Context Chip */}
          {attachedContext && (
            <div className="px-4 pt-1 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 max-w-full min-h-[32px] pl-2.5 pr-1 py-0.5 rounded-full bg-accent-muted border border-accent/45 text-on-accent-muted font-label text-[12px] font-medium">
                  <Icon
                    name={attachedContext.kind === "weekly" ? "calendar_month" : "fitness_center"}
                    className="text-[14px] text-accent shrink-0"
                  />
                  <span className="truncate">{attachedContext.label}</span>
                  <button
                    type="button"
                    onClick={onDismissAttachedContext}
                    aria-label={`Remove ${attachedContext.label} context`}
                    className="inline-flex items-center justify-center w-6 h-6 rounded-full text-on-accent-muted hover:bg-surface-lowest/40 hover:text-on-surface transition-colors shrink-0"
                  >
                    <Icon name="close" className="text-[14px]" />
                  </button>
                </span>
              </div>
              {attachedHelperText && (
                <p className="font-label text-[11px] text-on-surface-muted pl-1">
                  {attachedHelperText}
                </p>
              )}
            </div>
          )}

          {/* Rounded Text Input Bar */}
          <div className="px-4 py-2">
            <form
              onSubmit={handleSubmitChat}
              className={`flex items-center gap-1 rounded-full bg-surface-card border pl-4 pr-1.5 py-1.5 transition-colors ${
                attachedContext
                  ? "border-accent/50 focus-within:border-accent"
                  : "border-outline-subtle focus-within:border-accent/60"
              }`}
            >
              <input
                ref={chatInputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={inputPlaceholder}
                aria-label="Message AI coach"
                className="flex-1 bg-transparent border-0 p-0 font-body text-[15px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:ring-0"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isCoachLoading}
                aria-label="Upload set video for form check"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-high transition-colors duration-100 disabled:opacity-50"
              >
                <Icon name="videocam" className="text-[20px]" />
              </button>
              <button
                type="button"
                onClick={handleVoiceInput}
                aria-label={isListening ? "Listening for voice" : "Voice input"}
                className={`inline-flex items-center justify-center w-10 h-10 rounded-full transition-colors duration-100 ${
                  isListening
                    ? "bg-accent-muted text-accent"
                    : "text-on-surface-muted hover:text-on-surface hover:bg-surface-high"
                }`}
              >
                <Icon name="mic" className="text-[20px]" />
              </button>
              <button
                type="submit"
                disabled={isCoachLoading || !inputText.trim()}
                aria-label="Send message"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-accent text-on-accent hover:bg-on-accent-muted transition-colors duration-100 disabled:opacity-40"
              >
                <Icon name="arrow_upward" className="text-[20px]" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
