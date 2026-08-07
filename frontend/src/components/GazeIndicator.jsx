import { useEffect, useState } from "react";

const GazeIndicator = ({ gazeData, size = 200 }) => {
  const [animatedDirection, setAnimatedDirection] = useState("center");

  const stability = gazeData?.stability?.stability_level || "N/A";
  const aversion = gazeData?.aversion?.aversion_level || "N/A";
  const stabilityScore = gazeData?.stability?.stability_score || 0;
  const aversionRate = gazeData?.aversion?.aversion_rate || 0;

  // Determinar dirección de mirada (simplificado para demo)
  // En un caso real, se calcularía desde los datos del iris
  const gazeDirection = "center"; // Por ahora usamos center

  const directionMap = {
    center: { x: 0, y: 0, label: "Centro", emoji: "◉" },
    left: { x: -1, y: 0, label: "Izquierda", emoji: "←" },
    right: { x: 1, y: 0, label: "Derecha", emoji: "→" },
    up: { x: 0, y: -1, label: "Arriba", emoji: "↑" },
    down: { x: 0, y: 1, label: "Abajo", emoji: "↓" },
    up_left: { x: -1, y: -1, label: "Arriba-Izquierda", emoji: "↖" },
    up_right: { x: 1, y: -1, label: "Arriba-Derecha", emoji: "↗" },
    down_left: { x: -1, y: 1, label: "Abajo-Izquierda", emoji: "↙" },
    down_right: { x: 1, y: 1, label: "Abajo-Derecha", emoji: "↘" },
  };

  const currentDirection =
    directionMap[gazeDirection] || directionMap["center"];

  // Colores según estabilidad
  const stabilityColors = {
    ALTA: "#10b981",
    MEDIA: "#f59e0b",
    BAJA: "#dc2626",
    "N/A": "#64748b",
  };

  const stabilityColor = stabilityColors[stability] || "#64748b";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "20px",
        padding: "20px",
      }}
    >
      {/* Indicador Visual de Dirección */}
      <div
        style={{
          position: "relative",
          width: size,
          height: size,
          borderRadius: "50%",
          background: "linear-gradient(145deg, #f0f9ff 0%, #e0f2fe 100%)",
          border: "3px solid #bae6fd",
          boxShadow:
            "inset 0 4px 12px rgba(0,0,0,0.1), 0 4px 20px rgba(59, 130, 246, 0.2)",
        }}
      >
        {/* Líneas guía */}
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "10%",
            right: "10%",
            height: "1px",
            background: "#bae6fd",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "10%",
            bottom: "10%",
            width: "1px",
            background: "#bae6fd",
          }}
        />

        {/* Flechas direccionales */}
        {Object.entries(directionMap).map(([key, dir]) => {
          const isActive = gazeDirection === key;
          const offsetX = dir.x * 40;
          const offsetY = dir.y * 40;

          return (
            <div
              key={key}
              style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: `translate(calc(-50% + ${offsetX}%), calc(-50% + ${offsetY}%))`,
                fontSize: "24px",
                fontWeight: "bold",
                color: isActive ? "#3b82f6" : "#94a3b8",
                transition: "all 0.3s ease",
                textShadow: isActive
                  ? "0 0 10px rgba(59, 130, 246, 0.5)"
                  : "none",
              }}
            >
              {dir.emoji}
            </div>
          );
        })}

        {/* Círculo central (pupila) */}
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: `translate(-50%, -50%) translate(${currentDirection.x * 20}px, ${currentDirection.y * 20}px)`,
            width: "40px",
            height: "40px",
            borderRadius: "50%",
            background: "radial-gradient(circle, #1e293b 0%, #334155 100%)",
            boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
            transition: "all 0.5s ease",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontSize: "20px",
          }}
        >
          👁️
        </div>
      </div>

      {/* Información de la mirada */}
      <div style={{ textAlign: "center" }}>
        <div
          style={{
            fontSize: "18px",
            fontWeight: "bold",
            color: "#1e293b",
            marginBottom: "8px",
          }}
        >
          {currentDirection.emoji} Mirando: {currentDirection.label}
        </div>

        {/* Barra de estabilidad */}
        <div style={{ marginBottom: "12px" }}>
          <div
            style={{ fontSize: "12px", color: "#64748b", marginBottom: "4px" }}
          >
            Estabilidad: {stability}
          </div>
          <div
            style={{
              width: "100%",
              height: "12px",
              background: "#e2e8f0",
              borderRadius: "6px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${stabilityScore * 100}%`,
                height: "100%",
                background: stabilityColor,
                transition: "width 0.5s ease",
              }}
            />
          </div>
        </div>

        {/* Tasa de aversión */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: "20px",
            fontSize: "13px",
            color: "#64748b",
          }}
        >
          <div>
            <span style={{ fontWeight: "bold" }}>Aversión:</span> {aversionRate}{" "}
            cambios/s
          </div>
          <div>
            <span style={{ fontWeight: "bold" }}>Nivel:</span> {aversion}
          </div>
        </div>
      </div>

      {/* Interpretación de la mirada */}
      <div
        style={{
          marginTop: "10px",
          padding: "12px",
          background:
            stability === "ALTA"
              ? "#dcfce7"
              : stability === "BAJA"
                ? "#fee2e2"
                : "#fef3c7",
          borderRadius: "8px",
          fontSize: "13px",
          color:
            stability === "ALTA"
              ? "#166534"
              : stability === "BAJA"
                ? "#991b1b"
                : "#92400e",
          textAlign: "center",
        }}
      >
        {stability === "ALTA" &&
          "✅ Mirada estable y enfocada. Buena atención visual."}
        {stability === "MEDIA" &&
          "⚠️ Estabilidad moderada. Distracciones ocasionales."}
        {stability === "BAJA" &&
          "🚨 Mirada inestable. Posible ansiedad o fatiga visual."}
        {stability === "N/A" && "ℹ️ Sin datos suficientes de mirada."}
      </div>
    </div>
  );
};

export default GazeIndicator;
