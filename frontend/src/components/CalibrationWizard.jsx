import { useState, useRef, useEffect, useCallback } from "react";
import Webcam from "react-webcam";
import { FaceLandmarker, DrawingUtils } from "@mediapipe/tasks-vision";
import { calculateActionUnits } from "../utils/actionUnits";
import { calculateIrisPosition } from "../utils/gazeTracking";
import { calculateAllPostureMetrics } from "../utils/postureMetrics";
import { saveCalibrationProfile } from "../utils/calibrationStorage";

// ===== SISTEMA DE SONIDOS CON LIMPIEZA =====
let audioContext = null;
const pendingTimeouts = new Set(); // 🔒 Rastrear todos los timeouts de sonido

const getAudioContext = () => {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
  return audioContext;
};

const playBeep = (
  frequency = 440,
  duration = 0.15,
  type = "sine",
  volume = 0.3,
) => {
  try {
    if (!audioContext) return; // No reproducir si ya se cerró
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(
      0.001,
      ctx.currentTime + duration,
    );
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration);
  } catch (e) {
    console.warn("Audio error:", e);
  }
};

const playWithTimeout = (callback, delay) => {
  const id = setTimeout(() => {
    pendingTimeouts.delete(id);
    callback();
  }, delay);
  pendingTimeouts.add(id);
  return id;
};

const playCountdownBeep = () => playBeep(600, 0.1, "sine", 0.2);

const playStartSound = () => {
  playBeep(800, 0.15, "sine", 0.3);
  playWithTimeout(() => playBeep(1000, 0.15, "sine", 0.3), 150);
};

const playEndSound = () => {
  playBeep(1000, 0.15, "sine", 0.3);
  playWithTimeout(() => playBeep(800, 0.15, "sine", 0.3), 150);
};

const playSuccessSound = () => {
  playBeep(523.25, 0.15, "sine", 0.3);
  playWithTimeout(() => playBeep(659.25, 0.15, "sine", 0.3), 150);
  playWithTimeout(() => playBeep(783.99, 0.15, "sine", 0.3), 300);
  playWithTimeout(() => playBeep(1046.5, 0.3, "sine", 0.3), 450);
};

const playPhaseChangeSound = () => playBeep(700, 0.12, "triangle", 0.25);

// 🔒 Función para cerrar audio completamente
const closeAudioContext = () => {
  pendingTimeouts.forEach((id) => clearTimeout(id));
  pendingTimeouts.clear();
  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = null;
  }
};

// ===== ESTADOS Y PASOS =====
const STATES = {
  INTRO: "intro",
  READY: "ready", // 🆕 Nueva fase: "Prepárate" antes del countdown
  COUNTDOWN: "countdown",
  CAPTURING: "capturing",
  TRANSITION: "transition",
  PROCESSING: "processing",
};

const STEPS = [
  {
    id: "neutral",
    title: "😐 Rostro Neutral",
    instruction:
      "Mira al frente con expresión neutral. Relaja la cara completamente.",
    duration: 3,
    icon: "😐",
  },
  {
    id: "left",
    title: "👈 Mirar a la Izquierda",
    instruction:
      "Gira los ojos hacia la izquierda (sin mover la cabeza). Mantén la mirada.",
    duration: 3,
    icon: "👈",
  },
  {
    id: "right",
    title: "👉 Mirar a la Derecha",
    instruction: "Ahora gira los ojos hacia la derecha (sin mover la cabeza).",
    duration: 3,
    icon: "👉",
  },
  {
    id: "smile",
    title: "😊 Sonrisa Genuina",
    instruction:
      "Sonríe lo más ampliamente posible. ¡Piensa en algo que te haga feliz!",
    duration: 3,
    icon: "😊",
  },
  {
    id: "frown",
    title: "😠 Fruncir el Ceño",
    instruction:
      "Fruncir el ceño como si estuvieras concentrado o enojado. Junta las cejas.",
    duration: 3,
    icon: "😠",
  },
  {
    id: "surprise",
    title: "😮 Sorpresa",
    instruction:
      "Levanta las cejas como si estuvieras sorprendido. Abre bien los ojos.",
    duration: 3,
    icon: "😮",
  },
];

const CalibrationWizard = ({ faceLandmarker, onClose, onComplete }) => {
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);
  const animationFrameRef = useRef(null);

  const [phase, setPhase] = useState(STATES.INTRO);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [progress, setProgress] = useState(0);

  // Refs robustas
  const currentStepIndexRef = useRef(0);
  const capturedDataRef = useRef({});
  const framesBufferRef = useRef([]);
  const isProcessingRef = useRef(false);
  const countdownIntervalRef = useRef(null);
  const progressIntervalRef = useRef(null);
  const transitionTimeoutRef = useRef(null);
  const readyTimeoutRef = useRef(null);

  const currentStep = STEPS[currentStepIndex] || STEPS[0];

  // 🔒 Limpieza total al desmontar (incluye audio)
  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current)
        clearInterval(countdownIntervalRef.current);
      if (progressIntervalRef.current)
        clearInterval(progressIntervalRef.current);
      if (transitionTimeoutRef.current)
        clearTimeout(transitionTimeoutRef.current);
      if (readyTimeoutRef.current) clearTimeout(readyTimeoutRef.current);
      if (animationFrameRef.current)
        cancelAnimationFrame(animationFrameRef.current);

      // 🔇 Cerrar audio completamente
      closeAudioContext();
    };
  }, []);

  // Loop de dibujo
  useEffect(() => {
    if (!faceLandmarker || phase === STATES.INTRO) return;

    const drawLoop = () => {
      const video = webcamRef.current?.video;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= 2) {
        if (canvas.width !== video.videoWidth) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        const ctx = canvas.getContext("2d");
        const drawingUtils = new DrawingUtils(ctx);
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        try {
          const results = faceLandmarker.detectForVideo(
            video,
            performance.now(),
          );

          if (results.faceLandmarks && results.faceLandmarks.length > 0) {
            const face = results.faceLandmarks[0];
            const mirroredFace = face.map((p) => ({
              x: 1 - p.x,
              y: p.y,
              z: p.z,
              visibility: p.visibility,
            }));

            drawingUtils.drawConnectors(
              mirroredFace,
              FaceLandmarker.FACE_LANDMARKS_TESSELATION,
              { color: "#667eea80", lineWidth: 0.5 },
            );

            if (phase === STATES.CAPTURING) {
              framesBufferRef.current.push({
                timestamp: Date.now(),
                landmarks: face,
                actionUnits: calculateActionUnits(face),
                irisRight: calculateIrisPosition(face, "right"),
                irisLeft: calculateIrisPosition(face, "left"),
                posture: calculateAllPostureMetrics(face),
              });
            }
          }
        } catch (error) {
          console.error("Error en loop de detección:", error);
        }
      }

      animationFrameRef.current = requestAnimationFrame(drawLoop);
    };

    drawLoop();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [faceLandmarker, phase]);

  // 🔒 Limpieza de intervals
  const cleanupIntervals = useCallback(() => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
      transitionTimeoutRef.current = null;
    }
    if (readyTimeoutRef.current) {
      clearTimeout(readyTimeoutRef.current);
      readyTimeoutRef.current = null;
    }
  }, []);

  // 🆕 Iniciar una nueva fase con "ready delay"
  const startStep = useCallback(
    (stepIndex) => {
      if (isProcessingRef.current) return;

      cleanupIntervals();

      currentStepIndexRef.current = stepIndex;
      setCurrentStepIndex(stepIndex);
      framesBufferRef.current = [];
      setProgress(0);

      // 🔊 Sonido de cambio de fase
      playPhaseChangeSound();

      // 🆕 Fase READY: mostrar el título durante 1.5 segundos antes del countdown
      setPhase(STATES.READY);

      readyTimeoutRef.current = setTimeout(() => {
        // Después del ready, iniciar countdown
        setCountdown(3);
        setPhase(STATES.COUNTDOWN);

        // Countdown: 3, 2, 1, luego captura
        let count = 3;
        countdownIntervalRef.current = setInterval(() => {
          count -= 1;

          if (count <= 0) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
            setCountdown(0);
            startCapture();
          } else {
            setCountdown(count);
            playCountdownBeep();
          }
        }, 1000);
      }, 1500); // 1.5 segundos de "ready" para leer el título
    },
    [cleanupIntervals],
  );

  const startCapture = useCallback(() => {
    setPhase(STATES.CAPTURING);
    framesBufferRef.current = [];

    // 🔊 Sonido de inicio de captura
    playStartSound();

    const step = STEPS[currentStepIndexRef.current];
    const duration = step.duration * 1000;
    const startTime = Date.now();

    progressIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, (elapsed / duration) * 100);
      setProgress(pct);

      if (elapsed >= duration) {
        clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
        finishCapture();
      }
    }, 50);
  }, []);

  const finishCapture = useCallback(() => {
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;

    const step = STEPS[currentStepIndexRef.current];
    const frames = [...framesBufferRef.current];

    capturedDataRef.current[step.id] = frames;
    console.log(
      `✅ Fase "${step.id}" completada: ${frames.length} frames capturados`,
    );

    // 🔊 Sonido de fin de captura
    playEndSound();

    setPhase(STATES.TRANSITION);

    // ⏱️ Aumentar pausa entre fases a 2 segundos para que el usuario se prepare
    transitionTimeoutRef.current = setTimeout(() => {
      isProcessingRef.current = false;

      if (currentStepIndexRef.current < STEPS.length - 1) {
        startStep(currentStepIndexRef.current + 1);
      } else {
        processCalibration();
      }
    }, 2000); // 🔒 Aumentado de 1000ms a 2000ms
  }, [startStep]);

  const processCalibration = useCallback(() => {
    setPhase(STATES.PROCESSING);
    console.log("🔧 Procesando calibración...", capturedDataRef.current);

    try {
      const data = capturedDataRef.current;

      const postureBaseline = calculatePostureBaseline(data.neutral);
      const gazeRange = calculateGazeRange(data.left, data.right, data.neutral);
      const auRanges = calculateAURanges(
        data.neutral,
        data.smile,
        data.frown,
        data.surprise,
      );
      const smileMax = calculateSmileMax(data.smile);
      const frownMax = calculateFrownMax(data.frown);

      const profile = {
        postureBaseline,
        gazeRange,
        auRanges,
        smileMax,
        frownMax,
        sampleCounts: {
          neutral: data.neutral?.length || 0,
          left: data.left?.length || 0,
          right: data.right?.length || 0,
          smile: data.smile?.length || 0,
          frown: data.frown?.length || 0,
          surprise: data.surprise?.length || 0,
        },
      };

      const success = saveCalibrationProfile(profile);

      if (success) {
        // 🔊 Melodía de éxito
        playSuccessSound();

        setTimeout(() => {
          alert(
            "✅ ¡Calibración completada!\n\nTu perfil personalizado ha sido guardado.\nLas próximas capturas usarán esta calibración para mayor precisión.",
          );
          onComplete(profile);
        }, 1000); // Aumentado de 800ms a 1000ms
      } else {
        alert("❌ Error guardando la calibración.");
        onClose();
      }
    } catch (error) {
      console.error("Error procesando calibración:", error);
      alert("❌ Error procesando la calibración: " + error.message);
      onClose();
    }
  }, [onComplete, onClose]);

  // Helpers (sin cambios)
  const calculatePostureBaseline = (frames) => {
    if (!frames || frames.length === 0)
      return { headTilt: 0, forwardHead: 10, shoulderAsymmetry: 0.02 };
    const avgHeadTilt =
      frames.reduce((sum, f) => sum + (f.posture?.headTilt || 0), 0) /
      frames.length;
    const avgForward =
      frames.reduce((sum, f) => sum + (f.posture?.forwardHeadAngle || 10), 0) /
      frames.length;
    const avgShoulder =
      frames.reduce(
        (sum, f) => sum + (f.posture?.shoulderAsymmetry || 0.02),
        0,
      ) / frames.length;
    return {
      headTilt: parseFloat(avgHeadTilt.toFixed(2)),
      forwardHead: parseFloat(avgForward.toFixed(2)),
      shoulderAsymmetry: parseFloat(avgShoulder.toFixed(4)),
    };
  };

  const calculateGazeRange = (leftFrames, rightFrames, neutralFrames) => {
    const getAvgIris = (frames) => {
      if (!frames || frames.length === 0) return { x: 0, y: 0 };
      const avgX =
        frames.reduce(
          (sum, f) => sum + ((f.irisRight?.x || 0) + (f.irisLeft?.x || 0)) / 2,
          0,
        ) / frames.length;
      const avgY =
        frames.reduce(
          (sum, f) => sum + ((f.irisRight?.y || 0) + (f.irisLeft?.y || 0)) / 2,
          0,
        ) / frames.length;
      return { x: avgX, y: avgY };
    };
    const leftPos = getAvgIris(leftFrames);
    const rightPos = getAvgIris(rightFrames);
    const neutralPos = getAvgIris(neutralFrames);
    const margin = 0.2;
    return {
      minX: parseFloat((Math.min(leftPos.x, neutralPos.x) - margin).toFixed(3)),
      maxX: parseFloat(
        (Math.max(rightPos.x, neutralPos.x) + margin).toFixed(3),
      ),
      minY: parseFloat(
        (Math.min(leftPos.y, rightPos.y, neutralPos.y) - margin).toFixed(3),
      ),
      maxY: parseFloat(
        (Math.max(leftPos.y, rightPos.y, neutralPos.y) + margin).toFixed(3),
      ),
      neutralX: parseFloat(neutralPos.x.toFixed(3)),
      neutralY: parseFloat(neutralPos.y.toFixed(3)),
    };
  };

  const calculateAURanges = (
    neutralFrames,
    smileFrames,
    frownFrames,
    surpriseFrames,
  ) => {
    const getAvgAU = (frames, auKey) => {
      if (!frames || frames.length === 0) return 0;
      return (
        frames.reduce((sum, f) => sum + (f.actionUnits?.[auKey] || 0), 0) /
        frames.length
      );
    };
    const getMaxAU = (frames, auKey) => {
      if (!frames || frames.length === 0) return 0;
      return Math.max(...frames.map((f) => f.actionUnits?.[auKey] || 0));
    };
    return {
      AU01: {
        baseline: getAvgAU(neutralFrames, "AU01"),
        max: Math.max(getMaxAU(surpriseFrames, "AU01"), 0.5),
      },
      AU04: {
        baseline: getAvgAU(neutralFrames, "AU04"),
        max: Math.max(getMaxAU(frownFrames, "AU04"), 0.5),
      },
      AU06: {
        baseline: getAvgAU(neutralFrames, "AU06"),
        max: Math.max(getMaxAU(smileFrames, "AU06"), 0.5),
      },
      AU12: {
        baseline: getAvgAU(neutralFrames, "AU12"),
        max: Math.max(getMaxAU(smileFrames, "AU12"), 0.5),
      },
      AU15: {
        baseline: getAvgAU(neutralFrames, "AU15"),
        max: Math.max(getMaxAU(frownFrames, "AU15"), 0.3),
      },
      AU17: {
        baseline: getAvgAU(neutralFrames, "AU17"),
        max: Math.max(getMaxAU(frownFrames, "AU17"), 0.3),
      },
    };
  };

  const calculateSmileMax = (smileFrames) => {
    if (!smileFrames || smileFrames.length === 0) return 0.7;
    return Math.max(
      Math.max(...smileFrames.map((f) => f.actionUnits?.AU12 || 0)),
      0.5,
    );
  };

  const calculateFrownMax = (frownFrames) => {
    if (!frownFrames || frownFrames.length === 0) return 0.7;
    return Math.max(
      Math.max(...frownFrames.map((f) => f.actionUnits?.AU04 || 0)),
      0.5,
    );
  };

  const handleStart = () => {
    try {
      getAudioContext();
    } catch (e) {}
    startStep(0);
  };

  // Render INTRO
  if (phase === STATES.INTRO) {
    return (
      <div
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.9)",
          zIndex: 2000,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
        }}
      >
        <div
          style={{
            background: "white",
            borderRadius: "20px",
            maxWidth: "600px",
            width: "100%",
            padding: "40px",
            textAlign: "center",
            boxShadow: "0 25px 50px rgba(0,0,0,0.5)",
          }}
        >
          <div style={{ fontSize: "60px", marginBottom: "20px" }}>🎯</div>
          <h2 style={{ margin: "0 0 15px 0", color: "#1e293b" }}>
            Calibración Personalizada
          </h2>
          <p
            style={{
              color: "#64748b",
              fontSize: "16px",
              lineHeight: "1.6",
              marginBottom: "30px",
            }}
          >
            Este proceso tomará aproximadamente <strong>30 segundos</strong>.
            Capturaremos 6 expresiones faciales para personalizar la precisión
            del análisis a tu rostro.
          </p>
          <div
            style={{
              background: "#f8fafc",
              padding: "15px",
              borderRadius: "10px",
              textAlign: "left",
              marginBottom: "30px",
            }}
          >
            <div
              style={{
                fontSize: "14px",
                color: "#475569",
                marginBottom: "10px",
                fontWeight: "bold",
              }}
            >
              Las 6 expresiones:
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "10px",
                fontSize: "13px",
              }}
            >
              <div>😐 Neutral</div>
              <div>👈 Izquierda</div>
              <div>👉 Derecha</div>
              <div>😊 Sonrisa</div>
              <div>😠 Ceño</div>
              <div>😮 Sorpresa</div>
            </div>
          </div>
          <div
            style={{ display: "flex", gap: "10px", justifyContent: "center" }}
          >
            <button
              onClick={handleStart}
              style={{
                padding: "14px 32px",
                background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                color: "white",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "16px",
                fontWeight: "bold",
              }}
            >
              ▶️ Iniciar Calibración
            </button>
            <button
              onClick={onClose}
              style={{
                padding: "14px 32px",
                background: "#e2e8f0",
                color: "#64748b",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "16px",
              }}
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Render fases activas
  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.9)",
        zIndex: 2000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
      }}
    >
      <div
        style={{
          background: "white",
          borderRadius: "20px",
          maxWidth: "800px",
          width: "100%",
          padding: "30px",
          boxShadow: "0 25px 50px rgba(0,0,0,0.5)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "20px",
          }}
        >
          <h2 style={{ margin: 0, color: "#1e293b" }}>{currentStep.title}</h2>
          <div
            style={{ fontSize: "14px", color: "#64748b", fontWeight: "bold" }}
          >
            Paso {currentStepIndex + 1} de {STEPS.length}
          </div>
        </div>

        <div
          style={{
            height: "8px",
            background: "#e2e8f0",
            borderRadius: "4px",
            marginBottom: "20px",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              background: "linear-gradient(90deg, #667eea 0%, #764ba2 100%)",
              width: `${((currentStepIndex + 1) / STEPS.length) * 100}%`,
              transition: "width 0.3s ease",
            }}
          />
        </div>

        <div
          style={{
            position: "relative",
            width: "640px",
            margin: "0 auto",
            borderRadius: "12px",
            overflow: "hidden",
            background: "#000",
            aspectRatio: "4/3",
          }}
        >
          <Webcam
            ref={webcamRef}
            audio={false}
            mirrored={true}
            style={{ width: "100%", display: "block" }}
          />
          <canvas
            ref={canvasRef}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              textAlign: "center",
              pointerEvents: "none",
            }}
          >
            {phase === STATES.READY && (
              <div
                style={{
                  fontSize: "24px",
                  fontWeight: "bold",
                  color: "#fbbf24",
                  textShadow: "0 4px 20px rgba(0,0,0,0.8)",
                }}
              >
                Prepárate...
              </div>
            )}
            {phase === STATES.COUNTDOWN && (
              <div
                style={{
                  fontSize: "80px",
                  fontWeight: "bold",
                  color: "white",
                  textShadow: "0 4px 20px rgba(0,0,0,0.8)",
                }}
              >
                {countdown}
              </div>
            )}
            {phase === STATES.CAPTURING && (
              <div
                style={{
                  fontSize: "60px",
                  color: "white",
                  textShadow: "0 4px 20px rgba(0,0,0,0.8)",
                }}
              >
                {currentStep.icon}
              </div>
            )}
            {phase === STATES.TRANSITION && (
              <div
                style={{
                  fontSize: "40px",
                  color: "#10b981",
                  fontWeight: "bold",
                  textShadow: "0 4px 20px rgba(0,0,0,0.8)",
                }}
              >
                ✓
              </div>
            )}
            {phase === STATES.PROCESSING && (
              <div
                style={{
                  fontSize: "20px",
                  color: "white",
                  textShadow: "0 4px 20px rgba(0,0,0,0.8)",
                }}
              >
                Procesando datos...
              </div>
            )}
          </div>
          {phase === STATES.CAPTURING && (
            <div
              style={{
                position: "absolute",
                bottom: 0,
                left: 0,
                right: 0,
                height: "6px",
                background: "rgba(0,0,0,0.3)",
              }}
            >
              <div
                style={{
                  height: "100%",
                  background: "#10b981",
                  width: `${progress}%`,
                  transition: "width 0.05s linear",
                }}
              />
            </div>
          )}
        </div>

        <div
          style={{
            textAlign: "center",
            marginTop: "20px",
            padding: "15px",
            background:
              phase === STATES.READY
                ? "#fef3c7"
                : phase === STATES.COUNTDOWN
                  ? "#fef3c7"
                  : phase === STATES.CAPTURING
                    ? "#f0f9ff"
                    : "#dcfce7",
            borderRadius: "8px",
            fontSize: "16px",
            color:
              phase === STATES.READY
                ? "#92400e"
                : phase === STATES.COUNTDOWN
                  ? "#78350f"
                  : phase === STATES.CAPTURING
                    ? "#0c4a6e"
                    : "#166534",
          }}
        >
          {phase === STATES.READY && "📋 Lee la instrucción y prepárate..."}
          {phase === STATES.COUNTDOWN && `Prepárate en ${countdown}...`}
          {phase === STATES.CAPTURING && currentStep.instruction}
          {phase === STATES.TRANSITION &&
            "✓ Captura completada. Prepárate para la siguiente..."}
          {phase === STATES.PROCESSING &&
            "⏳ Procesando tu perfil personalizado..."}
        </div>

        {phase !== STATES.PROCESSING && (
          <div style={{ textAlign: "center", marginTop: "20px" }}>
            <button
              onClick={onClose}
              style={{
                padding: "10px 20px",
                background: "#e2e8f0",
                color: "#64748b",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "14px",
              }}
            >
              Cancelar calibración
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default CalibrationWizard;
