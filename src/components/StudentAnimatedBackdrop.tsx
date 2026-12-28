import React from 'react';

interface StudentAnimatedBackdropProps {
  variant?: 'banner' | 'fullscreen';
}

/**
 * Fondo estudiantil animado con íconos educativos en SVG puro y animaciones CSS livianas.
 * Inspirado en el estilo visual de ALL-IN (lápices, libros, birrete, globo, regla, fórmulas y estrellas).
 * No afecta el rendimiento, respeta prefers-reduced-motion y se oculta al imprimir (.no-print).
 */
export const StudentAnimatedBackdrop: React.FC<StudentAnimatedBackdropProps> = ({
  variant = 'banner'
}) => {
  const isFull = variant === 'fullscreen';

  return (
    <div
      aria-hidden="true"
      className="no-print edu-backdrop-layer"
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: 0
      }}
    >
      {/* Ondas de color suaves (aurora lenta) */}
      <div
        className="edu-aurora-orb-1"
        style={{
          position: 'absolute',
          top: isFull ? '-12%' : '-45%',
          right: isFull ? '-6%' : '-8%',
          width: isFull ? '460px' : '340px',
          height: isFull ? '460px' : '340px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, rgba(99, 102, 241, 0) 70%)',
          filter: 'blur(24px)'
        }}
      />
      <div
        className="edu-aurora-orb-2"
        style={{
          position: 'absolute',
          bottom: isFull ? '-14%' : '-50%',
          left: isFull ? '-6%' : '18%',
          width: isFull ? '420px' : '300px',
          height: isFull ? '420px' : '300px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(245, 158, 11, 0.16) 0%, rgba(245, 158, 11, 0) 70%)',
          filter: 'blur(24px)'
        }}
      />
      <div
        className="edu-aurora-orb-3"
        style={{
          position: 'absolute',
          top: isFull ? '35%' : '-20%',
          left: isFull ? '8%' : '52%',
          width: isFull ? '320px' : '240px',
          height: isFull ? '320px' : '240px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(14, 165, 233, 0.15) 0%, rgba(14, 165, 233, 0) 70%)',
          filter: 'blur(22px)'
        }}
      />

      {/* 1. Birrete de Graduación */}
      <svg
        className="edu-float-slow"
        viewBox="0 0 64 64"
        fill="none"
        style={{
          position: 'absolute',
          top: isFull ? '10%' : '12%',
          right: isFull ? '10%' : '5%',
          width: isFull ? '72px' : '64px',
          height: isFull ? '72px' : '64px',
          opacity: isFull ? 0.22 : 0.2
        }}
      >
        <path d="M32 10L6 23L32 36L58 23L32 10Z" stroke="#6366f1" strokeWidth="2.8" strokeLinejoin="round" fill="rgba(99, 102, 241, 0.15)" />
        <path d="M16 29V43C16 47 23 51 32 51C41 51 48 47 48 43V29" stroke="#6366f1" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M54 25V42" stroke="#f59e0b" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="54" cy="45" r="3.2" fill="#f59e0b" />
      </svg>

      {/* 2. Lápiz Estudiantil */}
      <svg
        className="edu-float-med"
        viewBox="0 0 64 64"
        fill="none"
        style={{
          position: 'absolute',
          bottom: isFull ? '14%' : '10%',
          left: isFull ? '8%' : '2%',
          width: isFull ? '64px' : '52px',
          height: isFull ? '64px' : '52px',
          opacity: isFull ? 0.22 : 0.18
        }}
      >
        <path d="M44 10L54 20L22 52L10 54L12 42L44 10Z" stroke="#f59e0b" strokeWidth="2.6" strokeLinejoin="round" fill="rgba(245, 158, 11, 0.14)" />
        <path d="M38 16L48 26" stroke="#f59e0b" strokeWidth="2.4" />
        <path d="M13 43L21 51" stroke="#6366f1" strokeWidth="2.2" />
      </svg>

      {/* 3. Libro Abierto */}
      <svg
        className="edu-float-drift"
        viewBox="0 0 64 64"
        fill="none"
        style={{
          position: 'absolute',
          top: isFull ? '16%' : '16%',
          left: isFull ? '11%' : '44%',
          width: isFull ? '68px' : '58px',
          height: isFull ? '68px' : '58px',
          opacity: isFull ? 0.2 : 0.16
        }}
      >
        <path d="M8 16C16 14 25 16 32 22C39 16 48 14 56 16V48C48 46 39 48 32 54C25 48 16 46 8 48V16Z" stroke="#0ea5e9" strokeWidth="2.6" strokeLinejoin="round" fill="rgba(14, 165, 233, 0.12)" />
        <path d="M32 22V54" stroke="#0ea5e9" strokeWidth="2.4" />
        <path d="M15 26H25M15 34H25M39 26H49M39 34H49" stroke="#0ea5e9" strokeWidth="2.2" strokeLinecap="round" />
      </svg>

      {/* 4. Globo Terráqueo */}
      <svg
        className="edu-float-slow-reverse"
        viewBox="0 0 64 64"
        fill="none"
        style={{
          position: 'absolute',
          bottom: isFull ? '12%' : '12%',
          right: isFull ? '12%' : '22%',
          width: isFull ? '66px' : '54px',
          height: isFull ? '66px' : '54px',
          opacity: isFull ? 0.2 : 0.16
        }}
      >
        <circle cx="32" cy="28" r="16" stroke="#10b981" strokeWidth="2.5" fill="rgba(16, 185, 129, 0.12)" />
        <ellipse cx="32" cy="28" rx="7" ry="16" stroke="#10b981" strokeWidth="2" />
        <path d="M16 28H48" stroke="#10b981" strokeWidth="2" />
        <path d="M20 46C24 49 40 49 44 46M32 48V55M23 55H41" stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round" />
      </svg>

      {/* 5. Regla / Escuadra */}
      <svg
        className="edu-float-med"
        viewBox="0 0 64 64"
        fill="none"
        style={{
          position: 'absolute',
          top: isFull ? '52%' : '56%',
          right: isFull ? '6%' : '38%',
          width: isFull ? '56px' : '46px',
          height: isFull ? '56px' : '46px',
          opacity: isFull ? 0.19 : 0.15
        }}
      >
        <path d="M12 52L52 12V52H12Z" stroke="#8b5cf6" strokeWidth="2.6" strokeLinejoin="round" fill="rgba(139, 92, 246, 0.12)" />
        <path d="M27 44L44 27V44H27Z" stroke="#8b5cf6" strokeWidth="2" />
        <path d="M46 22H52M46 30H52M46 38H52" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
      </svg>

      {/* 6. Símbolos Matemáticos / Fórmulas flotantes */}
      <div
        className="edu-float-drift"
        style={{
          position: 'absolute',
          top: isFull ? '46%' : '20%',
          left: isFull ? '7%' : '68%',
          fontFamily: 'var(--font-mono)',
          fontWeight: 900,
          fontSize: isFull ? '1.35rem' : '1.05rem',
          color: '#6366f1',
          opacity: isFull ? 0.22 : 0.17,
          letterSpacing: '4px',
          userSelect: 'none'
        }}
      >
        + × = π
      </div>

      {/* 7. Estrellitas doradas destellando suavemente */}
      <svg
        className="edu-twinkle"
        viewBox="0 0 24 24"
        fill="#f59e0b"
        style={{
          position: 'absolute',
          top: isFull ? '26%' : '24%',
          right: isFull ? '24%' : '15%',
          width: '20px',
          height: '20px',
          opacity: 0.35
        }}
      >
        <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
      </svg>

      <svg
        className="edu-twinkle-delay"
        viewBox="0 0 24 24"
        fill="#6366f1"
        style={{
          position: 'absolute',
          bottom: isFull ? '28%' : '22%',
          left: isFull ? '22%' : '30%',
          width: '16px',
          height: '16px',
          opacity: 0.3
        }}
      >
        <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
      </svg>

      <svg
        className="edu-twinkle"
        viewBox="0 0 24 24"
        fill="#0ea5e9"
        style={{
          position: 'absolute',
          top: isFull ? '74%' : '65%',
          left: isFull ? '16%' : '82%',
          width: '15px',
          height: '15px',
          opacity: 0.28
        }}
      >
        <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
      </svg>
    </div>
  );
};
