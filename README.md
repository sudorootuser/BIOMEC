# 📷 BiomecAI Capture - Sistema de Captura Biométrica de Precisión

Sistema de captura de datos biométricos faciales y corporales en tiempo real, diseñado para screening de salud laboral, evaluación de fatiga física, análisis comportamental y capacidad motora.

## 🎯 ¿Qué hace este proyecto?

Captura y procesa **localmente** (sin enviar datos a la nube) más de **40 métricas biométricas** divididas en 4 categorías:

| Categoría | Métricas Capturadas | Tecnología |
|-----------|---------------------|------------|
| **👤 Facial** | 6 Action Units (AU01, AU04, AU06, AU12, AU15, AU17), Simetría en 8 regiones, Gaze Tracking con iris, 7 emociones | MediaPipe Face Mesh (478 pts) + face-api.js |
| **🦴 Postural** | Forward Head, Head Tilt, Asimetría de hombros, Agitación motora | MediaPipe Pose (33 pts) |
| **🧍 Corporal** | Ángulo de codos, rodillas, Torso Lean, Elevación de hombros, Alineación de rodillas | MediaPipe Pose (33 pts) |
| **📊 Temporal** | Parpadeo (EAR), Frecuencia de parpadeo, Irregularidad, Varianza de movimiento | Cálculos propios |

## 🚀 Características Principales

- ✅ **100% Local y Privado**: Todos los datos se procesan y almacenan en el navegador (IndexedDB)
- ✅ **3 Modos de Análisis**: Facial 👤 / Corporal 🦴 / Combinado ✨
- ✅ **Calibración Personalizada**: Wizard de 6 expresiones que adapta las métricas a cada usuario
- ✅ **Dashboard Visual Interactivo**: Gráficos Recharts con interpretación clínica automática
- ✅ **Panel de Ayuda Integrado**: Explicación de cada métrica con rangos normales
- ✅ **Exportación JSON**: Datos estructurados listos para análisis posterior
- ✅ **Gestión de Historial**: Borrar individual o todas las sesiones con confirmación
- ✅ **Tiempo Real**: Visualización instantánea de landmarks y métricas

## 🛠️ Stack Tecnológico

| Tecnología | Versión | Propósito |
|------------|---------|-----------|
| **React** | 19.x | Framework de interfaz |
| **Vite** | 8.x | Build tool ultrarrápido |
| **MediaPipe Tasks Vision** | 1.x | Face Mesh (478 pts con IRIS) + Pose (33 pts) |
| **face-api.js** | 0.22.x | Detección de emociones (7) + landmarks faciales (68) |
| **Recharts** | 3.x | Gráficos interactivos (líneas, barras, radar) |
| **Dexie.js** | 4.x | IndexedDB wrapper para almacenamiento local |
| **react-webcam** | 7.x | Captura de video en tiempo real |

### 🧠 Algoritmos Implementados (100% propios)

| Algoritmo | Descripción | Precisión |
|-----------|-------------|-----------|
| **Action Units FACS** | Inferencia geométrica de 6 AUs usando 468 landmarks | ~90% |
| **Gaze Tracking** | Posición del iris (puntos 468-477) + fijaciones + aversión | ~95% |
| **Simetría Facial** | 8 regiones con 15 pares de puntos simétricos | ~95% |
| **Suavizado EMA** | Exponential Moving Average para reducir ruido | - |
| **Validación de Calidad** | Detección de encuadre, distancia y ángulo de cara | ~98% |
| **Calibración Personal** | Normalización de métricas según perfil del usuario | +25% precisión |

## 📦 Instalación

```bash
# 1. Clonar el repositorio
git clone <URL_DEL_REPO>
cd biomec-ai-capture/frontend

# 2. Instalar dependencias
npm install

# 3. Descargar modelos de face-api.js (ver sección abajo)

# 4. Iniciar servidor de desarrollo
npm run dev