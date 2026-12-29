import React, { useState } from 'react';
import {
  X,
  Mail,
  MessageCircle,
  Eye,
  CheckCheck,
  Building2,
  ExternalLink,
  ShieldCheck,
  Phone,
  User as UserIcon,
  Calendar
} from 'lucide-react';
import type { ParentAlertCategory, ParentAlertPriority } from '../types';
import { DEMO_LOGO_BASE64 } from '../assets/demoLogo';

export interface AlertPreviewPayload {
  institutionName: string;
  institutionLogoUrl?: string;
  studentName: string;
  sectionCode: string;
  subjectName?: string;
  teacherName: string;
  senderEmail?: string;
  guardianName?: string;
  guardianContact?: string;
  guardianEmail?: string;
  ccEmail?: string;
  guideTeacherName?: string;
  guideTeacherEmail?: string;
  category: ParentAlertCategory;
  priority: ParentAlertPriority;
  title: string;
  message: string;
  createdAt?: string;
  countryCode?: string;
}

interface AlertDeliveryPreviewModalProps {
  preview: AlertPreviewPayload;
  onClose: () => void;
  onSendEmail?: () => void | Promise<void>;
  onSendWhatsApp?: () => void | Promise<void>;
}

const CATEGORY_ACCENT: Record<ParentAlertCategory, { label: string; color: string; bg: string }> = {
  ABSENCE: { label: 'Ausencias / Fugas', color: '#d97706', bg: '#fef3c7' },
  LOW_COTIDIANO: { label: 'Trabajo Cotidiano Bajo', color: '#0891b2', bg: '#cffafe' },
  MISSING_TASK: { label: 'Tareas sin Entregar', color: '#ea580c', bg: '#ffedd5' },
  LOW_EXAM: { label: 'Evaluación / Examen Bajo', color: '#e11d48', bg: '#ffe4e6' },
  LOW_GRADE: { label: 'Promedio Académico Bajo', color: '#dc2626', bg: '#fee2e2' },
  CONDUCT: { label: 'Conducta / Convivencia', color: '#9333ea', bg: '#f3e8ff' },
  CONGRATULATION: { label: 'Felicitación', color: '#059669', bg: '#d1fae5' },
  GENERAL: { label: 'Comunicado Oficial', color: '#2563eb', bg: '#dbeafe' }
};

export const AlertDeliveryPreviewModal: React.FC<AlertDeliveryPreviewModalProps> = ({
  preview,
  onClose,
  onSendEmail,
  onSendWhatsApp
}) => {
  const [channelTab, setChannelTab] = useState<'EMAIL' | 'WHATSAPP'>('EMAIL');
  const [isSendingNow, setIsSendingNow] = useState(false);
  const catStyle = CATEGORY_ACCENT[preview.category] || CATEGORY_ACCENT.GENERAL;
  const dateObj = preview.createdAt ? new Date(preview.createdAt) : new Date();
  const formattedDate = dateObj.toLocaleDateString('es-CR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
  const formattedTime = dateObj.toLocaleTimeString('es-CR', {
    hour: '2-digit',
    minute: '2-digit'
  });

  const combinedCcAddresses = Array.from(
    new Set(
      [
        ...(preview.ccEmail ? preview.ccEmail.split(',') : []),
        ...(preview.guideTeacherEmail ? [preview.guideTeacherEmail] : [])
      ]
        .map(e => e.trim())
        .filter(Boolean)
    )
  );

  const handleOpenGmailWeb = () => {
    const to = (preview.guardianEmail || '').trim();
    const cc = combinedCcAddresses.join(',');
    const su = `[${preview.institutionName}] ${preview.title}`;
    const body = preview.message;
    const url = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}${cc ? `&cc=${encodeURIComponent(cc)}` : ''}&su=${encodeURIComponent(su)}&body=${encodeURIComponent(body)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleOpenWhatsAppDirect = () => {
    if (onSendWhatsApp) {
      onSendWhatsApp();
      return;
    }
    const digits = (preview.guardianContact || '').replace(/\D/g, '');
    const code = (preview.countryCode || '506').replace(/\D/g, '') || '506';
    const phone = digits.length === 8 ? `${code}${digits}` : digits;
    const text = encodeURIComponent(`*${preview.title}*\n\n${preview.message}`);
    window.open(phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10050,
        padding: '16px'
      }}
    >
      <div
        className="glass-panel"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '780px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '20px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 28px 60px -16px rgba(0, 0, 0, 0.5)',
          overflow: 'hidden'
        }}
      >
        {/* Cabecera del Modal */}
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Eye size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>
                Vista Previa: Así le llega al Encargado
              </h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Simulación exacta de cómo recibe el padre/encargado la notificación por Correo o WhatsApp
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm"
            style={{ padding: '6px' }}
            title="Cerrar vista previa"
          >
            <X size={18} />
          </button>
        </div>

        {/* Selector de Canal: Correo vs WhatsApp */}
        <div
          style={{
            padding: '12px 22px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            background: 'var(--bg-main)'
          }}
        >
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setChannelTab('EMAIL')}
              className={`btn btn-sm ${channelTab === 'EMAIL' ? 'btn-primary' : 'btn-secondary'}`}
              style={{
                fontWeight: 800,
                borderRadius: '10px',
                background: channelTab === 'EMAIL' ? 'linear-gradient(135deg, #2563eb, #1d4ed8)' : undefined,
                border: channelTab === 'EMAIL' ? 'none' : undefined
              }}
            >
              <Mail size={14} />
              <span>Correo Electrónico</span>
            </button>
            <button
              type="button"
              onClick={() => setChannelTab('WHATSAPP')}
              className={`btn btn-sm ${channelTab === 'WHATSAPP' ? 'btn-primary' : 'btn-secondary'}`}
              style={{
                fontWeight: 800,
                borderRadius: '10px',
                background: channelTab === 'WHATSAPP' ? 'linear-gradient(135deg, #16a34a, #15803d)' : undefined,
                border: channelTab === 'WHATSAPP' ? 'none' : undefined
              }}
            >
              <MessageCircle size={14} />
              <span>WhatsApp (Celular)</span>
            </button>
          </div>

          <span
            className="badge"
            style={{
              background: 'rgba(16, 185, 129, 0.12)',
              color: '#059669',
              fontWeight: 700,
              fontSize: '0.72rem'
            }}
          >
            <ShieldCheck size={13} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
            Vista en tiempo real
          </span>
        </div>

        {/* Cuerpo de Simulación */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 22px', background: 'var(--bg-main)' }}>
          {channelTab === 'EMAIL' ? (
            /* ===============================================================
               SIMULACIÓN REALISTA DE CORREO ELECTRÓNICO (BANDEJA DE ENTRADA)
               =============================================================== */
            <div
              style={{
                background: '#ffffff',
                color: '#0f172a',
                borderRadius: '14px',
                border: '1px solid #cbd5e1',
                overflow: 'hidden',
                boxShadow: '0 10px 28px -8px rgba(15, 23, 42, 0.18)',
                fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
              }}
            >
              {/* Barra tipo cliente de correo */}
              <div
                style={{
                  background: '#f8fafc',
                  borderBottom: '1px solid #e2e8f0',
                  padding: '14px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  fontSize: '0.8rem'
                }}
              >
                <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0f172a', marginBottom: '4px' }}>
                  [{preview.institutionName}] {preview.title}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontWeight: 700, minWidth: '46px' }}>De:</span>
                  <span style={{ fontWeight: 700, color: '#1e293b' }}>{preview.teacherName}</span>
                  <span style={{ color: '#4f46e5', fontFamily: 'monospace', fontSize: '0.76rem' }}>
                    &lt;{preview.senderEmail || 'docente@institucion.ed.cr'}&gt;
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontWeight: 700, minWidth: '46px' }}>Para:</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{preview.guardianName || 'Padre / Encargado Legal'}</span>
                  <span style={{ color: '#059669', fontFamily: 'monospace', fontSize: '0.76rem' }}>
                    &lt;{preview.guardianEmail || 'sin-correo@encargado.cr'}&gt;
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontWeight: 700, minWidth: '46px' }}>CC:</span>
                  {combinedCcAddresses.length > 0 ? (
                    combinedCcAddresses.map(emailAddr => {
                      const isGuideMail =
                        Boolean(preview.guideTeacherEmail) &&
                        emailAddr.toLowerCase() === preview.guideTeacherEmail!.trim().toLowerCase();
                      return (
                        <span
                          key={emailAddr}
                          style={{
                            background: isGuideMail ? '#fef3c7' : '#e0f2fe',
                            color: isGuideMail ? '#b45309' : '#0369a1',
                            padding: '1px 8px',
                            borderRadius: '6px',
                            fontFamily: 'monospace',
                            fontSize: '0.74rem',
                            fontWeight: 700
                          }}
                        >
                          {isGuideMail ? `⭐ Guía: ${emailAddr}` : emailAddr}
                        </span>
                      );
                    })
                  ) : (
                    <span
                      style={{
                        background: '#e0f2fe',
                        color: '#0369a1',
                        padding: '1px 8px',
                        borderRadius: '6px',
                        fontFamily: 'monospace',
                        fontSize: '0.74rem',
                        fontWeight: 700
                      }}
                    >
                      Correo institucional / administrativo
                    </span>
                  )}
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    ({preview.guideTeacherEmail ? 'Admin + Docente Guía' : 'Copia obligatoria'})
                  </span>
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                  <Calendar size={12} /> {formattedDate} • {formattedTime}
                </div>
              </div>

              {/* Plantilla visual del correo HTML */}
              <div style={{ padding: '22px 24px', background: '#f1f5f9' }}>
                <div
                  style={{
                    background: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    overflow: 'hidden'
                  }}
                >
                  {/* Membrete institucional del correo */}
                  <div
                    style={{
                      background: 'linear-gradient(135deg, #1e293b 0%, #312e81 100%)',
                      color: '#ffffff',
                      padding: '16px 20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '10px',
                          background: '#ffffff',
                          padding: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <img
                          src={preview.institutionLogoUrl || DEMO_LOGO_BASE64}
                          alt="Logo"
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                        />
                      </div>
                      <div>
                        <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.85, fontWeight: 700 }}>
                          Notificación Oficial al Hogar • ALL-IN
                        </div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 900 }}>{preview.institutionName}</div>
                      </div>
                    </div>

                    <span
                      style={{
                        background: catStyle.bg,
                        color: catStyle.color,
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {catStyle.label}
                    </span>
                  </div>

                  {/* Ficha resumida del estudiante */}
                  <div
                    style={{
                      padding: '12px 20px',
                      background: '#f8fafc',
                      borderBottom: '1px solid #e2e8f0',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                      gap: '8px',
                      fontSize: '0.78rem',
                      color: '#334155'
                    }}
                  >
                    <div><strong>Estudiante:</strong> {preview.studentName}</div>
                    <div><strong>Sección:</strong> {preview.sectionCode}</div>
                    {preview.subjectName && <div><strong>Asignatura:</strong> {preview.subjectName}</div>}
                    <div><strong>Docente:</strong> {preview.teacherName}</div>
                  </div>

                  {/* Mensaje principal */}
                  <div
                    style={{
                      padding: '20px',
                      fontSize: '0.88rem',
                      lineHeight: 1.65,
                      color: '#1e293b',
                      whiteSpace: 'pre-wrap'
                    }}
                  >
                    {preview.message}
                  </div>

                  {/* Pie institucional del correo */}
                  <div
                    style={{
                      padding: '12px 20px',
                      background: '#f8fafc',
                      borderTop: '1px solid #e2e8f0',
                      fontSize: '0.72rem',
                      color: '#64748b',
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '6px'
                    }}
                  >
                    <span>Enviado desde {preview.institutionName} vía ALL-IN</span>
                    {preview.ccEmail && <span>Con copia institucional a: {preview.ccEmail}</span>}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ===============================================================
               SIMULACIÓN REALISTA DE WHATSAPP (PANTALLA DE CELULAR)
               =============================================================== */
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div
                style={{
                  width: '100%',
                  maxWidth: '410px',
                  borderRadius: '26px',
                  border: '6px solid #1e293b',
                  overflow: 'hidden',
                  boxShadow: '0 20px 44px -12px rgba(15, 23, 42, 0.45)',
                  background: '#efeae2',
                  fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
                }}
              >
                {/* Header verde oficial WhatsApp */}
                <div
                  style={{
                    background: '#075e54',
                    color: '#ffffff',
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      background: '#ffffff',
                      padding: '3px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      overflow: 'hidden'
                    }}
                  >
                    <img
                      src={preview.institutionLogoUrl || DEMO_LOGO_BASE64}
                      alt="Colegio"
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: '0.92rem',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {preview.institutionName}
                    </div>
                    <div style={{ fontSize: '0.72rem', opacity: 0.85 }}>
                      Comunicado Escolar • en línea
                    </div>
                  </div>
                  <Building2 size={16} style={{ opacity: 0.85 }} />
                </div>

                {/* Área del chat */}
                <div
                  style={{
                    padding: '16px 14px 20px 14px',
                    minHeight: '320px',
                    backgroundImage: 'radial-gradient(rgba(15, 23, 42, 0.06) 1px, transparent 1px)',
                    backgroundSize: '18px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  <div style={{ textAlign: 'center' }}>
                    <span
                      style={{
                        background: 'rgba(255, 255, 255, 0.88)',
                        color: '#475569',
                        padding: '3px 10px',
                        borderRadius: '8px',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        boxShadow: '0 1px 2px rgba(0,0,0,0.08)'
                      }}
                    >
                      HOY • {formattedDate}
                    </span>
                  </div>

                  {/* Burbuja de mensaje entrante para el encargado */}
                  <div
                    style={{
                      background: '#ffffff',
                      color: '#111b21',
                      borderRadius: '0 12px 12px 12px',
                      padding: '11px 13px 8px 13px',
                      maxWidth: '94%',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
                      fontSize: '0.84rem',
                      lineHeight: 1.48
                    }}
                  >
                    <div style={{ fontWeight: 900, marginBottom: '6px', color: '#0f172a' }}>
                      {preview.title}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', color: '#1f2937' }}>
                      {preview.message}
                    </div>
                    <div
                      style={{
                        marginTop: '6px',
                        display: 'flex',
                        justifyContent: 'flex-end',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.68rem',
                        color: '#667781'
                      }}
                    >
                      <span>{formattedTime}</span>
                      <CheckCheck size={14} color="#34b7f1" />
                    </div>
                  </div>
                </div>

                {/* Pie informativo del destinatario */}
                <div
                  style={{
                    background: '#f0f2f5',
                    borderTop: '1px solid #d1d7db',
                    padding: '10px 14px',
                    fontSize: '0.73rem',
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}>
                    <UserIcon size={13} color="#075e54" />
                    {preview.guardianName || 'Encargado Legal'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontFamily: 'monospace', fontWeight: 700 }}>
                    <Phone size={12} color="#16a34a" />
                    {preview.guardianContact || 'Sin teléfono'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Barra Inferior de Acciones Reales */}
        <div
          style={{
            padding: '14px 22px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onSendEmail && (
              <button
                type="button"
                disabled={isSendingNow}
                onClick={async () => {
                  setIsSendingNow(true);
                  try {
                    await onSendEmail();
                  } finally {
                    setIsSendingNow(false);
                  }
                }}
                className="btn btn-primary btn-sm"
                style={{
                  fontWeight: 800,
                  background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                  border: 'none'
                }}
                title="Enviar correo electrónico real directo desde el servidor"
              >
                <Mail size={14} />
                <span>{isSendingNow ? 'Enviando correo...' : 'Enviar Correo Real'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenGmailWeb}
              className="btn btn-secondary btn-sm"
              style={{ fontWeight: 700 }}
              title="Abre Gmail en el navegador con Para, CC, Asunto y Mensaje listos"
            >
              <ExternalLink size={14} color="#2563eb" />
              <span>Gmail Web</span>
            </button>

            <button
              type="button"
              onClick={handleOpenWhatsAppDirect}
              className="btn btn-primary btn-sm"
              style={{
                fontWeight: 800,
                background: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)',
                border: 'none'
              }}
              title="Abrir WhatsApp con este mensaje listo para enviar"
            >
              <MessageCircle size={14} />
              <span>Enviar por WhatsApp</span>
            </button>
          </div>

          <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ fontWeight: 700 }}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
