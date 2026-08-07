// Wrapper seguro para medición de tiempo compatible con React Compiler
// Usamos Date.now() encapsulado en funciones que NO se llaman durante render

export const getTimestamp = () => {
  const now = new Date();
  return now.getTime();
};

export const getDuration = (startTime) => {
  const now = new Date();
  return now.getTime() - startTime;
};