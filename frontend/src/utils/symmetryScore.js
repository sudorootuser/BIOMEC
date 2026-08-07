// Sistema de cálculo de Simetría Facial basado en MediaPipe Face Mesh
// Compara puntos bilaterales (izquierda vs derecha) respecto al eje central (nariz)

/**
 * Pares de puntos simétricos (índice izquierdo, índice derecho)
 * Organizados por región facial para análisis detallado
 */
const SYMMETRY_PAIRS = {
  forehead: [
    [54, 284],
    [104, 333],
  ],
  eyebrows: [
    [70, 300],
    [66, 296],
    [105, 334],
  ],
  eyes: [
    [33, 263],
    [133, 362],
    [159, 386],
    [145, 374],
  ],
  nose: [
    [129, 358],
    [98, 327],
  ],
  cheeks: [
    [50, 280],
    [116, 345],
    [205, 425],
  ],
  mouth: [
    [61, 291],
    [78, 308],
    [311, 81],
    [84, 313],
  ],
  jaw: [
    [234, 454],
    [127, 356],
    [162, 389],
    [210, 430],
  ],
  chin: [
    [105, 334],
  ]
};

/**
 * Calcular asimetría de un par de puntos respecto al eje central
 */
const calculatePairAsymmetry = (left, right, center) => {
  if (!left || !right || !center) return 0;
  
  const leftDistToCenter = Math.abs(left.x - center.x);
  const rightDistToCenter = Math.abs(right.x - center.x);
  
  const leftY = left.y;
  const rightY = right.y;
  const yDiff = Math.abs(leftY - rightY);
  
  const horizontalDiff = Math.abs(leftDistToCenter - rightDistToCenter);
  
  const avgDist = (leftDistToCenter + rightDistToCenter) / 2;
  if (avgDist === 0) return 0;
  
  const relativeAsymmetry = (horizontalDiff + yDiff) / (avgDist * 2);
  
  return relativeAsymmetry;
};

/**
 * Calcular el score de simetría global de la cara
 */
export const calculateFacialSymmetry = (landmarks) => {
  if (!landmarks || landmarks.length === 0) {
    console.warn("⚠️ calculateFacialSymmetry: sin landmarks");
    return null;
  }
  
  const centerPoint = landmarks[6]; 
  
  if (!centerPoint) {
    console.warn("⚠️ calculateFacialSymmetry: sin punto central");
    return null;
  }
  
  const regionalScores = {};
  let totalAsymmetry = 0;
  let totalPairs = 0;
  
  Object.entries(SYMMETRY_PAIRS).forEach(([region, pairs]) => {
    let regionAsymmetry = 0;
    let validPairs = 0;
    
    pairs.forEach(([leftIdx, rightIdx]) => {
      const left = landmarks[leftIdx];
      const right = landmarks[rightIdx];
      
      if (!left || !right) return;
      
      const asymmetry = calculatePairAsymmetry(left, right, centerPoint);
      regionAsymmetry += asymmetry;
      validPairs++;
      totalAsymmetry += asymmetry;
      totalPairs++;
    });
    
    if (validPairs > 0) {
      const avgAsymmetry = regionAsymmetry / validPairs;
      const symmetryScore = Math.max(0, 1 - (avgAsymmetry / 0.2));
      regionalScores[region] = parseFloat(symmetryScore.toFixed(3));
    } else {
      regionalScores[region] = 0; // Fallback para evitar undefined
    }
  });
  
  const globalAsymmetry = totalPairs > 0 ? totalAsymmetry / totalPairs : 0;
  const globalScore = parseFloat(Math.max(0, 1 - (globalAsymmetry / 0.2)).toFixed(3));
  
  let symmetryLevel;
  if (globalScore > 0.9) symmetryLevel = 'EXCELENTE';
  else if (globalScore > 0.75) symmetryLevel = 'BUENA';
  else if (globalScore > 0.6) symmetryLevel = 'REGULAR';
  else symmetryLevel = 'BAJA';
  
  const regionEntries = Object.entries(regionalScores);
  const mostAsymmetricRegion = regionEntries.reduce(
    (min, [region, score]) => score < min.score ? { region, score } : min,
    { region: 'none', score: 1 }
  );
  
  const result = {
    global_score: globalScore,
    symmetry_level: symmetryLevel,
    regional_scores: regionalScores, // ← CLAVE: debe existir siempre
    most_asymmetric_region: mostAsymmetricRegion.region,
    most_asymmetric_score: mostAsymmetricRegion.score,
    total_pairs_analyzed: totalPairs
  };
  
  // Log de depuración (puedes quitarlo después)
  if (typeof window !== 'undefined' && window.__debugSymmetry) {
    console.log('📊 Symmetry result:', result);
  }
  
  return result;
};

/**
 * Interpretación clínica de la simetría
 */
export const interpretSymmetry = (symmetryData) => {
  if (!symmetryData) return { observations: [], clinical_note: 'No se pudo analizar' };
  
  const observations = [];
  
  if (symmetryData.global_score > 0.9) {
    observations.push({ type: 'positive', text: 'Simetría facial excelente' });
  } else if (symmetryData.global_score < 0.6) {
    observations.push({ 
      type: 'alert', 
      text: `Asimetría facial notable (mayor en región ${symmetryData.most_asymmetric_region})` 
    });
  }
  
  Object.entries(symmetryData.regional_scores).forEach(([region, score]) => {
    if (score < 0.6) {
      const regionNames = {
        forehead: 'frente',
        eyebrows: 'cejas',
        eyes: 'ojos',
        nose: 'nariz',
        cheeks: 'mejillas',
        mouth: 'boca',
        jaw: 'mandíbula',
        chin: 'mentón'
      };
      observations.push({
        type: 'neutral',
        text: `Asimetría en región ${regionNames[region] || region} (score: ${(score * 100).toFixed(1)}%)`
      });
    }
  });
  
  const clinicalNote = symmetryData.global_score > 0.85 
    ? 'Simetría facial dentro de rangos normales. No se detectan asimetrías significativas.'
    : symmetryData.global_score > 0.7 
      ? 'Simetría facial leve. Pequeñas variaciones bilaterales dentro de lo esperado.'
      : 'Asimetría facial notable. Se recomienda evaluación clínica adicional si hay preocupación estética o funcional.';
  
  return { observations, clinical_note: clinicalNote };
};
