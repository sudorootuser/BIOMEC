// Métricas corporales extendidas usando MediaPipe Pose (33 puntos)
// Índice de puntos clave:
// Hombros: 11 (izq), 12 (der)
// Codos: 13 (izq), 14 (der)
// Muñecas: 15 (izq), 16 (der)
// Caderas: 23 (izq), 24 (der)
// Rodillas: 25 (izq), 26 (der)
// Tobillos: 27 (izq), 28 (der)

const distance = (p1, p2) => {
  if (!p1 || !p2) return 0;
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
};

/**
 * Calcular ángulo entre 3 puntos (en grados)
 */
const calculateAngle = (a, b, c) => {
  if (!a || !b || !c) return 0;
  
  const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs(radians * 180.0 / Math.PI);
  
  if (angle > 180.0) {
    angle = 360 - angle;
  }
  
  return angle;
};

/**
 * Ángulo del codo (flexión del brazo)
 */
export const calculateElbowAngle = (pose, side = 'right') => {
  if (!pose || pose.length === 0) return 0;
  
  const shoulderIdx = side === 'right' ? 12 : 11;
  const elbowIdx = side === 'right' ? 14 : 13;
  const wristIdx = side === 'right' ? 16 : 15;
  
  const shoulder = pose[shoulderIdx];
  const elbow = pose[elbowIdx];
  const wrist = pose[wristIdx];
  
  if (!shoulder || !elbow || !wrist) return 0;
  if (shoulder.visibility < 0.5 || elbow.visibility < 0.5 || wrist.visibility < 0.5) return 0;
  
  return parseFloat(calculateAngle(shoulder, elbow, wrist).toFixed(1));
};

/**
 * Ángulo de la rodilla
 */
export const calculateKneeAngle = (pose, side = 'right') => {
  if (!pose || pose.length === 0) return 0;
  
  const hipIdx = side === 'right' ? 24 : 23;
  const kneeIdx = side === 'right' ? 26 : 25;
  const ankleIdx = side === 'right' ? 28 : 27;
  
  const hip = pose[hipIdx];
  const knee = pose[kneeIdx];
  const ankle = pose[ankleIdx];
  
  if (!hip || !knee || !ankle) return 0;
  if (hip.visibility < 0.5 || knee.visibility < 0.5 || ankle.visibility < 0.5) return 0;
  
  return parseFloat(calculateAngle(hip, knee, ankle).toFixed(1));
};

/**
 * Inclinación del torso (ángulo entre hombros y caderas)
 */
export const calculateTorsoLean = (pose) => {
  if (!pose || pose.length === 0) return 0;
  
  const leftShoulder = pose[11];
  const rightShoulder = pose[12];
  const leftHip = pose[23];
  const rightHip = pose[24];
  
  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip) return 0;
  
  // Centro de hombros
  const shoulderCenter = {
    x: (leftShoulder.x + rightShoulder.x) / 2,
    y: (leftShoulder.y + rightShoulder.y) / 2
  };
  
  // Centro de caderas
  const hipCenter = {
    x: (leftHip.x + rightHip.x) / 2,
    y: (leftHip.y + rightHip.y) / 2
  };
  
  // Ángulo respecto a la vertical (0 = perfecto vertical)
  const dx = shoulderCenter.x - hipCenter.x;
  const dy = shoulderCenter.y - hipCenter.y;
  
  let angle = Math.atan2(Math.abs(dx), Math.abs(dy)) * (180 / Math.PI);
  
  return parseFloat(angle.toFixed(2));
};

/**
 * Elevación de hombros (tensión)
 */
export const calculateShoulderElevation = (pose) => {
  if (!pose || pose.length === 0) return { left: 0, right: 0, average: 0 };
  
  const leftShoulder = pose[11];
  const rightShoulder = pose[12];
  const leftEar = pose[7];
  const rightEar = pose[8];
  
  if (!leftShoulder || !rightShoulder || !leftEar || !rightEar) return { left: 0, right: 0, average: 0 };
  
  // Distancia hombro-oreja (menor distancia = hombros elevados)
  const leftElevation = distance(leftShoulder, leftEar);
  const rightElevation = distance(rightShoulder, rightEar);
  
  // Altura de la cara para normalizar
  const faceHeight = distance(pose[0], pose[152]) || 0.3;
  
  const leftNorm = leftElevation / faceHeight;
  const rightNorm = rightElevation / faceHeight;
  
  return {
    left: parseFloat(leftNorm.toFixed(3)),
    right: parseFloat(rightNorm.toFixed(3)),
    average: parseFloat(((leftNorm + rightNorm) / 2).toFixed(3))
  };
};

/**
 * Alineación de rodillas
 */
export const calculateKneeAlignment = (pose) => {
  if (!pose || pose.length === 0) return 0;
  
  const leftKnee = pose[25];
  const rightKnee = pose[26];
  const leftHip = pose[23];
  const rightHip = pose[24];
  
  if (!leftKnee || !rightKnee || !leftHip || !rightHip) return 0;
  
  // Distancia entre rodillas vs distancia entre caderas
  const kneeDistance = distance(leftKnee, rightKnee);
  const hipDistance = distance(leftHip, rightHip);
  
  if (hipDistance === 0) return 0;
  
  // Ratio: idealmente cerca de 1.0 (rodillas alineadas con caderas)
  return parseFloat((kneeDistance / hipDistance).toFixed(3));
};

/**
 * Calcular todas las métricas corporales de un frame
 */
export const calculateAllBodyMetrics = (pose) => {
  if (!pose || pose.length === 0) {
    return null;
  }
  
  return {
    elbow: {
      left: calculateElbowAngle(pose, 'left'),
      right: calculateElbowAngle(pose, 'right')
    },
    knee: {
      left: calculateKneeAngle(pose, 'left'),
      right: calculateKneeAngle(pose, 'right')
    },
    torsoLean: calculateTorsoLean(pose),
    shoulderElevation: calculateShoulderElevation(pose),
    kneeAlignment: calculateKneeAlignment(pose)
  };
};