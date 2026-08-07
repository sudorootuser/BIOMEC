// Sistema de almacenamiento de perfiles de calibración
// Usa localStorage para persistir entre sesiones

const CALIBRATION_KEY = 'biomecai_user_calibration';

/**
 * Guardar perfil de calibración del usuario
 */
export const saveCalibrationProfile = (profile) => {
  try {
    const data = {
      ...profile,
      calibratedAt: new Date().toISOString(),
      version: '1.0'
    };
    localStorage.setItem(CALIBRATION_KEY, JSON.stringify(data));
    console.log('✅ Perfil de calibración guardado');
    return true;
  } catch (error) {
    console.error('Error guardando calibración:', error);
    return false;
  }
};

/**
 * Cargar perfil de calibración del usuario
 */
export const loadCalibrationProfile = () => {
  try {
    const raw = localStorage.getItem(CALIBRATION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (error) {
    console.error('Error cargando calibración:', error);
    return null;
  }
};

/**
 * Verificar si existe un perfil de calibración válido
 */
export const hasCalibrationProfile = () => {
  const profile = loadCalibrationProfile();
  if (!profile) return false;
  
  // Verificar que tenga todos los campos requeridos
  const requiredFields = [
    'postureBaseline',
    'gazeRange',
    'auRanges',
    'smileMax',
    'frownMax'
  ];
  
  return requiredFields.every(field => profile[field] !== undefined);
};

/**
 * Eliminar perfil de calibración (para recalibrar)
 */
export const clearCalibrationProfile = () => {
  localStorage.removeItem(CALIBRATION_KEY);
  console.log('🗑️ Perfil de calibración eliminado');
};

/**
 * Estructura esperada del perfil:
 * {
 *   postureBaseline: { headTilt: 0, forwardHead: 10, shoulderAsymmetry: 0.02 },
 *   gazeRange: { minX: -0.8, maxX: 0.8, minY: -0.6, maxY: 0.6 },
 *   auRanges: {
 *     AU01: { max: 0.8, baseline: 0.1 },
 *     AU04: { max: 0.9, baseline: 0.05 },
 *     AU06: { max: 0.85, baseline: 0.1 },
 *     AU12: { max: 0.9, baseline: 0.05 },
 *     AU15: { max: 0.7, baseline: 0.05 },
 *     AU17: { max: 0.6, baseline: 0.1 }
 *   },
 *   smileMax: 0.85,
 *   frownMax: 0.8,
 *   calibratedAt: "2026-08-08T...",
 *   version: "1.0"
 * }
 */
