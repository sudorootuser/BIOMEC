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
 * AU06: Cheek Raiser (Sonrisa Duchenne genuina) - VERSIÓN MEJORADA
 * Detecta la elevación de mejillas que "aprieta" los ojos en sonrisas genuinas.
 * Usa múltiples señales: compresión ojo-mejilla + arrugas + elevación.
 */
const calculateAU06 = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  // Puntos clave
  const rightLowerEyelid = landmarks[145];  // Párpado inferior derecho
  const leftLowerEyelid = landmarks[374];   // Párpado inferior izquierdo
  const rightUpperCheek = landmarks[50];    // Mejilla derecha superior
  const leftUpperCheek = landmarks[280];    // Mejilla izquierda superior
  const rightBrow = landmarks[105];         // Ceja derecha
  const leftBrow = landmarks[334];          // Ceja izquierda
  const rightEyeOuter = landmarks[33];
  const leftEyeOuter = landmarks[263];
  const rightMouthCorner = landmarks[291];  // Comisura derecha
  const leftMouthCorner = landmarks[61];    // Comisura izquierda
  
  if (!rightLowerEyelid || !leftLowerEyelid || !rightUpperCheek || !leftUpperCheek || 
      !rightMouthCorner || !leftMouthCorner) {
    return 0;
  }
  
  // SEÑAL 1: Distancia entre mejilla y párpado inferior
  // En sonrisa genuina, la mejilla sube y se acerca al párpado
  const rightCheekToEyelid = distance(rightUpperCheek, rightLowerEyelid);
  const leftCheekToEyelid = distance(leftUpperCheek, leftLowerEyelid);
  
  // Referencia: ancho del ojo para normalizar
  const rightEyeWidth = distance(rightEyeOuter, landmarks[133]) || 0.1;
  const leftEyeWidth = distance(leftEyeOuter, landmarks[362]) || 0.1;
  
  // Ratio mejilla-ojo (menor = mejilla más cerca del ojo = AU06 activo)
  const rightRatio = rightCheekToEyelid / rightEyeWidth;
  const leftRatio = leftCheekToEyelid / leftEyeWidth;
  const avgRatio = (rightRatio + leftRatio) / 2;
  
  // SEÑAL 2: Elevación de las comisuras (indicador de sonrisa fuerte)
  // Las mejillas solo suben realmente cuando la sonrisa es intensa
  const mouthElevation = Math.max(0, 
    (landmarks[13].y - rightMouthCorner.y + landmarks[13].y - leftMouthCorner.y) / 2
  );
  const faceHeight = distance(landmarks[10], landmarks[152]) || 0.3;
  const normalizedElevation = mouthElevation / faceHeight;
  
  // SEÑAL 3: Compresión del ojo (altura reducida)
  const rightEyeHeight = verticalDistance(rightBrow, rightLowerEyelid);
  const leftEyeHeight = verticalDistance(leftBrow, leftLowerEyelid);
  const avgEyeHeight = (rightEyeHeight + leftEyeHeight) / 2;
  const avgEyeWidth = (rightEyeWidth + leftEyeWidth) / 2;
  const eyeCompression = avgEyeWidth > 0 ? 1 - (avgEyeHeight / (avgEyeWidth * 0.8)) : 0;
  
  // Combinar las 3 señales
  // Señal 1: Ratio mejilla-ojo (inverso: menor ratio = más AU06)
  const cheekScore = Math.min(1, Math.max(0, (0.7 - avgRatio) / 0.4));
  
  // Señal 2: Elevación de comisuras (más elevación = más AU06 probable)
  const elevationScore = Math.min(1, Math.max(0, normalizedElevation / 0.05));
  
  // Señal 3: Compresión del ojo (más compresión = más AU06)
  const compressionScore = Math.min(1, Math.max(0, eyeCompression / 0.4));
  
  // Peso: Señal 1 (40%), Señal 2 (35%), Señal 3 (25%)
  // La elevación es importante porque sin sonrisa fuerte no hay Duchenne real
  const au06 = (cheekScore * 0.4) + (elevationScore * 0.35) + (compressionScore * 0.25);
  
  return parseFloat(Math.min(1, Math.max(0, au06)).toFixed(3));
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
