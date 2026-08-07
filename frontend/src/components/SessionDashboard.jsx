import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  BarChart, Bar, PieChart, Pie, Cell, ResponsiveContainer 
} from 'recharts';

const SessionDashboard = ({ session, onClose }) => {
  if (!session || !session.summary_metrics) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>
        No hay datos de métricas disponibles para esta sesión.
      </div>
    );
  }

  const { summary_metrics, raw_frames, createdAt } = session;
  const { posture, facial, emotional, quality } = summary_metrics;

  // Preparar datos para gráficos
  const emotionData = emotional.distribution 
    ? Object.entries(emotional.distribution).map(([emotion, value]) => ({
        emotion: emotion.charAt(0).toUpperCase() + emotion.slice(1),
        value: parseFloat((value * 100).toFixed(1))
      })).sort((a, b) => b.value - a.value)
    : [];

  // Datos temporales de inclinación de cabeza
  const headTiltData = raw_frames
    .filter(f => f.mediapipe?.postureMetrics?.headTilt !== undefined)
    .map((frame, index) => ({
      time: ((frame.timestamp - raw_frames[0].timestamp) / 1000).toFixed(1),
      tilt: frame.mediapipe.postureMetrics.headTilt,
      forwardHead: frame.mediapipe.postureMetrics.forwardHeadAngle
    }));

  // Colores para emociones
  const emotionColors = {
    Neutral: '#64748b',
    Happy: '#10b981',
    Sad: '#3b82f6',
    Angry: '#dc2626',
    Fearful: '#f59e0b',
    Disgusted: '#7c3aed',
    Surprised: '#ec4899'
  };

  // Determinar color de riesgo
  const getRiskColor = (risk) => {
    if (risk === 'ALTO') return '#dc2626';
    if (risk === 'MEDIO') return '#f59e0b';
    return '#10b981';
  };

  return (
    <div style={{ 
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0,0,0,0.8)',
      zIndex: 1000,
      overflowY: 'auto',
      padding: '20px'
    }}>
      <div style={{
        maxWidth: '1200px',
        margin: '0 auto',
        background: 'white',
        borderRadius: '16px',
        padding: '30px',
        position: 'relative'
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
          <div>
            <h2 style={{ margin: 0, color: '#1e293b' }}>📊 Dashboard de Sesión #{session.id}</h2>
            <p style={{ margin: '5px 0 0 0', color: '#64748b', fontSize: '14px' }}>
              {new Date(createdAt).toLocaleString()} | Duración: {(session.duration / 1000).toFixed(1)}s | Calidad: {quality.capture_quality}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              padding: '10px 20px',
              background: '#64748b',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: 'bold'
            }}
          >
            ✕ Cerrar
          </button>
        </div>

        {/* Resumen Ejecutivo */}
        <div style={{
          background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
          color: 'white',
          padding: '20px',
          borderRadius: '12px',
          marginBottom: '30px'
        }}>
          <h3 style={{ marginTop: 0 }}>🎯 Resumen Ejecutivo</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }}>
            <div>
              <div style={{ fontSize: '12px', opacity: 0.8 }}>Emoción Predominante</div>
              <div style={{ fontSize: '24px', fontWeight: 'bold', textTransform: 'capitalize' }}>
                {emotional.predominant}
              </div>
              <div style={{ fontSize: '14px' }}>{emotional.predominantPercentage}%</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', opacity: 0.8 }}>Parpadeos Totales</div>
              <div style={{ fontSize: '24px', fontWeight: 'bold' }}>
                {facial.blink_count}
              </div>
              <div style={{ fontSize: '14px' }}>{facial.blink_rate_per_minute}/min</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', opacity: 0.8 }}>Forward Head</div>
              <div style={{ fontSize: '24px', fontWeight: 'bold' }}>
                {posture.forward_head_angle_mean}°
              </div>
              <div style={{ fontSize: '14px' }}>Riesgo: {posture.risk_assessment.cervical_risk}</div>
            </div>
            <div>
              <div style={{ fontSize: '12px', opacity: 0.8 }}>Movimiento</div>
              <div style={{ fontSize: '24px', fontWeight: 'bold' }}>
                {posture.head_movement_variance}
              </div>
              <div style={{ fontSize: '14px' }}>Agitación: {posture.risk_assessment.movement_agitation}</div>
            </div>
          </div>
        </div>

        {/* Grid de gráficos */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px', marginBottom: '30px' }}>
          
          {/* Gráfico 1: Distribución Emocional */}
          <div style={{ background: '#f8fafc', padding: '20px', borderRadius: '12px' }}>
            <h3 style={{ marginTop: 0, color: '#1e293b' }}>😊 Distribución Emocional</h3>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={emotionData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="emotion" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#667eea">
                  {emotionData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={emotionColors[entry.emotion] || '#667eea'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Gráfico 2: Inclinación de Cabeza */}
          <div style={{ background: '#f8fafc', padding: '20px', borderRadius: '12px' }}>
            <h3 style={{ marginTop: 0, color: '#1e293b' }}>📐 Inclinación de Cabeza (tiempo real)</h3>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={headTiltData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" tick={{ fontSize: 12 }} label={{ value: 'Tiempo (s)', position: 'insideBottom', offset: -5 }} />
                <YAxis tick={{ fontSize: 12 }} label={{ value: 'Grados', angle: -90, position: 'insideLeft' }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="tilt" stroke="#667eea" name="Inclinación Lateral" strokeWidth={2} />
                <Line type="monotone" dataKey="forwardHead" stroke="#dc2626" name="Forward Head" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Métricas detalladas */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
          
          {/* Postura */}
          <div style={{ background: '#f8fafc', padding: '20px', borderRadius: '12px' }}>
            <h3 style={{ marginTop: 0, color: '#1e293b' }}>🦴 Análisis Postural</h3>
            <div style={{ fontSize: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Forward Head:</span>
                <strong>{posture.forward_head_angle_mean}°</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Inclinación Media:</span>
                <strong>{posture.head_tilt_mean}°</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Varianza:</span>
                <strong>{posture.head_tilt_variance}</strong>
              </div>
              <div style={{ 
                marginTop: '15px', 
                padding: '10px', 
                background: getRiskColor(posture.risk_assessment.cervical_risk),
                color: 'white',
                borderRadius: '6px',
                textAlign: 'center',
                fontWeight: 'bold'
              }}>
                Riesgo Cervical: {posture.risk_assessment.cervical_risk}
              </div>
            </div>
          </div>

          {/* Facial */}
          <div style={{ background: '#f8fafc', padding: '20px', borderRadius: '12px' }}>
            <h3 style={{ marginTop: 0, color: '#1e293b' }}>👁️ Análisis Facial</h3>
            <div style={{ fontSize: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Parpadeos:</span>
                <strong>{facial.blink_count}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Frecuencia:</span>
                <strong>{facial.blink_rate_per_minute}/min</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Sonrisa Media:</span>
                <strong>{(facial.smile_mean * 100).toFixed(1)}%</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Tensión Cejas:</span>
                <strong>{(facial.brow_tension_mean * 100).toFixed(1)}%</strong>
              </div>
              <div style={{ 
                marginTop: '15px', 
                padding: '10px', 
                background: facial.indicators.visual_fatigue === 'POSIBLE' ? '#f59e0b' : '#10b981',
                color: 'white',
                borderRadius: '6px',
                textAlign: 'center',
                fontWeight: 'bold'
              }}>
                Fatiga Visual: {facial.indicators.visual_fatigue}
              </div>
            </div>
          </div>

          {/* Calidad */}
          <div style={{ background: '#f8fafc', padding: '20px', borderRadius: '12px' }}>
            <h3 style={{ marginTop: 0, color: '#1e293b' }}>✅ Calidad de Captura</h3>
            <div style={{ fontSize: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Frames Totales:</span>
                <strong>{quality.total_frames}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Faces Detectadas:</span>
                <strong>{quality.valid_face_frames}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Tasa Detección:</span>
                <strong>{(quality.face_detection_rate * 100).toFixed(1)}%</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span>Emociones Detectadas:</span>
                <strong>{emotional.variability}</strong>
              </div>
              <div style={{ 
                marginTop: '15px', 
                padding: '10px', 
                background: quality.capture_quality === 'EXCELENTE' ? '#10b981' : quality.capture_quality === 'BUENA' ? '#3b82f6' : '#f59e0b',
                color: 'white',
                borderRadius: '6px',
                textAlign: 'center',
                fontWeight: 'bold'
              }}>
                {quality.capture_quality}
              </div>
            </div>
          </div>
        </div>

        {/* Recomendaciones automáticas */}
        <div style={{ marginTop: '30px', background: '#f0f9ff', padding: '20px', borderRadius: '12px', border: '1px solid #bae6fd' }}>
          <h3 style={{ marginTop: 0, color: '#075985' }}>💡 Recomendaciones Automáticas</h3>
          <ul style={{ margin: 0, paddingLeft: '20px', color: '#0c4a6e' }}>
            {posture.risk_assessment.cervical_risk === 'ALTO' && (
              <li>⚠️ Alto riesgo cervical detectado. Considere ajustar la ergonomía del puesto de trabajo.</li>
            )}
            {posture.risk_assessment.cervical_risk === 'MEDIO' && (
              <li>⚠️ Riesgo cervical moderado. Revise la altura del monitor y posición de la silla.</li>
            )}
            {facial.indicators.visual_fatigue === 'POSIBLE' && (
              <li>👁️ Posible fatiga visual detectada. Tome descansos de 20 segundos cada 20 minutos.</li>
            )}
            {facial.indicators.stress_tension === 'ELEVADA' && (
              <li>😰 Tensión facial elevada detectada. Considere técnicas de relajación.</li>
            )}
            {posture.risk_assessment.movement_agitation === 'ALTO' && (
              <li>🔄 Alta agitación motora detectada. Posible indicador de ansiedad o incomodidad.</li>
            )}
            {emotional.predominant === 'sad' && (
              <li>😔 Estado emocional predominantemente triste. Considere seguimiento profesional.</li>
            )}
            {emotional.predominant === 'angry' && (
              <li>😠 Estado emocional predominantemente enojado. Posible indicador de estrés laboral.</li>
            )}
            {quality.capture_quality === 'REGULAR' && (
              <li>⚠️ Calidad de captura regular. Mejore la iluminación y posición de la cámara para próximos análisis.</li>
            )}
            {posture.risk_assessment.cervical_risk === 'BAJO' && facial.indicators.visual_fatigue === 'NORMAL' && emotional.predominant === 'neutral' && (
              <li>✅ Estado general saludable. Mantenga los hábitos actuales de postura y descanso.</li>
            )}
          </ul>
        </div>

      </div>
    </div>
  );
};

export default SessionDashboard;
