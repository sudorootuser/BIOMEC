#  BiomecAI Capture - Sistema de Captura Biométrica Profesional

Sistema de captura de datos biométricos faciales y posturales en tiempo real, diseñado para screening de salud laboral, evaluación de fatiga física y análisis comportamental.

##  ¿Qué hace este proyecto?

Captura y procesa localmente (sin enviar datos a la nube) los siguientes indicadores biométricos:

| Categoría | Métricas Capturadas |
|-----------|---------------------|
| **Postural** | Ángulo de cabeza hacia adelante, asimetría de hombros, inclinación lateral, tilt pélvico, ángulo de torso |
| **Facial** | Parpadeo (EAR), sonrisa, apertura de boca, tensión de cejas |
| **Ocular** | Frecuencia de parpadeo, irregularidad de parpadeo |
| **Emocional** | 7 emociones universales, distribución emocional, variabilidad |
| **Movimiento** | Head pose 3D (yaw/pitch/roll), varianza de movimiento, agitación motora |

##  Características principales

- ✅ **100% Local**: Todos los datos se procesan y almacenan en el navegador del usuario
- ✅ **Tiempo Real**: Visualización instantánea de landmarks y métricas
- ✅ **Precisión Submilimétrica**: MediaPipe Face Mesh (468 puntos) + Pose (33 puntos)
- ✅ **Análisis Emocional**: face-api.js con 68 landmarks y 7 emociones
- ✅ **Métricas Derivadas**: Cálculos clínicos automáticos (parpadeo, riesgo cervical, etc.)
- ✅ **Dashboard Visual**: Gráficos interactivos con resultados y recomendaciones
- ✅ **Exportación JSON**: Datos estructurados listos para análisis posterior
- ✅ **Privacidad Total**: No se requiere conexión a internet para capturar

##  Stack Tecnológico

| Tecnología | Versión | Propósito |
|------------|---------|-----------|
| **React** | 19.x | Framework de interfaz de usuario |
| **Vite** | 8.x | Build tool ultrarrápido |
| **MediaPipe Tasks Vision** | 1.x | Face Mesh (468 pts) + Pose (33 pts) de Google |
| **face-api.js** | 0.22.x | Detección de emociones y landmarks faciales (TensorFlow.js) |
| **Dexie.js** | 4.x | Base de datos local (IndexedDB wrapper) |
| **react-webcam** | 7.x | Captura de video en tiempo real |
| **Recharts** | 3.x | Gráficos interactivos para dashboard |
| **lucide-react** | 1.x | Iconos modernos |

### ¿Por qué estas tecnologías?

- **MediaPipe**: Estándar de la industria para landmarks faciales, corre 100% en el navegador (WebAssembly)
- **face-api.js**: Modelo pre-entrenado en emociones, compatible con TensorFlow.js
- **Dexie.js**: Almacenamiento local sin servidor, ideal para privacidad
- **Recharts**: Visualización profesional de datos temporales

##  Instalación

### Prerrequisitos
- Node.js 18+ 
- npm o yarn

### Pasos

```bash
# 1. Clonar el repositorio
git clone <URL_DEL_REPO>
cd biomec-ai-capture/frontend

# 2. Instalar dependencias
npm install

# 3. Descargar modelos de face-api.js (ver sección abajo)

# 4. Iniciar servidor de desarrollo
npm run dev