import Dexie from 'dexie';

// Base de datos local para almacenar sesiones de captura
const db = new Dexie("BiomecAICapture");

db.version(1).stores({
  sessions: "++id, createdAt, duration",
  // Estructura de cada sesión:
  // {
  //   id: autoincremental,
  //   createdAt: ISO timestamp,
  //   duration: 10000 (ms),
  //   frames: [
  //     {
  //       timestamp: 1234567890,
  //       mediapipe: {
  //         faceLandmarks: [{x, y, z}, ...], // 468 puntos
  //         poseLandmarks: [{x, y, z}, ...], // 33 puntos
  //         headTilt: 5.2,
  //         shoulderAsymmetry: 0.03
  //       },
  //       faceApi: {
  //         expressions: {happy: 0.8, sad: 0.1, ...},
  //         landmarks: [{x, y}, ...] // 68 puntos
  //       }
  //     }
  //   ]
  // }
});

// Función para guardar una sesión completa
export const saveSession = async (sessionData) => {
  try {
    const id = await db.sessions.add(sessionData);
    console.log(`✅ Sesión guardada con ID: ${id}`);
    return id;
  } catch (error) {
    console.error('Error guardando sesión:', error);
    throw error;
  }
};

// Función para obtener todas las sesiones
export const getAllSessions = async () => {
  return await db.sessions.orderBy('createdAt').reverse().toArray();
};

// Función para obtener una sesión específica
export const getSession = async (id) => {
  return await db.sessions.get(id);
};

// Función para eliminar una sesión
export const deleteSession = async (id) => {
  await db.sessions.delete(id);
};

export { db };