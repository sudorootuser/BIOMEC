// Sistema de Gaze Tracking con máxima precisión
// Usa los 10 puntos del iris de MediaPipe Face Mesh (puntos 468-477)

const distance = (p1, p2) => {
  if (!p1 || !p2) return 0;
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
};

/**
 * Índices de MediaPipe Face Mesh para IRIS completo
 * Ojo derecho: 468 (centro), 469, 470, 471, 472
 * Ojo izquierdo: 473 (centro), 474, 475, 476, 477
 */
const IRIS_INDICES = {
  right: {
    center: 468,
    points: [468, 469, 470, 471, 472],
    contour: { outer: 33, inner: 133, upper: 159, lower: 145 }
  },
  left: {
    center: 473,
    points: [473, 474, 475, 476, 477],
    contour: { outer: 263, inner: 362, upper: 386, lower: 374 }
  }
};

/**
 * Calcular el radio del iris (para normalizar)
 */
const calculateIrisRadius = (landmarks, irisPoints) => {
  const center = landmarks[irisPoints[0]];
  if (!center) return 0;
  
  let totalDist = 0;
  for (let i = 1; i < irisPoints.length; i++) {
    totalDist += distance(center, landmarks[irisPoints[i]]);
  }
  
  return totalDist / (irisPoints.length - 1);
};

/**
 * Calcular posición normalizada del iris en el ojo
 * Retorna coordenadas entre -1 y 1:
 *   - x: -1 = izquierda, 0 = centro, 1 = derecha
 *   - y: -1 = arriba, 0 = centro, 1 = abajo
 */
export const calculateIrisPosition = (landmarks, eye = 'right') => {
  if (!landmarks || landmarks.length === 0) return null;
  
  const eyeData = IRIS_INDICES[eye];
  const irisCenter = landmarks[eyeData.center];
  
  if (!irisCenter) return null;
  
  // Contorno del ojo
  const outer = landmarks[eyeData.contour.outer];
  const inner = landmarks[eyeData.contour.inner];
  const upper = landmarks[eyeData.contour.upper];
  const lower = landmarks[eyeData.contour.lower];
  
  if (!outer || !inner || !upper || !lower) return null;
  
  // Centro del ojo (promedio de las 4 esquinas)
  const eyeCenter = {
    x: (outer.x + inner.x + upper.x + lower.x) / 4,
    y: (outer.y + inner.y + upper.y + lower.y) / 4
  };
  
  // Ancho y alto del ojo para normalizar
  const eyeWidth = distance(inner, outer);
  const eyeHeight = distance(upper, lower);
  
  if (eyeWidth === 0 || eyeHeight === 0) return null;
  
  // Posición relativa del iris (normalizada a [-1, 1])
  const relativeX = ((irisCenter.x - eyeCenter.x) / eyeWidth) * 2;
  const relativeY = ((irisCenter.y - eyeCenter.y) / eyeHeight) * 2;
  
  // Radio del iris para validación
  const irisRadius = calculateIrisRadius(landmarks, eyeData.points);
  
  return {
    x: parseFloat(Math.max(-1, Math.min(1, relativeX)).toFixed(3)),
    y: parseFloat(Math.max(-1, Math.min(1, relativeY)).toFixed(3)),
    eyeWidth: parseFloat(eyeWidth.toFixed(4)),
    eyeHeight: parseFloat(eyeHeight.toFixed(4)),
    irisRadius: parseFloat(irisRadius.toFixed(4))
  };
};

/**
 * Calcular dirección de mirada con 9 categorías
 */
export const calculateGazeDirection = (landmarks) => {
  const rightPos = calculateIrisPosition(landmarks, 'right');
  const leftPos = calculateIrisPosition(landmarks, 'left');
  
  if (!rightPos || !leftPos) return null;
  
  // Promediar ambos ojos
  const avgX = (rightPos.x + leftPos.x) / 2;
  const avgY = (rightPos.y + leftPos.y) / 2;
  
  // Umbrales de clasificación
  const hThreshold = 0.3;
  const vThreshold = 0.3;
  
  let horizontal = 'center';
  if (avgX < -hThreshold) horizontal = 'left';
  else if (avgX > hThreshold) horizontal = 'right';
  
  let vertical = 'center';
  if (avgY < -vThreshold) vertical = 'up';
  else if (avgY > vThreshold) vertical = 'down';
  
  if (horizontal === 'center' && vertical === 'center') return 'center';
  if (vertical === 'center') return horizontal;
  if (horizontal === 'center') return vertical;
  return `${vertical}_${horizontal}`;
};

/**
 * Calcular estabilidad de mirada con precisión mejorada
 */
export const calculateGazeStability = (irisSequence) => {
  if (!irisSequence || irisSequence.length < 5) {
    return { stability_score: 0, stability_level: 'no_data', variance: 0 };
  }
  
  const xs = irisSequence.map(p => p.x);
  const ys = irisSequence.map(p => p.y);
  
  // Medias
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  
  // Varianzas
  const varX = xs.reduce((sum, x) => sum + Math.pow(x - meanX, 2), 0) / xs.length;
  const varY = ys.reduce((sum, y) => sum + Math.pow(y - meanY, 2), 0) / ys.length;
  
  const totalVariance = varX + varY;
  
  // Score de estabilidad (inverso a la varianza)
  const stabilityScore = Math.max(0, Math.min(1, 1 - (totalVariance / 0.05)));
  
  let stabilityLevel;
  if (stabilityScore > 0.85) stabilityLevel = 'ALTA';
  else if (stabilityScore > 0.6) stabilityLevel = 'MEDIA';
  else stabilityLevel = 'BAJA';
  
  // Detectar fijaciones (puntos donde la mirada estuvo estable)
  const fixations = detectFixations(irisSequence);
  
  return {
    stability_score: parseFloat(stabilityScore.toFixed(3)),
    stability_level: stabilityLevel,
    variance: parseFloat(totalVariance.toFixed(5)),
    mean_position: {
      x: parseFloat(meanX.toFixed(3)),
      y: parseFloat(meanY.toFixed(3))
    },
    fixation_count: fixations.length
  };
};

/**
 * Detectar fijaciones de mirada (micro-sacadas)
 */
export const detectFixations = (irisSequence, threshold = 0.1, minDuration = 3) => {
  if (!irisSequence || irisSequence.length === 0) return [];
  
  const fixations = [];
  let currentFixation = { start: 0, positions: [irisSequence[0]] };
  
  for (let i = 1; i < irisSequence.length; i++) {
    const prev = irisSequence[i - 1];
    const curr = irisSequence[i];
    
    const movement = Math.sqrt(
      Math.pow(curr.x - prev.x, 2) + Math.pow(curr.y - prev.y, 2)
    );
    
    if (movement < threshold) {
      currentFixation.positions.push(curr);
    } else {
      if (currentFixation.positions.length >= minDuration) {
        fixations.push(currentFixation);
      }
      currentFixation = { start: i, positions: [curr] };
    }
  }
  
  if (currentFixation.positions.length >= minDuration) {
    fixations.push(currentFixation);
  }
  
  return fixations;
};

/**
 * Calcular frecuencia de aversión de mirada
 */
export const calculateGazeAversion = (irisSequence, threshold = 0.2) => {
  if (!irisSequence || irisSequence.length < 2) {
    return { aversion_count: 0, aversion_rate: 0, aversion_level: 'no_data' };
  }
  
  let aversionCount = 0;
  const duration = irisSequence.length * 0.1; // 100ms por frame
  
  for (let i = 1; i < irisSequence.length; i++) {
    const prev = irisSequence[i - 1];
    const curr = irisSequence[i];
    
    const movement = Math.sqrt(
      Math.pow(curr.x - prev.x, 2) + Math.pow(curr.y - prev.y, 2)
    );
    
    if (movement > threshold) {
      aversionCount++;
    }
  }
  
  const aversionRate = parseFloat((aversionCount / duration).toFixed(2));
  
  let aversionLevel;
  if (aversionRate < 0.5) aversionLevel = 'BAJA';
  else if (aversionRate < 2) aversionLevel = 'NORMAL';
  else aversionLevel = 'ALTA';
  
  return {
    aversion_count: aversionCount,
    aversion_rate: aversionRate,
    aversion_level: aversionLevel,
    duration_seconds: duration
  };
};

/**
 * Función principal: métricas completas de mirada
 */
export const calculateAllGazeMetrics = (landmarks, irisSequence) => {
  const direction = calculateGazeDirection(landmarks);
  const rightPosition = calculateIrisPosition(landmarks, 'right');
  const leftPosition = calculateIrisPosition(landmarks, 'left');
  
  const stability = irisSequence ? calculateGazeStability(irisSequence) : null;
  const aversion = irisSequence ? calculateGazeAversion(irisSequence) : null;
  
  return {
    current_direction: direction,
    iris_position: {
      right: rightPosition,
      left: leftPosition
    },
    stability,
    aversion
  };
};
