import React from 'react';
import { createPortal } from 'react-dom';

interface ChalkboardLoginOverlayProps {
  userName?: string;
}

export const ChalkboardLoginOverlay: React.FC<ChalkboardLoginOverlayProps> = ({ userName }) => {
  if (typeof document === 'undefined') return null;

  const displayName = (userName || '').trim() || 'Docente';
  const hour = new Date().getHours();
  const timeGreeting =
    hour >= 5 && hour < 12
      ? '¡Buenos días!'
      : hour >= 12 && hour < 18
        ? '¡Buenas tardes!'
        : '¡Buenas noches!';

  return createPortal(
    <div
      className="chalkboard-login-overlay no-print"
      role="status"
      aria-live="polite"
      aria-label={`${timeGreeting} ${displayName}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        background: 'rgba(9, 14, 24, 0.88)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)'
      }}
    >
      {/* Marco de Pizarra Escolar */}
      <div
        className="chalkboard-frame"
        style={{
          position: 'relative',
          width: 'min(92vw, 560px)',
          borderRadius: '18px',
          padding: '12px',
          background: 'linear-gradient(145deg, #9c6b3b 0%, #6d4522 55%, #8a5b30 100%)',
          boxShadow: '0 28px 64px rgba(0, 0, 0, 0.65), inset 0 1px 2px rgba(255, 240, 210, 0.35)'
        }}
      >
        {/* Superficie Verde de Pizarra */}
        <div
          className="chalkboard-surface"
          style={{
            position: 'relative',
            width: '100%',
            height: '240px',
            borderRadius: '10px',
            overflow: 'hidden',
            background: 'radial-gradient(circle at 48% 36%, #205240 0%, #15392c 62%, #0e271e 100%)',
            boxShadow: 'inset 0 0 42px rgba(0, 0, 0, 0.5)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '20px'
          }}
        >
          {/* Textura sutil de polvo de tiza */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 0), radial-gradient(rgba(255,255,255,0.04) 1px, transparent 0)',
              backgroundSize: '26px 26px',
              backgroundPosition: '0 0, 13px 13px'
            }}
          />

          {/* Fila Superior: "¡Bienvenido!" escribiéndose con tiza de izquierda a derecha */}
          <div
            className="chalk-write-top"
            style={{
              position: 'relative',
              width: '100%',
              textAlign: 'center',
              padding: '8px 10px',
              color: 'rgba(248, 250, 252, 0.96)',
              textShadow: '0 0 8px rgba(255, 255, 255, 0.35)',
              userSelect: 'none'
            }}
          >
            <div style={{ fontSize: '0.78rem', opacity: 0.72, fontFamily: 'var(--font-mono)', marginBottom: '4px', letterSpacing: '0.08em' }}>
              ★ ALL-IN • AULA DIGITAL ★
            </div>
            <div style={{ fontSize: 'clamp(1.45rem, 5vw, 2rem)', fontWeight: 900, letterSpacing: '0.03em' }}>
              {timeGreeting}
            </div>
          </div>

          {/* Fila Inferior: Nombre del usuario escribiéndose con tiza amarilla suave */}
          <div
            className="chalk-write-bottom"
            style={{
              position: 'relative',
              width: '100%',
              textAlign: 'center',
              padding: '10px 10px 6px',
              color: 'rgba(254, 249, 195, 0.96)',
              textShadow: '0 0 8px rgba(254, 249, 195, 0.3)',
              userSelect: 'none'
            }}
          >
            <div
              style={{
                fontSize: 'clamp(1.05rem, 3.8vw, 1.38rem)',
                fontWeight: 800,
                fontStyle: 'italic',
                lineHeight: 1.25,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical'
              }}
            >
              {displayName}
            </div>
            {/* Subrayado estilo tiza */}
            <div
              style={{
                width: '62%',
                height: '3px',
                margin: '8px auto 0',
                borderRadius: '999px',
                background: 'linear-gradient(90deg, rgba(254,249,195,0.2) 0%, rgba(254,249,195,0.85) 50%, rgba(254,249,195,0.2) 100%)'
              }}
            />
          </div>

          {/* Chispas / polvo suave de tiza al escribir */}
          <div className="chalk-dust chalk-write-dust-1" />
          <div className="chalk-dust chalk-write-dust-2" />

          {/* Barra de Tiza Blanca escribiendo sobre la pizarra */}
          <div
            className="chalk-stick-piece"
            style={{
              position: 'absolute',
              top: '28px',
              left: '0',
              width: '52px',
              height: '12px',
              borderRadius: '4px 8px 8px 4px',
              background: 'linear-gradient(180deg, #ffffff 0%, #e2e8f0 70%, #cbd5e1 100%)',
              boxShadow: '0 6px 14px rgba(0, 0, 0, 0.45), 0 0 10px rgba(255, 255, 255, 0.4)',
              pointerEvents: 'none',
              zIndex: 5,
              transformOrigin: 'left center'
            }}
          >
            {/* Punta blanca con tiza activa */}
            <div
              style={{
                position: 'absolute',
                left: '-2px',
                top: '1px',
                width: '8px',
                height: '10px',
                borderRadius: '3px',
                background: '#ffffff',
                boxShadow: '0 0 8px rgba(255, 255, 255, 0.9)'
              }}
            />
          </div>
        </div>

        {/* Repisa de madera con borrador y tiza */}
        <div
          style={{
            marginTop: '6px',
            height: '10px',
            borderRadius: '6px',
            background: 'linear-gradient(180deg, #7c4f27 0%, #523217 100%)',
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 22px'
          }}
        >
          <span style={{ width: '42px', height: '7px', borderRadius: '3px', background: 'linear-gradient(180deg, #deb17c, #9a6b3e)', transform: 'translateY(-3px)', boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }} />
          <span style={{ width: '24px', height: '5px', borderRadius: '3px', background: '#fef08a', transform: 'translateY(-3px)', boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }} />
        </div>
      </div>

      {/* Mensaje inferior */}
      <div
        style={{
          marginTop: '18px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 16px',
          borderRadius: '999px',
          background: 'rgba(255, 255, 255, 0.1)',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          color: '#f8fafc',
          fontSize: '0.86rem',
          fontWeight: 700,
          letterSpacing: '0.01em'
        }}
      >
        <span>✏️ Preparando tu aula digital...</span>
      </div>
    </div>,
    document.body
  );
};
