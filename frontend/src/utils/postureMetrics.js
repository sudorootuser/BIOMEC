// Utilidades para calcular métricas posturales desde MediaPipe Pose
// MediaPipe Pose: 33 puntos
// Índices clave:
// Nariz: 0, Orejas: 7 (izq), 8 (der)
// Hombros: 11 (izq), 12 (der)
// Caderas: 23 (izq), 24 (der)
// Rodillas: 25 (izq), 26 (der)
// Tobillos: 27 (izq), 28 (der)

export const distancePose = (p1, p2) => {
  if (!p1 || !p2) return 0;
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
};

// Ángulo de cabeza hacia adelante (Forward Head Posture)
// Ángulo entre la línea oreja-hombro y la vertical
export const calculateForwardHeadAngle = (pose) => {
  if (!pose || pose.length === 0) return 0;
  
  const ear = pose[7]; // Oreja izquierda
  const shoulder = pose[11]; // Hombro izquierdo
  
  if (!ear || !shoulder || ear.visibility < 0.5 || shoulder.visibility < 0.5) return 0;
  
  const dx = ear.x - shoulder.x;
  const dy = ear.y - shoulder.y;
  
  // Ángulo respecto a la vertical (0 = perfectamente alineado)
  let angle = Math.atan2(Math.abs(dx), Math.abs(dy)) * (180 / Math.PI);
  
  return parseFloat(angle.toFixed(2));
};

// Asimetría de hombros
export const calculateShoulderAsymmetry = (pose) => {
  if (!pose || pose.length === 0) return 0;
  
  const leftShoulder = pose[11];
  const rightShoulder = pose[12];
  
  if (!leftShoulder || !rightShoulder) return 0;
  if (leftShoulder.visibility < 0.5 || rightShoulder.visibility < 0.5) return 0;
  
  return parseFloat(Math.abs(leftShoulder.y - rightShoulder.y).toFixed(4));
};

// Inclinación lateral de cabeza (Head Tilt / Roll)
export const calculateHeadTilt = (pose) => {
  if (!pose || pose.length === 0) return 0;
  
  const leftEar = pose[7];
  const rightEar = pose[8];
  
  if (!leftEar || !rightEar) return 0;
  if (leftEar.visibility < 0.5 || rightEar.visibility < 0.5) return 0;
  
  const dy = leftEar.y - rightEar.y;
  const dx = leftEar.x - rightEar.x;
  
  let angle = Math.atan2(dy, dx) * (180 / Math.PI);
  angle = angle > 90 ? angle - 180 : angle;
  angle = angle < -90 ? angle + 180 : angle;
  
  return parseFloat(angle.toFixed(2));
};

// Tilt pélvico (proxy): diferencia de altura entre caderas
export const calculatePelvicTilt = (pose) => {
  if (!pose || pose.length === 0) return 0;
  
  const leftHip = pose[23];
  const rightHip = pose[24];
  
  if (!leftHip || !rightHip) return 0;
  if (leftHip.visibility < 0.5 || rightHip.visibility < 0.5) return 0;
  
  return parseFloat(Math.abs(leftHip.y - rightHip.y).toFixed(4));
};

// Ángulo de torso (inclinación del tronco)
export const calculateTorsoAngle = (pose) => {
  if (!pose || pose.length === 0) return 0;
  
  const shoulderCenter = {
    x: ((pose[11]?.x || 0) + (pose[12]?.x || 0)) / 2,
    y: ((pose[11]?.y || 0) + (pose[12]?.y || 0)) / 2
  };
  
  const hipCenter = {
    x: ((pose[23]?.x || 0) + (pose[24]?.x || 0)) / 2,
    y: ((pose[23]?.y || 0) + (pose[24]?.y || 0)) / 2
  };
  
  if (!pose[11] || !pose[12] || !pose[23] || !pose[24]) return 0;
  
  const dx = shoulderCenter.x - hipCenter.x;
  const dy = shoulderCenter.y - hipCenter.y;
  
  let angle = Math.atan2(Math.abs(dx), Math.abs(dy)) * (180 / Math.PI);
  
  return parseFloat(angle.toFixed(2));
};

// Calcular todas las métricas posturales de un frame
export const calculateAllPostureMetrics = (pose) => {
  if (!pose || pose.length === 0) {
    return null;
  }
  
  return {
    forwardHeadAngle: calculateForwardHeadAngle(pose),
    shoulderAsymmetry: calculateShoulderAsymmetry(pose),
    headTilt: calculateHeadTilt(pose),
    pelvicTilt: calculatePelvicTilt(pose),
    torsoAngle: calculateTorsoAngle(pose)
  };
};
