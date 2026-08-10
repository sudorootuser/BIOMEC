import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Cell,
} from "recharts";
import {
  interpretEmotionalState,
  interpretSmileType,
  interpretGaze,
  detectSubtleEmotions,
} from "../utils/emotionalInterpretation";
import GazeIndicator from "./GazeIndicator";

const MODES = {
  FACIAL: "facial",
  BODY: "body",
  BOTH: "both",
};

const SessionDashboard = ({ session, onClose }) => {
  if (!session || !session.summary_metrics) {
    return (
      <div style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>
        No hay datos de métricas disponibles para esta sesión.
      </div>
    );
  }

  const { summary_metrics, raw_frames, createdAt } = session;
  const { posture, facial, emotional, quality, action_units, gaze, body } =
    summary_metrics;

  // Determinar modo de análisis
  const analysisMode =
    summary_metrics.analysisMode || session.analysisMode || MODES.BOTH;
  const showFacial =
    analysisMode === MODES.FACIAL || analysisMode === MODES.BOTH;
  const showBody = analysisMode === MODES.BODY || analysisMode === MODES.BOTH;
  const isBoth = analysisMode === MODES.BOTH;

  const modeLabels = {
    [MODES.FACIAL]: { icon: "👤", label: "Análisis Facial", color: "#ec4899" },
    [MODES.BODY]: { icon: "🦴", label: "Análisis Corporal", color: "#10b981" },
    [MODES.BOTH]: { icon: "✨", label: "Análisis Combinado", color: "#667eea" },
  };
  const modeInfo = modeLabels[analysisMode];

  // Preparar datos
  const emotionData = emotional.distribution
    ? Object.entries(emotional.distribution)
        .map(([emotion, value]) => ({
          emotion: emotion.charAt(0).toUpperCase() + emotion.slice(1),
          value: parseFloat((value * 100).toFixed(1)),
        }))
        .sort((a, b) => b.value - a.value)
    : [];

  const headTiltData = raw_frames
    .filter((f) => f.mediapipe?.postureMetrics?.headTilt !== undefined)
    .map((frame) => ({
      time: ((frame.timestamp - raw_frames[0].timestamp) / 1000).toFixed(1),
      tilt: frame.mediapipe.postureMetrics.headTilt,
      forwardHead: frame.mediapipe.postureMetrics.forwardHeadAngle,
    }));

  // Datos temporales del torso (nuevo)
  const torsoLeanData = raw_frames
    .filter((f) => f.mediapipe?.bodyMetrics?.torsoLean !== undefined)
    .map((frame) => ({
      time: ((frame.timestamp - raw_frames[0].timestamp) / 1000).toFixed(1),
      torsoLean: frame.mediapipe.bodyMetrics.torsoLean,
      elbowRight: frame.mediapipe.bodyMetrics.elbow?.right || 0,
    }));

  const auData = action_units
    ? [
        {
          au: "AU01",
          name: "Cejas Int.",
          value: parseFloat((action_units.AU01_mean * 100).toFixed(1)),
        },
        {
          au: "AU04",
          name: "Fruncir",
          value: parseFloat((action_units.AU04_mean * 100).toFixed(1)),
        },
        {
          au: "AU06",
          name: "Mejillas",
          value: parseFloat((action_units.AU06_mean * 100).toFixed(1)),
        },
        {
          au: "AU12",
          name: "Sonrisa",
          value: parseFloat((action_units.AU12_mean * 100).toFixed(1)),
        },
        {
          au: "AU15",
          name: "Tristeza",
          value: parseFloat((action_units.AU15_mean * 100).toFixed(1)),
        },
        {
          au: "AU17",
          name: "Mentón",
          value: parseFloat((action_units.AU17_mean * 100).toFixed(1)),
        },
      ]
    : [];

  // CORREGIDO: Simetría Regional ahora lee de facial.regional_scores
  const symmetryRegional = facial.regional_scores
    ? Object.entries(facial.regional_scores).map(([region, score]) => ({
        region: region.charAt(0).toUpperCase() + region.slice(1),
        score: parseFloat((score * 100).toFixed(1)),
      }))
    : [];

  // NUEVO: Datos corporales para gráficos
  const bodyData = body
    ? [
        {
          metric: "Torso Lean",
          value: body.torsoLean_mean,
          unit: "°",
          normal: "< 15°",
        },
        {
          metric: "Codo Izq",
          value: body.elbow_left_mean,
          unit: "°",
          normal: "90-110°",
        },
        {
          metric: "Codo Der",
          value: body.elbow_right_mean,
          unit: "°",
          normal: "90-110°",
        },
        {
          metric: "Rodilla Izq",
          value: body.knee_left_mean,
          unit: "°",
          normal: "160-180°",
        },
        {
          metric: "Rodilla Der",
          value: body.knee_right_mean,
          unit: "°",
          normal: "160-180°",
        },
        {
          metric: "Alineación Rodillas",
          value: body.kneeAlignment_mean,
          unit: "",
          normal: "~1.0",
        },
        {
          metric: "Elevación Hombros",
          value: body.shoulderElevation_mean,
          unit: "",
          normal: "< 0.8",
        },
      ]
    : [];

  const emotionColors = {
    Neutral: "#64748b",
    Happy: "#10b981",
    Sad: "#3b82f6",
    Angry: "#dc2626",
    Fearful: "#f59e0b",
    Disgusted: "#7c3aed",
    Surprised: "#ec4899",
  };

  const getRiskColor = (risk) => {
    if (risk === "ALTO") return "#dc2626";
    if (risk === "MEDIO") return "#f59e0b";
    return "#10b981";
  };

  const getGazeColor = (level) => {
    if (level === "ALTA") return "#10b981";
    if (level === "MEDIA") return "#f59e0b";
    if (level === "BAJA") return "#dc2626";
    return "#64748b";
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.8)",
        zIndex: 1000,
        overflowY: "auto",
        padding: "20px",
      }}
    >
      <div
        style={{
          maxWidth: "1400px",
          margin: "0 auto",
          background: "white",
          borderRadius: "16px",
          padding: "30px",
          position: "relative",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "30px",
          }}
        >
          <div>
            <h2 style={{ margin: 0, color: "#1e293b" }}>
              📊 Dashboard Biométrico
            </h2>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                marginTop: "5px",
              }}
            >
              <span
                style={{
                  padding: "4px 12px",
                  borderRadius: "12px",
                  fontSize: "12px",
                  fontWeight: "bold",
                  color: "white",
                  background: modeInfo.color,
                }}
              >
                {modeInfo.icon} {modeInfo.label}
              </span>
              <span style={{ fontSize: "13px", color: "#64748b" }}>
                {new Date(createdAt).toLocaleString()} |{" "}
                {(session.duration / 1000).toFixed(1)}s | Calidad:{" "}
                {quality.capture_quality}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              padding: "10px 20px",
              background: "#64748b",
              color: "white",
              border: "none",
              borderRadius: "8px",
              cursor: "pointer",
              fontSize: "14px",
              fontWeight: "bold",
            }}
          >
            ✕ Cerrar
          </button>
        </div>

        {/* Nueva Sección: Emoción Dominante Gigante */}
        {showFacial &&
          (() => {
            const emotionalState = interpretEmotionalState(session);
            const smileInfo = interpretSmileType(action_units);
            const subtleEmotions = detectSubtleEmotions(session);

            if (!emotionalState) return null;

            return (
              <div
                style={{
                  background: `linear-gradient(135deg, ${emotionalState.color}15 0%, ${emotionalState.color}05 100%)`,
                  border: `2px solid ${emotionalState.color}30`,
                  borderRadius: "20px",
                  padding: "40px",
                  marginBottom: "30px",
                  textAlign: "center",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                {/* Emoji Gigante */}
                <div
                  style={{
                    fontSize: "120px",
                    marginBottom: "20px",
                    animation: "float 3s ease-in-out infinite",
                  }}
                >
                  {emotionalState.emoji}
                </div>

                {/* Título del Estado Emocional */}
                <h2
                  style={{
                    margin: "0 0 10px 0",
                    fontSize: "36px",
                    fontWeight: "bold",
                    color: emotionalState.color,
                  }}
                >
                  {emotionalState.title}
                </h2>

                {/* Subtítulo */}
                <p
                  style={{
                    margin: "0 0 20px 0",
                    fontSize: "18px",
                    color: "#64748b",
                  }}
                >
                  {emotionalState.subtitle}
                </p>

                {/* Barra de Confianza */}
                <div
                  style={{
                    maxWidth: "400px",
                    margin: "0 auto 30px",
                    background: "#e2e8f0",
                    borderRadius: "10px",
                    height: "16px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${emotionalState.confidence}%`,
                      height: "100%",
                      background: emotionalState.color,
                      transition: "width 1s ease",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      paddingRight: "8px",
                      fontSize: "11px",
                      color: "white",
                      fontWeight: "bold",
                    }}
                  >
                    {emotionalState.confidence}%
                  </div>
                </div>

                {/* Resumen Narrativo */}
                <div
                  style={{
                    background: "white",
                    borderRadius: "12px",
                    padding: "20px",
                    maxWidth: "700px",
                    margin: "0 auto 20px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                    fontSize: "15px",
                    lineHeight: "1.6",
                    color: "#1e293b",
                  }}
                >
                  💬 {emotionalState.summary.replace(/\*\*/g, "")}
                </div>

                {/* Flags Detectados */}
                {emotionalState.flags.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "10px",
                      justifyContent: "center",
                      maxWidth: "700px",
                      margin: "0 auto",
                    }}
                  >
                    {emotionalState.flags.map((flag, idx) => (
                      <span
                        key={idx}
                        style={{
                          padding: "6px 14px",
                          background: "white",
                          border: `1px solid ${emotionalState.color}`,
                          borderRadius: "20px",
                          fontSize: "12px",
                          color: emotionalState.color,
                          fontWeight: "bold",
                          textTransform: "capitalize",
                        }}
                      >
                        {flag.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                )}

                {/* Emociones Sutiles */}
                {subtleEmotions.length > 0 && (
                  <div
                    style={{
                      marginTop: "20px",
                      padding: "15px",
                      background: "#fffbeb",
                      borderRadius: "10px",
                      border: "1px solid #fde68a",
                      maxWidth: "700px",
                      margin: "20px auto 0",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "14px",
                        fontWeight: "bold",
                        color: "#92400e",
                        marginBottom: "8px",
                      }}
                    >
                      🔍 Señales sutiles detectadas:
                    </div>
                    {subtleEmotions.map((subtle, idx) => (
                      <div
                        key={idx}
                        style={{
                          fontSize: "13px",
                          color: "#78350f",
                          marginBottom: "4px",
                        }}
                      >
                        {subtle.emoji} <strong>{subtle.label}:</strong>{" "}
                        {subtle.description}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

        {/* Grid de gráficos principales */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "20px",
            marginBottom: "20px",
          }}
        >
          {/* Gráfico 1: Distribución Emocional (solo facial) */}
          {showFacial && (
            <div
              style={{
                background: "#f8fafc",
                padding: "20px",
                borderRadius: "12px",
              }}
            >
              <h3 style={{ marginTop: 0, color: "#1e293b" }}>
                😊 Distribución Emocional
              </h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={emotionData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="emotion" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#667eea">
                    {emotionData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={emotionColors[entry.emotion] || "#667eea"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Gráfico 2: Inclinación de Cabeza */}
          <div
            style={{
              background: "#f8fafc",
              padding: "20px",
              borderRadius: "12px",
            }}
          >
            <h3 style={{ marginTop: 0, color: "#1e293b" }}>
              📐 Inclinación de Cabeza
            </h3>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={headTiltData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="time"
                  tick={{ fontSize: 11 }}
                  label={{
                    value: "Tiempo (s)",
                    position: "insideBottom",
                    offset: -5,
                  }}
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="tilt"
                  stroke="#667eea"
                  name="Inclinación"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="forwardHead"
                  stroke="#dc2626"
                  name="Forward Head"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Gráfico 3: Action Units (solo facial) */}
          {showFacial && (
            <div
              style={{
                background: "#f8fafc",
                padding: "20px",
                borderRadius: "12px",
              }}
            >
              <h3 style={{ marginTop: 0, color: "#1e293b" }}>
                🎭 Action Units (FACS)
              </h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={auData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="au"
                    tick={{ fontSize: 11 }}
                    width={50}
                  />
                  <Tooltip
                    formatter={(value, name, props) => [
                      `${value}%`,
                      props.payload.name,
                    ]}
                  />
                  <Bar dataKey="value" fill="#667eea" radius={[0, 4, 4, 0]}>
                    {auData.map((entry, index) => {
                      const color =
                        entry.value > 50
                          ? "#dc2626"
                          : entry.value > 30
                            ? "#f59e0b"
                            : "#10b981";
                      return <Cell key={`cell-${index}`} fill={color} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Gráfico 4: Simetría Regional (solo facial) */}
          {showFacial && (
            <div
              style={{
                background: "#f8fafc",
                padding: "20px",
                borderRadius: "12px",
              }}
            >
              <h3 style={{ marginTop: 0, color: "#1e293b" }}>
                🪞 Simetría Regional
              </h3>
              {symmetryRegional.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <RadarChart data={symmetryRegional}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="region" tick={{ fontSize: 10 }} />
                    <PolarRadiusAxis
                      angle={90}
                      domain={[0, 100]}
                      tick={{ fontSize: 9 }}
                    />
                    <Radar
                      name="Simetría"
                      dataKey="score"
                      stroke="#ec4899"
                      fill="#ec4899"
                      fillOpacity={0.5}
                    />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              ) : (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    height: 220,
                    color: "#64748b",
                  }}
                >
                  Sin datos de simetría regional
                </div>
              )}
            </div>
          )}

          {/* Gráfico NUEVO: Inclinación del Torso (solo corporal) */}
          {showBody && (
            <div
              style={{
                background: "#f8fafc",
                padding: "20px",
                borderRadius: "12px",
              }}
            >
              <h3 style={{ marginTop: 0, color: "#1e293b" }}>
                🧍 Inclinación del Torso
              </h3>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={torsoLeanData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 11 }}
                    label={{
                      value: "Tiempo (s)",
                      position: "insideBottom",
                      offset: -5,
                    }}
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="torsoLean"
                    stroke="#10b981"
                    name="Torso Lean"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="elbowRight"
                    stroke="#f59e0b"
                    name="Codo Der"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Gráfico NUEVO: Métricas Corporales (solo corporal) */}
          {showBody && body && (
            <div
              style={{
                background: "#f8fafc",
                padding: "20px",
                borderRadius: "12px",
              }}
            >
              <h3 style={{ marginTop: 0, color: "#1e293b" }}>
                🦴 Métricas Corporales
              </h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={bodyData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="metric"
                    tick={{ fontSize: 10 }}
                    angle={-30}
                    textAnchor="end"
                    height={60}
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(value, name, props) => [
                      `${value.toFixed(1)}${props.payload.unit}`,
                      props.payload.metric,
                    ]}
                  />
                  <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]}>
                    {bodyData.map((entry, index) => {
                      const isOutOfRange =
                        (entry.metric === "Torso Lean" && entry.value > 15) ||
                        (entry.metric.includes("Codo") &&
                          (entry.value < 90 || entry.value > 110));
                      return (
                        <Cell
                          key={`cell-${index}`}
                          fill={isOutOfRange ? "#dc2626" : "#10b981"}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* NUEVO: Panel de Métricas Corporales detalladas (solo corporal) */}
        {showBody && body && (
          <div
            style={{
              background: "#f8fafc",
              padding: "20px",
              borderRadius: "12px",
              marginBottom: "20px",
              border: "2px solid #10b981",
            }}
          >
            <h3 style={{ marginTop: 0, color: "#1e293b" }}>
              🦴 Análisis Corporal Detallado
            </h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: "15px",
              }}
            >
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Inclinación Torso
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color: body.torsoLean_mean > 15 ? "#dc2626" : "#10b981",
                  }}
                >
                  {body.torsoLean_mean.toFixed(1)}°
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  {body.torsoLean_mean > 15 ? "⚠️ Inclinado" : "✅ Normal"}
                </div>
              </div>
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Codo Derecho
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color:
                      body.elbow_right_mean < 90 || body.elbow_right_mean > 110
                        ? "#f59e0b"
                        : "#10b981",
                  }}
                >
                  {body.elbow_right_mean.toFixed(0)}°
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Normal: 90-110°
                </div>
              </div>
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Codo Izquierdo
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color:
                      body.elbow_left_mean < 90 || body.elbow_left_mean > 110
                        ? "#f59e0b"
                        : "#10b981",
                  }}
                >
                  {body.elbow_left_mean.toFixed(0)}°
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Normal: 90-110°
                </div>
              </div>
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Alineación Rodillas
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color:
                      Math.abs(body.kneeAlignment_mean - 1) > 0.2
                        ? "#f59e0b"
                        : "#10b981",
                  }}
                >
                  {body.kneeAlignment_mean.toFixed(2)}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Ideal: ~1.0
                </div>
              </div>
            </div>

            {/* Segunda fila */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: "15px",
                marginTop: "15px",
              }}
            >
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Rodilla Derecha
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color: "#10b981",
                  }}
                >
                  {body.knee_right_mean.toFixed(0)}°
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Ángulo flexión
                </div>
              </div>
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Rodilla Izquierda
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color: "#10b981",
                  }}
                >
                  {body.knee_left_mean.toFixed(0)}°
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Ángulo flexión
                </div>
              </div>
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Elevación Hombros
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color:
                      body.shoulderElevation_mean > 0.8 ? "#f59e0b" : "#10b981",
                  }}
                >
                  {body.shoulderElevation_mean.toFixed(2)}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  {body.shoulderElevation_mean > 0.8
                    ? "⚠️ Tensión"
                    : "✅ Relajado"}
                </div>
              </div>
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Asimetría Hombros
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color:
                      posture.risk_assessment.cervical_risk === "ALTO"
                        ? "#dc2626"
                        : "#10b981",
                  }}
                >
                  {posture.risk_assessment.cervical_risk === "ALTO"
                    ? "⚠️"
                    : "✅"}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Estado general
                </div>
              </div>
            </div>

            {/* Interpretación */}
            <div
              style={{
                marginTop: "15px",
                padding: "12px",
                background: "white",
                borderRadius: "8px",
              }}
            >
              <div
                style={{
                  fontSize: "13px",
                  color: "#1e293b",
                  marginBottom: "8px",
                }}
              >
                <strong>Interpretación corporal:</strong>
              </div>
              <div
                style={{
                  fontSize: "12px",
                  color: "#64748b",
                  lineHeight: "1.6",
                }}
              >
                {body.torsoLean_mean > 15 &&
                  "⚠️ Inclinación del torso excesiva. Posible postura cifótica o sedestación incorrecta. "}
                {body.torsoLean_mean <= 15 &&
                  "✅ Inclinación del torso dentro de rangos normales. "}
                {(body.elbow_right_mean < 90 || body.elbow_right_mean > 110) &&
                  "⚠️ Ángulo de codo fuera del rango ergonómico (90-110°). "}
                {body.shoulderElevation_mean > 0.8 &&
                  "⚠️ Elevación de hombros detectada, posible tensión muscular. "}
                {body.shoulderElevation_mean <= 0.8 &&
                  "✅ Hombros relajados sin tensión excesiva. "}
                {Math.abs(body.kneeAlignment_mean - 1) > 0.2 &&
                  "⚠️ Desalineación de rodillas detectada."}
              </div>
            </div>
          </div>
        )}

        {/* Panel de Gaze Tracking (solo facial) */}
        {showFacial && gaze && (
          <div
            style={{
              background: "#f8fafc",
              padding: "20px",
              borderRadius: "12px",
              marginBottom: "20px",
            }}
          >
            <h3 style={{ marginTop: 0, color: "#1e293b" }}>
              👁️ Análisis de Mirada (Gaze Tracking)
            </h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: "15px",
              }}
            >
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Estabilidad
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color: getGazeColor(gaze.stability?.stability_level),
                  }}
                >
                  {gaze.stability?.stability_level || "N/A"}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Score:{" "}
                  {gaze.stability?.stability_score
                    ? (gaze.stability.stability_score * 100).toFixed(0)
                    : 0}
                  %
                </div>
              </div>
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Aversión
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color: getGazeColor(gaze.aversion?.aversion_level),
                  }}
                >
                  {gaze.aversion?.aversion_level || "N/A"}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  {gaze.aversion?.aversion_rate || 0} cambios/seg
                </div>
              </div>
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Fijaciones
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color: "#667eea",
                  }}
                >
                  {gaze.stability?.fixation_count || 0}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Períodos estables
                </div>
              </div>
              <div
                style={{
                  textAlign: "center",
                  padding: "15px",
                  background: "white",
                  borderRadius: "8px",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginBottom: "8px",
                  }}
                >
                  Muestras
                </div>
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: "bold",
                    color: "#64748b",
                  }}
                >
                  {gaze.total_samples || 0}
                </div>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Puntos de iris
                </div>
              </div>
            </div>

            <div
              style={{
                marginTop: "15px",
                padding: "12px",
                background: "white",
                borderRadius: "8px",
              }}
            >
              <div
                style={{
                  fontSize: "13px",
                  color: "#1e293b",
                  marginBottom: "8px",
                }}
              >
                <strong>Interpretación clínica:</strong>
              </div>
              <div
                style={{
                  fontSize: "12px",
                  color: "#64748b",
                  lineHeight: "1.6",
                }}
              >
                {gaze.stability?.stability_level === "ALTA" &&
                  "✅ Mirada estable y enfocada. Indica buena atención visual y concentración sostenida."}
                {gaze.stability?.stability_level === "MEDIA" &&
                  "⚠️ Estabilidad moderada. Posibles distracciones ocasionales durante la evaluación."}
                {gaze.stability?.stability_level === "BAJA" &&
                  "🚨 Mirada inestable. Puede indicar ansiedad, fatiga visual o inquietud cognitiva."}
                {!gaze.stability?.stability_level &&
                  "Sin datos suficientes para análisis de mirada."}
              </div>
            </div>
          </div>
        )}

        {/* Grid de métricas detalladas - Condicionado por modo */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${
              showFacial && showBody ? 4 : showFacial ? 3 : showBody ? 3 : 2
            }, 1fr)`,
            gap: "20px",
            marginBottom: "20px",
          }}
        >
          {/* 🦴 Postura Cervical - SOLO si hay datos posturales reales */}
          {(showBody || (posture && posture.forward_head_angle_mean !== 0)) && (
            <div
              style={{
                background: "#f8fafc",
                padding: "20px",
                borderRadius: "12px",
              }}
            >
              <h3 style={{ marginTop: 0, color: "#1e293b" }}>
                {showFacial && !showBody
                  ? "🦴 Postura Cervical"
                  : "🦴 Análisis Postural"}
              </h3>
              <div style={{ fontSize: "13px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Forward Head:</span>
                  <strong>{posture.forward_head_angle_mean.toFixed(1)}°</strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Inclinación Media:</span>
                  <strong>{posture.head_tilt_mean.toFixed(1)}°</strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Varianza Cabeza:</span>
                  <strong>{posture.head_movement_variance.toFixed(2)}</strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Agitación:</span>
                  <strong>{posture.risk_assessment.movement_agitation}</strong>
                </div>
                <div
                  style={{
                    marginTop: "15px",
                    padding: "10px",
                    background: getRiskColor(
                      posture.risk_assessment.cervical_risk,
                    ),
                    color: "white",
                    borderRadius: "6px",
                    textAlign: "center",
                    fontWeight: "bold",
                  }}
                >
                  Riesgo Cervical: {posture.risk_assessment.cervical_risk}
                </div>
              </div>
            </div>
          )}

          {/* 👁️ Facial (solo si showFacial) */}
          {showFacial && (
            <div
              style={{
                background: "#f8fafc",
                padding: "20px",
                borderRadius: "12px",
              }}
            >
              <h3 style={{ marginTop: 0, color: "#1e293b" }}>
                👁️ Análisis Facial
              </h3>
              <div style={{ fontSize: "13px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Parpadeos:</span>
                  <strong>
                    {facial.blink_count} ({facial.blink_rate_per_minute}/min)
                  </strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Sonrisa Media:</span>
                  <strong>{(facial.smile_mean * 100).toFixed(1)}%</strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Tensión Cejas:</span>
                  <strong>
                    {(facial.brow_tension_mean * 100).toFixed(1)}%
                  </strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Apertura Boca:</span>
                  <strong>{(facial.mouth_open_mean * 100).toFixed(1)}%</strong>
                </div>
                {action_units && (
                  <div
                    style={{
                      borderTop: "1px solid #e2e8f0",
                      margin: "10px 0",
                      paddingTop: "10px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: "8px",
                      }}
                    >
                      <span>Duchenne:</span>
                      <strong>
                        {(action_units.DuchenneSmile_mean * 100).toFixed(0)}%
                      </strong>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: "8px",
                      }}
                    >
                      <span>Tensión Facial:</span>
                      <strong>
                        {(action_units.FrownTension_mean * 100).toFixed(0)}%
                      </strong>
                    </div>
                  </div>
                )}
                <div
                  style={{
                    marginTop: "10px",
                    padding: "8px",
                    background:
                      facial.indicators.visual_fatigue === "POSIBLE"
                        ? "#f59e0b"
                        : "#10b981",
                    color: "white",
                    borderRadius: "6px",
                    textAlign: "center",
                    fontWeight: "bold",
                    fontSize: "12px",
                  }}
                >
                  Fatiga Visual: {facial.indicators.visual_fatigue}
                </div>
              </div>
            </div>
          )}

          {/* 🪞 Simetría (solo facial) */}
          {showFacial && (
            <div
              style={{
                background: "#f8fafc",
                padding: "20px",
                borderRadius: "12px",
              }}
            >
              <h3 style={{ marginTop: 0, color: "#1e293b" }}>
                🪞 Simetría Facial
              </h3>
              <div style={{ fontSize: "13px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Score Global:</span>
                  <strong
                    style={{
                      color:
                        facial.symmetry_mean > 0.85 ? "#10b981" : "#f59e0b",
                    }}
                  >
                    {(facial.symmetry_mean * 100).toFixed(1)}%
                  </strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Varianza:</span>
                  <strong>
                    {(facial.symmetry_variance * 100).toFixed(2)}%
                  </strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Nivel:</span>
                  <strong>{facial.indicators.facial_symmetry}</strong>
                </div>
                <div
                  style={{
                    marginTop: "15px",
                    padding: "10px",
                    background:
                      facial.symmetry_mean > 0.85
                        ? "#10b981"
                        : facial.symmetry_mean > 0.7
                          ? "#3b82f6"
                          : "#f59e0b",
                    color: "white",
                    borderRadius: "6px",
                    textAlign: "center",
                    fontWeight: "bold",
                  }}
                >
                  {facial.symmetry_mean > 0.85
                    ? "✅ Simetría Excelente"
                    : facial.symmetry_mean > 0.7
                      ? "👍 Simetría Buena"
                      : "⚠️ Asimetría Notable"}
                </div>
              </div>
            </div>
          )}

          {/* 🦴 Corporal (solo corporal/ambos) */}
          {showBody && body && (
            <div
              style={{
                background: "#f8fafc",
                padding: "20px",
                borderRadius: "12px",
              }}
            >
              <h3 style={{ marginTop: 0, color: "#1e293b" }}>
                🦴 Análisis Corporal
              </h3>
              <div style={{ fontSize: "13px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Torso Lean:</span>
                  <strong
                    style={{
                      color: body.torsoLean_mean > 15 ? "#dc2626" : "#10b981",
                    }}
                  >
                    {body.torsoLean_mean.toFixed(1)}°
                  </strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Codo Der:</span>
                  <strong>{body.elbow_right_mean.toFixed(0)}°</strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Codo Izq:</span>
                  <strong>{body.elbow_left_mean.toFixed(0)}°</strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Rodillas:</span>
                  <strong>{body.kneeAlignment_mean.toFixed(2)}</strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Elevación Hombros:</span>
                  <strong>{body.shoulderElevation_mean.toFixed(2)}</strong>
                </div>
                <div
                  style={{
                    marginTop: "15px",
                    padding: "10px",
                    background:
                      body.torsoLean_mean > 15 ? "#dc2626" : "#10b981",
                    color: "white",
                    borderRadius: "6px",
                    textAlign: "center",
                    fontWeight: "bold",
                  }}
                >
                  {body.torsoLean_mean > 15
                    ? "⚠️ Postura Inclinada"
                    : "✅ Postura Erguida"}
                </div>
              </div>
            </div>
          )}

          {/* ✅ Calidad (siempre visible) */}
          <div
            style={{
              background: "#f8fafc",
              padding: "20px",
              borderRadius: "12px",
            }}
          >
            <h3 style={{ marginTop: 0, color: "#1e293b" }}>
              ✅ Calidad de Captura
            </h3>
            <div style={{ fontSize: "13px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "10px",
                }}
              >
                <span>Frames Totales:</span>
                <strong>{quality.total_frames}</strong>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "10px",
                }}
              >
                <span>Faces Válidas:</span>
                <strong>{quality.valid_frames}</strong>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "10px",
                }}
              >
                <span>Tasa Detección:</span>
                <strong>
                  {(quality.face_detection_rate * 100).toFixed(1)}%
                </strong>
              </div>
              {showFacial && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "10px",
                  }}
                >
                  <span>Emociones Distintas:</span>
                  <strong>{emotional.variability}</strong>
                </div>
              )}
              <div
                style={{
                  marginTop: "15px",
                  padding: "10px",
                  background:
                    quality.capture_quality === "EXCELENTE"
                      ? "#10b981"
                      : quality.capture_quality === "BUENA"
                        ? "#3b82f6"
                        : "#f59e0b",
                  color: "white",
                  borderRadius: "6px",
                  textAlign: "center",
                  fontWeight: "bold",
                }}
              >
                {quality.capture_quality}
              </div>
            </div>
          </div>
        </div>

        {/* Recomendaciones */}
        <div
          style={{
            background: "#f0f9ff",
            padding: "20px",
            borderRadius: "12px",
            border: "1px solid #bae6fd",
          }}
        >
          <h3 style={{ marginTop: 0, color: "#075985" }}>
            💡 Recomendaciones inferidas
          </h3>
          <ul
            style={{
              margin: 0,
              paddingLeft: "20px",
              color: "#0c4a6e",
              lineHeight: "1.8",
            }}
          >
            {posture.risk_assessment.cervical_risk === "ALTO" && (
              <li>
                ⚠️ <strong>Alto riesgo cervical.</strong> Ajustar ergonomía del
                puesto de trabajo y considerar evaluación fisioterapéutica.
              </li>
            )}
            {posture.risk_assessment.cervical_risk === "MEDIO" && (
              <li>
                ⚠️ <strong>Riesgo cervical moderado.</strong> Revisar altura del
                monitor y posición de la silla.
              </li>
            )}
            {showFacial && facial.indicators.visual_fatigue === "POSIBLE" && (
              <li>
                👁️ <strong>Posible fatiga visual.</strong> Aplicar regla
                20-20-20 (cada 20 min, mirar 20 segundos a 20 pies).
              </li>
            )}
            {showFacial && facial.indicators.stress_tension === "ELEVADA" && (
              <li>
                😰 <strong>Tensión facial elevada.</strong> Recomendar técnicas
                de relajación muscular progresiva.
              </li>
            )}
            {showBody && body?.torsoLean_mean > 15 && (
              <li>
                🧍 <strong>Inclinación del torso excesiva.</strong> Revisar
                posición de la silla y soporte lumbar.
              </li>
            )}
            {showBody && body?.shoulderElevation_mean > 0.8 && (
              <li>
                💪 <strong>Hombros elevados (tensión).</strong> Realizar
                estiramientos de trapecio y ejercicios de relajación.
              </li>
            )}
            {posture.risk_assessment.movement_agitation === "ALTO" && (
              <li>
                🔄 <strong>Alta agitación motora.</strong> Posible indicador de
                ansiedad o incomodidad física.
              </li>
            )}
            {showFacial && gaze?.stability?.stability_level === "BAJA" && (
              <li>
                👁️ <strong>Mirada inestable.</strong> Puede indicar ansiedad,
                déficit atencional o fatiga cognitiva.
              </li>
            )}
            {showFacial && gaze?.aversion?.aversion_level === "ALTA" && (
              <li>
                ↔️ <strong>Frecuente aversión de mirada.</strong> Posible
                incomodidad social o exploración ambiental aumentada.
              </li>
            )}
            {showFacial && action_units?.FrownTension_mean > 0.5 && (
              <li>
                😠 <strong>Alta tensión facial.</strong> Combinación de fruncir
                cejas + tensión mandibular. Evaluar estrés laboral.
              </li>
            )}
            {showFacial && action_units?.DuchenneSmile_mean > 0.5 && (
              <li>
                😊 <strong>Sonrisa Duchenne presente.</strong> Indica afecto
                positivo genuino y bienestar emocional.
              </li>
            )}
            {showFacial && facial.symmetry_mean < 0.7 && (
              <li>
                🪞 <strong>Asimetría facial notable.</strong> Considerar
                evaluación clínica si hay preocupación estética o funcional.
              </li>
            )}
            {showFacial && emotional.predominant === "sad" && (
              <li>
                😔 <strong>Estado emocional triste predominante.</strong>{" "}
                Considerar seguimiento psicológico profesional.
              </li>
            )}
            {showFacial && emotional.predominant === "angry" && (
              <li>
                😠 <strong>Estado emocional enojado predominante.</strong>{" "}
                Posible indicador de estrés laboral o frustración.
              </li>
            )}
            {quality.capture_quality === "REGULAR" && (
              <li>
                ⚠️ <strong>Calidad de captura regular.</strong> Mejorar
                iluminación y posición de cámara para próximos análisis.
              </li>
            )}
            {posture.risk_assessment.cervical_risk === "BAJO" &&
              (!showFacial || facial.indicators.visual_fatigue === "NORMAL") &&
              (!showFacial || gaze?.stability?.stability_level !== "BAJA") &&
              (!showFacial || emotional.predominant !== "sad") &&
              (!showFacial || emotional.predominant !== "angry") &&
              (!showBody || body?.torsoLean_mean <= 15) && (
                <li>
                  ✅ <strong>Estado general saludable.</strong> Mantener hábitos
                  actuales de postura, descanso y bienestar emocional.
                </li>
              )}
          </ul>
        </div>
      </div>
    </div>
  );
};

<style>{`
  @keyframes float {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-10px); }
  }
`}</style>;
export default SessionDashboard;
