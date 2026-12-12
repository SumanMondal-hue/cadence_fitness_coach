let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

/**
 * Call synchronously inside user click/tap handlers (e.g. completing a set or
 * toggling the rest timer) so mobile & desktop browsers allow audio playback
 * later when the countdown hits 0:00.
 */
export function unlockRestAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context restrictions gracefully
  }
}

export function playRestCompleteSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    // Crisp 3-pulse gym interval chime (A5 -> A5 -> D6)
    const notes = [
      { freq: 880, start: 0, duration: 0.14 },
      { freq: 880, start: 0.2, duration: 0.14 },
      { freq: 1174.66, start: 0.4, duration: 0.34 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.28, now + note.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }
  } catch {
    // Ignore audio failures gracefully
  }
}

export function triggerRestCompleteVibration(): boolean {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      return navigator.vibrate([220, 110, 220, 110, 320]);
    }
  } catch {
    // Ignore vibration API errors
  }
  return false;
}

export function stopRestVibration(): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(0);
    }
  } catch {
    // Ignore
  }
}

export function playRestCompleteAlert(options: {
  sound: boolean;
  vibrate: boolean;
}): void {
  if (options.sound) {
    playRestCompleteSound();
  }
  if (options.vibrate) {
    triggerRestCompleteVibration();
  }
}
