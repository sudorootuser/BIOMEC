// Utilidades para calcular métricas faciales desde landmarks de MediaPipe
// MediaPipe Face Mesh: 468 puntos
// Índices clave de referencia:
// Ojo derecho: [33, 160, 158, 133, 153, 144]
// Ojo izquierdo: [362, 385, 387, 263, 373, 380]
// Boca: [61, 291, 13, 14]
// Nariz: 1, Barbilla: 152, Frente: 10
// Orejas: 234 (izq), 454 (der)

// Distancia euclidiana entre dos puntos
export const distance = (p1, p2) => {
  if (!p1 || !p2) return 0;
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
};

// EAR (Eye Aspect Ratio) - Para detectar parpadeo
// EAR = (|p2-p6| + |p3-p5|) / (2 * |p1-p4|)
export const calculateEAR = (landmarks, eyeType) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  const indices = eyeType === 'right' 
    ? [33, 160, 158, 133, 153, 144]
    : [362, 385, 387, 263, 373, 380];
  
  const [p1, p2, p3, p4, p5, p6] = indices.map(i => landmarks[i]);
  
  if (!p1 || !p2 || !p3 || !p4 || !p5 || !p6) return 0;
  
  const vertical1 = distance(p2, p6);
  const vertical2 = distance(p3, p5);
  const horizontal = distance(p1, p4);
  
  if (horizontal === 0) return 0;
  
  return (vertical1 + vertical2) / (2.0 * horizontal);
};

// Detectar parpadeo: EAR < 0.21 indica ojo cerrado
export const detectBlink = (ear, threshold = 0.21) => {
  return ear < threshold;
};

// Sonrisa: distancia entre comisuras vs ancho de la boca
export const calculateSmile = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  const mouthLeft = landmarks[61];
  const mouthRight = landmarks[291];
  const mouthTop = landmarks[13];
  const mouthBottom = landmarks[14];
  const noseTip = landmarks[1];
  const chin = landmarks[152];
  
  if (!mouthLeft || !mouthRight || !mouthTop || !mouthBottom || !noseTip || !chin) return 0;
  
  const mouthWidth = distance(mouthLeft, mouthRight);
  const faceHeight = distance(noseTip, chin);
  
  if (faceHeight === 0) return 0;
  
  // Normalizar el ancho de la boca por la altura de la cara
  const smileRatio = mouthWidth / faceHeight;
  
  // Una sonrisa típicamente tiene ratio > 0.42
  return Math.min(Math.max((smileRatio - 0.3) / 0.2, 0), 1);
};

// Apertura de boca: distancia vertical entre labios
export const calculateMouthOpen = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  const topLip = landmarks[13];
  const bottomLip = landmarks[14];
  const mouthLeft = landmarks[61];
  const mouthRight = landmarks[291];
  
  if (!topLip || !bottomLip || !mouthLeft || !mouthRight) return 0;
  
  const vertical = distance(topLip, bottomLip);
  const horizontal = distance(mouthLeft, mouthRight);
  
  if (horizontal === 0) return 0;
  
  return vertical / horizontal;
};

// Tensión de cejas: distancia entre cejas (más cerca = más tensión/fruncido)
export const calculateBrowTension = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  // Cejas: 55 (izq interior), 285 (der interior), 9 (centro entre cejas)
  const leftBrow = landmarks[55];
  const rightBrow = landmarks[285];
  const noseBridge = landmarks[9];
  
  if (!leftBrow || !rightBrow || !noseBridge) return 0;
  
  const browDistance = distance(leftBrow, rightBrow);
  const referenceDistance = distance(noseBridge, landmarks[1]); // nariz
  
  if (referenceDistance === 0) return 0;
  
  // Menor distancia entre cejas = mayor tensión
  return Math.max(0, 1 - (browDistance / referenceDistance));
};

// Head Pose (Yaw, Pitch, Roll) - Estimación simplificada
export const calculateHeadPose = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return { yaw: 0, pitch: 0, roll: 0 };
  
  const noseTip = landmarks[1];
  const chin = landmarks[152];
  const leftEar = landmarks[234];
  const rightEar = landmarks[454];
  const forehead = landmarks[10];
  const leftEye = landmarks[33];
  const rightEye = landmarks[263];
  
  if (!noseTip || !chin || !leftEar || !rightEar || !forehead || !leftEye || !rightEye) {
    return { yaw: 0, pitch: 0, roll: 0 };
  }
  
  // ROLL: Inclinación lateral (ángulo entre ojos)
  const eyeDx = rightEye.x - leftEye.x;
  const eyeDy = rightEye.y - leftEye.y;
  const roll = Math.atan2(eyeDy, eyeDx) * (180 / Math.PI);
  
  // YAW: Giro lateral (nariz respecto al centro de las orejas)
  const earCenterX = (leftEar.x + rightEar.x) / 2;
  const earDistance = distance(leftEar, rightEar);
  const noseOffset = noseTip.x - earCenterX;
  const yaw = earDistance > 0 ? Math.asin(Math.min(1, Math.max(-1, noseOffset / earDistance))) * (180 / Math.PI) : 0;
  
  // PITCH: Inclinación adelante/atrás (frente-barbilla vs nariz)
  const faceHeight = distance(forehead, chin);
  const noseToChin = distance(noseTip, chin);
  const pitch = faceHeight > 0 ? Math.acos(Math.min(1, Math.max(-1, noseToChin / faceHeight))) * (180 / Math.PI) - 90 : 0;
  
  return {
    yaw: parseFloat(yaw.toFixed(2)),
    pitch: parseFloat(pitch.toFixed(2)),
    roll: parseFloat(roll.toFixed(2))
  };
};

// Calcular todas las métricas faciales de un frame
export const calculateAllFaceMetrics = (landmarks) => {
  if (!landmarks || landmarks.length === 0) {
    return null;
  }
  
  const earRight = calculateEAR(landmarks, 'right');
  const earLeft = calculateEAR(landmarks, 'left');
  const avgEAR = (earRight + earLeft) / 2;
  
  return {
    ear: {
      right: parseFloat(earRight.toFixed(3)),
      left: parseFloat(earLeft.toFixed(3)),
      average: parseFloat(avgEAR.toFixed(3)),
      blink: detectBlink(avgEAR)
    },
    smile: parseFloat(calculateSmile(landmarks).toFixed(3)),
    mouthOpen: parseFloat(calculateMouthOpen(landmarks).toFixed(3)),
    browTension: parseFloat(calculateBrowTension(landmarks).toFixed(3)),
    headPose: calculateHeadPose(landmarks)
  };
};
