// Sistema de sonidos para feedback auditivo
// Usa Web Audio API (no requiere archivos externos)

let audioContext = null;

// Inicializar contexto de audio (debe llamarse tras interacción del usuario)
const getAudioContext = () => {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  // Reanudar si está suspendido (por políticas del navegador)
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
  return audioContext;
};

/**
 * Reproducir un beep
 * @param {number} frequency - Frecuencia en Hz
 * @param {number} duration - Duración en segundos
 * @param {string} type - Tipo de onda: 'sine', 'square', 'triangle', 'sawtooth'
 * @param {number} volume - Volumen (0 a 1)
 */
const playBeep = (frequency = 440, duration = 0.15, type = 'sine', volume = 0.3) => {
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
    
    // Envelope para evitar clicks
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration);
  } catch (error) {
    console.warn('Error reproduciendo sonido:', error);
  }
};

/**
 * Sonidos específicos para calibración
 */
export const playCountdownBeep = () => {
  playBeep(600, 0.1, 'sine', 0.2); // Beep suave para cuenta regresiva
};

export const playStartCaptureSound = () => {
  playBeep(800, 0.15, 'sine', 0.3); // Beep de inicio
  setTimeout(() => playBeep(1000, 0.15, 'sine', 0.3), 150);
};

export const playEndCaptureSound = () => {
  playBeep(1000, 0.15, 'sine', 0.3);
  setTimeout(() => playBeep(800, 0.15, 'sine', 0.3), 150);
};

export const playPhaseChangeSound = () => {
  playBeep(700, 0.12, 'triangle', 0.25);
};

export const playSuccessSound = () => {
  playBeep(600, 0.15, 'sine', 0.3);
  setTimeout(() => playBeep(800, 0.15, 'sine', 0.3), 150);
  setTimeout(() => playBeep(1000, 0.2, 'sine', 0.3), 300);
};

export const playErrorSound = () => {
  playBeep(300, 0.2, 'square', 0.2);
};

export const playCalibrationComplete = () => {
  // Melodía de éxito
  playBeep(523.25, 0.15, 'sine', 0.3); // C5
  setTimeout(() => playBeep(659.25, 0.15, 'sine', 0.3), 150); // E5
  setTimeout(() => playBeep(783.99, 0.15, 'sine', 0.3), 300); // G5
  setTimeout(() => playBeep(1046.50, 0.3, 'sine', 0.3), 450); // C6
};