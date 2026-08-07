import { useState } from "react";

const metricsInfo = {
  facial: [
    {
      name: "AU01",
      label: "Cejas Internas",
      description:
        "Elevación de la parte interna de las cejas. Indica sorpresa, tristeza o preocupación.",
      normal: "0-20%",
      icon: "🤨",
    },
    {
      name: "AU04",
      label: "Fruncir Cejas",
      description:
        "Ceño fruncido. Indica concentración, enojo, confusión o tensión.",
      normal: "0-30%",
      icon: "😠",
    },
    {
      name: "AU06",
      label: "Mejillas (Duchenne)",
      description:
        "Elevación de mejillas. Componente clave de la sonrisa genuina.",
      normal: "Variable",
      icon: "😊",
    },
    {
      name: "AU12",
      label: "Sonrisa",
      description:
        "Elevación de las comisuras labiales. Indica felicidad o afecto positivo.",
      normal: "Variable",
      icon: "🙂",
    },
    {
      name: "AU15",
      label: "Comisuras Caídas",
      description:
        "Comisuras de los labios hacia abajo. Indica tristeza o decepción.",
      normal: "0-20%",
      icon: "😔",
    },
    {
      name: "AU17",
      label: "Mentón Elevado",
      description:
        "Elevación del mentón. Indica duda, desagrado o tensión mandibular.",
      normal: "0-25%",
      icon: "🤔",
    },
    {
      name: "Simetría",
      label: "Simetría Facial",
      description:
        "Comparación bilateral del rostro. >75% es normal, >85% es excelente.",
      normal: "> 75%",
      icon: "🪞",
    },
    {
      name: "Gaze",
      label: "Dirección de Mirada",
      description:
        "Posición del iris. ALTA estabilidad = concentración; BAJA = ansiedad/distraibilidad.",
      normal: "ALTA",
      icon: "👁️",
    },
  ],
  posture: [
    {
      name: "Cabeza °",
      label: "Inclinación Lateral",
      description:
        "Grados de inclinación de la cabeza hacia los lados. >5° indica desbalance.",
      normal: "-5° a +5°",
      icon: "↕️",
    },
    {
      name: "Forward Head",
      label: "Cabeza Adelantada",
      description:
        "Ángulo de proyección de cabeza hacia adelante. Causa de dolor cervical.",
      normal: "< 10°",
      icon: "📏",
    },
    {
      name: "Hombros",
      label: "Asimetría de Hombros",
      description:
        "Diferencia de altura entre hombros. Indica desbalance muscular.",
      normal: "< 0.03",
      icon: "⚖️",
    },
    {
      name: "Parpadeos",
      label: "Tasa de Parpadeo",
      description:
        "Parpadeos por minuto. Normal: 15-20/min. >25 puede indicar fatiga visual.",
      normal: "15-20/min",
      icon: "👁️",
    },
    {
      name: "Sonrisa Duchenne",
      label: "Sonrisa Genuina",
      description:
        "Sonrisa que activa ojos + boca (AU06 + AU12). Indica afecto positivo real.",
      normal: "Variable",
      icon: "😁",
    },
  ],
  corporal: [
    {
      name: "Codo °",
      label: "Ángulo del Codo",
      description:
        "Flexión/extensión del codo. Útil para evaluar postura de brazos en escritorio.",
      normal: "90-110°",
      icon: "💪",
    },
    {
      name: "Torso Lean",
      label: "Inclinación del Torso",
      description:
        "Ángulo de inclinación del tronco. >15° hacia adelante indica mala postura.",
      normal: "< 15°",
      icon: "🧍",
    },
    {
      name: "Mov. Manos",
      label: "Movimiento de Manos",
      description:
        "Varianza del movimiento de manos. Alto = nerviosismo/inquietud motora.",
      normal: "Bajo",
      icon: "✋",
    },
    {
      name: "Rodillas",
      label: "Alineación de Rodillas",
      description:
        "Simetría entre rodillas. Indica postura de piernas y posibles problemas.",
      normal: "Simétricas",
      icon: "🦵",
    },
  ],
};

const MetricLegend = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("facial");

  return (
    <>
      {/* Botón flotante */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          position: "fixed",
          bottom: "20px",
          right: "20px",
          width: "56px",
          height: "56px",
          borderRadius: "50%",
          background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
          color: "white",
          border: "none",
          fontSize: "24px",
          fontWeight: "bold",
          cursor: "pointer",
          boxShadow: "0 4px 20px rgba(102, 126, 234, 0.4)",
          zIndex: 1000,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        title="Guía de métricas"
      >
        {isOpen ? "✕" : "?"}
      </button>

      {/* Panel desplegable */}
      {isOpen && (
        <div
          style={{
            position: "fixed",
            bottom: "90px",
            right: "20px",
            width: "380px",
            maxHeight: "600px",
            background: "white",
            borderRadius: "12px",
            boxShadow: "0 10px 40px rgba(0,0,0,0.2)",
            zIndex: 1000,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "16px",
              background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
              color: "white",
            }}
          >
            <h3 style={{ margin: 0, fontSize: "16px" }}>📖 Guía de Métricas</h3>
            <p style={{ margin: "4px 0 0 0", fontSize: "12px", opacity: 0.9 }}>
              Significado de cada indicador
            </p>
          </div>

          {/* Tabs */}
          <div
            style={{
              display: "flex",
              borderBottom: "1px solid #e2e8f0",
            }}
          >
            {[
              { id: "facial", label: "👤 Facial" },
              { id: "posture", label: "🦴 Postura" },
              { id: "corporal", label: "🧍 Corporal" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  flex: 1,
                  padding: "12px",
                  background: activeTab === tab.id ? "#f8fafc" : "white",
                  border: "none",
                  borderBottom:
                    activeTab === tab.id
                      ? "2px solid #667eea"
                      : "2px solid transparent",
                  cursor: "pointer",
                  fontSize: "13px",
                  fontWeight: activeTab === tab.id ? "bold" : "normal",
                  color: activeTab === tab.id ? "#667eea" : "#64748b",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Contenido */}
          <div
            style={{
              overflowY: "auto",
              padding: "12px",
            }}
          >
            {metricsInfo[activeTab].map((metric, idx) => (
              <div
                key={idx}
                style={{
                  padding: "12px",
                  marginBottom: "8px",
                  background: "#f8fafc",
                  borderRadius: "8px",
                  borderLeft: "3px solid #667eea",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginBottom: "4px",
                  }}
                >
                  <span style={{ fontSize: "18px" }}>{metric.icon}</span>
                  <strong style={{ color: "#1e293b", fontSize: "14px" }}>
                    {metric.name}
                  </strong>
                  <span
                    style={{
                      marginLeft: "auto",
                      fontSize: "11px",
                      padding: "2px 8px",
                      background: "#dcfce7",
                      color: "#166534",
                      borderRadius: "4px",
                      fontWeight: "bold",
                    }}
                  >
                    Normal: {metric.normal}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    lineHeight: "1.5",
                  }}
                >
                  <strong>{metric.label}:</strong> {metric.description}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
};

export default MetricLegend;
