// Motor de Interpretación Emocional Inteligente
// Combina señales de face-api.js + Action Units + Gaze + Simetría
// para generar conclusiones emocionales precisas

/**
 * Interpretación principal del estado emocional
 * Combina múltiples señales para una conclusión robusta
 */
export const interpretEmotionalState = (sessionData) => {
  if (!sessionData || !sessionData.summary_metrics) {
    return null;
    }
  
  const { facial, action_units, gaze, emotional, posture } = sessionData.summary_metrics;

        console.log('🎭 Valores crudos detectados:', {
    emotion: emotional?.predominant,
    confidence: emotional?.predominantPercentage,
    AU12: action_units?.AU12_mean?.toFixed(3),
    AU06: action_units?.AU06_mean?.toFixed(3),
    AU04: action_units?.AU04_mean?.toFixed(3),
    AU15: action_units?.AU15_mean?.toFixed(3),
    Duchenne: action_units?.DuchenneSmile_mean?.toFixed(3),
    gazeStability: gaze?.stability?.stability_level,
    blinkRate: facial?.blink_rate_per_minute?.toFixed(1)
  });

  // Extraer señales clave
  const dominantEmotion = emotional?.predominant || 'neutral';
  const emotionConfidence = emotional?.predominantPercentage || 0;
  
  const smileIntensity = action_units?.AU12_mean || 0;
  const cheekRaiser = action_units?.AU06_mean || 0; // Sonrisa Duchenne
  const frownIntensity = action_units?.AU04_mean || 0;
  const lipDepressor = action_units?.AU15_mean || 0; // Tristeza
  const chinRaiser = action_units?.AU17_mean || 0;
  const browRaise = action_units?.AU01_mean || 0; // Sorpresa
  const duchenneSmile = action_units?.DuchenneSmile_mean || 0;
  
  const gazeStability = gaze?.stability?.stability_level || 'N/A';
  const gazeAversion = gaze?.aversion?.aversion_level || 'N/A';
  const blinkRate = facial?.blink_rate_per_minute || 0;
  const browTension = facial?.brow_tension_mean || 0;
  const symmetry = facial?.symmetry_mean || 0;
  const visualFatigue = facial?.indicators?.visual_fatigue || 'NORMAL';

  // Lógica de interpretación combinada
  let interpretation = {
    emoji: '😐',
    title: 'Estado Neutral',
    subtitle: 'Sin emociones dominantes claras',
    color: '#64748b',
    confidence: 0,
    flags: [],
    summary: '',
    smile_type: 'none',
    emotional_state: 'neutral'
  };

  // 🎯 Detección de ALEGRÍA GENUINA (Sonrisa Duchenne)
if (duchenneSmile > 0.35 && smileIntensity > 0.3) {
  interpretation = {
    emoji: '😊',
    title: 'Alegría Genuina',
    subtitle: 'Sonrisa Duchenne auténtica',
    color: '#10b981',
    confidence: Math.round(duchenneSmile * 100),
    smile_type: 'duchenne',
    emotional_state: 'happy_genuine',
    flags: ['sonrisa_genuina', 'afecto_positivo']
  };
}
  // 😐 Sonrisa social (no genuina)
else if (smileIntensity > 0.25 && cheekRaiser < 0.25) {
  interpretation = {
    emoji: '🙂',
    title: 'Sonrisa Social',
    subtitle: 'Posible sonrisa forzada o de cortesía',
    color: '#f59e0b',
    confidence: Math.round(smileIntensity * 100),
    smile_type: 'social',
    emotional_state: 'happy_social',
    flags: ['sonrisa_social', 'posible_cortesía']
  };
}
  // 😔 TRISTEZA (comisuras caídas)
else if (lipDepressor > 0.25 || dominantEmotion === 'sad') {
  interpretation = {
    emoji: '😔',
    title: 'Tristeza Detectada',
    subtitle: 'Comisuras descendidas o expresión triste',
    color: '#3b82f6',
    confidence: Math.max(Math.round(lipDepressor * 100), Math.round(emotionConfidence)),
    smile_type: 'none',
    emotional_state: 'sad',
    flags: ['tristeza', 'comisuras_caidas']
  };
}
  // 😠 ENOJO/FRUSTRACIÓN
else if (frownIntensity > 0.3 && (chinRaiser > 0.2 || dominantEmotion === 'angry')) {
  interpretation = {
    emoji: '😠',
    title: 'Enojo o Frustración',
    subtitle: 'Tensión facial intensa con ceño fruncido',
    color: '#dc2626',
    confidence: Math.round((frownIntensity + chinRaiser) / 2 * 100),
    smile_type: 'none',
    emotional_state: 'angry',
    flags: ['enojo', 'frustracion', 'tension_facial']
  };
}
  // 😨 ANSIEDAD (mirada evasiva + tensión)
 else if ((gazeAversion === 'ALTA' || gazeStability === 'BAJA' || blinkRate > 28) && browTension > 0.3) {
  interpretation = {
    emoji: '😨',
    title: 'Posible Ansiedad',
    subtitle: 'Mirada inestable con tensión facial',
    color: '#f59e0b',
    confidence: Math.round(browTension * 100),
    smile_type: 'none',
    emotional_state: 'anxious',
    flags: ['ansiedad', 'mirada_evasiva', 'tension']
  };
}
  // 😮 SORPRESA
else if (browRaise > 0.35 && (dominantEmotion === 'surprised' || browRaise > 0.5)) {
  interpretation = {
    emoji: '😮',
    title: 'Sorpresa',
    subtitle: 'Cejas elevadas con expresión de asombro',
    color: '#8b5cf6',
    confidence: Math.round(browRaise * 100),
    smile_type: 'none',
    emotional_state: 'surprised',
    flags: ['sorpresa', 'asombro']
  };
}
  // 😶 AFECTO PLANO (poca expresividad)
 else if (smileIntensity < 0.15 && frownIntensity < 0.15 && browRaise < 0.15 && lipDepressor < 0.15) {
  interpretation = {
    emoji: '😶',
    title: 'Afecto Plano',
    subtitle: 'Baja expresividad facial',
    color: '#64748b',
    confidence: 60,
    smile_type: 'none',
    emotional_state: 'flat_affect',
    flags: ['afecto_plano', 'baja_expresividad']
  };
}
  // 😊 FELICIDAD GENERAL (dominante happy sin Duchenne)
else if (dominantEmotion === 'happy' && emotionConfidence > 45) {
  interpretation = {
    emoji: '😊',
    title: 'Felicidad',
    subtitle: 'Expresión positiva detectada',
    color: '#10b981',
    confidence: Math.round(emotionConfidence),
    smile_type: smileIntensity > 0.3 ? 'social' : 'leve',
    emotional_state: 'happy',
    flags: ['felicidad', 'positivo']
  };
}

  
  // Tristeza sutil (AU15 activo aunque emoción dominante sea otra)
  if (lipDepressor > 0.3 && interpretation.emotional_state !== 'sad') {
    interpretation.flags.push('tristeza_sutil');
    interpretation.subtitle += ' · Posible tristeza sutil';
  }

  // Tensión facial
  if (browTension > 0.5 || frownIntensity > 0.5) {
    interpretation.flags.push('tension_facial');
  }

  // Mirada evasiva
  if (gazeAversion === 'ALTA') {
    interpretation.flags.push('mirada_evasiva');
  }

  // Fatiga visual
  if (visualFatigue === 'POSIBLE' || blinkRate > 25) {
    interpretation.flags.push('fatiga_visual');
  }

  // Generar resumen narrativo
  interpretation.summary = generateNarrativeSummary(interpretation, sessionData);

  return interpretation;
};

/**
 * Generar un resumen narrativo en una frase
 */  
  // Estado emocional
  const generateNarrativeSummary = (interpretation, sessionData) => {
  const { facial, gaze, posture } = sessionData.summary_metrics;
  
  const parts = [];
  
  // Estado emocional (AGREGAR ESTA NUEVA CONDICIÓN AL INICIO)
  if (interpretation.emotional_state === 'happy_genuine') {
    parts.push('El usuario muestra una **sonrisa genuina intensa**, indicando afecto positivo auténtico');
  } else if (interpretation.emotional_state === 'happy_mild') {
    parts.push('El usuario presenta una **expresión positiva moderada** con signos de bienestar');
  } else if (interpretation.emotional_state === 'happy_social') {
    parts.push('El usuario presenta una **sonrisa social**, expresión amable o de cortesía');
  } else if (interpretation.emotional_state === 'sad') {
    parts.push('El usuario presenta **expresiones de tristeza**, con comisuras descendidas');
  } else if (interpretation.emotional_state === 'angry') {
    parts.push('El usuario muestra **tensión facial intensa** compatible con enojo o frustración');
  } else if (interpretation.emotional_state === 'anxious') {
    parts.push('El usuario presenta **signos de ansiedad**, con mirada inestable y tensión');
  } else if (interpretation.emotional_state === 'flat_affect') {
    parts.push('El usuario muestra **afecto plano**, con baja expresividad facial');
  } else {
    parts.push('El usuario mantiene un **estado emocional neutral**');
  }
    
  // Mirada
  const gazeStability = gaze?.stability?.stability_level;
  if (gazeStability === 'ALTA') {
    parts.push('con **mirada estable y enfocada**');
  } else if (gazeStability === 'BAJA') {
    parts.push('con **mirada inestable** que sugiere distracción o inquietud');
  }
  
  // Tensión cervical
  const cervicalRisk = posture?.risk_assessment?.cervical_risk;
  if (cervicalRisk === 'ALTO') {
    parts.push('acompañado de **alto riesgo cervical** que requiere atención');
  } else if (cervicalRisk === 'MEDIO') {
    parts.push('con **riesgo cervical moderado**');
  }
  
  // Fatiga
  if (interpretation.flags.includes('fatiga_visual')) {
    parts.push('y **posibles signos de fatiga visual**');
  }
  
  return parts.join(' ') + '.';
};

/**
 * Interpretar tipo de sonrisa específicamente - VERSIÓN MEJORADA
 */
export const interpretSmileType = (actionUnits) => {
  if (!actionUnits) return { type: 'none', label: 'Sin sonrisa', emoji: '😐' };
  
  const { AU12_mean, AU06_mean, DuchenneSmile_mean } = actionUnits;
  const smileIntensity = AU12_mean || 0;
  
  // Sonrisa muy intensa (>55%) = casi seguro genuina
  if (smileIntensity > 0.55) {
    return {
      type: 'duchenne',
      label: 'Sonrisa Intensa (Genuina)',
      emoji: '😊',
      description: 'Sonrisa fuerte y auténtica con participación ocular',
      confidence: Math.round(smileIntensity * 100)
    };
  }
  // Duchenne clásico (AU06 + AU12 ambos activos)
  else if (DuchenneSmile_mean > 0.3 && smileIntensity > 0.3) {
    return {
      type: 'duchenne',
      label: 'Sonrisa Duchenne (Genuina)',
      emoji: '😊',
      description: 'Sonrisa auténtica que involucra ojos y boca',
      confidence: Math.round(DuchenneSmile_mean * 100)
    };
  }
  // Sonrisa social (AU12 solo, sin ojos)
  else if (smileIntensity > 0.2 && AU06_mean < 0.2) {
    return {
      type: 'social',
      label: 'Sonrisa Social',
      emoji: '🙂',
      description: 'Sonrisa de cortesía sin participación ocular',
      confidence: Math.round(smileIntensity * 100)
    };
  }
  // Sonrisa leve
  else if (smileIntensity > 0.15) {
    return {
      type: 'mild',
      label: 'Expresión Positiva',
      emoji: '😊',
      description: 'Expresión ligeramente positiva',
      confidence: Math.round(smileIntensity * 100)
    };
  }
  else {
    return {
      type: 'none',
      label: 'Sin sonrisa detectada',
      emoji: '😐',
      description: 'Expresión neutral',
      confidence: 0
    };
  }
};

/**
 * Interpretar la dirección y calidad de la mirada
 */
export const interpretGaze = (gazeData) => {
  if (!gazeData) return null;
  
  const stability = gazeData.stability?.stability_level || 'N/A';
  const aversion = gazeData.aversion?.aversion_level || 'N/A';
  const stabilityScore = gazeData.stability?.stability_score || 0;
  const aversionRate = gazeData.aversion?.aversion_rate || 0;
  
  let interpretation = {
    level: 'normal',
    emoji: '👁️',
    label: 'Mirada Normal',
    description: 'Contacto visual adecuado',
    color: '#10b981'
  };
  
  if (stability === 'ALTA' && aversion === 'BAJA') {
    interpretation = {
      level: 'focused',
      emoji: '🎯',
      label: 'Mirada Enfocada',
      description: 'Atención sostenida y concentración',
      color: '#10b981'
    };
  } else if (stability === 'BAJA' || aversion === 'ALTA') {
    interpretation = {
      level: 'evasive',
      emoji: '👀',
      label: 'Mirada Evasiva',
      description: 'Posible ansiedad, incomodidad o distracción',
      color: '#f59e0b'
    };
  } else if (stability === 'MEDIA') {
    interpretation = {
      level: 'normal',
      emoji: '👁️',
      label: 'Mirada Normal',
      description: 'Contacto visual con distracciones ocasionales',
      color: '#3b82f6'
    };
  }
  
  return {
    ...interpretation,
    stability_score: stabilityScore,
    aversion_rate: aversionRate,
    stability_level: stability,
    aversion_level: aversion
  };
};

/**
 * Detectar señales sutiles de emociones
 */
export const detectSubtleEmotions = (sessionData) => {
  const { facial, action_units, gaze } = sessionData.summary_metrics;
  const subtle = [];
  
// Tristeza sutil
if (action_units?.AU15_mean > 0.2 && action_units?.AU15_mean < 0.35) {
  subtle.push({
    type: 'sad_subtle',
    emoji: '😔',
    label: 'Tristeza sutil',
    description: 'Ligera caída de comisuras, posible tristeza no expresada'
  });
}

// Tensión contenida
if (action_units?.AU04_mean > 0.25 && action_units?.AU12_mean > 0.2) {
  subtle.push({
    type: 'masked_tension',
    emoji: '😬',
    label: 'Tensión enmascarada',
    description: 'Ceño fruncido con sonrisa, posible incomodidad oculta'
  });
}

// Ansiedad por parpadeo
if (facial?.blink_rate_per_minute > 28) {  // Antes: 30
  subtle.push({
    type: 'anxiety_blink',
    emoji: '😰',
    label: 'Parpadeo excesivo',
    description: 'Alta frecuencia de parpadeo, posible ansiedad o fatiga'
  });
}

// Mirada evasiva
if (gaze?.aversion?.aversion_level === 'ALTA') {
  subtle.push({
    type: 'evasive_gaze',
    emoji: '👀',
    label: 'Mirada evasiva',
    description: 'Cambios frecuentes de mirada, posible incomodidad social'
  });
}

// Sonrisa forzada
if (action_units?.AU12_mean > 0.4 && action_units?.AU06_mean < 0.2) {  // Antes: 0.6
  subtle.push({
    type: 'forced_smile',
    emoji: '😅',
    label: 'Sonrisa forzada',
    description: 'Sonrisa sin participación ocular, posiblemente fingida'
  });
}
  
  return subtle;
};