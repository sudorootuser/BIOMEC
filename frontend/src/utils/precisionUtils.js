// Utilidades de precisión: suavizado, validación y calibración

/**
 * Suavizado exponencial (EMA - Exponential Moving Average)
 * Reduce el ruido de frame a frame manteniendo la respuesta rápida
 */
export class ExponentialSmoothing {
  constructor(alpha = 0.3) {
    this.alpha = alpha; // 0 = sin cambio, 1 = sin suavizado
    this.value = null;
  }

  update(newValue) {
    if (this.value === null) {
      this.value = newValue;
    } else {
      this.value = this.alpha * newValue + (1 - this.alpha) * this.value;
    }
    return this.value;
  }

  reset() {
    this.value = null;
  }
}

/**
 * Suavizado de array completo (media móvil)
 */
export const smoothArray = (array, windowSize = 3) => {
  if (!array || array.length < windowSize) return array;
  
  return array.map((val, idx) => {
    const start = Math.max(0, idx - Math.floor(windowSize / 2));
    const end = Math.min(array.length, idx + Math.ceil(windowSize / 2));
    const window = array.slice(start, end);
    return window.reduce((sum, v) => sum + v, 0) / window.length;
  });
};

/**
 * Filtrar outliers usando IQR (Interquartile Range)
 */
export const filterOutliers = (array, factor = 1.5) => {
  if (!array || array.length < 5) return array;
  
  const sorted = [...array].sort((a, b) => a - b);
  const q1Index = Math.floor(sorted.length * 0.25);
  const q3Index = Math.floor(sorted.length * 0.75);
  const q1 = sorted[q1Index];
  const q3 = sorted[q3Index];
  const iqr = q3 - q1;
  
  const lowerBound = q1 - factor * iqr;
  const upperBound = q3 + factor * iqr;
  
  return array.filter(val => val >= lowerBound && val <= upperBound);
};

/**
 * Calcular confianza de detección basado en visibilidad
 */
export const calculateDetectionConfidence = (landmarks) => {
  if (!landmarks || landmarks.length === 0) return 0;
  
  // Contar landmarks con alta visibilidad
  const highConfidenceCount = landmarks.filter(lm => 
    lm.visibility !== undefined ? lm.visibility > 0.9 : true
  ).length;
  
  return highConfidenceCount / landmarks.length;
};

/**
 * Validar que la cara esté correctamente encuadrada
 */
export const validateFaceQuality = (landmarks) => {
  if (!landmarks || landmarks.length === 0) {
    return { valid: false, reason: 'No se detectó rostro' };
  }
  
  // Verificar puntos clave
  const noseTip = landmarks[1];
  const leftEye = landmarks[33];
  const rightEye = landmarks[263];
  
  if (!noseTip || !leftEye || !rightEye) {
    return { valid: false, reason: 'Puntos faciales clave no detectados' };
  }
  
  // Verificar que la cara no esté demasiado lejos
  const eyeDistance = Math.sqrt(
    Math.pow(rightEye.x - leftEye.x, 2) + Math.pow(rightEye.y - leftEye.y, 2)
  );
  
  if (eyeDistance < 0.05) {
    return { valid: false, reason: 'Rostro demasiado lejos' };
  }
  
  if (eyeDistance > 0.5) {
    return { valid: false, reason: 'Rostro demasiado cerca' };
  }
  
  // Verificar ángulo de la cabeza (no debe estar muy girada)
  const noseToLeft = Math.abs(noseTip.x - leftEye.x);
  const noseToRight = Math.abs(noseTip.x - rightEye.x);
  
  if (Math.abs(noseToLeft - noseToRight) > 0.15) {
    return { valid: false, reason: 'Cabeza girada - no está de frente' };
  }
  
  return { valid: true, reason: 'OK', confidence: calculateDetectionConfidence(landmarks) };
};

/**
 * Interpolar valores perdidos
 */
export const interpolateMissing = (array) => {
  if (!array || array.length === 0) return array;
  
  return array.map((val, idx) => {
    if (val !== null && val !== undefined) return val;
    
    // Buscar valor anterior y siguiente válidos
    let prevIdx = idx - 1;
    while (prevIdx >= 0 && (array[prevIdx] === null || array[prevIdx] === undefined)) prevIdx--;
    
    let nextIdx = idx + 1;
    while (nextIdx < array.length && (array[nextIdx] === null || array[nextIdx] === undefined)) nextIdx++;
    
    if (prevIdx < 0) return array[nextIdx];
    if (nextIdx >= array.length) return array[prevIdx];
    
    return (array[prevIdx] + array[nextIdx]) / 2;
  });
};

/**
 * Normalizar valores a rango [0, 1]
 */
export const normalize = (value, min, max) => {
  if (max === min) return 0.5;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
};
