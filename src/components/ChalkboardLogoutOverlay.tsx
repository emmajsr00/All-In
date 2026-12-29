import React from 'react';
import { createPortal } from 'react-dom';

interface ChalkboardLogoutOverlayProps {
  userName?: string;
}

export const ChalkboardLogoutOverlay: React.FC<ChalkboardLogoutOverlayProps> = ({ userName }) => {
  if (typeof document === 'undefined') return null;

  const firstName = (userName || '').trim().split(/\s+/)[0] || '';

  return createPortal(
    <div
      className="chalkboard-logout-overlay no-print"
      role="status"
      aria-live="polite"
      aria-label="Borrando la pizarra y cerrando sesión"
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

          {/* Fila Superior de Tiza (se borra de izquierda a derecha en la 1ª pasada) */}
          <div
            className="chalk-row-top"
            style={{
              position: 'relative',
              width: '100%',
              textAlign: 'center',
              padding: '10px 8px',
              color: 'rgba(248, 250, 252, 0.92)',
              textShadow: '0 0 6px rgba(255, 255, 255, 0.32)',
              userSelect: 'none'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', opacity: 0.72, fontFamily: 'var(--font-mono)', marginBottom: '6px' }}>
              <span>a² + b² = c²</span>
              <span>★ Asistencia ✓</span>
              <span>100%</span>
            </div>
            <div style={{ fontSize: 'clamp(1.35rem, 4.5vw, 1.85rem)', fontWeight: 900, letterSpacing: '0.04em' }}>
              ALL-IN • Clase Finalizada
            </div>
          </div>

          {/* Fila Inferior de Tiza (se borra de derecha a izquierda en la 2ª pasada) */}
          <div
            className="chalk-row-bottom"
            style={{
              position: 'relative',
              width: '100%',
              textAlign: 'center',
              padding: '10px 8px',
              color: 'rgba(254, 249, 195, 0.92)',
              textShadow: '0 0 6px rgba(254, 249, 195, 0.28)',
              userSelect: 'none'
            }}
          >
            <div style={{ fontSize: 'clamp(1rem, 3.6vw, 1.25rem)', fontWeight: 700, fontStyle: 'italic' }}>
              {firstName ? `¡Hasta pronto, ${firstName}!` : '¡Hasta la próxima clase!'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-around', fontSize: '0.78rem', opacity: 0.7, fontFamily: 'var(--font-mono)', marginTop: '8px' }}>
              <span>Cotidiano ✓</span>
              <span>Proyectos ✓</span>
              <span>Notas guardadas ✓</span>
            </div>
          </div>

          {/* Nubes suaves de polvo de tiza al pasar el borrador */}
          <div className="chalk-dust chalk-dust-1" />
          <div className="chalk-dust chalk-dust-2" />
          <div className="chalk-dust chalk-dust-3" />

          {/* Borrador de Madera + Fieltro barriendo la pizarra */}
          <div
            className="chalk-eraser-piece"
            style={{
              position: 'absolute',
              top: '28px',
              left: '0',
              width: '92px',
              height: '50px',
              borderRadius: '10px',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 10px 24px rgba(0, 0, 0, 0.45)',
              pointerEvents: 'none',
              zIndex: 5
            }}
          >
            {/* Mango de madera */}
            <div
              style={{
                flex: 1,
                background: 'linear-gradient(180deg, #deb17c 0%, #b57d45 100%)',
                borderBottom: '2px solid #6b4423',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.62rem',
                fontWeight: 900,
                color: '#4a2c11',
                letterSpacing: '0.08em'
              }}
            >
              ALL-IN
            </div>
            {/* Base de fieltro oscuro con polvo de tiza */}
            <div
              style={{
                height: '16px',
                background: 'linear-gradient(180deg, #334155 0%, #cbd5e1 100%)'
              }}
            />
          </div>
        </div>

        {/* Repisa de madera con tizas */}
        <div
          style={{
            marginTop: '6px',
            height: '10px',
            borderRadius: '6px',
            background: 'linear-gradient(180deg, #7c4f27 0%, #523217 100%)',
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            paddingRight: '26px',
            gap: '10px'
          }}
        >
          <span style={{ width: '30px', height: '5px', borderRadius: '3px', background: '#f8fafc', transform: 'translateY(-3px)', boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }} />
          <span style={{ width: '22px', height: '5px', borderRadius: '3px', background: '#fef08a', transform: 'translateY(-3px)', boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }} />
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
        <span>🧽 Borrando la pizarra y cerrando sesión...</span>
      </div>
    </div>,
    document.body
  );
};
