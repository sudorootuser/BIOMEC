import { useRef, useEffect, useState } from "react";
import Webcam from "react-webcam";
import * as faceapi from "face-api.js";
import {
  FaceLandmarker,
  PoseLandmarker,
  FilesetResolver,
  DrawingUtils,
} from "@mediapipe/tasks-vision";
import {
  saveSession,
  getSession,
  getAllSessions,
  deleteSession,
  deleteAllSessions,
} from "../db";
import SessionDashboard from "./SessionDashboard";
import MetricLegend from "./MetricLegend";

// Utilidades existentes
import { calculateAllFaceMetrics } from "../utils/faceMetrics";
import { calculateAllPostureMetrics } from "../utils/postureMetrics";
import { calculateAllBodyMetrics } from "../utils/bodyMetrics";
import { getTimestamp, getDuration } from "../utils/timeUtils";
import {
  calculateVariance,
  calculateMean,
  calculateRange,
  countBlinks,
  calculateBlinkRate,
  calculateBlinkIrregularity,
  processEmotionSequence,
} from "../utils/temporalStats";

// Utilidades de precisión
import {
  calculateActionUnits,
  interpretActionUnits,
} from "../utils/actionUnits";
import {
  calculateAllGazeMetrics,
  calculateIrisPosition,
} from "../utils/gazeTracking";
import { calculateFacialSymmetry } from "../utils/symmetryScore";
import {
  ExponentialSmoothing,
  validateFaceQuality,
} from "../utils/precisionUtils";

// Utilidades de calibración
import {
  hasCalibrationProfile,
  loadCalibrationProfile,
  clearCalibrationProfile,
} from "../utils/calibrationStorage";
import { applyCalibration } from "../utils/normalizationUtils";
import CalibrationWizard from "./CalibrationWizard";

const ANALYSIS_MODES = {
  FACIAL: "facial",
  BODY: "body",
  BOTH: "both",
};

const VisionCapture = () => {
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);

  const faceLandmarkerRef = useRef(null);
  const poseLandmarkerRef = useRef(null);
  const drawingUtilsRef = useRef(null);
  const animationFrameRef = useRef(null);
  const isRunningRef = useRef(false);
  const isCapturingRef = useRef(false);

  const [isCapturing, setIsCapturing] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [faceQuality, setFaceQuality] = useState({
    valid: false,
    reason: "Esperando detección...",
    isLive: true,
    liveReason: "",
  });
  const [showCalibration, setShowCalibration] = useState(false);
  const [isCalibrated, setIsCalibrated] = useState(hasCalibrationProfile());
  const [analysisMode, setAnalysisMode] = useState(ANALYSIS_MODES.BOTH);
  const [cameraFacing, setCameraFacing] = useState("user");
  const [captureStatus, setCaptureStatus] = useState("idle"); // "idle", "capturing", "stuck", "cancelled"
  const invalidFramesCountRef = useRef(0);
  const lastValidFrameTimeRef = useRef(0);
  const captureTimeoutRef = useRef(null);
  const [availableCameras, setAvailableCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const framesRef = useRef([]);
  const captureIntervalRef = useRef(null);

  // 🔧 NUEVO: Refs para control robusto de captura
  const captureStartTimeRef = useRef(0);
  const captureEndTimeRef = useRef(0);
  const lastValidMetricsRef = useRef(null);
  const lostFramesCountRef = useRef(0);

  // 🔧 NUEVO: Refs para detección de ser vivo
  const microMovementSequenceRef = useRef([]);
  const lastLandmarksRef = useRef(null);
  const blinkDetectionWindowRef = useRef([]);
  const isLiveDetectionRef = useRef({
    isLive: true,
    confidence: 0,
    reason: "",
  });

  const earSequenceRef = useRef([]);
  const headTiltSequenceRef = useRef([]);
  const forwardHeadSequenceRef = useRef([]);
  const headPoseSequenceRef = useRef({ yaw: [], pitch: [], roll: [] });
  const smileSequenceRef = useRef([]);
  const browTensionSequenceRef = useRef([]);
  const mouthOpenSequenceRef = useRef([]);
  const emotionFramesRef = useRef([]);
  const irisSequenceRef = useRef([]);
  const actionUnitsSequenceRef = useRef([]);
  const symmetrySequenceRef = useRef([]);
  const symmetryRegionalRef = useRef([]);
  const bodyMetricsSequenceRef = useRef([]);

  const smoothersRef = useRef({
    headTilt: new ExponentialSmoothing(0.6),
    forwardHead: new ExponentialSmoothing(0.6),
    smile: new ExponentialSmoothing(0.5),
    browTension: new ExponentialSmoothing(0.5),
    gazeX: new ExponentialSmoothing(0.4),
    gazeY: new ExponentialSmoothing(0.4),
    torsoLean: new ExponentialSmoothing(0.5),
    leftWristX: new ExponentialSmoothing(0.3),
    leftWristY: new ExponentialSmoothing(0.3),
    rightWristX: new ExponentialSmoothing(0.3),
    rightWristY: new ExponentialSmoothing(0.3),
    leftElbowX: new ExponentialSmoothing(0.3),
    leftElbowY: new ExponentialSmoothing(0.3),
    rightElbowX: new ExponentialSmoothing(0.3),
    rightElbowY: new ExponentialSmoothing(0.3),
  });

  const [liveMetrics, setLiveMetrics] = useState({
    headTilt: 0,
    shoulderAsymmetry: 0,
    forwardHeadAngle: 0,
    blinkDetected: false,
    smile: 0,
    dominantEmotion: "neutral",
    emotionConfidence: 0,
    gazeDirection: "center",
    symmetryScore: 0,
    auDominant: "neutral",
    torsoLean: 0,
    elbowAngle: 0,
    kneeAlignment: 0,
  });

  const liveMetricsRef = useRef(liveMetrics);
  useEffect(() => {
    liveMetricsRef.current = liveMetrics;
  }, [liveMetrics]);

  // 🔧 NUEVO: Función para dibujar zona de captura óptima
  const drawCaptureZone = (ctx, width, height) => {
    const centerX = width / 2;
    const centerY = height / 2;
    const radiusX = width * 0.25;
    const radiusY = height * 0.35;

    ctx.save();
    ctx.strokeStyle = isCapturing ? "#10b981" : "#667eea";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);

    ctx.beginPath();
    ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, 2 * Math.PI);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(centerX - 20, centerY);
    ctx.lineTo(centerX + 20, centerY);
    ctx.moveTo(centerX, centerY - 20);
    ctx.lineTo(centerX, centerY + 20);
    ctx.stroke();

    ctx.restore();
  };

  // Cargar modelos face-api.js (solo si el modo incluye facial)
  useEffect(() => {
    if (analysisMode === ANALYSIS_MODES.BODY) {
      setModelsLoaded(true);
      return;
    }

    const loadModels = async () => {
      const MODEL_URL = "/models";
      try {
        console.log("Cargando modelos face-api.js...");
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
        console.log("✅ Modelos face-api.js cargados");
        setModelsLoaded(true);
      } catch (error) {
        console.error("Error cargando modelos face-api.js:", error);
      }
    };
    loadModels();
  }, [analysisMode]);

  useEffect(() => {
    const initMediaPipe = async () => {
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm",
        );

        // FaceLandmarker solo si el modo incluye facial
        if (analysisMode !== ANALYSIS_MODES.BODY) {
          faceLandmarkerRef.current = await FaceLandmarker.createFromOptions(
            filesetResolver,
            {
              baseOptions: {
                modelAssetPath:
                  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
                delegate: "GPU",
              },
              runningMode: "VIDEO",
              numFaces: 1,
              outputFaceBlendshapes: true,
              outputFacialTransformationMatrixes: true,
            },
          );
        }

        // PoseLandmarker solo si el modo incluye corporal
        if (analysisMode !== ANALYSIS_MODES.FACIAL) {
          // PoseLandmarker SIEMPRE cargado (necesario para postura cervical)
          poseLandmarkerRef.current = await PoseLandmarker.createFromOptions(
            filesetResolver,
            {
              baseOptions: {
                modelAssetPath:
                  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
                delegate: "GPU",
              },
              runningMode: "VIDEO",
              numPoses: 1,
            },
          );
        }

        console.log(`✅ MediaPipe cargado (modo: ${analysisMode})`);
        isRunningRef.current = true;

        const detectLoop = () => {
          if (!isRunningRef.current) return;

          const video = webcamRef.current?.video;
          const canvas = canvasRef.current;

          if (!video || !canvas || video.readyState < 2) {
            animationFrameRef.current = requestAnimationFrame(detectLoop);
            return;
          }

          const ctx = canvas.getContext("2d");

          if (canvas.width !== video.videoWidth) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }

          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (!drawingUtilsRef.current) {
            drawingUtilsRef.current = new DrawingUtils(ctx);
          }

          const drawingUtils = drawingUtilsRef.current;
          const startTimeMs = performance.now();

          if (analysisMode !== ANALYSIS_MODES.BODY) {
            drawCaptureZone(ctx, canvas.width, canvas.height);
          }

          let currentFaceMetrics = null;
          let currentPostureMetrics = null;
          let currentGazeMetrics = null;
          let currentSymmetry = null;
          let currentActionUnits = null;
          let currentBodyMetrics = null;

          // Face Mesh (solo si modo incluye facial)
          if (
            faceLandmarkerRef.current &&
            analysisMode !== ANALYSIS_MODES.BODY
          ) {
            const faceResults = faceLandmarkerRef.current.detectForVideo(
              video,
              startTimeMs,
            );

            if (
              faceResults.faceLandmarks &&
              faceResults.faceLandmarks.length > 0
            ) {
              const face = faceResults.faceLandmarks[0];
              const quality = validateFaceQuality(face);

              // 🔧 NUEVO: Detectar si es un ser vivo
              const faceMetrics = calculateAllFaceMetrics(face);
              const liveDetection = detectLiveSubject(face, faceMetrics);

              setFaceQuality({
                ...quality,
                isLive: liveDetection.isLive,
                liveReason: liveDetection.reason,
              });

              if (quality.valid) {
                currentFaceMetrics = calculateAllFaceMetrics(face);

                const rightIris = calculateIrisPosition(face, "right");
                const leftIris = calculateIrisPosition(face, "left");

                if (rightIris && leftIris) {
                  const avgX = (rightIris.x + leftIris.x) / 2;
                  const avgY = (rightIris.y + leftIris.y) / 2;
                  const smoothedX = smoothersRef.current.gazeX.update(avgX);
                  const smoothedY = smoothersRef.current.gazeY.update(avgY);

                  currentGazeMetrics = calculateAllGazeMetrics(face, [
                    { x: smoothedX, y: smoothedY },
                  ]);
                  irisSequenceRef.current.push({ x: smoothedX, y: smoothedY });
                }

                currentActionUnits = calculateActionUnits(face);
                if (currentActionUnits) {
                  actionUnitsSequenceRef.current.push(currentActionUnits);
                }

                currentSymmetry = calculateFacialSymmetry(face);
                if (currentSymmetry) {
                  symmetrySequenceRef.current.push(
                    currentSymmetry.global_score,
                  );
                }
              }

              const mirroredFace = face.map((point) => ({
                x: 1 - point.x,
                y: point.y,
                z: point.z,
                visibility: point.visibility,
              }));

              drawingUtils.drawConnectors(
                mirroredFace,
                FaceLandmarker.FACE_LANDMARKS_TESSELATION,
                { color: "#C0C0C070", lineWidth: 0.5 },
              );
              drawingUtils.drawLandmarks(mirroredFace, {
                color: "#FF0000",
                lineWidth: 1,
                radius: 1,
              });
            }
          }

          // Pose: SIEMPRE capturar postura cervical, métricas corporales solo en modo corporal/ambos
          if (poseLandmarkerRef.current) {
            const poseResults = poseLandmarkerRef.current.detectForVideo(
              video,
              startTimeMs,
            );
            if (poseResults.landmarks && poseResults.landmarks.length > 0) {
              const pose = poseResults.landmarks[0];

              // SIEMPRE calcular postura cervical (head tilt, forward head, hombros)
              currentPostureMetrics = calculateAllPostureMetrics(pose);

              // SOLO en modo corporal/ambos calcular métricas extendidas del cuerpo
              if (analysisMode !== ANALYSIS_MODES.FACIAL) {
                currentBodyMetrics = calculateAllBodyMetrics(pose);
              }

              // SOLO dibujar esqueleto en modo corporal/ambos (en facial solo mostramos cara)
              if (analysisMode !== ANALYSIS_MODES.FACIAL) {
                const mirroredPose = pose.map((point) => ({
                  x: 1 - point.x,
                  y: point.y,
                  z: point.z,
                  visibility: point.visibility,
                }));

                drawingUtils.drawConnectors(
                  mirroredPose,
                  PoseLandmarker.POSE_CONNECTIONS,
                  { color: "#00FF00", lineWidth: 2 },
                );
                drawingUtils.drawLandmarks(mirroredPose, {
                  color: "#FF0000",
                  lineWidth: 1,
                  radius: 3,
                });
              }
            }
          }

          // Actualizar métricas en vivo
          if (
            currentFaceMetrics ||
            currentPostureMetrics ||
            currentGazeMetrics ||
            currentBodyMetrics
          ) {
            const smoothedHeadTilt = currentPostureMetrics
              ? smoothersRef.current.headTilt.update(
                  currentPostureMetrics.headTilt,
                )
              : liveMetricsRef.current.headTilt;

            const smoothedForwardHead = currentPostureMetrics
              ? smoothersRef.current.forwardHead.update(
                  currentPostureMetrics.forwardHeadAngle,
                )
              : liveMetricsRef.current.forwardHeadAngle;

            const smoothedSmile = currentFaceMetrics
              ? smoothersRef.current.smile.update(currentFaceMetrics.smile)
              : liveMetricsRef.current.smile;

            const smoothedTorsoLean = currentBodyMetrics
              ? smoothersRef.current.torsoLean.update(
                  currentBodyMetrics.torsoLean,
                )
              : liveMetricsRef.current.torsoLean;

            const auInterpretation = currentActionUnits
              ? interpretActionUnits(currentActionUnits)
              : { dominant_expression: "neutral" };

            setLiveMetrics((prev) => ({
              ...prev,
              headTilt: smoothedHeadTilt,
              shoulderAsymmetry:
                currentPostureMetrics?.shoulderAsymmetry ||
                prev.shoulderAsymmetry,
              forwardHeadAngle: smoothedForwardHead,
              blinkDetected: currentFaceMetrics?.ear?.blink || false,
              smile: smoothedSmile,
              browTension: currentFaceMetrics?.browTension || prev.browTension,
              gazeDirection:
                currentGazeMetrics?.current_direction || prev.gazeDirection,
              symmetryScore:
                currentSymmetry?.global_score || prev.symmetryScore,
              auDominant: auInterpretation.dominant_expression,
              torsoLean: smoothedTorsoLean,
              elbowAngle: currentBodyMetrics?.elbow?.right || prev.elbowAngle,
              kneeAlignment:
                currentBodyMetrics?.kneeAlignment || prev.kneeAlignment,
            }));
          }

          animationFrameRef.current = requestAnimationFrame(detectLoop);
        };

        detectLoop();
      } catch (error) {
        console.error("Error cargando MediaPipe:", error);
      }
    };

    initMediaPipe();

  return () => {
    isRunningRef.current = false;
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (faceLandmarkerRef.current) faceLandmarkerRef.current.close();
    if (poseLandmarkerRef.current) poseLandmarkerRef.current.close();
    faceLandmarkerRef.current = null;
    poseLandmarkerRef.current = null;

    // 🔧 NUEVO: Limpiar timeout de captura
    if (captureTimeoutRef.current) {
      clearTimeout(captureTimeoutRef.current);
      captureTimeoutRef.current = null;
    }
  };
  }, [analysisMode]);

  const captureFaceApiData = async () => {
    if (analysisMode === ANALYSIS_MODES.BODY) return null;
    if (!webcamRef.current?.video || !modelsLoaded) return null;

    const video = webcamRef.current.video;
    try {
      const detections = await faceapi
        .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceExpressions();

      if (detections) {
        return {
          expressions: detections.expressions,
          landmarks: detections.landmarks.positions.map((p) => ({
            x: p.x / video.videoWidth,
            y: p.y / video.videoHeight,
          })),
        };
      }
    } catch (error) {
      console.warn("Error en face-api.js:", error);
    }
    return null;
  };

  const captureMediaPipeData = () => {
    const video = webcamRef.current?.video;
    if (!video) return null;

    const startTimeMs = performance.now();
    const faceResults = faceLandmarkerRef.current?.detectForVideo(
      video,
      startTimeMs,
    );
    const poseResults = poseLandmarkerRef.current?.detectForVideo(
      video,
      startTimeMs,
    );

    const faceLandmarks = faceResults?.faceLandmarks?.[0] || [];
    const poseLandmarks = poseResults?.landmarks?.[0] || [];

    // 🔧 NUEVO: Validar calidad antes de procesar
    let qualityValid = false;
    let liveDetection = { isLive: true, confidence: 0, reason: "" };

    if (faceLandmarks.length > 0) {
      const quality = validateFaceQuality(faceLandmarks);
      qualityValid = quality.valid;

      // 🔧 NUEVO: Detectar si es un ser vivo
      if (qualityValid) {
        const faceMetrics = calculateAllFaceMetrics(faceLandmarks);
        liveDetection = detectLiveSubject(faceLandmarks, faceMetrics);

        // Si no es un ser vivo, marcar como inválido
        if (!liveDetection.isLive) {
          qualityValid = false;
        }
      }
    }

    const faceMetrics =
      faceLandmarks.length > 0 && qualityValid
        ? calculateAllFaceMetrics(faceLandmarks)
        : null;
    const postureMetrics =
      poseLandmarks.length > 0
        ? calculateAllPostureMetrics(poseLandmarks)
        : null;
    const bodyMetrics =
      poseLandmarks.length > 0 && analysisMode !== ANALYSIS_MODES.FACIAL
        ? calculateAllBodyMetrics(poseLandmarks)
        : null;
    const gazeMetrics =
      faceLandmarks.length > 0 && qualityValid
        ? calculateAllGazeMetrics(faceLandmarks, null)
        : null;
    const actionUnits =
      faceLandmarks.length > 0 && qualityValid
        ? calculateActionUnits(faceLandmarks)
        : null;
    const symmetry =
      faceLandmarks.length > 0 && qualityValid
        ? calculateFacialSymmetry(faceLandmarks)
        : null;

    const rawData = {
      faceLandmarks,
      poseLandmarks,
      faceMetrics,
      postureMetrics,
      bodyMetrics,
      gazeMetrics,
      actionUnits,
      symmetry,
      quality:
        faceLandmarks.length > 0
          ? validateFaceQuality(faceLandmarks)
          : { valid: false },
      liveDetection, // 🔧 NUEVO: Incluir detección de ser vivo
    };

    return applyCalibration(rawData);
  };
  // 🔧 NUEVO: Función para interpolar métricas cuando se pierde el rostro
  const interpolateMetrics = () => {
    if (!lastValidMetricsRef.current) return null;

    const decay = 0.95;
    const interpolated = { ...lastValidMetricsRef.current };

    if (interpolated.faceMetrics) {
      interpolated.faceMetrics.smile *= decay;
      interpolated.faceMetrics.browTension *= decay;
    }

    return interpolated;
  };

  // 🔧 NUEVO: Función para cancelar captura
  const cancelCapture = () => {
    if (!isCapturingRef.current) return;

    isCapturingRef.current = false;
    setIsCapturing(false);
    setCaptureProgress(0);
    setCaptureStatus("cancelled");

    if (captureIntervalRef.current) {
      clearInterval(captureIntervalRef.current);
      captureIntervalRef.current = null;
    }

    if (captureTimeoutRef.current) {
      clearTimeout(captureTimeoutRef.current);
      captureTimeoutRef.current = null;
    }

    framesRef.current = [];
    console.log("⚠️ Captura cancelada por el usuario");
  };

  // 🔧 NUEVO: Función para verificar si la captura está atascada
  const checkCaptureStuck = () => {
    const now = performance.now();
    const timeSinceLastValidFrame = now - lastValidFrameTimeRef.current;

    // Si han pasado más de 3 segundos sin un frame válido
    if (timeSinceLastValidFrame > 3000 && invalidFramesCountRef.current > 10) {
      setCaptureStatus("stuck");
      return true;
    }

    return false;
  };

  // 🔧 NUEVO: Función para detectar si es un ser vivo
  const detectLiveSubject = (faceLandmarks, faceMetrics) => {
    if (!faceLandmarks || faceLandmarks.length === 0) {
      return { isLive: false, confidence: 0, reason: "No se detectó rostro" };
    }

    // 1. Detectar micro-movimientos (los seres vivos tienen micro-movimientos)
    let microMovementScore = 0;
    if (lastLandmarksRef.current) {
      const movement = calculateMicroMovement(
        lastLandmarksRef.current,
        faceLandmarks,
      );
      microMovementSequenceRef.current.push(movement);

      if (microMovementSequenceRef.current.length > 30) {
        microMovementSequenceRef.current.shift();
      }

      // Calcular varianza de micro-movimientos
      const avgMovement =
        microMovementSequenceRef.current.reduce((a, b) => a + b, 0) /
        microMovementSequenceRef.current.length;
      microMovementScore = avgMovement;
    }

    lastLandmarksRef.current = faceLandmarks;

    // 2. Detectar parpadeo (los seres vivos parpadean)
    if (faceMetrics?.ear?.average) {
      blinkDetectionWindowRef.current.push(faceMetrics.ear.average);

      if (blinkDetectionWindowRef.current.length > 100) {
        blinkDetectionWindowRef.current.shift();
      }
    }

    const blinkCount = countBlinks(blinkDetectionWindowRef.current);
    const hasBlinked = blinkCount > 0;

    // 3. Analizar consistencia de landmarks
    const consistencyScore = calculateLandmarkConsistency(faceLandmarks);

    // 4. Decisión final
    let isLive = true;
    let confidence = 0.5;
    let reason = "Análisis en progreso";

    // Si no hay micro-movimientos, probablemente es un objeto
    if (
      microMovementScore < 0.001 &&
      microMovementSequenceRef.current.length > 20
    ) {
      isLive = false;
      confidence = 0.9;
      reason = "Sin micro-movimientos detectados (posible objeto inanimado)";
    }
    // Si hay micro-movimientos pero no hay parpadeo, puede ser un objeto con movimiento
    else if (
      microMovementScore >= 0.001 &&
      !hasBlinked &&
      blinkDetectionWindowRef.current.length > 50
    ) {
      isLive = false;
      confidence = 0.7;
      reason =
        "Movimiento detectado pero sin parpadeo (posible objeto en movimiento)";
    }
    // Si hay micro-movimientos y parpadeo, es un ser vivo
    else if (microMovementScore >= 0.001 && hasBlinked) {
      isLive = true;
      confidence = 0.95;
      reason = "Micro-movimientos y parpadeo detectados (ser vivo)";
    }
    // Si la consistencia es muy baja, puede ser un objeto
    else if (consistencyScore < 0.5) {
      isLive = false;
      confidence = 0.8;
      reason = "Landmarks inconsistentes (posible objeto)";
    }

    isLiveDetectionRef.current = { isLive, confidence, reason };
    return { isLive, confidence, reason };
  };

  // 🔧 NUEVO: Calcular micro-movimientos entre frames
  const calculateMicroMovement = (prevLandmarks, currentLandmarks) => {
    if (!prevLandmarks || !currentLandmarks) return 0;

    let totalMovement = 0;
    const keyPoints = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; // Puntos clave de la cara

    for (const idx of keyPoints) {
      if (prevLandmarks[idx] && currentLandmarks[idx]) {
        const dx = currentLandmarks[idx].x - prevLandmarks[idx].x;
        const dy = currentLandmarks[idx].y - prevLandmarks[idx].y;
        totalMovement += Math.sqrt(dx * dx + dy * dy);
      }
    }

    return totalMovement / keyPoints.length;
  };

  // 🔧 NUEVO: Calcular consistencia de landmarks
  const calculateLandmarkConsistency = (landmarks) => {
    if (!landmarks || landmarks.length === 0) return 0;

    // Verificar que los puntos clave estén dentro de rangos esperados
    const nose = landmarks[1];
    const leftEye = landmarks[33];
    const rightEye = landmarks[263];

    if (!nose || !leftEye || !rightEye) return 0;

    // Calcular distancia entre ojos (debe ser consistente)
    const eyeDistance = Math.sqrt(
      Math.pow(rightEye.x - leftEye.x, 2) + Math.pow(rightEye.y - leftEye.y, 2),
    );

    // Calcular distancia nariz-ojo
    const noseEyeDistance = Math.sqrt(
      Math.pow(nose.x - leftEye.x, 2) + Math.pow(nose.y - leftEye.y, 2),
    );

    // La proporción debe estar en un rango razonable
    const ratio = noseEyeDistance / eyeDistance;

    return ratio > 0.3 && ratio < 2.0 ? 1.0 : 0.3;
  };

  const startCapture = async () => {
    if (isCapturing) return;

    if (isCapturingRef.current || isCapturing) {
      console.warn("⚠️ Captura ya en progreso, ignorando...");
      return;
    }

    // 🔧 NUEVO: Validación previa - verificar que hay un rostro válido
    if (!faceQuality.valid) {
      alert(
        "⚠️ No se puede iniciar la captura\n\n" +
          `Problema detectado: ${faceQuality.reason}\n\n` +
          "Por favor:\n" +
          "• Coloca tu rostro frente a la cámara\n" +
          "• Asegúrate de tener buena iluminación\n" +
          "• Mantén la cabeza en posición neutral",
      );
      return;
    }

    // 🔧 NUEVO: Validar que es un ser vivo
    if (!faceQuality.isLive) {
      alert(
        "⚠️ No se puede iniciar la captura\n\n" +
          `Problema detectado: ${faceQuality.liveReason}\n\n` +
          "Este sistema requiere un sujeto vivo para el análisis biométrico.",
      );
      return;
    }

    if (captureIntervalRef.current) {
      clearInterval(captureIntervalRef.current);
      captureIntervalRef.current = null;
    }

    isCapturingRef.current = true;
    setIsCapturing(true);
    setCaptureProgress(0);
    setCaptureStatus("capturing");
    framesRef.current = [];

    // 🔧 NUEVO: Resetear contadores de frames inválidos
    invalidFramesCountRef.current = 0;
    lastValidFrameTimeRef.current = performance.now();

    earSequenceRef.current = [];
    headTiltSequenceRef.current = [];
    headPoseSequenceRef.current = { yaw: [], pitch: [], roll: [] };
    forwardHeadSequenceRef.current = [];
    smileSequenceRef.current = [];
    browTensionSequenceRef.current = [];
    mouthOpenSequenceRef.current = [];
    emotionFramesRef.current = [];
    irisSequenceRef.current = [];
    actionUnitsSequenceRef.current = [];
    symmetrySequenceRef.current = [];
    symmetryRegionalRef.current = [];
    bodyMetricsSequenceRef.current = [];
    captureStartTimeRef.current = getTimestamp();

    const startTime = performance.now();
    const endTime = startTime + 10000;
    captureStartTimeRef.current = startTime;
    captureEndTimeRef.current = endTime;
    lastValidMetricsRef.current = null;
    lostFramesCountRef.current = 0;

    Object.values(smoothersRef.current).forEach((s) => s.reset());

    // 🔧 NUEVO: Timeout global de captura (máximo 15 segundos)
    captureTimeoutRef.current = setTimeout(() => {
      if (isCapturingRef.current) {
        console.warn("⚠️ Timeout de captura alcanzado");
        cancelCapture();
        alert("⚠️ La captura fue cancelada por timeout. Intenta nuevamente.");
      }
    }, 15000);

    const captureFrame = async () => {
      if (!isCapturingRef.current) return;

      const now = performance.now();
      const elapsed = now - startTime;
      const progress = Math.min((elapsed / 10000) * 100, 100);

      setCaptureProgress(progress);

      // 🔧 NUEVO: Verificar si la captura está atascada
      if (checkCaptureStuck()) {
        cancelCapture();
        alert(
          "⚠️ Captura cancelada automáticamente\n\n" +
            "No se detectó un rostro válido durante la captura.\n\n" +
            "Recomendaciones:\n" +
            "• Mantén el rostro dentro de la zona de captura\n" +
            "• Evita movimientos bruscos\n" +
            "• Asegúrate de tener buena iluminación",
        );
        return;
      }

      if (now >= endTime) {
        stopCapture();
        return;
      }

      const [mediapipeData, faceApiData] = await Promise.all([
        Promise.resolve(captureMediaPipeData()),
        captureFaceApiData(),
      ]);

      // 🔧 NUEVO: Contar frames inválidos
      if (!mediapipeData || !mediapipeData.quality?.valid) {
        invalidFramesCountRef.current++;
        console.log(`⚠️ Frame inválido (${invalidFramesCountRef.current})`);
      } else {
        invalidFramesCountRef.current = 0;
        lastValidFrameTimeRef.current = performance.now();
      }

      let dataToUse = mediapipeData;
      if (!mediapipeData || !mediapipeData.quality?.valid) {
        lostFramesCountRef.current++;
        if (lostFramesCountRef.current <= 3 && lastValidMetricsRef.current) {
          dataToUse = interpolateMetrics();
          console.log(
            `⚠️ Frame perdido interpolado (${lostFramesCountRef.current}/3)`,
          );
        }
      } else {
        lostFramesCountRef.current = 0;
        lastValidMetricsRef.current = mediapipeData;
      }

      if (dataToUse) {
        const {
          faceMetrics,
          postureMetrics,
          actionUnits,
          symmetry,
          bodyMetrics,
        } = dataToUse;

        if (faceMetrics) {
          earSequenceRef.current.push(faceMetrics.ear.average);
          smileSequenceRef.current.push(faceMetrics.smile);
          browTensionSequenceRef.current.push(faceMetrics.browTension);
          mouthOpenSequenceRef.current.push(faceMetrics.mouthOpen);

          if (faceMetrics.headPose) {
            headPoseSequenceRef.current.yaw.push(faceMetrics.headPose.yaw);
            headPoseSequenceRef.current.pitch.push(faceMetrics.headPose.pitch);
            headPoseSequenceRef.current.roll.push(faceMetrics.headPose.roll);
          }
        }

        if (postureMetrics) {
          headTiltSequenceRef.current.push(postureMetrics.headTilt);
          forwardHeadSequenceRef.current.push(postureMetrics.forwardHeadAngle);
        }

        if (actionUnits) actionUnitsSequenceRef.current.push(actionUnits);
        if (symmetry) {
          symmetrySequenceRef.current.push(symmetry.global_score);
          if (symmetry.regional_scores) {
            symmetryRegionalRef.current.push(symmetry.regional_scores);
          }
        }
        if (bodyMetrics) bodyMetricsSequenceRef.current.push(bodyMetrics);

        if (dataToUse.gazeMetrics?.iris_position?.right) {
          irisSequenceRef.current.push({
            x:
              (dataToUse.gazeMetrics.iris_position.right.x +
                dataToUse.gazeMetrics.iris_position.left.x) /
              2,
            y:
              (dataToUse.gazeMetrics.iris_position.right.y +
                dataToUse.gazeMetrics.iris_position.left.y) /
              2,
          });
        }
      }

      if (faceApiData) {
        emotionFramesRef.current.push(faceApiData);

        const expressions = faceApiData.expressions;
        const dominantEmotion = Object.entries(expressions).reduce((a, b) =>
          a[1] > b[1] ? a : b,
        );
        setLiveMetrics((prev) => ({
          ...prev,
          dominantEmotion: dominantEmotion[0],
          emotionConfidence: (dominantEmotion[1] * 100).toFixed(1),
        }));
      }

      if (dataToUse || faceApiData) {
        framesRef.current.push({
          timestamp: getTimestamp(),
          frameNumber: framesRef.current.length + 1,
          mediapipe: dataToUse,
          faceApi: faceApiData,
        });
      }

      if (isCapturingRef.current) {
        setTimeout(captureFrame, 100);
      }
    };

    captureFrame();
  };

  const stopCapture = async () => {
    if (!isCapturingRef.current) {
      console.warn("⚠️ stopCapture llamado sin captura activa");
      return;
    }

    isCapturingRef.current = false;
    setIsCapturing(false);
    setCaptureProgress(100);
    setCaptureStatus("idle");

    if (captureIntervalRef.current) {
      clearInterval(captureIntervalRef.current);
      captureIntervalRef.current = null;
    }

    // 🔧 NUEVO: Limpiar timeout
    if (captureTimeoutRef.current) {
      clearTimeout(captureTimeoutRef.current);
      captureTimeoutRef.current = null;
    }

    const duration = getDuration(captureStartTimeRef.current);
    const summaryMetrics = calculateSummaryMetrics(duration);

    const sessionData = {
      createdAt: new Date().toISOString(),
      duration,
      analysisMode,
      summary_metrics: summaryMetrics,
      raw_frames: framesRef.current,
    };

    try {
      const sessionId = await saveSession(sessionData);
      const savedSession = await getSession(sessionId);

      alert(
        `✅ Captura completada\n\n` +
          `Modo: ${analysisMode === ANALYSIS_MODES.BOTH ? "Ambos" : analysisMode === ANALYSIS_MODES.FACIAL ? "Facial" : "Corporal"}\n` +
          `Frames: ${framesRef.current.length}\n` +
          `Frames válidos: ${framesRef.current.filter((f) => f.mediapipe?.quality?.valid).length}`,
      );

      await loadSessions();
      setSelectedSession(savedSession);
    } catch (error) {
      alert("❌ Error guardando sesión: " + error.message);
    }

    framesRef.current = [];
  };

  const calculateSummaryMetrics = (duration) => {
    const blinkCount = countBlinks(earSequenceRef.current);
    const blinkRate = calculateBlinkRate(blinkCount, duration);
    const blinkIrregularity = calculateBlinkIrregularity(
      earSequenceRef.current,
    );

    const headTiltMean = calculateMean(headTiltSequenceRef.current);
    const headTiltVariance = calculateVariance(headTiltSequenceRef.current);
    const forwardHeadMean = calculateMean(forwardHeadSequenceRef.current);
    const forwardHeadMax = calculateRange(forwardHeadSequenceRef.current).max;

    const yawVariance = calculateVariance(headPoseSequenceRef.current.yaw);
    const pitchVariance = calculateVariance(headPoseSequenceRef.current.pitch);
    const rollVariance = calculateVariance(headPoseSequenceRef.current.roll);
    const headMovementVariance = parseFloat(
      ((yawVariance + pitchVariance + rollVariance) / 3).toFixed(4),
    );

    const smileMean = calculateMean(smileSequenceRef.current);
    const browTensionMean = calculateMean(browTensionSequenceRef.current);
    const mouthOpenMean = calculateMean(mouthOpenSequenceRef.current);

    const emotionalData = processEmotionSequence(emotionFramesRef.current);
    const gazeStability =
      calculateAllGazeMetrics(null, irisSequenceRef.current)?.stability || null;
    const gazeAversion =
      calculateAllGazeMetrics(null, irisSequenceRef.current)?.aversion || null;

    const actionUnitsAvg =
      actionUnitsSequenceRef.current.length > 0
        ? {
            AU01_mean: calculateMean(
              actionUnitsSequenceRef.current.map((au) => au.AU01),
            ),
            AU04_mean: calculateMean(
              actionUnitsSequenceRef.current.map((au) => au.AU04),
            ),
            AU06_mean: calculateMean(
              actionUnitsSequenceRef.current.map((au) => au.AU06),
            ),
            AU12_mean: calculateMean(
              actionUnitsSequenceRef.current.map((au) => au.AU12),
            ),
            AU15_mean: calculateMean(
              actionUnitsSequenceRef.current.map((au) => au.AU15),
            ),
            AU17_mean: calculateMean(
              actionUnitsSequenceRef.current.map((au) => au.AU17),
            ),
            DuchenneSmile_mean: calculateMean(
              actionUnitsSequenceRef.current.map((au) => au.DuchenneSmile),
            ),
            FrownTension_mean: calculateMean(
              actionUnitsSequenceRef.current.map((au) => au.FrownTension),
            ),
          }
        : null;

    const symmetryMean = calculateMean(symmetrySequenceRef.current);
    const symmetryVariance = calculateVariance(symmetrySequenceRef.current);

    // Calcular simetría regional promedio
    let symmetryRegionalAvg = null;
    if (symmetryRegionalRef.current.length > 0) {
      const regions = [
        "forehead",
        "eyebrows",
        "eyes",
        "nose",
        "cheeks",
        "mouth",
        "jaw",
        "chin",
      ];
      symmetryRegionalAvg = {};
      regions.forEach((region) => {
        const values = symmetryRegionalRef.current
          .map((rs) => rs[region])
          .filter((v) => v !== undefined);
        symmetryRegionalAvg[region] = calculateMean(values);
      });
    }
    // Métricas corporales
    const bodyMetricsAvg =
      bodyMetricsSequenceRef.current.length > 0
        ? {
            torsoLean_mean: calculateMean(
              bodyMetricsSequenceRef.current.map((b) => b.torsoLean),
            ),
            elbow_left_mean: calculateMean(
              bodyMetricsSequenceRef.current.map((b) => b.elbow?.left || 0),
            ),
            elbow_right_mean: calculateMean(
              bodyMetricsSequenceRef.current.map((b) => b.elbow?.right || 0),
            ),
            knee_left_mean: calculateMean(
              bodyMetricsSequenceRef.current.map((b) => b.knee?.left || 0),
            ),
            knee_right_mean: calculateMean(
              bodyMetricsSequenceRef.current.map((b) => b.knee?.right || 0),
            ),
            kneeAlignment_mean: calculateMean(
              bodyMetricsSequenceRef.current.map((b) => b.kneeAlignment),
            ),
            shoulderElevation_mean: calculateMean(
              bodyMetricsSequenceRef.current.map(
                (b) => b.shoulderElevation?.average || 0,
              ),
            ),
          }
        : null;

    const totalFrames = framesRef.current.length;
    const validFrames = framesRef.current.filter(
      (f) => f.mediapipe?.quality?.valid,
    ).length;
    const faceDetectionRate = totalFrames > 0 ? validFrames / totalFrames : 0;

    return {
      analysisMode,
      posture: {
        forward_head_angle_mean: forwardHeadMean,
        forward_head_angle_max: forwardHeadMax,
        head_tilt_mean: headTiltMean,
        head_tilt_variance: headTiltVariance,
        head_movement_variance: headMovementVariance,
        head_pose: {
          yaw_variance: yawVariance,
          pitch_variance: pitchVariance,
          roll_variance: rollVariance,
        },
        risk_assessment: {
          cervical_risk:
            forwardHeadMean > 15
              ? "ALTO"
              : forwardHeadMean > 10
                ? "MEDIO"
                : "BAJO",
          movement_agitation:
            headMovementVariance > 50
              ? "ALTO"
              : headMovementVariance > 20
                ? "MEDIO"
                : "BAJO",
        },
      },
      facial: {
        blink_count: blinkCount,
        blink_rate_per_minute: blinkRate,
        blink_irregularity: blinkIrregularity,
        smile_mean: smileMean,
        brow_tension_mean: browTensionMean,
        mouth_open_mean: mouthOpenMean,
        symmetry_mean: symmetryMean,
        symmetry_variance: symmetryVariance,
        regional_scores: symmetryRegionalAvg,
        indicators: {
          visual_fatigue: blinkRate > 25 ? "POSIBLE" : "NORMAL",
          stress_tension: browTensionMean > 0.5 ? "ELEVADA" : "NORMAL",
          positive_affect: smileMean > 0.3 ? "PRESENTE" : "NEUTRO",
          facial_symmetry:
            symmetryMean > 0.85
              ? "EXCELENTE"
              : symmetryMean > 0.7
                ? "BUENA"
                : "REGULAR",
        },
      },
      action_units: actionUnitsAvg,
      gaze: {
        stability: gazeStability,
        aversion: gazeAversion,
        total_samples: irisSequenceRef.current.length,
      },
      body: bodyMetricsAvg,
      emotional: emotionalData || {
        distribution: {},
        predominant: "no_detectado",
        predominantPercentage: 0,
        variability: 0,
      },
      quality: {
        total_frames: totalFrames,
        valid_frames: validFrames,
        face_detection_rate: parseFloat(faceDetectionRate.toFixed(3)),
        capture_quality:
          faceDetectionRate > 0.9
            ? "EXCELENTE"
            : faceDetectionRate > 0.7
              ? "BUENA"
              : "REGULAR",
      },
    };
  };

  const exportSession = async (sessionId) => {
    const session = await getSession(sessionId);
    if (!session) return;

    const blob = new Blob([JSON.stringify(session, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `session_${session.id}_${session.createdAt}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteSession = async (sessionId) => {
    try {
      await deleteSession(sessionId);
      await loadSessions();
      setDeleteConfirm(null);
    } catch (error) {
      alert("Error eliminando sesión: " + error.message);
    }
  };

  const handleDeleteAll = async () => {
    try {
      await deleteAllSessions();
      await loadSessions();
      setDeleteConfirm(null);
    } catch (error) {
      alert("Error eliminando todas las sesiones: " + error.message);
    }
  };

  const viewDashboard = async (sessionId) => {
    const session = await getSession(sessionId);
    if (session) setSelectedSession(session);
  };

  const loadSessions = async () => {
    const allSessions = await getAllSessions();
    setSessions(allSessions);
  };

  // 🔧 NUEVO: Detectar cámaras disponibles
  useEffect(() => {
    const detectCameras = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(
          (device) => device.kind === "videoinput",
        );
        setAvailableCameras(videoDevices);

        if (videoDevices.length > 0 && !selectedCameraId) {
          setSelectedCameraId(videoDevices[0].deviceId);
        }
      } catch (error) {
        console.warn("Error detectando cámaras:", error);
      }
    };

    detectCameras();
  }, []);

  const switchCamera = () => {
    setCameraFacing((prev) => (prev === "user" ? "environment" : "user"));
  };

  const handleCameraChange = (deviceId) => {
    setSelectedCameraId(deviceId);
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handleCalibrationComplete = () => {
    setIsCalibrated(true);
    setShowCalibration(false);
  };

  const handleRecalibrate = () => {
    if (
      confirm("¿Deseas eliminar la calibración actual y volver a calibrar?")
    ) {
      clearCalibrationProfile();
      setIsCalibrated(false);
      setShowCalibration(true);
    }
  };

  const emotionColors = {
    neutral: "#64748b",
    happy: "#10b981",
    sad: "#3b82f6",
    angry: "#dc2626",
    fearful: "#f59e0b",
    disgusted: "#7c3aed",
    surprised: "#ec4899",
  };

  const modeConfig = {
    [ANALYSIS_MODES.FACIAL]: { icon: "👤", label: "Facial", color: "#ec4899" },
    [ANALYSIS_MODES.BODY]: { icon: "🦴", label: "Corporal", color: "#10b981" },
    [ANALYSIS_MODES.BOTH]: { icon: "✨", label: "Ambos", color: "#667eea" },
  };

  return (
    <div style={{ maxWidth: "1000px", margin: "0 auto", padding: "20px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "10px",
        }}
      >
        <h2 style={{ margin: 0, color: "#1e293b" }}>
          📷 Captura Biométrica de Precisión
        </h2>
        <div style={{ fontSize: "12px", color: "#64748b" }}>
          💡 Haz clic en "?" abajo a la derecha para ver qué significa cada
          métrica
        </div>
      </div>

      {/* Segmented Control */}
      <div
        style={{
          display: "flex",
          gap: "4px",
          padding: "4px",
          background: "#f1f5f9",
          borderRadius: "10px",
          marginBottom: "15px",
        }}
      >
        {Object.entries(modeConfig).map(([mode, config]) => (
          <button
            key={mode}
            onClick={() => setAnalysisMode(mode)}
            style={{
              flex: 1,
              padding: "12px 20px",
              background: analysisMode === mode ? "white" : "transparent",
              color: analysisMode === mode ? config.color : "#64748b",
              border: "none",
              borderRadius: "8px",
              cursor: "pointer",
              fontSize: "15px",
              fontWeight: analysisMode === mode ? "bold" : "normal",
              boxShadow:
                analysisMode === mode ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
              transition: "all 0.2s ease",
            }}
          >
            {config.icon} {config.label}
          </button>
        ))}
      </div>

      {/* Indicador de calidad */}
      <div
        style={{
          textAlign: "center",
          padding: "8px",
          marginBottom: "15px",
          background:
            faceQuality.valid && faceQuality.isLive
              ? "#dcfce7"
              : faceQuality.valid && !faceQuality.isLive
                ? "#fef3c7"
                : "#fee2e2",
          color:
            faceQuality.valid && faceQuality.isLive
              ? "#166534"
              : faceQuality.valid && !faceQuality.isLive
                ? "#92400e"
                : "#991b1b",
          borderRadius: "8px",
          fontWeight: "bold",
          fontSize: "14px",
        }}
      >
        {faceQuality.valid && faceQuality.isLive
          ? "✅ "
          : faceQuality.valid && !faceQuality.isLive
            ? "⚠️ "
            : "❌ "}
        {faceQuality.valid && faceQuality.isLive
          ? faceQuality.reason
          : faceQuality.valid && !faceQuality.isLive
            ? faceQuality.liveReason
            : faceQuality.reason}
        {faceQuality.confidence &&
          ` (Confianza: ${(faceQuality.confidence * 100).toFixed(0)}%)`}
      </div>

      {/* Cámara */}
      <div
        style={{
          position: "relative",
          width: "640px",
          margin: "20px auto",
          borderRadius: "12px",
          overflow: "hidden",
          boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
          background: "#000",
        }}
      >
        <Webcam
          ref={webcamRef}
          audio={false}
          mirrored={cameraFacing === "user"}
          style={{ width: "100%", display: "block" }}
          videoConstraints={{
            deviceId: selectedCameraId
              ? { exact: selectedCameraId }
              : undefined,
            facingMode: cameraFacing,
            width: { ideal: 640 },
            height: { ideal: 480 },
          }}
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

        {liveMetrics.blinkDetected && analysisMode !== ANALYSIS_MODES.BODY && (
          <div
            style={{
              position: "absolute",
              top: "10px",
              right: "10px",
              background: "#dc2626",
              color: "white",
              padding: "6px 12px",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: "bold",
            }}
          >
            👁️ Parpadeo
          </div>
        )}

        {/* Panel de métricas */}
        <div
          style={{
            position: "absolute",
            bottom: "10px",
            left: "10px",
            right: "10px",
            background: "rgba(0,0,0,0.9)",
            color: "white",
            padding: "12px",
            borderRadius: "8px",
            fontSize: "11px",
            fontFamily: "monospace",
          }}
        >
          {analysisMode === ANALYSIS_MODES.FACIAL && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "8px",
              }}
            >
              <div>
                <strong>Cabeza:</strong> {liveMetrics.headTilt.toFixed(1)}°
              </div>
              <div>
                <strong>Forward:</strong>{" "}
                {liveMetrics.forwardHeadAngle.toFixed(1)}°
              </div>
              <div>
                <strong>Sonrisa:</strong> {(liveMetrics.smile * 100).toFixed(0)}
                %
              </div>
              <div>
                <strong>Cejas:</strong>{" "}
                {(liveMetrics.browTension * 100).toFixed(0)}%
              </div>
              <div>
                <strong>Simetría:</strong>{" "}
                {(liveMetrics.symmetryScore * 100).toFixed(0)}%
              </div>
              <div>
                <strong>AU:</strong> {liveMetrics.auDominant}
              </div>
            </div>
          )}

          {analysisMode === ANALYSIS_MODES.BODY && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "8px",
              }}
            >
              <div>
                <strong>Cabeza:</strong> {liveMetrics.headTilt.toFixed(1)}°
              </div>
              <div>
                <strong>Forward:</strong>{" "}
                {liveMetrics.forwardHeadAngle.toFixed(1)}°
              </div>
              <div>
                <strong>Hombros:</strong>{" "}
                {liveMetrics.shoulderAsymmetry.toFixed(3)}
              </div>
              <div>
                <strong>Torso:</strong> {liveMetrics.torsoLean.toFixed(1)}°
              </div>
              <div>
                <strong>Codo:</strong> {liveMetrics.elbowAngle.toFixed(0)}°
              </div>
              <div>
                <strong>Rodillas:</strong>{" "}
                {liveMetrics.kneeAlignment.toFixed(2)}
              </div>
            </div>
          )}

          {analysisMode === ANALYSIS_MODES.BOTH && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "8px",
              }}
            >
              <div>
                <strong>Cabeza:</strong> {liveMetrics.headTilt.toFixed(1)}°
              </div>
              <div>
                <strong>Forward:</strong>{" "}
                {liveMetrics.forwardHeadAngle.toFixed(1)}°
              </div>
              <div>
                <strong>Torso:</strong> {liveMetrics.torsoLean.toFixed(1)}°
              </div>
              <div>
                <strong>Sonrisa:</strong> {(liveMetrics.smile * 100).toFixed(0)}
                %
              </div>
              <div>
                <strong>Simetría:</strong>{" "}
                {(liveMetrics.symmetryScore * 100).toFixed(0)}%
              </div>
              <div>
                <strong>Emoción:</strong>
                <span
                  style={{
                    marginLeft: "4px",
                    padding: "2px 6px",
                    background:
                      emotionColors[liveMetrics.dominantEmotion] || "#64748b",
                    borderRadius: "4px",
                    textTransform: "capitalize",
                    fontSize: "10px",
                  }}
                >
                  {liveMetrics.dominantEmotion}
                </span>
              </div>
            </div>
          )}
        </div>

        {!modelsLoaded && (
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              background: "rgba(251, 191, 36, 0.9)",
              color: "#78350f",
              padding: "12px 20px",
              borderRadius: "8px",
              fontWeight: "bold",
            }}
          >
            Cargando modelos de visión por computadora...
          </div>
        )}
      </div>

      {/* Calibración */}
      {analysisMode !== ANALYSIS_MODES.BODY && (
        <div style={{ textAlign: "center", marginBottom: "15px" }}>
          {isCalibrated ? (
            <div
              style={{
                display: "inline-flex",
                gap: "10px",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  padding: "8px 16px",
                  background: "#dcfce7",
                  color: "#166534",
                  borderRadius: "8px",
                  fontSize: "14px",
                  fontWeight: "bold",
                }}
              >
                ✅ Perfil calibrado activo
              </div>
              <button
                onClick={handleRecalibrate}
                style={{
                  padding: "8px 16px",
                  background: "#e2e8f0",
                  color: "#64748b",
                  border: "none",
                  borderRadius: "8px",
                  cursor: "pointer",
                  fontSize: "13px",
                }}
              >
                🔄 Recalibrar
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowCalibration(true)}
              style={{
                padding: "12px 24px",
                background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                color: "white",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "15px",
                fontWeight: "bold",
                boxShadow: "0 4px 12px rgba(102, 126, 234, 0.4)",
              }}
            >
              🎯 Calibrar Perfil (Recomendado)
            </button>
          )}
        </div>
      )}

      {/* 🔧 NUEVO: Selector de cámara */}
      <div
        style={{
          display: "flex",
          gap: "10px",
          justifyContent: "center",
          marginBottom: "15px",
        }}
      >
        <button
          onClick={switchCamera}
          style={{
            padding: "10px 20px",
            background: "#667eea",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer",
            fontSize: "14px",
            fontWeight: "bold",
          }}
        >
          🔄 Cambiar a Cámara {cameraFacing === "user" ? "Trasera" : "Frontal"}
        </button>

        {availableCameras.length > 1 && (
          <select
            value={selectedCameraId || ""}
            onChange={(e) => handleCameraChange(e.target.value)}
            style={{
              padding: "10px",
              borderRadius: "8px",
              border: "1px solid #e2e8f0",
              fontSize: "14px",
            }}
          >
            {availableCameras.map((camera, index) => (
              <option key={camera.deviceId} value={camera.deviceId}>
                Cámara {index + 1}{" "}
                {camera.label || `(ID: ${camera.deviceId.substring(0, 8)}...)`}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Botón de captura */}
      <div style={{ textAlign: "center", marginTop: "20px" }}>
        {/* 🔧 NUEVO: Mostrar estado de captura */}
        {captureStatus === "stuck" && (
          <div
            style={{
              padding: "12px",
              marginBottom: "10px",
              background: "#fef3c7",
              color: "#92400e",
              borderRadius: "8px",
              fontWeight: "bold",
              fontSize: "14px",
            }}
          >
            ⚠️ Captura atascada - No se detecta rostro válido
          </div>
        )}

        {captureStatus === "cancelled" && (
          <div
            style={{
              padding: "12px",
              marginBottom: "10px",
              background: "#fee2e2",
              color: "#991b1b",
              borderRadius: "8px",
              fontWeight: "bold",
              fontSize: "14px",
            }}
          >
            ❌ Captura cancelada
          </div>
        )}

        <button
          onClick={isCapturing ? cancelCapture : startCapture}
          disabled={!modelsLoaded}
          style={{
            padding: "14px 28px",
            fontSize: "16px",
            fontWeight: "bold",
            background: isCapturing
              ? "#dc2626"
              : !modelsLoaded
                ? "#94a3b8"
                : captureStatus === "stuck"
                  ? "#f59e0b"
                  : "#0f172a",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: isCapturing || !modelsLoaded ? "not-allowed" : "pointer",
            minWidth: "350px",
          }}
        >
          {isCapturing
            ? `🔴 Capturando... ${captureProgress.toFixed(0)}% (Click para cancelar)`
            : !modelsLoaded
              ? "Cargando modelos de visión por computadora..."
              : captureStatus === "stuck"
                ? "⚠️ Reintentar captura"
                : `📷 Iniciar Captura ${modeConfig[analysisMode].label} (10 seg)`}
        </button>

        {/* 🔧 NUEVO: Mostrar contador de frames inválidos durante captura */}
        {isCapturing && invalidFramesCountRef.current > 5 && (
          <div
            style={{
              marginTop: "10px",
              fontSize: "12px",
              color: "#dc2626",
              fontWeight: "bold",
            }}
          >
            ⚠️ {invalidFramesCountRef.current} frames sin detección válida
          </div>
        )}
      </div>

      {/* Historial */}
      {sessions.length > 0 && (
        <div style={{ marginTop: "40px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "15px",
            }}
          >
            <h3 style={{ margin: 0, color: "#1e293b" }}>
              📂 Historial ({sessions.length})
            </h3>
            <button
              onClick={() => setDeleteConfirm({ type: "all" })}
              style={{
                padding: "8px 16px",
                background: "#fee2e2",
                color: "#991b1b",
                border: "1px solid #fecaca",
                borderRadius: "6px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "bold",
              }}
            >
              🗑️ Limpiar todo
            </button>
          </div>
          <div style={{ display: "grid", gap: "10px" }}>
            {sessions.map((session) => (
              <div
                key={session.id}
                style={{
                  background: "#f8fafc",
                  padding: "16px",
                  borderRadius: "8px",
                  border: "1px solid #e2e8f0",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "12px",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: "bold", fontSize: "15px" }}>
                      Sesión #{session.id}
                      <span
                        style={{
                          marginLeft: "8px",
                          fontSize: "11px",
                          padding: "2px 8px",
                          borderRadius: "4px",
                          background:
                            modeConfig[session.analysisMode]?.color ||
                            "#64748b",
                          color: "white",
                        }}
                      >
                        {modeConfig[session.analysisMode]?.icon}{" "}
                        {modeConfig[session.analysisMode]?.label}
                      </span>
                    </div>
                    <div style={{ fontSize: "12px", color: "#64748b" }}>
                      {new Date(session.createdAt).toLocaleString()} |{" "}
                      {session.raw_frames?.length || 0} frames
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      onClick={() => viewDashboard(session.id)}
                      style={{
                        padding: "8px 14px",
                        background: "#667eea",
                        color: "white",
                        border: "none",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontSize: "13px",
                      }}
                    >
                      📊 Ver
                    </button>
                    <button
                      onClick={() => exportSession(session.id)}
                      style={{
                        padding: "8px 14px",
                        background: "#10b981",
                        color: "white",
                        border: "none",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontSize: "13px",
                      }}
                    >
                      📥
                    </button>
                    <button
                      onClick={() =>
                        setDeleteConfirm({ type: "single", id: session.id })
                      }
                      style={{
                        padding: "8px 14px",
                        background: "#fee2e2",
                        color: "#991b1b",
                        border: "1px solid #fecaca",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontSize: "13px",
                      }}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal de confirmación de eliminación */}
      {deleteConfirm && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.6)",
            zIndex: 3000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: "white",
              borderRadius: "12px",
              padding: "24px",
              maxWidth: "400px",
              width: "90%",
            }}
          >
            <h3 style={{ marginTop: 0, color: "#1e293b" }}>
              ⚠️ Confirmar eliminación
            </h3>
            <p style={{ color: "#64748b", marginBottom: "20px" }}>
              {deleteConfirm.type === "all"
                ? "¿Seguro que deseas eliminar TODAS las sesiones? Esta acción no se puede deshacer."
                : "¿Seguro que deseas eliminar esta sesión? Esta acción no se puede deshacer."}
            </p>
            <div
              style={{
                display: "flex",
                gap: "10px",
                justifyContent: "flex-end",
              }}
            >
              <button
                onClick={() => setDeleteConfirm(null)}
                style={{
                  padding: "10px 20px",
                  background: "#e2e8f0",
                  color: "#64748b",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                onClick={() =>
                  deleteConfirm.type === "all"
                    ? handleDeleteAll()
                    : handleDeleteSession(deleteConfirm.id)
                }
                style={{
                  padding: "10px 20px",
                  background: "#dc2626",
                  color: "white",
                  border: "none",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontWeight: "bold",
                }}
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedSession && (
        <SessionDashboard
          session={selectedSession}
          onClose={() => setSelectedSession(null)}
        />
      )}

      {/* Import dinámico del wizard (solo se carga cuando se necesita) */}
      {showCalibration && (
        <CalibrationWizardLoader
          onClose={() => setShowCalibration(false)}
          onComplete={handleCalibrationComplete}
        />
      )}

      {/* Botón flotante de ayuda */}
      <MetricLegend />
    </div>
  );
};

const CalibrationWizardLoader = ({ onClose, onComplete }) => {
  const [landmarker, setLandmarker] = useState(null);

  useEffect(() => {
    const init = async () => {
      const { FaceLandmarker, FilesetResolver } =
        await import("@mediapipe/tasks-vision");
      const filesetResolver = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm",
      );
      const fl = await FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numFaces: 1,
      });
      setLandmarker(fl);
    };
    init();
    return () => {
      if (landmarker) landmarker.close();
    };
  }, []);

  if (!landmarker) {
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
          color: "white",
          fontSize: "20px",
        }}
      >
        Cargando módulo de calibración...
      </div>
    );
  }

  return (
    <CalibrationWizard
      faceLandmarker={landmarker}
      onClose={onClose}
      onComplete={onComplete}
    />
  );
};

// Wrapper para cargar el wizard solo cuando se necesita
const CalibrationWrapper = ({ onClose, onComplete }) => {
  const [landmarker, setLandmarker] = useState(null);

  useEffect(() => {
    const init = async () => {
      const { FaceLandmarker, FilesetResolver } =
        await import("@mediapipe/tasks-vision");
      const filesetResolver = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm",
      );
      const fl = await FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numFaces: 1,
      });
      setLandmarker(fl);
    };
    init();
    return () => {
      if (landmarker) landmarker.close();
    };
  }, []);

  if (!landmarker) return null;

  // Importar dinámicamente
  const CalibrationWizard = require("./CalibrationWizard").default;
  return (
    <CalibrationWizard
      faceLandmarker={landmarker}
      onClose={onClose}
      onComplete={onComplete}
    />
  );
};

export default VisionCapture;
