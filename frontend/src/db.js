import Dexie from 'dexie';

const db = new Dexie("BiomecAICapture");

db.version(1).stores({
  sessions: "++id, createdAt, duration"
});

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

export const getAllSessions = async () => {
  return await db.sessions.orderBy('createdAt').reverse().toArray();
};

export const getSession = async (id) => {
  return await db.sessions.get(id);
};

export const deleteSession = async (id) => {
  try {
    await db.sessions.delete(id);
    console.log(`🗑️ Sesión ${id} eliminada`);
    return true;
  } catch (error) {
    console.error('Error eliminando sesión:', error);
    throw error;
  }
};

export const deleteAllSessions = async () => {
  try {
    await db.sessions.clear();
    console.log('🗑️ Todas las sesiones eliminadas');
    return true;
  } catch (error) {
    console.error('Error eliminando todas las sesiones:', error);
    throw error;
  }
};

export { db };