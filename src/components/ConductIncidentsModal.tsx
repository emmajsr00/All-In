import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Plus,
  Trash2,
  X,
  FileCheck,
  Calendar,
  AlertTriangle,
  FileText,
  Printer
} from 'lucide-react';
import type { ConductIncident, DisciplineFaultLevel, Student, Group, User, Subject } from '../types';
import { db } from '../db';
import { appConfirm } from '../lib/uiNotify';
import { DEMO_LOGO_BASE64 } from '../assets/demoLogo';
import { formatDateDMY } from '../utils/dateUtils';

interface ConductIncidentsModalProps {
  student: Student;
  group: Group;
  currentUser?: User;
  currentSubject?: Subject;
  allSubjects?: Subject[];
  institutionName?: string;
  institutionLogoUrl?: string;
  onClose: () => void;
  onDataChanged?: () => void;
}

export const ConductIncidentsModal: React.FC<ConductIncidentsModalProps> = ({
  student,
  group,
  currentUser,
  currentSubject,
  allSubjects = [],
  institutionName = 'Centro Educativo',
  institutionLogoUrl,
  onClose,
  onDataChanged
}) => {
  const [incidents, setIncidents] = useState<ConductIncident[]>([]);
  const [activePeriod, setActivePeriod] = useState<'I_PERIODO' | 'II_PERIODO'>('I_PERIODO');
  const [isAdding, setIsAdding] = useState(false);
  const [printingIncident, setPrintingIncident] = useState<ConductIncident | null>(null);
  const [printingReport, setPrintingReport] = useState<boolean>(false);

  // Form State
  const [faultLevel, setFaultLevel] = useState<DisciplineFaultLevel>('LEVE');
  const [pointsDeducted, setPointsDeducted] = useState<number>(3);
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [subjectName, setSubjectName] = useState<string>(currentSubject?.name || 'Materia General');
  const [teacherNameInput, setTeacherNameInput] = useState<string>(currentUser?.name || '');
  const [description, setDescription] = useState<string>('');
  const [correctiveAction, setCorrectiveAction] = useState<string>('');
  const [notifiedGuardian, setNotifiedGuardian] = useState<boolean>(true);
  const [signedCommitment, setSignedCommitment] = useState<boolean>(false);

  const effectiveLogo = institutionLogoUrl || DEMO_LOGO_BASE64;

  const loadIncidents = async () => {
    try {
      const data = await db.conductIncidents.where('studentId').equals(student.id).toArray();
      setIncidents(data);
    } catch (err) {
      console.error('Error al cargar faltas de conducta:', err);
    }
  };

  useEffect(() => {
    loadIncidents();
  }, [student.id]);

  // Actualizar puntos sugeridos según tipo de falta oficial MEP
  const handleFaultLevelChange = (level: DisciplineFaultLevel) => {
    setFaultLevel(level);
    if (level === 'LEVE') setPointsDeducted(3);
    else if (level === 'GRAVE') setPointsDeducted(8);
    else if (level === 'MUY_GRAVE') setPointsDeducted(20);
  };

  const handleSaveIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      alert('Por favor describe la falta cometida según la normativa interna.');
      return;
    }

    const newIncident: ConductIncident = {
      id: `cond-${Date.now()}`,
      studentId: student.id,
      groupId: group.id,
      teacherId: currentUser?.id,
      teacherName: teacherNameInput.trim() || currentUser?.name || 'Docente Reportante',
      subjectId: currentSubject?.id,
      subjectName: subjectName.trim() || 'General / Convivencia',
      periodId: activePeriod,
      date,
      faultLevel,
      pointsDeducted: Number(pointsDeducted) || 0,
      description: description.trim(),
      correctiveAction: correctiveAction.trim(),
      notifiedGuardian,
      signedCommitment
    };

    await db.conductIncidents.put(newIncident);
    setIsAdding(false);
    setDescription('');
    setCorrectiveAction('');
    loadIncidents();
    onDataChanged?.();
  };

  const handleDeleteIncident = async (id: string) => {
    if (await appConfirm('¿Seguro que deseas eliminar este registro de boleta disciplinaria?', { title: 'Eliminar boleta de conducta', confirmLabel: 'Eliminar', variant: 'danger' })) {
      await db.conductIncidents.delete(id);
      loadIncidents();
      onDataChanged?.();
    }
  };

  // Calcular nota de conducta del periodo (Parte de 100 y resta puntos)
  const periodIncidents = incidents.filter(i => i.periodId === activePeriod);
  const totalDeductions = periodIncidents.reduce((acc, curr) => acc + curr.pointsDeducted, 0);
  const finalConductGrade = Math.max(0, 100 - totalDeductions);

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.85)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 260,
      padding: '16px'
    }}>
      <div className="glass-panel" style={{
        width: '100%',
        maxWidth: '850px',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-card)',
        borderRadius: '14px',
        overflow: 'hidden',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)'
      }}>
        {/* Cabecera */}
        <div style={{
          padding: '18px 24px',
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #f59e0b, #d97706)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.3)'
            }}>
              <ShieldAlert size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
                Expediente de Conducta y Acciones Correctivas
              </h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {student.firstLastName} {student.secondLastName} {student.firstName} ({student.idNumber}) • Sección {group.sectionCode}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => setPrintingReport(true)}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              title="Generar e imprimir informe integral de conducta del estudiante"
            >
              <Printer size={15} />
              <span>Reporte de Conducta</span>
            </button>
            <button
              onClick={() => setIsAdding(!isAdding)}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={15} />
              <span>{isAdding ? 'Ver Historial' : 'Nueva Boleta'}</span>
            </button>
            <button
              onClick={onClose}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Resumen de Calificación de Conducta MEP */}
        <div style={{
          padding: '14px 24px',
          background: 'var(--bg-main)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              onClick={() => setActivePeriod('I_PERIODO')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: activePeriod === 'I_PERIODO' ? '#4f46e5' : 'var(--bg-surface)',
                color: activePeriod === 'I_PERIODO' ? '#ffffff' : 'var(--text-muted)',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
            >
              I Periodo
            </button>
            <button
              type="button"
              onClick={() => setActivePeriod('II_PERIODO')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                border: 'none',
                background: activePeriod === 'II_PERIODO' ? '#4f46e5' : 'var(--bg-surface)',
                color: activePeriod === 'II_PERIODO' ? '#ffffff' : 'var(--text-muted)',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
            >
              II Periodo
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
            <div>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Puntos Rebajados: </span>
              <strong style={{ color: totalDeductions > 0 ? '#ef4444' : '#10b981', fontSize: '0.95rem' }}>-{totalDeductions} pts</strong>
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Nota de Conducta: </span>
              <strong style={{
                color: finalConductGrade >= 65 ? '#10b981' : '#ef4444',
                fontSize: '1.25rem',
                fontFamily: 'monospace'
              }}>
                {finalConductGrade}
              </strong>
            </div>
          </div>
        </div>

        {/* Contenido */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {isAdding ? (
            <form onSubmit={handleSaveIncident} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    Nivel de Falta (REA MEP):
                  </label>
                  <select
                    value={faultLevel}
                    onChange={(e) => handleFaultLevelChange(e.target.value as DisciplineFaultLevel)}
                    className="input-field"
                    style={{ width: '100%', padding: '8px 12px' }}
                  >
                    <option value="LEVE">Falta Leve (1 a 5 pts)</option>
                    <option value="GRAVE">Falta Grave (6 a 14 pts)</option>
                    <option value="MUY_GRAVE">Falta Muy Grave (15 a 35 pts)</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    Puntos a Rebajar:
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="40"
                    value={pointsDeducted}
                    onChange={(e) => setPointsDeducted(Number(e.target.value))}
                    className="input-field"
                    style={{ width: '100%', padding: '8px 12px' }}
                    required
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    Fecha del Incidente:
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '8px 12px' }}
                    required
                  />
                </div>
              </div>

              {/* Materia y Docente Reportante */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    Materia / Contexto donde ocurrió:
                  </label>
                  <input
                    type="text"
                    value={subjectName}
                    onChange={(e) => setSubjectName(e.target.value)}
                    placeholder="Ej: Matemática, Inglés, Recreo, Pasillo..."
                    className="input-field"
                    style={{ width: '100%', padding: '8px 12px' }}
                    required
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    Docente o Funcionario que reporta:
                  </label>
                  <input
                    type="text"
                    value={teacherNameInput}
                    onChange={(e) => setTeacherNameInput(e.target.value)}
                    placeholder="Nombre del docente reportante..."
                    className="input-field"
                    style={{ width: '100%', padding: '8px 12px' }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Descripción de los Hechos / Conducta Observada:
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detalla con claridad los hechos ocurridos dentro de la institución o en clase..."
                  rows={3}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 12px', resize: 'vertical' }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Acción Correctiva o Compromiso Formativo Establecido:
                </label>
                <input
                  type="text"
                  value={correctiveAction}
                  onChange={(e) => setCorrectiveAction(e.target.value)}
                  placeholder="Ej: Compromiso de respeto mutuo, servicio comunal interno, disculpa formal..."
                  className="input-field"
                  style={{ width: '100%', padding: '8px 12px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={notifiedGuardian}
                    onChange={(e) => setNotifiedGuardian(e.target.checked)}
                  />
                  <span>Se notificó formalmente al padre/encargado</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={signedCommitment}
                    onChange={(e) => setSignedCommitment(e.target.checked)}
                  />
                  <span>Cuenta con boleta / compromiso firmado</span>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="btn btn-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <FileCheck size={16} />
                  <span>Registrar Boleta</span>
                </button>
              </div>
            </form>
          ) : (
            <div>
              {periodIncidents.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                  <FileText size={36} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
                  <div>No hay faltas ni boletas disciplinarias registradas para el {activePeriod.replace('_', ' ')}.</div>
                  <div style={{ fontSize: '0.8rem', marginTop: '4px' }}>El estudiante mantiene una nota de conducta impecable de 100 puntos.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {periodIncidents.map(inc => (
                    <div
                      key={inc.id}
                      style={{
                        padding: '16px',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '10px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '16px'
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
                          <span className="badge" style={{
                            background: inc.faultLevel === 'LEVE' ? 'rgba(59, 130, 246, 0.15)' : inc.faultLevel === 'GRAVE' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                            color: inc.faultLevel === 'LEVE' ? '#3b82f6' : inc.faultLevel === 'GRAVE' ? '#f59e0b' : '#ef4444',
                            fontWeight: 800
                          }}>
                            {inc.faultLevel === 'LEVE' ? 'Falta Leve' : inc.faultLevel === 'GRAVE' ? 'Falta Grave' : 'Falta Muy Grave'} (-{inc.pointsDeducted} pts)
                          </span>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            📅 {formatDateDMY(inc.date)}
                          </span>
                          {inc.subjectName && (
                            <span className="badge" style={{ background: 'var(--bg-main)', color: 'var(--text-main)', fontSize: '0.72rem' }}>
                              📚 {inc.subjectName}
                            </span>
                          )}
                          {inc.teacherName && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              👤 Por: {inc.teacherName}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '6px' }}>
                          {inc.description}
                        </div>
                        {inc.correctiveAction && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            <strong>Acción Correctiva:</strong> {inc.correctiveAction}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setPrintingIncident(inc)}
                          className="btn btn-secondary btn-sm"
                          title="Imprimir Boleta Oficial MEP"
                          style={{ padding: '6px 10px' }}
                        >
                          <Printer size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteIncident(inc.id)}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '6px 10px', color: '#ef4444' }}
                          title="Eliminar registro"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal de Impresión de Reporte Integral de Conducta del Periodo */}
        {printingReport && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.92)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px'
          }}>
            <div style={{
              background: '#ffffff',
              color: '#0f172a',
              width: '100%',
              maxWidth: '850px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '28px 36px',
              borderRadius: '12px',
              boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
              fontFamily: "'Segoe UI', Roboto, sans-serif"
            }}>
              {/* Encabezado Oficial Centrado */}
              <div style={{
                position: 'relative',
                borderBottom: '2px solid #0f172a',
                paddingBottom: '14px',
                marginBottom: '18px',
                minHeight: '75px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <div style={{ textAlign: 'center', padding: '0 80px', width: '100%' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', color: '#475569' }}>
                    REPÚBLICA DE COSTA RICA • MINISTERIO DE EDUCACIÓN PÚBLICA
                  </div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, margin: '2px 0' }}>
                    {institutionName.toUpperCase()}
                  </div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#d97706' }}>
                    INFORME INTEGRAL DE EVALUACIÓN DE LA CONDUCTA • {activePeriod.replace('_', ' ')}
                  </div>
                </div>

                <div style={{
                  position: 'absolute',
                  right: 0,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '68px',
                  height: '68px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <img src={effectiveLogo} alt="Logo" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                </div>
              </div>

              {/* Ficha del Estudiante */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1.4fr 1fr',
                gap: '10px',
                fontSize: '0.84rem',
                background: '#f8fafc',
                padding: '12px 16px',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                marginBottom: '20px'
              }}>
                <div>
                  <div><strong>Estudiante:</strong> {student.firstLastName} {student.secondLastName} {student.firstName}</div>
                  <div><strong>Identificación:</strong> {student.idNumber}</div>
                  <div><strong>Sección:</strong> Sección {group.sectionCode}</div>
                </div>
                <div>
                  <div><strong>Calificación Base:</strong> 100 puntos</div>
                  <div><strong>Puntos Rebajados:</strong> -{totalDeductions} pts</div>
                  <div><strong>Calificación Final de Conducta:</strong> <strong style={{ color: finalConductGrade >= 65 ? '#15803d' : '#b91c1c', fontSize: '1.05rem' }}>{finalConductGrade}</strong> ({finalConductGrade >= 65 ? 'Aprobado' : 'Convocatoria'})</div>
                </div>
              </div>

              {/* Historial de Boletas Registradas por Docentes */}
              <div style={{ marginBottom: '24px' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', color: '#475569' }}>
                  Detalle de Faltas Registradas por el Personal Docente:
                </div>

                {periodIncidents.length === 0 ? (
                  <div style={{ padding: '16px', border: '1px dashed #cbd5e1', borderRadius: '6px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                    El estudiante no registra faltas disciplinarias durante el presente periodo lectivo. Mantiene su calificación íntegra de 100 puntos.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ background: '#0f172a', color: 'white' }}>
                        <th style={{ padding: '8px 10px', textAlign: 'center', width: '90px' }}>Fecha</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center', width: '110px' }}>Falta</th>
                        <th style={{ padding: '8px 10px', textAlign: 'left', width: '120px' }}>Materia / Docente</th>
                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Descripción de los Hechos</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center', width: '70px' }}>Rebajo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {periodIncidents.map((inc, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid #cbd5e1', background: i % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                          <td style={{ padding: '8px', textAlign: 'center', fontWeight: 600 }}>{formatDateDMY(inc.date)}</td>
                          <td style={{ padding: '8px', textAlign: 'center', fontWeight: 700 }}>
                            {inc.faultLevel === 'LEVE' ? 'Leve' : inc.faultLevel === 'GRAVE' ? 'Grave' : 'Muy Grave'}
                          </td>
                          <td style={{ padding: '8px', fontSize: '0.78rem' }}>
                            <div><strong>{inc.subjectName || 'General'}</strong></div>
                            <div style={{ color: '#64748b' }}>{inc.teacherName || 'Docente'}</div>
                          </td>
                          <td style={{ padding: '8px' }}>
                            <div>{inc.description}</div>
                            {inc.correctiveAction && (
                              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
                                <em>Acción: {inc.correctiveAction}</em>
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'center', fontWeight: 800, color: '#b91c1c' }}>
                            -{inc.pointsDeducted}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Firmas Oficiales */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', marginTop: '45px', textAlign: 'center', fontSize: '0.78rem' }}>
                <div>
                  <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '6px', height: '25px' }}></div>
                  <div style={{ fontWeight: 700 }}>Docente Guía / Coordinador</div>
                  <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Firma</div>
                </div>
                <div>
                  <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '6px', height: '25px' }}></div>
                  <div style={{ fontWeight: 700 }}>Dirección Institucional</div>
                  <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Firma y Sello Oficial</div>
                </div>
                <div>
                  <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '6px', height: '25px' }}></div>
                  <div style={{ fontWeight: 700 }}>Padre / Encargado Legal</div>
                  <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Firma de Enterado(a)</div>
                </div>
              </div>

              <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }} className="no-print">
                <button
                  type="button"
                  onClick={() => setPrintingReport(false)}
                  className="btn btn-secondary"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Printer size={16} />
                  <span>Imprimir Reporte</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Impresión de Boleta Individual Oficial */}
        {printingIncident && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.9)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px'
          }}>
            <div style={{
              background: '#ffffff',
              color: '#0f172a',
              width: '100%',
              maxWidth: '750px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '28px 36px',
              borderRadius: '12px',
              boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
              fontFamily: "'Segoe UI', Roboto, sans-serif"
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #0f172a', paddingBottom: '14px', marginBottom: '20px' }}>
                <div style={{ textAlign: 'center', flex: 1 }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', color: '#475569' }}>
                    MINISTERIO DE EDUCACIÓN PÚBLICA • CONTROL DISCIPLINARIO
                  </div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900 }}>
                    {institutionName.toUpperCase()}
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#d97706' }}>
                    BOLETA DE ACCIÓN CORRECTIVA Y COMUNICACIÓN AL HOGAR
                  </div>
                </div>
                <div style={{ width: '64px', height: '64px', flexShrink: 0 }}>
                  <img src={effectiveLogo} alt="Logo" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.84rem', background: '#f8fafc', padding: '12px', border: '1px solid #cbd5e1', borderRadius: '6px', marginBottom: '16px' }}>
                <div><strong>Estudiante:</strong> {student.firstLastName} {student.secondLastName} {student.firstName}</div>
                <div><strong>Cédula:</strong> {student.idNumber}</div>
                <div><strong>Sección:</strong> {group.sectionCode}</div>
                <div><strong>Fecha del Incidente:</strong> {formatDateDMY(printingIncident.date)}</div>
              </div>

              <div style={{ marginBottom: '16px', fontSize: '0.86rem' }}>
                <div style={{ fontWeight: 800, textTransform: 'uppercase', marginBottom: '4px', fontSize: '0.78rem', color: '#475569' }}>
                  Tipo de Falta y Rebajo en Calificación de Conducta:
                </div>
                <div style={{ padding: '8px 12px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px' }}>
                  <strong>{printingIncident.faultLevel}</strong>: Se rebajan <strong>{printingIncident.pointsDeducted} puntos</strong> de la nota de conducta correspondiente al {printingIncident.periodId.replace('_', ' ')}.
                </div>
              </div>

              <div style={{ marginBottom: '16px', fontSize: '0.86rem' }}>
                <div style={{ fontWeight: 800, textTransform: 'uppercase', marginBottom: '4px', fontSize: '0.78rem', color: '#475569' }}>
                  Descripción de los Hechos:
                </div>
                <div style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', minHeight: '60px' }}>
                  {printingIncident.description}
                </div>
              </div>

              {printingIncident.correctiveAction && (
                <div style={{ marginBottom: '24px', fontSize: '0.86rem' }}>
                  <div style={{ fontWeight: 800, textTransform: 'uppercase', marginBottom: '4px', fontSize: '0.78rem', color: '#475569' }}>
                    Acción Correctiva o Compromiso Formativo:
                  </div>
                  <div style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
                    {printingIncident.correctiveAction}
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px', marginTop: '40px', textAlign: 'center', fontSize: '0.8rem' }}>
                <div>
                  <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '6px', height: '25px' }}></div>
                  <div style={{ fontWeight: 700 }}>Docente / Coordinador</div>
                  <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Firma y Fecha</div>
                </div>
                <div>
                  <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '6px', height: '25px' }}></div>
                  <div style={{ fontWeight: 700 }}>Padre / Encargado Legal</div>
                  <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Firma de Enterado(a) y Cédula</div>
                </div>
              </div>

              <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }} className="no-print">
                <button
                  type="button"
                  onClick={() => setPrintingIncident(null)}
                  className="btn btn-secondary"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Printer size={16} />
                  <span>Imprimir Boleta</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
