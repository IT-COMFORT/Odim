let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Plays a soft, pleasant iPhone/Telegram-style upward pop when sending a message.
 */
export function playSendSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // Warm soft fundamental pop (540 Hz -> 900 Hz)
    const oscPrimary = ctx.createOscillator();
    const gainPrimary = ctx.createGain();
    oscPrimary.type = 'sine';
    oscPrimary.frequency.setValueAtTime(540, now);
    oscPrimary.frequency.exponentialRampToValueAtTime(900, now + 0.068);

    gainPrimary.gain.setValueAtTime(0.0001, now);
    gainPrimary.gain.linearRampToValueAtTime(0.11, now + 0.01);
    gainPrimary.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);

    oscPrimary.connect(gainPrimary);
    gainPrimary.connect(ctx.destination);
    oscPrimary.start(now);
    oscPrimary.stop(now + 0.13);

    // Subtle glassy harmonic overtone (1080 Hz -> 1360 Hz)
    const oscHarmonic = ctx.createOscillator();
    const gainHarmonic = ctx.createGain();
    oscHarmonic.type = 'sine';
    oscHarmonic.frequency.setValueAtTime(1080, now + 0.012);
    oscHarmonic.frequency.exponentialRampToValueAtTime(1360, now + 0.075);

    gainHarmonic.gain.setValueAtTime(0.0001, now + 0.012);
    gainHarmonic.gain.linearRampToValueAtTime(0.045, now + 0.022);
    gainHarmonic.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    oscHarmonic.connect(gainHarmonic);
    gainHarmonic.connect(ctx.destination);
    oscHarmonic.start(now + 0.012);
    oscHarmonic.stop(now + 0.115);
  } catch {
    // Ignore browser audio policy errors
  }
}
