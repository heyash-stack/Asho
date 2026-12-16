/**
 * Zero-dependency Web Audio API repeating order alert sound.
 * Works across mobile & desktop browsers with no external MP3/WAV files.
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

/**
 * Unlocks / resumes the Web Audio API context on the first user gesture
 * so future Realtime INSERT alerts can play immediately without browser autoplay blocks.
 */
export function unlockAudioAlert(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // Ignore until next user gesture
    });
  }
}

/**
 * Plays a crisp 2-tone restaurant-style "ding-dong" notification chime.
 */
export function playOrderBeepOnce(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.28, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playTone(880, 0, 0.18);
    playTone(1174.66, 0.2, 0.28);
  } catch {
    // Ignore autoplay errors until user interacts with page
  }
}

/**
 * Starts a repeating alert beep every 2.4s until the returned stop() function is called.
 */
export function startRepeatingOrderAlert(): () => void {
  playOrderBeepOnce();
  const intervalId = window.setInterval(() => {
    playOrderBeepOnce();
  }, 2400);

  return () => {
    window.clearInterval(intervalId);
  };
}
