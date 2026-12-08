import React, { useState } from 'react';
import { ArrowRightLeft, Users, AlertCircle, Check, X, ShieldAlert } from 'lucide-react';
import type { Student, Group } from '../types';
import { db } from '../db';

interface ChangeSectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentsToMove: Student[];
  currentGroup?: Group;
  availableGroups: Group[];
  activeYear: number;
  onSuccess: () => void;
}

export const ChangeSectionModal: React.FC<ChangeSectionModalProps> = ({
  isOpen,
  onClose,
  studentsToMove,
  currentGroup,
  availableGroups,
  activeYear,
  onSuccess
}) => {
  const [targetGroupId, setTargetGroupId] = useState<string>('');
  const [keepSameGradesOption, setKeepSameGradesOption] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || studentsToMove.length === 0) return null;

  // Filtrar grupos destino: del mismo grado/nivel o sin sección fija, y excluir el grupo actual
  const eligibleGroups = availableGroups.filter(g => {
    if (currentGroup && g.id === currentGroup.id) return false;
    return true;
  });

  const selectedTargetGroup = availableGroups.find(g => g.id === targetGroupId);

  const handleExecuteTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetGroupId) {
      setErrorMsg('Por favor selecciona la sección de destino.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      // Reasignar la sección a cada estudiante seleccionado
      for (const st of studentsToMove) {
        await db.students.update(st.id, {
          groupId: targetGroupId
        });
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error('Error al cambiar sección:', err);
      setErrorMsg('Ocurrió un error al trasladar los estudiantes: ' + (err?.message || 'Error desconocido'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const isMultiple = studentsToMove.length > 1;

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
        width: '560px',
        maxWidth: '95vw',
        background: 'var(--bg-card)',
        borderRadius: '20px',
        border: '1px solid var(--border-subtle)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
        overflow: 'hidden'
      }}>
        {/* Cabecera */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.1), rgba(6, 182, 212, 0.05))'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #4f46e5, #06b6d4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)'
            }}>
              <ArrowRightLeft size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                {isMultiple ? `Cambio Masivo de Sección (${studentsToMove.length})` : 'Cambio de Sección'}
              </h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Ciclo Lectivo Activo: <strong>{activeYear}</strong>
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

        {/* Formulario */}
        <form onSubmit={handleExecuteTransfer} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {errorMsg && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#ef4444',
              padding: '12px 16px',
              borderRadius: '12px',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Información de los estudiantes seleccionados */}
          <div style={{
            background: 'var(--bg-surface)',
            padding: '14px 18px',
            borderRadius: '14px',
            border: '1px solid var(--border-subtle)'
          }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>
              {isMultiple ? 'Estudiantes a Trasladar' : 'Estudiante'}
            </div>

            {isMultiple ? (
              <div style={{ maxHeight: '110px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {studentsToMove.map(st => (
                  <div key={st.id} style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                    • {st.firstLastName} {st.secondLastName} {st.firstName} <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>({st.idNumber})</span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '1rem', fontWeight: 800 }}>
                    {studentsToMove[0].firstLastName} {studentsToMove[0].secondLastName} {studentsToMove[0].firstName}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                    Cédula: {studentsToMove[0].idNumber}
                  </div>
                </div>
                <div style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.8rem',
                  fontWeight: 700
                }}>
                  Actual: {currentGroup ? currentGroup.sectionCode : 'Sin sección'}
                </div>
              </div>
            )}
          </div>

          {/* Selección de la Sección Destino */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '8px' }}>
              Seleccionar Nueva Sección Destino:
            </label>
            <select
              value={targetGroupId}
              onChange={e => setTargetGroupId(e.target.value)}
              className="input-field"
              required
              style={{
                width: '100%',
                padding: '12px 14px',
                fontSize: '0.92rem',
                fontWeight: 700,
                borderRadius: '12px'
              }}
            >
              <option value="">-- Elige la sección destino --</option>
              {eligibleGroups.map(grp => (
                <option key={grp.id} value={grp.id}>
                  Sección {grp.sectionCode} ({grp.grade}°) {grp.specialty ? `• ${grp.specialty}` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Nota informativa */}
          <div style={{
            background: 'rgba(79, 70, 229, 0.05)',
            border: '1px solid rgba(79, 70, 229, 0.2)',
            padding: '12px 16px',
            borderRadius: '12px',
            fontSize: '0.82rem',
            color: 'var(--text-muted)',
            lineHeight: 1.4
          }}>
            Al confirmar, {isMultiple ? 'los estudiantes aparecerán' : 'el estudiante aparecerá'} inmediatamente en la lista oficial de la <strong>{selectedTargetGroup ? `Sección ${selectedTargetGroup.sectionCode}` : 'nueva sección'}</strong> para todos los docentes de esa sección.
          </div>

          {/* Botones de acción */}
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '10px' }}>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="btn btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !targetGroupId}
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}
            >
              <Check size={16} />
              <span>Confirmar Traslado</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
