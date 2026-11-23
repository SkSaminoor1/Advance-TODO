// Web Audio API Synthesizer & Vibration chime
export function playAlertChime() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();

    // Pleasant three-note alert arpeggio (C5, G5, C6)
    const notes = [
      { freq: 523.25, time: 0, duration: 0.18 },
      { freq: 783.99, time: 0.12, duration: 0.18 },
      { freq: 1046.50, time: 0.24, duration: 0.4 },
    ];

    notes.forEach(({ freq, time, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + time);

      gain.gain.setValueAtTime(0.25, ctx.currentTime + time);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + time + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + time);
      osc.stop(ctx.currentTime + time + duration);
    });

    // Also trigger hardware vibration if supported (mobile devices)
    if ('vibrate' in navigator) {
      navigator.vibrate([200, 100, 200, 100, 300]);
    }
  } catch (err) {
    console.warn('Audio alert could not be played:', err);
  }
}
