import { useRef, useEffect, useState } from 'react';
import Webcam from 'react-webcam';
import * as faceapi from 'face-api.js';
import { 
  FaceLandmarker, 
  PoseLandmarker, 
  FilesetResolver,
  DrawingUtils 
} from '@mediapipe/tasks-vision';
import { saveSession, getSession, getAllSessions } from '../db';
import SessionDashboard from './SessionDashboard';

import { calculateAllFaceMetrics } from '../utils/faceMetrics';
import { calculateAllPostureMetrics } from '../utils/postureMetrics';
import { getTimestamp, getDuration } from '../utils/timeUtils';
import { 
  calculateVariance, 
  calculateMean, 
  calculateRange,
  countBlinks, 
  calculateBlinkRate, 
  calculateBlinkIrregularity,
  processEmotionSequence 
} from '../utils/temporalStats';

const VisionCapture = () => {
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);
  
  const faceLandmarkerRef = useRef(null);
  const poseLandmarkerRef = useRef(null);
  const drawingUtilsRef = useRef(null);
  const animationFrameRef = useRef(null);
  const isRunningRef = useRef(false);
  
  const [isCapturing, setIsCapturing] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  
  const framesRef = useRef([]);
  const captureIntervalRef = useRef(null);
  
  const earSequenceRef = useRef([]);
  const headTiltSequenceRef = useRef([]);
  const headPoseSequenceRef = useRef({ yaw: [], pitch: [], roll: [] });
  const forwardHeadSequenceRef = useRef([]);
  const smileSequenceRef = useRef([]);
  const browTensionSequenceRef = useRef([]);
  const mouthOpenSequenceRef = useRef([]);
  const emotionFramesRef = useRef([]);
  const captureStartTimeRef = useRef(0);
  
  const [liveMetrics, setLiveMetrics] = useState({
    headTilt: 0,
    shoulderAsymmetry: 0,
    forwardHeadAngle: 0,
    blinkDetected: false,
    smile: 0,
    dominantEmotion: 'neutral',
    emotionConfidence: 0
  });
  
  const liveMetricsRef = useRef(liveMetrics);
  useEffect(() => {
    liveMetricsRef.current = liveMetrics;
  }, [liveMetrics]);

  useEffect(() => {
    const loadModels = async () => {
      const MODEL_URL = '/models';
      try {
        console.log('Cargando modelos face-api.js...');
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL)
        ]);
        console.log('✅ Modelos face-api.js cargados');
        setModelsLoaded(true);
      } catch (error) {
        console.error('Error cargando modelos face-api.js:', error);
      }
    };
    loadModels();
  }, []);

  useEffect(() => {
    const initMediaPipe = async () => {
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm'
        );
        
        faceLandmarkerRef.current = await FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'GPU'
          },
          runningMode: 'VIDEO',
          numFaces: 1
        });
        
        poseLandmarkerRef.current = await PoseLandmarker.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU'
          },
          runningMode: 'VIDEO',
          numPoses: 1
        });
        
        console.log('✅ MediaPipe cargado');
        isRunningRef.current = true;
        
        const detectLoop = () => {
          if (!isRunningRef.current) return;
          
          const video = webcamRef.current?.video;
          const canvas = canvasRef.current;
          
          if (!video || !canvas || video.readyState < 2) {
            animationFrameRef.current = requestAnimationFrame(detectLoop);
            return;
          }
          
          const ctx = canvas.getContext('2d');
          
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
          
          let currentFaceMetrics = null;
          let currentPostureMetrics = null;
          
          if (faceLandmarkerRef.current) {
            const faceResults = faceLandmarkerRef.current.detectForVideo(video, startTimeMs);
            if (faceResults.faceLandmarks && faceResults.faceLandmarks.length > 0) {
              const face = faceResults.faceLandmarks[0];
              currentFaceMetrics = calculateAllFaceMetrics(face);
              
              const mirroredFace = face.map(point => ({
                x: 1 - point.x,
                y: point.y,
                z: point.z,
                visibility: point.visibility
              }));
              
              drawingUtils.drawConnectors(
                mirroredFace, 
                FaceLandmarker.FACE_LANDMARKS_TESSELATION, 
                { color: '#C0C0C070', lineWidth: 0.5 }
              );
              drawingUtils.drawLandmarks(
                mirroredFace, 
                { color: '#FF0000', lineWidth: 1, radius: 1 }
              );
            }
          }
          
          if (poseLandmarkerRef.current) {
            const poseResults = poseLandmarkerRef.current.detectForVideo(video, startTimeMs);
            if (poseResults.landmarks && poseResults.landmarks.length > 0) {
              const pose = poseResults.landmarks[0];
              currentPostureMetrics = calculateAllPostureMetrics(pose);
              
              const mirroredPose = pose.map(point => ({
                x: 1 - point.x,
                y: point.y,
                z: point.z,
                visibility: point.visibility
              }));
              
              drawingUtils.drawConnectors(
                mirroredPose, 
                PoseLandmarker.POSE_CONNECTIONS, 
                { color: '#00FF00', lineWidth: 2 }
              );
              drawingUtils.drawLandmarks(
                mirroredPose, 
                { color: '#FF0000', lineWidth: 1, radius: 3 }
              );
            }
          }
          
          if (currentFaceMetrics || currentPostureMetrics) {
            setLiveMetrics(prev => ({
              ...prev,
              headTilt: currentPostureMetrics?.headTilt || prev.headTilt,
              shoulderAsymmetry: currentPostureMetrics?.shoulderAsymmetry || prev.shoulderAsymmetry,
              forwardHeadAngle: currentPostureMetrics?.forwardHeadAngle || prev.forwardHeadAngle,
              blinkDetected: currentFaceMetrics?.ear?.blink || false,
              smile: currentFaceMetrics?.smile || prev.smile
            }));
          }
          
          animationFrameRef.current = requestAnimationFrame(detectLoop);
        };
        
        detectLoop();
      } catch (error) {
        console.error('Error cargando MediaPipe:', error);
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
    };
  }, []);

  const captureFaceApiData = async () => {
    if (!webcamRef.current?.video || !modelsLoaded) return null;
    
    const video = webcamRef.current.video;
    const detections = await faceapi
      .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks()
      .withFaceExpressions();
    
    if (detections) {
      return {
        expressions: detections.expressions,
        landmarks: detections.landmarks.positions.map(p => ({
          x: p.x / video.videoWidth,
          y: p.y / video.videoHeight
        }))
      };
    }
    return null;
  };

  const captureMediaPipeData = () => {
    const video = webcamRef.current?.video;
    if (!video || !faceLandmarkerRef.current || !poseLandmarkerRef.current) return null;
    
    const startTimeMs = performance.now();
    const faceResults = faceLandmarkerRef.current.detectForVideo(video, startTimeMs);
    const poseResults = poseLandmarkerRef.current.detectForVideo(video, startTimeMs);
    
    const faceLandmarks = faceResults?.faceLandmarks?.[0] || [];
    const poseLandmarks = poseResults?.landmarks?.[0] || [];
    
    const faceMetrics = calculateAllFaceMetrics(faceLandmarks);
    const postureMetrics = calculateAllPostureMetrics(poseLandmarks);
    
    return {
      faceLandmarks,
      poseLandmarks,
      faceMetrics,
      postureMetrics
    };
  };

  const startCapture = async () => {
    if (isCapturing) return;
    
    setIsCapturing(true);
    setCaptureProgress(0);
    framesRef.current = [];
    
    earSequenceRef.current = [];
    headTiltSequenceRef.current = [];
    headPoseSequenceRef.current = { yaw: [], pitch: [], roll: [] };
    forwardHeadSequenceRef.current = [];
    smileSequenceRef.current = [];
    browTensionSequenceRef.current = [];
    mouthOpenSequenceRef.current = [];
    emotionFramesRef.current = [];
    captureStartTimeRef.current = getTimestamp();
    
    const duration = 10000;
    const interval = 100;
    const totalFrames = duration / interval;
    let frameCount = 0;
    
    captureIntervalRef.current = setInterval(async () => {
      frameCount++;
      setCaptureProgress((frameCount / totalFrames) * 100);
      
      const [mediapipeData, faceApiData] = await Promise.all([
        Promise.resolve(captureMediaPipeData()),
        captureFaceApiData()
      ]);
      
      if (mediapipeData) {
        const { faceMetrics, postureMetrics } = mediapipeData;
        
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
      }
      
      if (faceApiData) {
        emotionFramesRef.current.push(faceApiData);
        
        const expressions = faceApiData.expressions;
        const dominantEmotion = Object.entries(expressions).reduce((a, b) => 
          a[1] > b[1] ? a : b
        );
        setLiveMetrics(prev => ({
          ...prev,
          dominantEmotion: dominantEmotion[0],
          emotionConfidence: (dominantEmotion[1] * 100).toFixed(1)
        }));
      }
      
      if (mediapipeData || faceApiData) {
        framesRef.current.push({
          timestamp: getTimestamp(),
          frameNumber: frameCount,
          mediapipe: mediapipeData,
          faceApi: faceApiData
        });
      }
      
      if (frameCount >= totalFrames) {
        stopCapture();
      }
    }, interval);
  };

  const stopCapture = async () => {
    if (captureIntervalRef.current) {
      clearInterval(captureIntervalRef.current);
      captureIntervalRef.current = null;
    }
    
    setIsCapturing(false);
    setCaptureProgress(0);
    
    const duration = getDuration(captureStartTimeRef.current);
    
    const summaryMetrics = calculateSummaryMetrics(duration);
    
    const sessionData = {
      createdAt: new Date().toISOString(),
      duration,
      summary_metrics: summaryMetrics,
      raw_frames: framesRef.current
    };
    
    try {
      const sessionId = await saveSession(sessionData);
      const savedSession = await getSession(sessionId);
      
      alert(`✅ Sesión capturada con ID: ${sessionId}\nFrames: ${framesRef.current.length}\nParpadeos: ${summaryMetrics.facial.blink_count}`);
      
      await loadSessions();
      
      // Abrir dashboard automáticamente
      setSelectedSession(savedSession);
    } catch (error) {
      alert('❌ Error guardando sesión: ' + error.message);
    }
    
    framesRef.current = [];
  };

  const calculateSummaryMetrics = (duration) => {
    const blinkCount = countBlinks(earSequenceRef.current);
    const blinkRate = calculateBlinkRate(blinkCount, duration);
    const blinkIrregularity = calculateBlinkIrregularity(earSequenceRef.current);
    
    const headTiltMean = calculateMean(headTiltSequenceRef.current);
    const headTiltVariance = calculateVariance(headTiltSequenceRef.current);
    const headTiltRange = calculateRange(headTiltSequenceRef.current);
    
    const forwardHeadMean = calculateMean(forwardHeadSequenceRef.current);
    const forwardHeadMax = calculateRange(forwardHeadSequenceRef.current).max;
    
    const yawVariance = calculateVariance(headPoseSequenceRef.current.yaw);
    const pitchVariance = calculateVariance(headPoseSequenceRef.current.pitch);
    const rollVariance = calculateVariance(headPoseSequenceRef.current.roll);
    const yawRange = calculateRange(headPoseSequenceRef.current.yaw);
    const pitchRange = calculateRange(headPoseSequenceRef.current.pitch);
    const rollRange = calculateRange(headPoseSequenceRef.current.roll);
    
    const headMovementVariance = parseFloat(
      ((yawVariance + pitchVariance + rollVariance) / 3).toFixed(4)
    );
    
    const smileMean = calculateMean(smileSequenceRef.current);
    const smileMax = calculateRange(smileSequenceRef.current).max;
    const browTensionMean = calculateMean(browTensionSequenceRef.current);
    const mouthOpenMean = calculateMean(mouthOpenSequenceRef.current);
    
    const emotionalData = processEmotionSequence(emotionFramesRef.current);
    
    const totalFrames = framesRef.current.length;
    const validFaceFrames = framesRef.current.filter(f => f.mediapipe?.faceLandmarks?.length > 0).length;
    const faceDetectionRate = totalFrames > 0 ? (validFaceFrames / totalFrames) : 0;
    
    return {
      posture: {
        forward_head_angle_mean: forwardHeadMean,
        forward_head_angle_max: forwardHeadMax,
        head_tilt_mean: headTiltMean,
        head_tilt_variance: headTiltVariance,
        head_tilt_range: headTiltRange,
        head_movement_variance: headMovementVariance,
        head_pose: {
          yaw_range: yawRange,
          yaw_variance: yawVariance,
          pitch_range: pitchRange,
          pitch_variance: pitchVariance,
          roll_range: rollRange,
          roll_variance: rollVariance
        },
        risk_assessment: {
          cervical_risk: forwardHeadMean > 15 ? 'ALTO' : forwardHeadMean > 10 ? 'MEDIO' : 'BAJO',
          movement_agitation: headMovementVariance > 50 ? 'ALTO' : headMovementVariance > 20 ? 'MEDIO' : 'BAJO'
        }
      },
      facial: {
        blink_count: blinkCount,
        blink_rate_per_minute: blinkRate,
        blink_irregularity: blinkIrregularity,
        smile_mean: smileMean,
        smile_max: smileMax,
        brow_tension_mean: browTensionMean,
        mouth_open_mean: mouthOpenMean,
        indicators: {
          visual_fatigue: blinkRate > 25 ? 'POSIBLE' : 'NORMAL',
          stress_tension: browTensionMean > 0.5 ? 'ELEVADA' : 'NORMAL',
          positive_affect: smileMean > 0.3 ? 'PRESENTE' : 'NEUTRO'
        }
      },
      emotional: emotionalData || {
        distribution: {},
        predominant: 'no_detectado',
        predominantPercentage: 0,
        variability: 0
      },
      quality: {
        total_frames: totalFrames,
        valid_face_frames: validFaceFrames,
        face_detection_rate: parseFloat(faceDetectionRate.toFixed(3)),
        capture_quality: faceDetectionRate > 0.9 ? 'EXCELENTE' : faceDetectionRate > 0.7 ? 'BUENA' : 'REGULAR'
      }
    };
  };

  const exportSession = async (sessionId) => {
    const session = await getSession(sessionId);
    if (!session) {
      alert('Sesión no encontrada');
      return;
    }
    
    const blob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `session_${session.id}_${session.createdAt}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const viewDashboard = async (sessionId) => {
    const session = await getSession(sessionId);
    if (session) {
      setSelectedSession(session);
    }
  };

  const loadSessions = async () => {
    const allSessions = await getAllSessions();
    setSessions(allSessions);
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const emotionColors = {
    neutral: '#64748b',
    happy: '#10b981',
    sad: '#3b82f6',
    angry: '#dc2626',
    fearful: '#f59e0b',
    disgusted: '#7c3aed',
    surprised: '#ec4899'
  };

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '20px' }}>
      <h2 style={{ textAlign: 'center', color: '#1e293b' }}>📷 Captura Biométrica Profesional</h2>
      <p style={{ textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
        MediaPipe (468 pts) + face-api.js (68 pts + emociones) + Métricas Clínicas Derivadas
      </p>
      
      <div style={{ 
        position: 'relative', 
        width: '640px', 
        margin: '20px auto', 
        borderRadius: '12px', 
        overflow: 'hidden', 
        boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
        background: '#000'
      }}>
        <Webcam 
          ref={webcamRef} 
          audio={false} 
          mirrored={true}
          style={{ 
            width: '100%', 
            display: 'block'
          }} 
        />
        
        <canvas 
          ref={canvasRef} 
          style={{ 
            position: 'absolute', 
            top: 0, 
            left: 0, 
            width: '100%', 
            height: '100%'
          }} 
        />
        
        {liveMetrics.blinkDetected && (
          <div style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            background: '#dc2626',
            color: 'white',
            padding: '6px 12px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: 'bold'
          }}>
            👁️ Parpadeo
          </div>
        )}
        
        <div style={{ 
          position: 'absolute', 
          bottom: '10px', 
          left: '10px', 
          right: '10px', 
          background: 'rgba(0,0,0,0.85)', 
          color: 'white', 
          padding: '12px', 
          borderRadius: '8px', 
          fontSize: '11px',
          fontFamily: 'monospace'
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
            <div>
              <strong>Cabeza Inclinación:</strong> {liveMetrics.headTilt}°
            </div>
            <div>
              <strong>Forward Head:</strong> {liveMetrics.forwardHeadAngle}°
            </div>
            <div>
              <strong>Asimetría Hombros:</strong> {liveMetrics.shoulderAsymmetry}
            </div>
            <div>
              <strong>Sonrisa:</strong> {(liveMetrics.smile * 100).toFixed(0)}%
            </div>
            <div>
              <strong>Emoción:</strong> 
              <span style={{ 
                marginLeft: '6px', 
                padding: '2px 6px', 
                background: emotionColors[liveMetrics.dominantEmotion] || '#64748b',
                borderRadius: '4px',
                textTransform: 'capitalize'
              }}>
                {liveMetrics.dominantEmotion}
              </span>
            </div>
            <div>
              <strong>Confianza:</strong> {liveMetrics.emotionConfidence}%
            </div>
          </div>
        </div>
        
        {!modelsLoaded && (
          <div style={{ 
            position: 'absolute', 
            top: '50%', 
            left: '50%', 
            transform: 'translate(-50%, -50%)',
            background: 'rgba(251, 191, 36, 0.9)',
            color: '#78350f',
            padding: '12px 20px',
            borderRadius: '8px',
            fontWeight: 'bold'
          }}>
            Cargando modelos de IA...
          </div>
        )}
      </div>

      <div style={{ textAlign: 'center', marginTop: '20px' }}>
        <button 
          onClick={startCapture}
          disabled={isCapturing || !modelsLoaded}
          style={{ 
            padding: '14px 28px',
            fontSize: '16px',
            fontWeight: 'bold',
            background: isCapturing ? '#dc2626' : !modelsLoaded ? '#94a3b8' : '#0f172a',
            color: 'white',
            border: 'none',
            borderRadius: '8px',
            cursor: isCapturing || !modelsLoaded ? 'not-allowed' : 'pointer',
            minWidth: '350px'
          }}
        >
          {isCapturing 
            ? `🔴 Capturando... ${captureProgress.toFixed(0)}%` 
            : !modelsLoaded 
              ? 'Cargando modelos...'
              : '📷 Iniciar Captura Completa (10 seg)'}
        </button>
      </div>

      {sessions.length > 0 && (
        <div style={{ marginTop: '40px' }}>
          <h3 style={{ color: '#1e293b' }}>📂 Sesiones Guardadas ({sessions.length})</h3>
          <div style={{ display: 'grid', gap: '10px' }}>
            {sessions.map(session => (
              <div 
                key={session.id}
                style={{ 
                  background: '#f8fafc',
                  padding: '16px',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <div>
                    <div style={{ fontWeight: 'bold', fontSize: '15px' }}>Sesión #{session.id}</div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      {new Date(session.createdAt).toLocaleString()} | {session.raw_frames?.length || 0} frames
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => viewDashboard(session.id)}
                      style={{ 
                        padding: '10px 20px',
                        background: '#667eea',
                        color: 'white',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '14px',
                        fontWeight: 'bold'
                      }}
                    >
                      📊 Ver Dashboard
                    </button>
                    <button
                      onClick={() => exportSession(session.id)}
                      style={{ 
                        padding: '10px 20px',
                        background: '#10b981',
                        color: 'white',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '14px',
                        fontWeight: 'bold'
                      }}
                    >
                      📥 Exportar JSON
                    </button>
                  </div>
                </div>
                
                {session.summary_metrics && (
                  <div style={{ 
                    display: 'grid', 
                    gridTemplateColumns: 'repeat(4, 1fr)', 
                    gap: '10px',
                    fontSize: '11px',
                    background: 'white',
                    padding: '10px',
                    borderRadius: '6px'
                  }}>
                    <div>
                      <div style={{ color: '#64748b' }}>Parpadeos</div>
                      <div style={{ fontWeight: 'bold', fontSize: '14px' }}>
                        {session.summary_metrics.facial.blink_count}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: '#64748b' }}>Forward Head</div>
                      <div style={{ fontWeight: 'bold', fontSize: '14px' }}>
                        {session.summary_metrics.posture.forward_head_angle_mean}°
                      </div>
                    </div>
                    <div>
                      <div style={{ color: '#64748b' }}>Emoción</div>
                      <div style={{ 
                        fontWeight: 'bold', 
                        fontSize: '14px',
                        textTransform: 'capitalize',
                        color: emotionColors[session.summary_metrics.emotional.predominant] || '#1e293b'
                      }}>
                        {session.summary_metrics.emotional.predominant}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: '#64748b' }}>Calidad</div>
                      <div style={{ fontWeight: 'bold', fontSize: '14px', color: '#10b981' }}>
                        {session.summary_metrics.quality.capture_quality}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedSession && (
        <SessionDashboard 
          session={selectedSession} 
          onClose={() => setSelectedSession(null)}
        />
      )}
    </div>
  );
};

export default VisionCapture;
