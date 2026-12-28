import React, { useState, useRef } from 'react';
import {
  User,
  GraduationCap,
  Calendar,
  Phone,
  Mail,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  X,
  Building2,
  Clock,
  Layers,
  ArrowRightLeft,
  ShieldAlert,
  Printer
} from 'lucide-react';
import type {
  Student,
  Group,
  Subject,
  TeacherAssignment,
  EvaluationConfig,
  ClassSession,
  SessionStudentDetail,
  TaskGrade,
  ExamGrade,
  ProjectGrade,
  PortfolioGrade
} from '../types';
import { computeMEPStudentGrades } from '../utils/gradeCalculations';
import { ConductIncidentsModal } from './ConductIncidentsModal';
import { printElement } from '../utils/pdfExport';

interface StudentProfileModalProps {
  student: Student;
  allGroups: Group[];
  allStudents: Student[];
  subjects: Subject[];
  assignments: TeacherAssignment[];
  evaluationConfigs: EvaluationConfig[];
  sessions: ClassSession[];
  sessionDetails: SessionStudentDetail[];
  taskGrades: TaskGrade[];
  examGrades: ExamGrade[];
  projectGrades: ProjectGrade[];
  portfolioGrades: PortfolioGrade[];
  onClose: () => void;
  onRequestChangeSection?: (student: Student) => void;
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  student,
  allGroups,
  allStudents,
  subjects,
  assignments,
  evaluationConfigs,
  sessions,
  sessionDetails,
  taskGrades,
  examGrades,
  projectGrades,
  portfolioGrades,
  onClose,
  onRequestChangeSection
}) => {
  // Encontrar todas las matrículas históricas del estudiante por su cédula
  const historicalEnrollments = allStudents
    .filter(s => s.idNumber === student.idNumber)
    .map(st => {
      const grp = allGroups.find(g => g.id === st.groupId);
      return {
        enrollmentId: st.id,
        student: st,
        group: grp,
        year: grp?.year || 2026
      };
    })
    .sort((a, b) => b.year - a.year);

  const [selectedEnrollmentYear, setSelectedEnrollmentYear] = useState<number>(
    historicalEnrollments[0]?.year || 2026
  );
  const [showConductModal, setShowConductModal] = useState(false);
  const profilePrintRef = useRef<HTMLDivElement>(null);

  const activeEnrollment = historicalEnrollments.find(e => e.year === selectedEnrollmentYear) || historicalEnrollments[0];
  const activeGroup = activeEnrollment?.group;
  const activeStudentInstance = activeEnrollment?.student || student;

  // Asignaciones del grupo en ese año
  const groupAssignments = activeGroup ? assignments.filter(a => a.groupId === activeGroup.id) : [];

  // Calcular rendimiento por materia en el ciclo seleccionado
  const subjectGradesList = groupAssignments.map(asg => {
    const sub = subjects.find(s => s.id === asg.subjectId);
    const cfg = evaluationConfigs.find(c => c.assignmentId === asg.id && c.periodId === 'I_PERIODO');
    const passMark = cfg?.passingGrade ?? 70;

    const asgSessionsP1 = sessions.filter(s => s.assignmentId === asg.id && s.periodId === 'I_PERIODO');
    const asgSessionsP2 = sessions.filter(s => s.assignmentId === asg.id && s.periodId === 'II_PERIODO');

    const activeCfg: EvaluationConfig = cfg || {
      id: `tmp-${asg.id}`,
      assignmentId: asg.id,
      periodId: 'I_PERIODO',
      passingGrade: passMark,
      periodWeight: 50,
      rubrics: [
        { id: '1', key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 5 },
        { id: '2', key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 25 },
        { id: '3', key: 'tareas', label: 'Tareas', enabled: true, percentage: 10 },
        { id: '4', key: 'evaluaciones', label: 'Evaluaciones', enabled: true, percentage: 45 },
        { id: '5', key: 'proyectos', label: 'Proyectos', enabled: true, percentage: 15 }
      ],
      taskDefinitions: [],
      examDefinitions: [],
      projectDefinitions: []
    };

    const resP1 = computeMEPStudentGrades(
      activeStudentInstance,
      activeCfg,
      asgSessionsP1,
      sessionDetails,
      taskGrades.filter(t => t.periodId === 'I_PERIODO'),
      examGrades.filter(e => e.periodId === 'I_PERIODO'),
      projectGrades.filter(p => p.periodId === 'I_PERIODO'),
      portfolioGrades.filter(pf => pf.periodId === 'I_PERIODO')
    );

    let finalSubjectGrade = resP1.notaFinal;
    if (asgSessionsP2.length > 0) {
      const resP2 = computeMEPStudentGrades(
        activeStudentInstance,
        activeCfg,
        asgSessionsP2,
        sessionDetails,
        taskGrades.filter(t => t.periodId === 'II_PERIODO'),
        examGrades.filter(e => e.periodId === 'II_PERIODO'),
        projectGrades.filter(p => p.periodId === 'II_PERIODO'),
        portfolioGrades.filter(pf => pf.periodId === 'II_PERIODO')
      );
      finalSubjectGrade = Number(((resP1.notaFinal * 0.5) + (resP2.notaFinal * 0.5)).toFixed(1));
    }

    // Revisar si hubo nota de convocatoria que salve la materia
    const recExam = cfg?.recoveryGrades?.find(r => r.studentId === activeStudentInstance.id);
    if (recExam) {
      if ((recExam.convocatoria1 !== undefined && recExam.convocatoria1 >= passMark) ||
        (recExam.convocatoria2 !== undefined && recExam.convocatoria2 >= passMark)) {
        finalSubjectGrade = passMark;
      }
    }

    return {
      asgId: asg.id,
      subjectName: sub?.name || 'Materia',
      code: sub?.code || 'ASG',
      color: sub?.color || '#4f46e5',
      notaFinal: finalSubjectGrade,
      condicion: finalSubjectGrade >= passMark ? 'Aprobado' : 'Aplazado',
      faltas: resP1.effectiveFaltas
    };
  });

  const generalAverage = subjectGradesList.length > 0
    ? Number((subjectGradesList.reduce((acc, s) => acc + s.notaFinal, 0) / subjectGradesList.length).toFixed(1))
    : 85;

  const totalFailed = subjectGradesList.filter(s => s.condicion === 'Aplazado').length;

  return (
    <div
      className="modal-overlay printable-modal-overlay"
      style={{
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
      }}
    >
      <div ref={profilePrintRef} className="glass-panel dossier-print-container" style={{
        width: '850px',
        maxWidth: '96vw',
        maxHeight: '92vh',
        background: 'var(--bg-main)',
        borderRadius: '20px',
        border: '1px solid var(--border-subtle)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Cabecera del Expediente */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.12), rgba(6, 182, 212, 0.06))'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{
              width: '52px',
              height: '52px',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              boxShadow: '0 4px 14px rgba(79, 70, 229, 0.35)',
              fontWeight: 800,
              fontSize: '1.25rem'
            }}>
              {student.firstName.charAt(0)}{student.firstLastName.charAt(0)}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900 }}>
                  {student.firstLastName} {student.secondLastName} {student.firstName}
                </h3>
                {student.status && student.status !== 'ACTIVE' && (
                  <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
                    {student.status === 'TRANSFERRED' ? 'Trasladado' : student.status === 'WITHDRAWN' ? 'Retirado' : 'Graduado'}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '4px', fontSize: '0.82rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                <span>Cédula: <strong style={{ color: 'var(--text-main)', fontFamily: 'monospace' }}>{student.idNumber}</strong></span>
                {student.studentEmail && (
                  <span>• Correo: <strong style={{ color: '#4f46e5' }}>{student.studentEmail}</strong></span>
                )}
                {student.accommodation && student.accommodation !== 'NONE' && (
                  <span>• Adecuación: <strong style={{ color: '#f59e0b' }}>{student.accommodation}</strong></span>
                )}
                {(student.guardianName || student.parentContact || student.guardianRelation) && (
                  <span>
                    • Encargado:{' '}
                    <strong style={{ color: 'var(--text-main)' }}>
                      {student.guardianName || 'Sin nombre'}
                      {student.guardianRelation ? ` (${student.guardianRelation})` : ''}
                      {student.parentContact ? ` • Tel: ${student.parentContact}` : ''}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => {
                if (profilePrintRef.current) {
                  printElement(profilePrintRef.current, {
                    orientation: 'portrait',
                    title: `Expediente_${student.firstLastName}_${student.firstName}`,
                    fitToSinglePage: true
                  });
                }
              }}
              className="btn btn-primary btn-sm no-print"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              title="Imprimir expediente o guardar en PDF"
            >
              <Printer size={15} />
              <span>Imprimir PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setShowConductModal(true)}
              className="btn btn-secondary btn-sm no-print"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, borderColor: '#f59e0b', color: '#f59e0b' }}
              title="Ver expediente disciplinario y registrar boletas MEP"
            >
              <ShieldAlert size={15} />
              <span>Conducta / Boletas</span>
            </button>

            {onRequestChangeSection && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestChangeSection(student);
                }}
                className="btn btn-secondary btn-sm no-print"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              >
                <ArrowRightLeft size={15} color="#4f46e5" />
                <span>Cambiar de Sección</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="no-print"
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-muted)',
                padding: '6px',
                borderRadius: '8px'
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Selector de Historial de Ciclos Cursados */}
        <div className="no-print" style={{
          display: 'flex',
          gap: '8px',
          padding: '12px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)',
          alignItems: 'center'
        }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)', marginRight: '6px' }}>
            Historial de Cursos:
          </span>
          {historicalEnrollments.map(enr => (
            <button
              key={enr.year}
              type="button"
              onClick={() => setSelectedEnrollmentYear(enr.year)}
              className={`btn btn-sm ${selectedEnrollmentYear === enr.year ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.8rem', fontWeight: 700, borderRadius: '8px' }}
            >
              Año {enr.year} ({enr.group ? enr.group.sectionCode : 'Sin sección'})
            </button>
          ))}
        </div>

        {/* Cuerpo del Expediente */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Métricas del Ciclo Seleccionado */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
            <div style={{ background: 'var(--bg-card)', padding: '16px', borderRadius: '14px', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Sección Asignada</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#4f46e5', marginTop: '2px' }}>
                {activeGroup ? activeGroup.sectionCode : 'Sin Sección'}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {activeGroup ? `${activeGroup.grade}° Grado` : 'Pendiente de asignar'}
              </div>
            </div>

            <div style={{ background: 'var(--bg-card)', padding: '16px', borderRadius: '14px', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Promedio General</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 900, color: generalAverage >= 70 ? '#10b981' : '#ef4444', marginTop: '2px' }}>
                {generalAverage}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {totalFailed === 0 ? 'Sin materias aplazadas' : `${totalFailed} materia(s) en riesgo`}
              </div>
            </div>

            <div style={{ background: 'var(--bg-card)', padding: '16px', borderRadius: '14px', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Condición Académica</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 900, color: totalFailed === 0 ? '#10b981' : '#ef4444', marginTop: '4px' }}>
                {totalFailed === 0 ? 'Aprobado' : 'Aplazado'}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {selectedEnrollmentYear}
              </div>
            </div>
          </div>

          {/* Tarjeta de Datos de Contacto y Encargado Legal */}
          <div style={{
            background: 'var(--bg-card)',
            padding: '14px 18px',
            borderRadius: '14px',
            border: '1px solid var(--border-subtle)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: '12px'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Correo del Estudiante</div>
              <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-main)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '5px', wordBreak: 'break-all' }}>
                <Mail size={13} color="#4f46e5" style={{ flexShrink: 0 }} />
                <span>{student.studentEmail || 'No registrado'}</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Nombre del Encargado</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '3px' }}>
                {student.guardianName || 'No registrado'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Parentesco</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0284c7', marginTop: '3px' }}>
                {student.guardianRelation || 'No especificado'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Teléfono Encargado</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Phone size={13} color="#10b981" style={{ flexShrink: 0 }} />
                <span>{student.parentContact || 'No registrado'}</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Correo del Encargado</div>
              <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-main)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '5px', wordBreak: 'break-all' }}>
                <Mail size={13} color="#0284c7" style={{ flexShrink: 0 }} />
                <span>{student.guardianEmail || 'No registrado'}</span>
              </div>
            </div>
          </div>

          {/* Tabla de Calificaciones por Asignatura */}
          <div style={{ background: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800 }}>
                Rendimiento por Materia en el Ciclo {selectedEnrollmentYear}
              </h4>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {subjectGradesList.length} Asignaturas evaluadas
              </span>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                  <th style={{ padding: '10px 16px' }}>Materia</th>
                  <th style={{ padding: '10px 16px', textAlign: 'center' }}>Código</th>
                  <th style={{ padding: '10px 16px', textAlign: 'center' }}>Faltas</th>
                  <th style={{ padding: '10px 16px', textAlign: 'center' }}>Nota Final</th>
                  <th style={{ padding: '10px 16px', textAlign: 'center' }}>Condición</th>
                </tr>
              </thead>
              <tbody>
                {subjectGradesList.map(s => (
                  <tr key={s.asgId} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '10px 16px', fontWeight: 700 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: s.color }} />
                        <span>{s.subjectName}</span>
                      </div>
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'center', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                      {s.code}
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'center' }}>
                      {s.faltas}
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'center', fontWeight: 800, color: s.notaFinal >= 70 ? '#10b981' : '#ef4444' }}>
                      {s.notaFinal}
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'center' }}>
                      <span style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        background: s.condicion === 'Aprobado' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                        color: s.condicion === 'Aprobado' ? '#10b981' : '#ef4444'
                      }}>
                        {s.condicion}
                      </span>
                    </td>
                  </tr>
                ))}

                {subjectGradesList.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No hay materias asignadas en esta sección para este año lectivo.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal de Conducta */}
        {showConductModal && activeGroup && (
          <ConductIncidentsModal
            student={activeStudentInstance}
            group={activeGroup}
            onClose={() => setShowConductModal(false)}
          />
        )}
      </div>
    </div>
  );
};
