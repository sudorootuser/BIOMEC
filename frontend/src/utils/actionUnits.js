// Sistema de Action Units (FACS) basado en MediaPipe Face Mesh
// Cada AU se calcula como un valor entre 0 (inactivo) y 1 (máxima activación)

const distance = (p1, p2) => {
  if (!p1 || !p2) return 0;
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
};

const verticalDistance = (p1, p2) => {
  if (!p1 || !p2) return 0;
  return Math.abs(p1.y - p2.y);
};

/**
 * AU01: Inner Brow Raiser (Sorpresa, tristeza, preocupación)
 */
const calculateAU01 = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  const rightInnerBrow = landmarks[66];
  const leftInnerBrow = landmarks[296];
  const rightEyeCorner = landmarks[133];
  const leftEyeCorner = landmarks[362];
  const forehead = landmarks[10];
  const chin = landmarks[152];
  const faceHeight = distance(forehead, chin);
  
  if (!rightInnerBrow || !leftInnerBrow || !rightEyeCorner || !leftEyeCorner || faceHeight === 0) {
    return 0;
  }
  
  const rightDist = verticalDistance(rightInnerBrow, rightEyeCorner);
  const leftDist = verticalDistance(leftInnerBrow, leftEyeCorner);
  const avgDist = (rightDist + leftDist) / 2;
  
  const normalized = Math.min(1, Math.max(0, (avgDist / faceHeight - 0.03) / 0.03));
  return parseFloat(normalized.toFixed(3));
};

/**
 * AU04: Brow Lowerer (Enojo, concentración, confusión)
 */
const calculateAU04 = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  const rightInnerBrow = landmarks[66];
  const leftInnerBrow = landmarks[296];
  const noseBridge = landmarks[6];
  const rightEar = landmarks[234];
  const leftEar = landmarks[454];
  const faceWidth = distance(rightEar, leftEar);
  
  if (!rightInnerBrow || !leftInnerBrow || !noseBridge || faceWidth === 0) return 0;
  
  const browDistance = Math.abs(rightInnerBrow.x - leftInnerBrow.x);
  const normalizedBrowDist = browDistance / faceWidth;
  
  const rightBrowToNose = verticalDistance(rightInnerBrow, noseBridge);
  const leftBrowToNose = verticalDistance(leftInnerBrow, noseBridge);
  const avgBrowToNose = (rightBrowToNose + leftBrowToNose) / 2;
  
  const closenessScore = Math.max(0, 0.15 - normalizedBrowDist) / 0.05;
  const lowernessScore = Math.max(0, 0.08 - avgBrowToNose) / 0.03;
  
  const au04 = Math.min(1, (closenessScore + lowernessScore) / 2);
  return parseFloat(au04.toFixed(3));
};

/**
 * AU06: Cheek Raiser (Sonrisa Duchenne genuina)
 */
const calculateAU06 = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  const rightLowerEyelid = landmarks[145];
  const leftLowerEyelid = landmarks[374];
  const rightBrow = landmarks[105];
  const leftBrow = landmarks[334];
  const rightEyeInner = landmarks[133];
  const rightEyeOuter = landmarks[33];
  const leftEyeInner = landmarks[362];
  const leftEyeOuter = landmarks[263];
  
  if (!rightLowerEyelid || !leftLowerEyelid || !rightBrow || !leftBrow) return 0;
  
  const rightEyeHeight = verticalDistance(rightBrow, rightLowerEyelid);
  const leftEyeHeight = verticalDistance(leftBrow, leftLowerEyelid);
  const rightEyeWidth = distance(rightEyeInner, rightEyeOuter);
  const leftEyeWidth = distance(leftEyeInner, leftEyeOuter);
  
  if (rightEyeWidth === 0 || leftEyeWidth === 0) return 0;
  
  const rightRatio = rightEyeHeight / rightEyeWidth;
  const leftRatio = leftEyeHeight / leftEyeWidth;
  const avgRatio = (rightRatio + leftRatio) / 2;
  
  const au06 = Math.min(1, Math.max(0, (0.5 - avgRatio) / 0.2));
  return parseFloat(au06.toFixed(3));
};

/**
 * AU12: Lip Corner Puller (Sonrisa)
 */
const calculateAU12 = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  const leftCorner = landmarks[61];
  const rightCorner = landmarks[291];
  const upperLipCenter = landmarks[13];
  const rightEar = landmarks[234];
  const leftEar = landmarks[454];
  const faceWidth = distance(rightEar, leftEar);
  
  if (!leftCorner || !rightCorner || !upperLipCenter || faceWidth === 0) return 0;
  
  const mouthWidth = distance(leftCorner, rightCorner);
  const mouthWidthRatio = mouthWidth / faceWidth;
  
  const leftElevation = upperLipCenter.y - leftCorner.y;
  const rightElevation = upperLipCenter.y - rightCorner.y;
  const avgElevation = (leftElevation + rightElevation) / 2;
  
  const forehead = landmarks[10];
  const chin = landmarks[152];
  const faceHeight = distance(forehead, chin);
  
  if (faceHeight === 0) return 0;
  
  const normalizedElevation = avgElevation / faceHeight;
  
  const widthScore = Math.min(1, Math.max(0, (mouthWidthRatio - 0.25) / 0.1));
  const elevationScore = Math.min(1, Math.max(0, normalizedElevation / 0.02));
  
  const au12 = Math.min(1, (widthScore + elevationScore) / 2);
  return parseFloat(au12.toFixed(3));
};

/**
 * AU15: Lip Corner Depressor (Tristeza)
 */
const calculateAU15 = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  const leftCorner = landmarks[61];
  const rightCorner = landmarks[291];
  const lowerLipCenter = landmarks[14];
  const chin = landmarks[152];
  
  if (!leftCorner || !rightCorner || !lowerLipCenter || !chin) return 0;
  
  const forehead = landmarks[10];
  const faceHeight = distance(forehead, chin);
  
  if (faceHeight === 0) return 0;
  
  const leftDepression = leftCorner.y - lowerLipCenter.y;
  const rightDepression = rightCorner.y - lowerLipCenter.y;
  const avgDepression = (leftDepression + rightDepression) / 2;
  
  const normalized = avgDepression / faceHeight;
  const au15 = Math.min(1, Math.max(0, normalized / 0.02));
  return parseFloat(au15.toFixed(3));
};

/**
 * AU17: Chin Raiser (Duda, desagrado, tensión mandibular)
 */
const calculateAU17 = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  const chin = landmarks[152];
  const lowerLip = landmarks[14];
  const upperLip = landmarks[13];
  
  if (!chin || !lowerLip || !upperLip) return 0;
  
  const chinToLipDistance = distance(chin, lowerLip);
  const mouthHeight = distance(upperLip, lowerLip);
  
  if (mouthHeight === 0) return 0;
  
  const ratio = chinToLipDistance / mouthHeight;
  const au17 = Math.min(1, Math.max(0, (3 - ratio) / 1.5));
  return parseFloat(au17.toFixed(3));
};

/**
 * Función principal: calcular todas las Action Units
 */
export const calculateActionUnits = (landmarks) => {
  if (!landmarks || landmarks.length === 0) {
    return null;
  }
  
  const aus = {
    AU01: calculateAU01(landmarks),
    AU04: calculateAU04(landmarks),
    AU06: calculateAU06(landmarks),
    AU12: calculateAU12(landmarks),
    AU15: calculateAU15(landmarks),
    AU17: calculateAU17(landmarks)
  };
  
  aus.DuchenneSmile = Math.min(aus.AU06, aus.AU12);
  aus.FrownTension = (aus.AU04 + aus.AU17) / 2;
  
  return aus;
};

/**
 * Interpretación clínica de las Action Units
 */
export const interpretActionUnits = (aus) => {
  if (!aus) return { indicators: [], dominant_expression: 'no_detectado' };
  
  const indicators = [];
  
  if (aus.DuchenneSmile > 0.6) {
    indicators.push({ type: 'positive', label: 'Sonrisa genuina (Duchenne)', value: aus.DuchenneSmile });
  } else if (aus.AU12 > 0.5 && aus.AU06 < 0.3) {
    indicators.push({ type: 'neutral', label: 'Sonrisa social (no Duchenne)', value: aus.AU12 });
  }
  
  if (aus.FrownTension > 0.5) {
    indicators.push({ type: 'alert', label: 'Tensión facial elevada', value: aus.FrownTension });
  }
  
  if (aus.AU01 > 0.5) {
    indicators.push({ type: 'neutral', label: 'Elevación de cejas (sorpresa/preocupación)', value: aus.AU01 });
  }
  
  if (aus.AU15 > 0.5) {
    indicators.push({ type: 'alert', label: 'Comisuras descendidas (tristeza)', value: aus.AU15 });
  }
  
  const maxAU = Object.entries(aus)
    .filter(([key]) => !['DuchenneSmile', 'FrownTension'].includes(key))
    .reduce((max, [key, val]) => val > max.value ? { key, value: val } : max, { key: 'neutral', value: 0 });
  
  const expressionMap = {
    AU01: 'sorpresa',
    AU04: 'enojo_concentracion',
    AU06: 'alegria_genuina',
    AU12: 'alegria',
    AU15: 'tristeza',
    AU17: 'desagrado'
  };
  
  return {
    indicators,
    dominant_expression: maxAU.value > 0.3 ? (expressionMap[maxAU.key] || 'neutral') : 'neutral',
    max_intensity: maxAU.value
  };
};
