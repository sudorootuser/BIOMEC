import { useState } from "react";

const metricsInfo = {
  facial: [
    {
      name: "AU01 - Cejas Internas",
      description:
        "Elevación de la parte interna de las cejas. Indica sorpresa, tristeza o preocupación.",
      normal: "0-20%",
      icon: "🤨",
      clinical: "Activo en sorpresa (↑), tristeza (↑↑), preocupación",
    },
    {
      name: "AU04 - Fruncir Cejas",
      description:
        "Ceño fruncido. Indica concentración, enojo, confusión o tensión.",
      normal: "0-30%",
      icon: "😠",
      clinical: "Activo en enojo (↑↑), concentración (↑), dolor",
    },
    {
      name: "AU06 - Mejillas (Duchenne)",
      description:
        "Elevación de mejillas que arruga los ojos. Componente clave de la sonrisa GENUINA.",
      normal: "Variable",
      icon: "😊",
      clinical: "Solo activo en sonrisas auténticas, no sociales",
    },
    {
      name: "AU12 - Sonrisa",
      description:
        "Elevación de las comisuras labiales. Indica felicidad o afecto positivo.",
      normal: "Variable",
      icon: "🙂",
      clinical: "Presente en sonrisas sociales y genuinas",
    },
    {
      name: "AU15 - Comisuras Caídas",
      description:
        "Comisuras de los labios hacia abajo. Indica tristeza o decepción.",
      normal: "0-20%",
      icon: "😔",
      clinical: "Indicador clave de tristeza y decepción",
    },
    {
      name: "AU17 - Mentón Elevado",
      description:
        "Elevación del mentón. Indica duda, desagrado o tensión mandibular.",
      normal: "0-25%",
      icon: "🤔",
      clinical: "Activo en desagrado, duda, tensión mandibular",
    },
    {
      name: "Sonrisa Duchenne",
      description:
        "Sonrisa genuina que activa ojos (AU06) + boca (AU12). Indica afecto positivo auténtico.",
      normal: "Variable",
      icon: "😁",
      clinical: "Diferencia sonrisas reales de forzadas/sociales",
    },
    {
      name: "Simetría Facial",
      description:
        "Comparación bilateral del rostro en 8 regiones. >75% es normal, >85% excelente.",
      normal: "> 75%",
      icon: "🪞",
      clinical:
        "Asimetrías pueden indicar fatiga, problemas neurológicos o parálisis",
    },
  ],
  gaze: [
    {
      name: "Estabilidad de Mirada",
      description:
        "Qué tan fija está la mirada. ALTA = concentración; BAJA = ansiedad/distracción.",
      normal: "ALTA (>80%)",
      icon: "🎯",
      clinical: "Inestabilidad sugiere ansiedad, TDAH o fatiga cognitiva",
    },
    {
      name: "Aversión de Mirada",
      description:
        "Frecuencia de cambios bruscos de dirección. ALTA = incomodidad o exploración.",
      normal: "BAJA (<1/s)",
      icon: "↔️",
      clinical: "Aversión alta sugiere incomodidad social o ansiedad",
    },
    {
      name: "Fijaciones",
      description:
        "Períodos donde la mirada permanece estable. Indica atención sostenida.",
      normal: "3-8 por captura",
      icon: "📍",
      clinical: "Pocas fijaciones = dificultad de concentración",
    },
    {
      name: "Tasa de Parpadeo",
      description:
        "Parpadeos por minuto. Normal: 15-20/min. >25 puede indicar fatiga visual o ansiedad.",
      normal: "15-20/min",
      icon: "👁️",
      clinical: ">25/min: fatiga/ansiedad. <10/min: concentración excesiva",
    },
  ],
  posture: [
    {
      name: "Inclinación Lateral",
      description:
        "Grados de inclinación de la cabeza hacia los lados. >5° indica desbalance muscular.",
      normal: "-5° a +5°",
      icon: "↕️",
      clinical: "Inclinación persistente sugiere tortícolis o desbalance",
    },
    {
      name: "Forward Head (Cabeza Adelantada)",
      description:
        "Ángulo de proyección de cabeza hacia adelante. Principal causa de dolor cervical.",
      normal: "< 10°",
      icon: "📏",
      clinical: ">15°: alto riesgo cervical. 10-15°: moderado. <10°: normal",
    },
    {
      name: "Asimetría de Hombros",
      description:
        "Diferencia de altura entre hombros. Indica desbalance muscular o escoliosis leve.",
      normal: "< 0.03",
      icon: "⚖️",
      clinical: ">0.05 sugiere desbalance muscular significativo",
    },
    {
      name: "Varianza de Movimiento",
      description:
        "Cuánto se mueve la cabeza durante la captura. ALTA = inquietud; BAJA = rigidez.",
      normal: "< 20",
      icon: "🔄",
      clinical: ">50: alta agitación (ansiedad). <5: rigidez (tensión)",
    },
  ],
  body: [
    {
      name: "Inclinación del Torso",
      description: "Ángulo de inclinación del tronco respecto a la vertical.",
      normal: "< 15°",
      icon: "🧍",
      clinical: ">15° sugiere postura cifótica o sedestación incorrecta",
    },
    {
      name: "Ángulo del Codo",
      description: "Flexión del codo. Importante para ergonomía en escritorio.",
      normal: "90-110°",
      icon: "💪",
      clinical: "Fuera de rango indica mala postura de brazos",
    },
    {
      name: "Elevación de Hombros",
      description:
        "Distancia hombro-oreja. Menor distancia = hombros elevados (tensión).",
      normal: "< 0.8",
      icon: "🤷",
      clinical: ">0.8 indica tensión muscular en trapecio",
    },
    {
      name: "Alineación de Rodillas",
      description:
        "Simetría entre rodillas respecto a caderas. Ratio ideal ~1.0.",
      normal: "0.9-1.1",
      icon: "🦵",
      clinical: "Desalineación indica problemas posturales en piernas",
    },
  ],
  interpretation: [
    {
      name: "Alegría Genuina",
      description:
        "Sonrisa Duchenne (ojos + boca). Indica afecto positivo auténtico.",
      icon: "😊",
      signals: "AU06 alto + AU12 alto",
    },
    {
      name: "Sonrisa Social",
      description:
        "Sonrisa de cortesía sin participación ocular. Posible máscara social.",
      icon: "🙂",
      signals: "AU12 alto + AU06 bajo",
    },
    {
      name: "Tristeza",
      description: "Comisuras caídas + baja expresividad general.",
      icon: "😔",
      signals: "AU15 activo + baja variabilidad",
    },
    {
      name: "Ansiedad",
      description: "Mirada inestable + tensión facial + parpadeo excesivo.",
      icon: "😨",
      signals: "Gaze inestable + AU04 + parpadeo >25/min",
    },
    {
      name: "Afecto Plano",
      description:
        "Baja expresividad facial general. Posible fatiga emocional.",
      icon: "😶",
      signals: "Todas las AUs < 20%",
    },
  ],
};

const MetricLegend = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("facial");

  const tabs = [
    { id: "facial", label: "👤 Facial", icon: "👤" },
    { id: "gaze", label: "👁️ Mirada", icon: "👁️" },
    { id: "posture", label: "🦴 Postura", icon: "🦴" },
    { id: "body", label: "🧍 Corporal", icon: "🧍" },
    { id: "interpretation", label: "🧠 Interpretación", icon: "🧠" },
  ];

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
          transition: "transform 0.2s ease",
        }}
        onMouseEnter={(e) => (e.target.style.transform = "scale(1.1)")}
        onMouseLeave={(e) => (e.target.style.transform = "scale(1)")}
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
            width: "420px",
            maxHeight: "700px",
            background: "white",
            borderRadius: "16px",
            boxShadow: "0 10px 40px rgba(0,0,0,0.3)",
            zIndex: 1000,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            animation: "slideUp 0.3s ease",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "20px",
              background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
              color: "white",
            }}
          >
            <h3 style={{ margin: 0, fontSize: "18px" }}>
              📖 Guía de Métricas Biométricas
            </h3>
            <p style={{ margin: "6px 0 0 0", fontSize: "12px", opacity: 0.95 }}>
              Interpretación clínica de cada indicador
            </p>
          </div>

          {/* Tabs */}
          <div
            style={{
              display: "flex",
              borderBottom: "1px solid #e2e8f0",
              background: "#f8fafc",
            }}
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  flex: 1,
                  padding: "12px 8px",
                  background: activeTab === tab.id ? "white" : "transparent",
                  border: "none",
                  borderBottom:
                    activeTab === tab.id
                      ? "3px solid #667eea"
                      : "3px solid transparent",
                  cursor: "pointer",
                  fontSize: "12px",
                  fontWeight: activeTab === tab.id ? "bold" : "normal",
                  color: activeTab === tab.id ? "#667eea" : "#64748b",
                  transition: "all 0.2s ease",
                }}
              >
                {tab.icon}
                <div style={{ fontSize: "10px", marginTop: "2px" }}>
                  {tab.label.split(" ")[1]}
                </div>
              </button>
            ))}
          </div>

          {/* Contenido */}
          <div
            style={{
              overflowY: "auto",
              padding: "16px",
              flex: 1,
            }}
          >
            {metricsInfo[activeTab].map((metric, idx) => (
              <div
                key={idx}
                style={{
                  padding: "14px",
                  marginBottom: "12px",
                  background: "#f8fafc",
                  borderRadius: "10px",
                  borderLeft: "4px solid #667eea",
                  transition: "all 0.2s ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "#eff6ff";
                  e.currentTarget.style.transform = "translateX(4px)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "#f8fafc";
                  e.currentTarget.style.transform = "translateX(0)";
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    marginBottom: "6px",
                  }}
                >
                  <span style={{ fontSize: "22px" }}>{metric.icon}</span>
                  <strong
                    style={{ color: "#1e293b", fontSize: "14px", flex: 1 }}
                  >
                    {metric.name}
                  </strong>
                  {metric.normal && (
                    <span
                      style={{
                        fontSize: "10px",
                        padding: "3px 8px",
                        background: "#dcfce7",
                        color: "#166534",
                        borderRadius: "4px",
                        fontWeight: "bold",
                        whiteSpace: "nowrap",
                      }}
                    >
                      Normal: {metric.normal}
                    </span>
                  )}
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: "#475569",
                    lineHeight: "1.5",
                    marginBottom: "6px",
                  }}
                >
                  {metric.description}
                </div>
                {metric.clinical && (
                  <div
                    style={{
                      fontSize: "11px",
                      color: "#667eea",
                      fontStyle: "italic",
                      padding: "6px 8px",
                      background: "#eff6ff",
                      borderRadius: "6px",
                      marginTop: "8px",
                    }}
                  >
                    🏥 {metric.clinical}
                  </div>
                )}
                {metric.signals && (
                  <div
                    style={{
                      fontSize: "11px",
                      color: "#764ba2",
                      padding: "6px 8px",
                      background: "#faf5ff",
                      borderRadius: "6px",
                      marginTop: "8px",
                    }}
                  >
                    📊 Señales: {metric.signals}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Footer */}
          <div
            style={{
              padding: "12px 16px",
              background: "#f1f5f9",
              borderTop: "1px solid #e2e8f0",
              fontSize: "11px",
              color: "#64748b",
              textAlign: "center",
            }}
          >
            💡 Basado en FACS (Facial Action Coding System) y validación clínica
          </div>
        </div>
      )}

      <style>{`
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </>
  );
};

export default MetricLegend;
