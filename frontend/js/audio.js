(function () {
  let audioContext = null;
  let masterCompressor = null;

  function getAudioContext() {
    if (!audioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioContext = new AudioContextClass();
        masterCompressor = audioContext.createDynamicsCompressor();
        masterCompressor.threshold.setValueAtTime(-14, audioContext.currentTime);
        masterCompressor.knee.setValueAtTime(10, audioContext.currentTime);
        masterCompressor.ratio.setValueAtTime(6, audioContext.currentTime);
        masterCompressor.attack.setValueAtTime(0.002, audioContext.currentTime);
        masterCompressor.release.setValueAtTime(0.12, audioContext.currentTime);
        masterCompressor.connect(audioContext.destination);
      }
    }
    if (audioContext && audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  }

  function playChessSound(type = "move") {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const output = masterCompressor || ctx.destination;
      const now = ctx.currentTime;

      function tone(frequency, duration, volume, oscillatorType = "triangle", delay = 0) {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = oscillatorType;
        oscillator.frequency.setValueAtTime(frequency, now + delay);
        gain.gain.setValueAtTime(volume, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.01, now + delay + duration);
        oscillator.connect(gain);
        gain.connect(output);
        oscillator.start(now + delay);
        oscillator.stop(now + delay + duration);
      }

      if (type === "gameover") {
        tone(523.25, 0.18, 0.95, "triangle", 0);
        tone(659.25, 0.18, 0.95, "triangle", 0.13);
        tone(783.99, 0.36, 1.1, "triangle", 0.26);
      } else if (type === "correct") {
        tone(587.33, 0.14, 0.95, "triangle", 0);
        tone(880.0, 0.28, 1.05, "triangle", 0.11);
      } else if (type === "wrong") {
        tone(220, 0.19, 0.95, "sawtooth", 0);
        tone(165, 0.25, 0.95, "sawtooth", 0.15);
      } else {
        tone(260, 0.08, 1.1);
      }
    } catch (_error) {}
  }

  window.ChessAudio = { playChessSound };
})();
