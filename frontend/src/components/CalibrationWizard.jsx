import { useState, useRef, useEffect } from "react";
import Webcam from "react-webcam";
import { FaceLandmarker, DrawingUtils } from "@mediapipe/tasks-vision";
import { calculateActionUnits } from "../utils/actionUnits";
import { calculateIrisPosition } from "../utils/gazeTracking";
import { calculateAllPostureMetrics } from "../utils/postureMetrics";
import { saveCalibrationProfile } from "../utils/calibrationStorage";

// Estados de la máquina de estados
const STATES = {
  INTRO: "intro",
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
  const timeoutsRef = useRef([]);

  const [phase, setPhase] = useState(STATES.INTRO);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [progress, setProgress] = useState(0);

  // Refs para acceso seguro en closures
  const currentStepIndexRef = useRef(0);
  const capturedDataRef = useRef({});
  const framesBufferRef = useRef([]);

  const currentStep = STEPS[currentStepIndex] || STEPS[0];

  // Limpiar todos los timeouts al desmontar
  useEffect(() => {
    return () => {
      timeoutsRef.current.forEach((t) => clearTimeout(t));
      timeoutsRef.current = [];
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  // Loop de dibujo (solo cuando no estamos en INTRO)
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

            // Capturar frame si estamos en fase CAPTURING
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

  // Orquestador de fases
  const startStep = (stepIndex) => {
    currentStepIndexRef.current = stepIndex;
    setCurrentStepIndex(stepIndex);
    framesBufferRef.current = [];
    setCountdown(3);
    setProgress(0);
    setPhase(STATES.COUNTDOWN);

    // Cuenta regresiva: 3, 2, 1
    const countdownInterval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(countdownInterval);
          startCapture();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    timeoutsRef.current.push(countdownInterval);
  };

  const startCapture = () => {
    setPhase(STATES.CAPTURING);
    framesBufferRef.current = [];

    const step = STEPS[currentStepIndexRef.current];
    const duration = step.duration * 1000;
    const startTime = Date.now();

    const progressInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, (elapsed / duration) * 100);
      setProgress(pct);

      if (elapsed >= duration) {
        clearInterval(progressInterval);
        finishCapture();
      }
    }, 50);

    timeoutsRef.current.push(progressInterval);
  };

  const finishCapture = () => {
    const step = STEPS[currentStepIndexRef.current];
    const frames = [...framesBufferRef.current];

    capturedDataRef.current[step.id] = frames;
    console.log(
      `✅ Fase "${step.id}" completada: ${frames.length} frames capturados`,
    );

    setPhase(STATES.TRANSITION);

    // Avanzar al siguiente paso
    const timeout = setTimeout(() => {
      if (currentStepIndexRef.current < STEPS.length - 1) {
        startStep(currentStepIndexRef.current + 1);
      } else {
        processCalibration();
      }
    }, 800);

    timeoutsRef.current.push(timeout);
  };

  const processCalibration = () => {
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
        setTimeout(() => {
          alert(
            "✅ ¡Calibración completada!\n\nTu perfil personalizado ha sido guardado.\nLas próximas capturas usarán esta calibración para mayor precisión.",
          );
          onComplete(profile);
        }, 500);
      } else {
        alert("❌ Error guardando la calibración.");
        onClose();
      }
    } catch (error) {
      console.error("Error procesando calibración:", error);
      alert("❌ Error procesando la calibración: " + error.message);
      onClose();
    }
  };

  // Helpers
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
        frames.reduce((sum, f) => {
          const right = f.irisRight?.x || 0;
          const left = f.irisLeft?.x || 0;
          return sum + (right + left) / 2;
        }, 0) / frames.length;
      const avgY =
        frames.reduce((sum, f) => {
          const right = f.irisRight?.y || 0;
          const left = f.irisLeft?.y || 0;
          return sum + (right + left) / 2;
        }, 0) / frames.length;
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
    const maxSmile = Math.max(
      ...smileFrames.map((f) => f.actionUnits?.AU12 || 0),
    );
    return Math.max(maxSmile, 0.5);
  };

  const calculateFrownMax = (frownFrames) => {
    if (!frownFrames || frownFrames.length === 0) return 0.7;
    const maxFrown = Math.max(
      ...frownFrames.map((f) => f.actionUnits?.AU04 || 0),
    );
    return Math.max(maxFrown, 0.5);
  };

  const handleStart = () => {
    startStep(0);
  };

  // Render de INTRO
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
            Este proceso tomará <strong>20 segundos</strong>. Capturaremos 6
            expresiones faciales para personalizar la precisión del análisis a
            tu rostro.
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

  // Render de las fases activas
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
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "20px",
          }}
        >
          <h2 style={{ margin: 0, color: "#1e293b" }}>{currentStep.title}</h2>
          <div style={{ fontSize: "14px", color: "#64748b" }}>
            Paso {currentStepIndex + 1} de {STEPS.length}
          </div>
        </div>

        {/* Barra de progreso general */}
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
              width: `${(currentStepIndex / STEPS.length) * 100}%`,
              transition: "width 0.3s ease",
            }}
          />
        </div>

        {/* Video/Canvas */}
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

          {/* Overlay */}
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

          {/* Barra de progreso de captura */}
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

        {/* Instrucción */}
        <div
          style={{
            textAlign: "center",
            marginTop: "20px",
            padding: "15px",
            background:
              phase === STATES.COUNTDOWN
                ? "#fef3c7"
                : phase === STATES.CAPTURING
                  ? "#f0f9ff"
                  : "#dcfce7",
            borderRadius: "8px",
            fontSize: "16px",
            color:
              phase === STATES.COUNTDOWN
                ? "#78350f"
                : phase === STATES.CAPTURING
                  ? "#0c4a6e"
                  : "#166534",
          }}
        >
          {phase === STATES.COUNTDOWN && `Prepárate en ${countdown}...`}
          {phase === STATES.CAPTURING && currentStep.instruction}
          {phase === STATES.TRANSITION && "✓ Captura completada"}
          {phase === STATES.PROCESSING &&
            "⏳ Procesando tu perfil personalizado..."}
        </div>

        {/* Botón cancelar */}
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
