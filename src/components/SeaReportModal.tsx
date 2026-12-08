import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  X,
  Building2,
  Calendar,
  Layers,
  Sparkles,
  Info,
  ShieldCheck,
  FileText
} from 'lucide-react';
import type { Student, Group, Subject, EvaluationConfig } from '../types';
import { exportSeaMepExcel, exportSeaMepCsv, type SeaStudentGradeRecord } from '../utils/seaMepExport';

interface SeaReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  institutionName: string;
  institutionCode?: string;
  group: Group;
  subject: Subject;
  teacherName: string;
  records: SeaStudentGradeRecord[];
}

export const SeaReportModal: React.FC<SeaReportModalProps> = ({
  isOpen,
  onClose,
  institutionName,
  institutionCode = '4125',
  group,
  subject,
  teacherName,
  records
}) => {
  const [exportPeriod, setExportPeriod] = useState<'I_PERIODO' | 'II_PERIODO' | 'ANUAL'>('ANUAL');
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  if (!isOpen) return null;

  // Validación previa de datos (Semáforo de inconsistencias SEA)
  const missingIdCount = records.filter(r => !r.student.idNumber || r.student.idNumber.length < 8).length;
  const missingGradeCount = records.filter(r => r.period1Grade === 0 && r.period2Grade === 0).length;
  const hasWarnings = missingIdCount > 0 || missingGradeCount > 0;

  const handleDownloadExcel = () => {
    exportSeaMepExcel(
      institutionName,
      institutionCode,
      group,
      subject,
      teacherName,
      records,
      exportPeriod
    );
    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 2500);
  };

  const handleDownloadCsv = () => {
    exportSeaMepCsv(
      institutionCode,
      group,
      subject,
      records
    );
    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 2500);
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '16px'
    }}>
      <div className="glass-panel" style={{
        width: '740px',
        maxWidth: '96vw',
        background: 'var(--bg-main)',
        borderRadius: '20px',
        border: '1px solid var(--border-subtle)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Cabecera */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(6, 182, 212, 0.08))'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '46px',
              height: '46px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #10b981, #059669)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
            }}>
              <FileSpreadsheet size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900 }}>
                  Reporte SEA • Plataformas MEP
                </h3>
                <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#059669', fontWeight: 800 }}>
                  Oficial
                </span>
              </div>
              <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Sección <strong>{group.sectionCode}</strong> • {subject.name} • {records.length} estudiantes
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              padding: '6px'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Contenido */}
        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', overflowY: 'auto' }}>
          {/* Tarjeta Informativa de compatibilidad MEP */}
          <div style={{
            background: 'rgba(16, 185, 129, 0.06)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            padding: '16px 20px',
            borderRadius: '14px',
            display: 'flex',
            gap: '12px'
          }}>
            <ShieldCheck size={22} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '0.86rem', lineHeight: '1.5' }}>
              <strong>Formato oficial homologado para el MEP:</strong>
              <br />
              Este archivo cumple con la estructura requerida por el <strong>SEA (Sistema de Evaluación de los Aprendizajes)</strong> y plataformas ministeriales: código presupuestario, formato numérico de cédula, códigos de materia normalizados y desglose de notas anuales y de promoción.
            </div>
          </div>

          {/* Advertencias si hay datos incompletos */}
          {hasWarnings && (
            <div style={{
              background: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              padding: '12px 16px',
              borderRadius: '12px',
              display: 'flex',
              gap: '10px',
              alignItems: 'center',
              fontSize: '0.84rem',
              color: '#d97706'
            }}>
              <AlertTriangle size={18} style={{ flexShrink: 0 }} />
              <div>
                {missingIdCount > 0 && <div>• Hay {missingIdCount} estudiante(s) con cédula corta o incompleta.</div>}
                {missingGradeCount > 0 && <div>• Hay {missingGradeCount} estudiante(s) con notas en 0 o pendientes.</div>}
              </div>
            </div>
          )}

          {/* Opciones de Período de Corte */}
          <div style={{
            background: 'var(--bg-card)',
            padding: '16px 20px',
            borderRadius: '14px',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 800 }}>
                Corte a Reportar:
              </label>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Selecciona qué notas enviar al reporte del SEA
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setExportPeriod('I_PERIODO')}
                className={`btn btn-sm ${exportPeriod === 'I_PERIODO' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.8rem', fontWeight: 700 }}
              >
                Solo I Periodo
              </button>
              <button
                type="button"
                onClick={() => setExportPeriod('II_PERIODO')}
                className={`btn btn-sm ${exportPeriod === 'II_PERIODO' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.8rem', fontWeight: 700 }}
              >
                Hasta II Periodo
              </button>
              <button
                type="button"
                onClick={() => setExportPeriod('ANUAL')}
                className={`btn btn-sm ${exportPeriod === 'ANUAL' ? 'btn-primary' : 'btn-secondary'}`}
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  background: exportPeriod === 'ANUAL' ? 'linear-gradient(135deg, #10b981, #059669)' : undefined,
                  borderColor: exportPeriod === 'ANUAL' ? '#10b981' : undefined
                }}
              >
                Cierre Anual Definitivo
              </button>
            </div>
          </div>

          {/* Vista previa de los datos a exportar */}
          <div style={{
            background: 'var(--bg-card)',
            borderRadius: '14px',
            border: '1px solid var(--border-subtle)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '12px 18px',
              borderBottom: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.82rem',
              fontWeight: 700
            }}>
              <span>Vista previa ({records.length} estudiantes)</span>
              <span style={{ color: 'var(--text-muted)' }}>Código Asignatura: {(subject.code || subject.name.substring(0, 4)).toUpperCase()}</span>
            </div>

            <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                    <th style={{ padding: '8px 12px' }}>Cédula</th>
                    <th style={{ padding: '8px 12px' }}>Estudiante</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>P1</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>P2</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>Final</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>Condición</th>
                  </tr>
                </thead>
                <tbody>
                  {records.slice(0, 6).map((rec, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '8px 12px', fontFamily: 'monospace' }}>{rec.student.idNumber}</td>
                      <td style={{ padding: '8px 12px', fontWeight: 600 }}>
                        {rec.student.firstLastName} {rec.student.secondLastName} {rec.student.firstName}
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'center' }}>{rec.period1Grade}</td>
                      <td style={{ padding: '8px 12px', textAlign: 'center' }}>{exportPeriod === 'I_PERIODO' ? '-' : rec.period2Grade}</td>
                      <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: 800 }}>{exportPeriod === 'I_PERIODO' ? rec.period1Grade : rec.annualAverage}</td>
                      <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                        <span style={{
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: rec.finalCondition.toUpperCase() === 'APROBADO' ? '#10b981' : '#ef4444'
                        }}>
                          {rec.finalCondition}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {records.length > 6 && (
              <div style={{ padding: '6px 16px', fontSize: '0.75rem', color: 'var(--text-muted)', background: 'var(--bg-surface)', borderTop: '1px solid var(--border-subtle)' }}>
                ... y {records.length - 6} estudiantes más incluidos en la exportación.
              </div>
            )}
          </div>
        </div>

        {/* Footer con opciones de descarga */}
        <div style={{
          padding: '16px 24px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--bg-card)'
        }}>
          <div>
            {downloadSuccess && (
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#10b981', fontWeight: 700, fontSize: '0.84rem' }}>
                <CheckCircle2 size={16} /> ¡Archivo SEA generado exitosamente!
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="btn btn-secondary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.84rem' }}
              title="Descargar archivo CSV compatible con importador web"
            >
              <Download size={15} />
              <span>Exportar SEA (.csv)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadExcel}
              className="btn btn-primary"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 800,
                fontSize: '0.86rem',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                borderColor: '#10b981',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
              }}
              title="Descargar plantilla oficial Excel del SEA con carátula y tabla ministerial"
            >
              <FileSpreadsheet size={16} />
              <span>Descargar Archivo SEA (.xlsx)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
