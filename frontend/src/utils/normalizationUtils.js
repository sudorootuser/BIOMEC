// Utilidades para normalizar métricas usando el perfil de calibración del usuario

import { loadCalibrationProfile } from './calibrationStorage';

/**
 * Normalizar un valor a [0, 1] usando min/max del perfil
 */
export const normalizeValue = (value, min, max) => {
  if (max === min) return 0.5;
  const normalized = (value - min) / (max - min);
  return Math.min(1, Math.max(0, normalized));
};

/**
 * Aplicar calibración a métricas faciales
 * Convierte valores crudos a porcentajes relativos al usuario
 */
export const normalizeFaceMetrics = (rawMetrics) => {
  const profile = loadCalibrationProfile();
  if (!profile || !rawMetrics) return rawMetrics;
  
  const normalized = { ...rawMetrics };
  
  // Normalizar sonrisa
  if (profile.smileMax && rawMetrics.smile !== undefined) {
    normalized.smile_calibrated = normalizeValue(
      rawMetrics.smile, 
      0, 
      profile.smileMax
    );
  }
  
  // Normalizar tensión de cejas
  if (profile.frownMax && rawMetrics.browTension !== undefined) {
    normalized.browTension_calibrated = normalizeValue(
      rawMetrics.browTension,
      0,
      profile.frownMax
    );
  }
  
  return normalized;
};

/**
 * Aplicar calibración a Action Units
 */
export const normalizeActionUnits = (rawAUs) => {
  const profile = loadCalibrationProfile();
  if (!profile || !rawAUs || !profile.auRanges) return rawAUs;
  
  const normalized = { ...rawAUs, calibrated: {} };
  
  Object.entries(profile.auRanges).forEach(([auKey, range]) => {
    if (rawAUs[auKey] !== undefined) {
      normalized.calibrated[auKey] = normalizeValue(
        rawAUs[auKey],
        range.baseline || 0,
        range.max
      );
    }
  });
  
  return normalized;
};

/**
 * Aplicar calibración a métricas de mirada
 */
export const normalizeGaze = (gazePosition) => {
  const profile = loadCalibrationProfile();
  if (!profile || !gazePosition || !profile.gazeRange) return gazePosition;
  
  const { minX, maxX, minY, maxY } = profile.gazeRange;
  
  return {
    ...gazePosition,
    x_calibrated: normalizeValue(gazePosition.x, minX, maxX) * 2 - 1, // [-1, 1]
    y_calibrated: normalizeValue(gazePosition.y, minY, maxY) * 2 - 1
  };
};

/**
 * Aplicar calibración a postura
 */
export const normalizePosture = (postureMetrics) => {
  const profile = loadCalibrationProfile();
  if (!profile || !postureMetrics || !profile.postureBaseline) return postureMetrics;
  
  const baseline = profile.postureBaseline;
  const normalized = { ...postureMetrics };
  
  // Desviación respecto a la postura natural del usuario
  if (postureMetrics.headTilt !== undefined) {
    normalized.headTilt_deviation = postureMetrics.headTilt - baseline.headTilt;
  }
  
  if (postureMetrics.forwardHeadAngle !== undefined) {
    normalized.forwardHead_deviation = postureMetrics.forwardHeadAngle - baseline.forwardHead;
  }
  
  if (postureMetrics.shoulderAsymmetry !== undefined) {
    normalized.shoulder_deviation = Math.abs(
      postureMetrics.shoulderAsymmetry - baseline.shoulderAsymmetry
    );
  }
  
  return normalized;
};

/**
 * Aplicar calibración completa a todos los datos
 */
export const applyCalibration = (data) => {
  if (!loadCalibrationProfile()) return data;
  
  return {
    ...data,
    faceMetrics: data.faceMetrics ? normalizeFaceMetrics(data.faceMetrics) : null,
    actionUnits: data.actionUnits ? normalizeActionUnits(data.actionUnits) : null,
    gazeMetrics: data.gazeMetrics ? {
      ...data.gazeMetrics,
      iris_position: {
        right: data.gazeMetrics.iris_position?.right 
          ? normalizeGaze(data.gazeMetrics.iris_position.right) 
          : null,
        left: data.gazeMetrics.iris_position?.left 
          ? normalizeGaze(data.gazeMetrics.iris_position.left) 
          : null
      }
    } : null,
    postureMetrics: data.postureMetrics ? normalizePosture(data.postureMetrics) : null,
    isCalibrated: true
  };
};
