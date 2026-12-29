import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  X,
  Trash2,
  HelpCircle
} from 'lucide-react';
import {
  subscribeToasts,
  dismissToast,
  subscribeConfirm,
  respondActiveConfirm,
  type ToastItem,
  type ToastType,
  type ActiveConfirmRequest
} from '../lib/uiNotify';

const TOAST_THEME: Record<
  ToastType,
  { accent: string; bgTint: string; border: string; icon: React.ReactNode }
> = {
  success: {
    accent: '#10b981',
    bgTint: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.38)',
    icon: <CheckCircle2 size={18} color="#10b981" />
  },
  error: {
    accent: '#ef4444',
    bgTint: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.38)',
    icon: <XCircle size={18} color="#ef4444" />
  },
  warning: {
    accent: '#f59e0b',
    bgTint: 'rgba(245, 158, 11, 0.15)',
    border: 'rgba(245, 158, 11, 0.4)',
    icon: <AlertTriangle size={18} color="#f59e0b" />
  },
  info: {
    accent: '#6366f1',
    bgTint: 'rgba(99, 102, 241, 0.14)',
    border: 'rgba(99, 102, 241, 0.38)',
    icon: <Info size={18} color="#6366f1" />
  }
};

const ToastCard: React.FC<{ item: ToastItem }> = ({ item }) => {
  const [paused, setPaused] = useState(false);
  const theme = TOAST_THEME[item.type];

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => dismissToast(item.id), item.durationMs);
    return () => clearTimeout(timer);
  }, [item.id, item.durationMs, paused]);

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="allin-toast-card"
      style={{
        position: 'relative',
        overflow: 'hidden',
        minWidth: '300px',
        maxWidth: '410px',
        width: '100%',
        borderRadius: '14px',
        background: 'var(--bg-card)',
        color: 'var(--text-main)',
        border: `1px solid ${theme.border}`,
        boxShadow: '0 18px 38px -12px rgba(15, 23, 42, 0.35), 0 4px 12px rgba(0, 0, 0, 0.12)',
        backdropFilter: 'blur(14px)',
        padding: '13px 14px 14px 14px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '11px',
        pointerEvents: 'auto',
        animation: 'allinToastIn 0.24s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      {/* Icono lateral */}
      <div
        style={{
          width: '34px',
          height: '34px',
          borderRadius: '10px',
          background: theme.bgTint,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          marginTop: '1px'
        }}
      >
        {theme.icon}
      </div>

      {/* Texto */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: '0.82rem',
            fontWeight: 800,
            color: theme.accent,
            marginBottom: '2px',
            letterSpacing: '-0.01em'
          }}
        >
          {item.title}
        </div>
        <div
          style={{
            fontSize: '0.82rem',
            lineHeight: 1.45,
            color: 'var(--text-main)',
            whiteSpace: 'pre-line',
            wordBreak: 'break-word'
          }}
        >
          {item.message}
        </div>
      </div>

      {/* Cerrar */}
      <button
        type="button"
        onClick={() => dismissToast(item.id)}
        aria-label="Cerrar notificación"
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--text-muted)',
          cursor: 'pointer',
          padding: '4px',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}
      >
        <X size={15} />
      </button>

      {/* Barra de tiempo */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          height: '3px',
          width: '100%',
          background: theme.accent,
          transformOrigin: 'left center',
          animation: paused ? 'none' : `allinToastBar ${item.durationMs}ms linear forwards`,
          opacity: 0.8
        }}
      />
    </div>
  );
};

export const GlobalFeedbackOverlay: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmReq, setConfirmReq] = useState<ActiveConfirmRequest | null>(null);

  useEffect(() => {
    const unsubT = subscribeToasts(setToasts);
    const unsubC = subscribeConfirm(setConfirmReq);
    return () => {
      unsubT();
      unsubC();
    };
  }, []);

  // Atajos de teclado Escape / Enter para el modal de confirmación
  useEffect(() => {
    if (!confirmReq) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        respondActiveConfirm(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        respondActiveConfirm(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmReq]);

  if (typeof document === 'undefined') return null;

  const confirmColors =
    confirmReq?.variant === 'danger'
      ? {
          accent: '#ef4444',
          tint: 'rgba(239, 68, 68, 0.14)',
          btnBg: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
          icon: <Trash2 size={22} color="#ef4444" />
        }
      : confirmReq?.variant === 'warning'
      ? {
          accent: '#f59e0b',
          tint: 'rgba(245, 158, 11, 0.15)',
          btnBg: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
          icon: <AlertTriangle size={22} color="#f59e0b" />
        }
      : {
          accent: '#4f46e5',
          tint: 'rgba(79, 70, 229, 0.14)',
          btnBg: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
          icon: <HelpCircle size={22} color="#4f46e5" />
        };

  return createPortal(
    <>
      {/* Pila Flotante de Notificaciones (Toasts) */}
      {toasts.length > 0 && (
        <div
          className="no-print allin-toast-stack"
          style={{
            position: 'fixed',
            top: 'max(18px, env(safe-area-inset-top, 18px))',
            right: '18px',
            zIndex: 99998,
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            pointerEvents: 'none',
            maxWidth: 'calc(100vw - 36px)'
          }}
        >
          {toasts.map(item => (
            <ToastCard key={item.id} item={item} />
          ))}
        </div>
      )}

      {/* Modal Flotante Personalizado de Confirmación */}
      {confirmReq && (
        <div
          className="no-print"
          role="dialog"
          aria-modal="true"
          onClick={() => respondActiveConfirm(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(15, 23, 42, 0.62)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '18px'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '430px',
              borderRadius: '20px',
              background: 'var(--bg-card)',
              color: 'var(--text-main)',
              border: '1px solid var(--border-subtle)',
              boxShadow: '0 26px 56px -14px rgba(15, 23, 42, 0.5)',
              padding: '24px',
              animation: 'allinDialogPop 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '18px' }}>
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '14px',
                  background: confirmColors.tint,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                {confirmColors.icon}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ margin: '0 0 6px 0', fontSize: '1.05rem', fontWeight: 900, color: 'var(--text-main)' }}>
                  {confirmReq.title}
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.86rem',
                    lineHeight: 1.5,
                    color: 'var(--text-muted)',
                    whiteSpace: 'pre-line'
                  }}
                >
                  {confirmReq.message}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => respondActiveConfirm(false)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '9px 16px', borderRadius: '10px', fontWeight: 700, fontSize: '0.84rem' }}
              >
                {confirmReq.cancelLabel}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => respondActiveConfirm(true)}
                className="btn btn-primary btn-sm"
                style={{
                  padding: '9px 18px',
                  borderRadius: '10px',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  background: confirmColors.btnBg,
                  color: '#ffffff',
                  border: 'none',
                  boxShadow: '0 6px 16px -4px rgba(15, 23, 42, 0.3)'
                }}
              >
                {confirmReq.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  );
};
