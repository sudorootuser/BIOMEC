// Utilidades para calcular estadísticas temporales sobre secuencias de datos
// Estas se aplican al final de la captura sobre todos los frames acumulados

// Calcular varianza de un array
export const calculateVariance = (values) => {
  if (!values || values.length === 0) return 0;
  
  const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
  const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
  const variance = squaredDiffs.reduce((sum, val) => sum + val, 0) / values.length;
  
  return parseFloat(variance.toFixed(4));
};

// Calcular promedio
export const calculateMean = (values) => {
  if (!values || values.length === 0) return 0;
  const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
  return parseFloat(mean.toFixed(3));
};

// Calcular rango (min, max)
export const calculateRange = (values) => {
  if (!values || values.length === 0) return { min: 0, max: 0 };
  return {
    min: parseFloat(Math.min(...values).toFixed(3)),
    max: parseFloat(Math.max(...values).toFixed(3))
  };
};

// Detectar parpadeos: contar transiciones de cerrado a abierto
export const countBlinks = (earSequence, threshold = 0.21) => {
  if (!earSequence || earSequence.length === 0) return 0;
  
  let blinkCount = 0;
  let wasBlinking = false;
  
  for (const ear of earSequence) {
    const isBlinking = ear < threshold;
    
    if (isBlinking && !wasBlinking) {
      blinkCount++;
    }
    wasBlinking = isBlinking;
  }
  
  return blinkCount;
};

// Calcular frecuencia de parpadeo (parpadeos por minuto)
export const calculateBlinkRate = (blinkCount, durationMs) => {
  if (durationMs === 0) return 0;
  const minutes = durationMs / 60000;
  return parseFloat((blinkCount / minutes).toFixed(2));
};

// Calcular irregularidad de parpadeo (varianza de intervalos)
export const calculateBlinkIrregularity = (earSequence, threshold = 0.21) => {
  if (!earSequence || earSequence.length === 0) return 0;
  
  const intervals = [];
  let lastBlinkIndex = -1;
  
  for (let i = 0; i < earSequence.length; i++) {
    if (earSequence[i] < threshold && (i === 0 || earSequence[i-1] >= threshold)) {
      if (lastBlinkIndex !== -1) {
        intervals.push(i - lastBlinkIndex);
      }
      lastBlinkIndex = i;
    }
  }
  
  if (intervals.length < 2) return 0;
  return calculateVariance(intervals);
};

// Procesar secuencia de emociones
export const processEmotionSequence = (emotionFrames) => {
  if (!emotionFrames || emotionFrames.length === 0) {
    return null;
  }
  
  const distribution = {
    neutral: 0,
    happy: 0,
    sad: 0,
    angry: 0,
    fearful: 0,
    disgusted: 0,
    surprised: 0
  };
  
  let dominantCount = {};
  
  for (const frame of emotionFrames) {
    if (!frame.expressions) continue;
    
    // Acumular expresiones
    for (const [emotion, value] of Object.entries(frame.expressions)) {
      distribution[emotion] = (distribution[emotion] || 0) + value;
    }
    
    // Encontrar emoción dominante del frame
    const dominant = Object.entries(frame.expressions).reduce((a, b) => a[1] > b[1] ? a : b);
    dominantCount[dominant[0]] = (dominantCount[dominant[0]] || 0) + 1;
  }
  
  // Normalizar distribución
  const totalFrames = emotionFrames.length;
  for (const emotion in distribution) {
    distribution[emotion] = parseFloat((distribution[emotion] / totalFrames).toFixed(3));
  }
  
  // Emoción predominante
  const predominant = Object.entries(dominantCount).reduce((a, b) => a[1] > b[1] ? a : b);
  
  // Variabilidad emocional (cuántas emociones distintas aparecieron como dominantes)
  const variability = Object.keys(dominantCount).length;
  
  return {
    distribution,
    predominant: predominant[0],
    predominantPercentage: parseFloat(((predominant[1] / totalFrames) * 100).toFixed(1)),
    variability
  };
};
