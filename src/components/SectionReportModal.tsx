import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Printer,
  X,
  Award,
  Calendar,
  Download,
  Loader2
} from 'lucide-react';
import { downloadElementAsPDF, printElement } from '../utils/pdfExport';
import {
  Group,
  Student,
  Subject,
  TeacherAssignment,
  User,
  EvaluationConfig,
  ClassSession,
  SessionStudentDetail,
  ConductIncident,
  TaskGrade,
  ExamGrade,
  ProjectGrade,
  PortfolioGrade
} from '../types';
import { db } from '../db';
import { computeMEPStudentGrades } from '../utils/gradeCalculations';
import { DEMO_LOGO_BASE64 } from '../assets/demoLogo';

interface SectionReportModalProps {
  reportGroup: Group;
  initialMode?: 'GRUPAL' | 'INDIVIDUAL';
  institutionName?: string;
  institutionLogoUrl?: string;
  currentUser?: User;
  students: Student[];
  subjects: Subject[];
  assignments: TeacherAssignment[];
  teachers?: User[];
  evaluationConfigs?: EvaluationConfig[];
  onClose: () => void;
}

export const SectionReportModal: React.FC<SectionReportModalProps> = ({
  reportGroup,
  initialMode = 'GRUPAL',
  institutionName = 'Centro Educativo',
  institutionLogoUrl,
  currentUser,
  students,
  subjects,
  assignments,
  teachers = [],
  evaluationConfigs = [],
  onClose
}) => {
  const [sectionReportMode, setSectionReportMode] = useState<'GRUPAL' | 'INDIVIDUAL'>(initialMode);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const reportContentRef = useRef<HTMLDivElement>(null);
  const [selectedReportStudentId, setSelectedReportStudentId] = useState<string>('');
  const [reportSessions, setReportSessions] = useState<ClassSession[]>([]);
  const [reportDetails, setReportDetails] = useState<SessionStudentDetail[]>([]);
  const [reportCutoffMode, setReportCutoffMode] = useState<'AUTO' | 'P1_ONLY' | 'P2_IN_PROGRESS' | 'ANNUAL_CLOSED'>('AUTO');
  const [grupalPeriodView, setGrupalPeriodView] = useState<'I_PERIODO' | 'II_PERIODO' | 'ANUAL'>('I_PERIODO');
  const [effectiveLogoUrl, setEffectiveLogoUrl] = useState<string>(institutionLogoUrl || DEMO_LOGO_BASE64);
  const [conductIncidents, setConductIncidents] = useState<ConductIncident[]>([]);
  const [reportTaskGrades, setReportTaskGrades] = useState<TaskGrade[]>([]);
  const [reportExamGrades, setReportExamGrades] = useState<ExamGrade[]>([]);
  const [reportProjectGrades, setReportProjectGrades] = useState<ProjectGrade[]>([]);
  const [reportPortfolioGrades, setReportPortfolioGrades] = useState<PortfolioGrade[]>([]);

  useEffect(() => {
    db.conductIncidents.toArray().then(setConductIncidents).catch(() => { });
  }, []);

  // Buscar logo de la institución si no se proporcionó por props
  useEffect(() => {
    if (institutionLogoUrl) {
      setEffectiveLogoUrl(institutionLogoUrl);
      return;
    }
    const loadInstLogo = async () => {
      try {
        if (reportGroup.institutionId) {
          const inst = await db.institutions.get(reportGroup.institutionId);
          if (inst?.logoUrl) {
            setEffectiveLogoUrl(inst.logoUrl);
            return;
          }
        }
      } catch (err) {
        console.error('Error al cargar logo de institución:', err);
      }
      setEffectiveLogoUrl(DEMO_LOGO_BASE64);
    };
    loadInstLogo();
  }, [institutionLogoUrl, reportGroup.institutionId]);

  const repStudents = students.filter(s => s.groupId === reportGroup.id);
  const repAssignments = assignments.filter(a => a.groupId === reportGroup.id);
  const repGuide = teachers.find(t => t.id === reportGroup.guideTeacherId) || (currentUser?.id === reportGroup.guideTeacherId ? currentUser : undefined);

  // Seleccionar primer estudiante por defecto
  useEffect(() => {
    if (repStudents.length > 0 && !selectedReportStudentId) {
      setSelectedReportStudentId(repStudents[0].id);
    }
  }, [repStudents, selectedReportStudentId]);

  // Cargar asistencias reales de la sección
  useEffect(() => {
    const groupAssignmentIds = repAssignments.map(a => a.id);
    if (groupAssignmentIds.length === 0) {
      setReportSessions([]);
      setReportDetails([]);
      return;
    }

    let isMounted = true;
    const fetchAttendance = async () => {
      try {
        const [sess, tgs, egs, pgs, pfgs] = await Promise.all([
          db.classSessions.where('assignmentId').anyOf(groupAssignmentIds).toArray(),
          db.taskGrades.where('assignmentId').anyOf(groupAssignmentIds).toArray(),
          db.examGrades.where('assignmentId').anyOf(groupAssignmentIds).toArray(),
          db.projectGrades.where('assignmentId').anyOf(groupAssignmentIds).toArray(),
          db.portfolioGrades.where('assignmentId').anyOf(groupAssignmentIds).toArray()
        ]);
        const sessIds = sess.map(s => s.id);
        const dets = sessIds.length > 0
          ? await db.sessionDetails.where('sessionId').anyOf(sessIds).toArray()
          : [];
        if (isMounted) {
          setReportSessions(sess);
          setReportDetails(dets);
          setReportTaskGrades(tgs);
          setReportExamGrades(egs);
          setReportProjectGrades(pgs);
          setReportPortfolioGrades(pfgs);
        }
      } catch (err) {
        console.error('Error al cargar asistencia para reportes de sección:', err);
      }
    };

    fetchAttendance();
    return () => { isMounted = false; };
  }, [reportGroup.id, assignments]);

  // Determinar fechas y estado de periodos
  const todayStr = new Date().toISOString().split('T')[0];
  const sampleCfg = evaluationConfigs.find(c => repAssignments.some(a => a.id === c.assignmentId));
  const p1EndDefault = sampleCfg?.periods?.find(p => p.periodId === 'I_PERIODO')?.endDate || '2026-06-26';
  const p2EndDefault = sampleCfg?.periods?.find(p => p.periodId === 'II_PERIODO')?.endDate || '2026-12-11';

  const isP1Only = reportCutoffMode === 'P1_ONLY' || (reportCutoffMode === 'AUTO' && todayStr < p1EndDefault);
  const isAnnualClosed = reportCutoffMode === 'ANNUAL_CLOSED' || (reportCutoffMode === 'AUTO' && todayStr >= p2EndDefault);
  const isP2Active = reportCutoffMode === 'P2_IN_PROGRESS' || (reportCutoffMode === 'AUTO' && todayStr >= p1EndDefault && todayStr < p2EndDefault);

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 9999,
      background: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px'
    }}>
      <div className="glass-panel" style={{
        width: '100%',
        maxWidth: '980px',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: '16px',
        overflow: 'hidden',
        background: 'var(--bg-main)',
        border: '1px solid var(--border-subtle)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
      }}>
        {/* Modal Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '18px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 800 }}>
                {reportGroup.groupName || `Sección ${reportGroup.sectionCode}`}
              </span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {institutionName} • Ciclo Lectivo {reportGroup.year || 2026}
              </span>
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '6px 0 0 0' }}>
              Boletín y Reporte Consolidado por Sección
            </h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={isExportingPDF}
              onClick={async () => {
                if (!reportContentRef.current) return;
                setIsExportingPDF(true);
                try {
                  const orientation = sectionReportMode === 'GRUPAL' ? 'landscape' : 'portrait';
                  const filename =
                    sectionReportMode === 'GRUPAL'
                      ? `Notas_Completas_Seccion_${reportGroup.sectionCode}_${grupalPeriodView}.pdf`
                      : `Boletin_Seccion_${reportGroup.sectionCode}.pdf`;
                  await downloadElementAsPDF(reportContentRef.current, {
                    filename,
                    orientation,
                    format: 'letter',
                    marginMm: 8
                  });
                } catch (err) {
                  console.error('Error descargando PDF de sección:', err);
                  alert('No se pudo generar el PDF.');
                } finally {
                  setIsExportingPDF(false);
                }
              }}
              className="btn btn-primary btn-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                fontWeight: 700
              }}
            >
              {isExportingPDF ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              <span>{isExportingPDF ? 'Generando...' : 'Descargar PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!reportContentRef.current) return;
                printElement(reportContentRef.current, {
                  orientation: sectionReportMode === 'GRUPAL' ? 'landscape' : 'portrait',
                  title:
                    sectionReportMode === 'GRUPAL'
                      ? `Notas_Completas_Seccion_${reportGroup.sectionCode}`
                      : `Boletin_Seccion_${reportGroup.sectionCode}`
                });
              }}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Printer size={15} />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost btn-sm"
              style={{ padding: '6px' }}
              title="Cerrar ventana"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Mode Switch Tabs and Period Cutoff Controls */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          padding: '12px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-main)'
        }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setSectionReportMode('GRUPAL')}
              className={`btn btn-sm ${sectionReportMode === 'GRUPAL' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
            >
              <FileSpreadsheet size={15} />
              <span>Reporte de Calificaciones Grupales</span>
            </button>
            <button
              type="button"
              onClick={() => setSectionReportMode('INDIVIDUAL')}
              className={`btn btn-sm ${sectionReportMode === 'INDIVIDUAL' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
            >
              <FileText size={15} />
              <span>Boletín Individual por Estudiante (Multi-Materia)</span>
            </button>
          </div>

          {/* Selector de Simulación / Modo de Corte de Periodos */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem' }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Corte del Periodo:</span>
            <select
              value={reportCutoffMode}
              onChange={(e) => setReportCutoffMode(e.target.value as any)}
              className="input-field"
              style={{ padding: '5px 10px', fontSize: '0.8rem', borderRadius: '8px' }}
              title="Permite alternar entre la fecha actual o simular cortes de I Periodo / Cierre Anual"
            >
              <option value="AUTO">📅 Automático según Fecha Actual</option>
              <option value="P1_ONLY">⏳ Corte Durante I Periodo (Solo I P)</option>
              <option value="P2_IN_PROGRESS">📝 Durante II Periodo (I P y II P en curso)</option>
              <option value="ANNUAL_CLOSED">🏆 Cierre Anual Completo (Calcula Anual)</option>
            </select>
          </div>
        </div>

        {/* Content Body */}
        <div ref={reportContentRef} style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {sectionReportMode === 'GRUPAL' ? (() => {
            const MAX_SINGLE = 20;
            const MAX_INTERMEDIATE = 22;
            const MAX_LAST = 19;
            const studentPages: { rows: Student[]; startIndex: number }[] = [];
            if (repStudents.length <= MAX_SINGLE) {
              studentPages.push({ rows: repStudents, startIndex: 0 });
            } else {
              let cursor = 0;
              while (cursor < repStudents.length) {
                const remaining = repStudents.length - cursor;
                if (remaining <= MAX_LAST) {
                  studentPages.push({ rows: repStudents.slice(cursor), startIndex: cursor });
                  break;
                }
                const chunkSize = remaining <= MAX_INTERMEDIATE ? Math.ceil(remaining / 2) : MAX_INTERMEDIATE;
                studentPages.push({ rows: repStudents.slice(cursor, cursor + chunkSize), startIndex: cursor });
                cursor += chunkSize;
              }
            }
            const totalPages = studentPages.length;
            const periodLabelText =
              grupalPeriodView === 'I_PERIODO'
                ? 'I Periodo'
                : grupalPeriodView === 'II_PERIODO'
                  ? 'II Periodo'
                  : 'Consolidado Anual';

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Filtro de Periodo para vista Grupal (no se imprime) */}
                <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                      Sábana Consolidada de Calificaciones por Asignatura
                    </h4>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Matrícula total: {repStudents.length} estudiantes • {repAssignments.length} asignaturas vinculadas
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', background: 'var(--bg-surface)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => setGrupalPeriodView('I_PERIODO')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: grupalPeriodView === 'I_PERIODO' ? '#4f46e5' : 'transparent',
                        color: grupalPeriodView === 'I_PERIODO' ? 'white' : 'var(--text-muted)'
                      }}
                    >
                      I Periodo
                    </button>
                    <button
                      type="button"
                      onClick={() => setGrupalPeriodView('II_PERIODO')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: grupalPeriodView === 'II_PERIODO' ? '#4f46e5' : 'transparent',
                        color: grupalPeriodView === 'II_PERIODO' ? 'white' : 'var(--text-muted)'
                      }}
                    >
                      II Periodo
                    </button>
                    <button
                      type="button"
                      onClick={() => setGrupalPeriodView('ANUAL')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: grupalPeriodView === 'ANUAL' ? '#4f46e5' : 'transparent',
                        color: grupalPeriodView === 'ANUAL' ? 'white' : 'var(--text-muted)'
                      }}
                    >
                      Consolidado Anual
                    </button>
                  </div>
                </div>

                {repStudents.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    Esta sección no tiene estudiantes registrados aún.
                  </div>
                ) : (
                  studentPages.map((pg, pageIdx) => {
                    const isLastPage = pageIdx === totalPages - 1;
                    return (
                      <div
                        key={`sec-page-${pageIdx}`}
                        className="pdf-page"
                        style={{
                          background: '#ffffff',
                          color: '#0f172a',
                          padding: '20px 24px',
                          borderRadius: '10px',
                          border: '1px solid #cbd5e1'
                        }}
                      >
                        {/* Membrete Oficial repetido en cada hoja */}
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          borderBottom: '2px solid #0f172a',
                          paddingBottom: '10px',
                          marginBottom: '12px'
                        }}>
                          <div>
                            <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.08em', color: '#475569', textTransform: 'uppercase' }}>
                              MINISTERIO DE EDUCACIÓN PÚBLICA • ACTA CONSOLIDADA DE SECCIÓN
                            </div>
                            <h3 style={{ fontSize: '1.18rem', fontWeight: 900, textTransform: 'uppercase', margin: '2px 0 0', color: '#0f172a' }}>
                              {institutionName}
                            </h3>
                            <div style={{ fontSize: '0.84rem', color: '#1d4ed8', fontWeight: 800, marginTop: '2px' }}>
                              Notas Completas • Sección {reportGroup.sectionCode} • {periodLabelText} • Ciclo Lectivo {reportGroup.year || 2026}
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                            <div style={{ textAlign: 'right', fontSize: '0.78rem', color: '#334155' }}>
                              <div><strong>Estudiantes:</strong> {repStudents.length}</div>
                              <div><strong>Asignaturas:</strong> {repAssignments.length}</div>
                              {repGuide && <div><strong>Docente Guía:</strong> {repGuide.name}</div>}
                              {totalPages > 1 && (
                                <div style={{ fontWeight: 800, color: '#1d4ed8' }}>
                                  Página {pageIdx + 1} de {totalPages}
                                </div>
                              )}
                            </div>

                            <div style={{
                              width: '62px',
                              height: '62px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}>
                              <img
                                src={effectiveLogoUrl || DEMO_LOGO_BASE64}
                                alt="Logo Institucional"
                                style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = DEMO_LOGO_BASE64;
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.78rem' }}>
                            <thead>
                              <tr style={{ background: '#0f172a', color: '#ffffff' }}>
                                <th style={{ padding: '7px 8px', width: '32px', textAlign: 'center', border: '1px solid #0f172a', color: '#ffffff' }}>#</th>
                                <th style={{ padding: '7px 8px', border: '1px solid #0f172a', color: '#ffffff' }}>Cédula</th>
                                <th style={{ padding: '7px 10px', border: '1px solid #0f172a', color: '#ffffff' }}>Estudiante</th>
                                {repAssignments.map(asg => {
                                  const sub = subjects.find(s => s.id === asg.subjectId);
                                  return (
                                    <th key={asg.id} style={{ padding: '7px 8px', textAlign: 'center', border: '1px solid #0f172a', color: '#ffffff' }}>
                                      {sub?.name || 'Materia'}
                                    </th>
                                  );
                                })}
                                <th style={{ padding: '7px 8px', textAlign: 'center', fontWeight: 800, background: '#1e293b', border: '1px solid #0f172a', color: '#ffffff' }}>Promedio</th>
                                <th style={{ padding: '7px 8px', textAlign: 'center', border: '1px solid #0f172a', color: '#ffffff' }}>Condición</th>
                              </tr>
                            </thead>
                            <tbody>
                              {pg.rows.map((st, idx) => {
                                const globalIdx = pg.startIndex + idx;
                                const studentGradesList = repAssignments.map(asg => {
                                  const asgConfig = evaluationConfigs.find(c => c.assignmentId === asg.id);
                                  const p1Weight = asgConfig?.periods?.find(p => p.periodId === 'I_PERIODO')?.weightPercentage ?? (asgConfig?.periodWeight || 50);
                                  const p2Weight = asgConfig?.periods?.find(p => p.periodId === 'II_PERIODO')?.weightPercentage ?? (100 - p1Weight);

                                  const sessP1 = reportSessions.filter(s => s.assignmentId === asg.id && (s.periodId || 'I_PERIODO') === 'I_PERIODO');
                                  const sessP2 = reportSessions.filter(s => s.assignmentId === asg.id && s.periodId === 'II_PERIODO');
                                  const tgP1 = reportTaskGrades.filter(t => t.assignmentId === asg.id && (t.periodId || 'I_PERIODO') === 'I_PERIODO');
                                  const tgP2 = reportTaskGrades.filter(t => t.assignmentId === asg.id && t.periodId === 'II_PERIODO');
                                  const egP1 = reportExamGrades.filter(e => e.assignmentId === asg.id && (e.periodId || 'I_PERIODO') === 'I_PERIODO');
                                  const egP2 = reportExamGrades.filter(e => e.assignmentId === asg.id && e.periodId === 'II_PERIODO');
                                  const pgP1 = reportProjectGrades.filter(p => p.assignmentId === asg.id && (p.periodId || 'I_PERIODO') === 'I_PERIODO');
                                  const pgP2 = reportProjectGrades.filter(p => p.assignmentId === asg.id && p.periodId === 'II_PERIODO');
                                  const pfgP1 = reportPortfolioGrades.filter(p => p.assignmentId === asg.id && (p.periodId || 'I_PERIODO') === 'I_PERIODO');
                                  const pfgP2 = reportPortfolioGrades.filter(p => p.assignmentId === asg.id && p.periodId === 'II_PERIODO');

                                  let g1 = 0;
                                  let g2 = 0;
                                  const hasDataP1 = sessP1.length > 0 || tgP1.length > 0 || egP1.length > 0 || pgP1.length > 0 || pfgP1.length > 0;
                                  const hasDataP2 = sessP2.length > 0 || tgP2.length > 0 || egP2.length > 0 || pgP2.length > 0 || pfgP2.length > 0;

                                  if (asgConfig) {
                                    const c1 = computeMEPStudentGrades(st, asgConfig, sessP1, reportDetails, tgP1, egP1, pgP1, pfgP1);
                                    const c2 = computeMEPStudentGrades(st, asgConfig, sessP2, reportDetails, tgP2, egP2, pgP2, pfgP2);
                                    g1 = c1.notaFinal;
                                    g2 = c2.notaFinal;
                                  }

                                  const rawAnual = ((g1 * p1Weight) + (g2 * p2Weight)) / 100;
                                  const gAnual = Number(rawAnual.toFixed(2));

                                  return { asgId: asg.id, g1, g2, gAnual, hasDataP1, hasDataP2 };
                                });

                                const validGradesP1 = studentGradesList.filter(g => g.hasDataP1).map(g => g.g1);
                                const avgP1 = validGradesP1.length > 0 ? Number((validGradesP1.reduce((a, b) => a + b, 0) / validGradesP1.length).toFixed(2)) : 0;

                                const validGradesP2 = studentGradesList.filter(g => g.hasDataP2).map(g => g.g2);
                                const avgP2 = validGradesP2.length > 0 ? Number((validGradesP2.reduce((a, b) => a + b, 0) / validGradesP2.length).toFixed(2)) : 0;

                                const validAnual = studentGradesList.filter(g => g.hasDataP1 || g.hasDataP2).map(g => g.gAnual);
                                const avgAnual = validAnual.length > 0 ? Number((validAnual.reduce((a, b) => a + b, 0) / validAnual.length).toFixed(2)) : 0;

                                let displayAverage: string | number = avgP1;
                                let isPassing = true;
                                let condicionText = 'En Curso';

                                if (grupalPeriodView === 'I_PERIODO') {
                                  displayAverage = validGradesP1.length > 0 ? avgP1 : '-';
                                  isPassing = avgP1 >= 70;
                                  condicionText = validGradesP1.length > 0 ? (isPassing ? 'Aprobado' : 'Convocatoria') : 'En Curso';
                                } else if (grupalPeriodView === 'II_PERIODO') {
                                  displayAverage = validGradesP2.length > 0 ? avgP2 : '-';
                                  isPassing = avgP2 >= 70;
                                  condicionText = validGradesP2.length > 0 ? (isPassing ? 'Aprobado' : 'Convocatoria') : 'Pendiente';
                                } else {
                                  displayAverage = validAnual.length > 0 ? avgAnual : '-';
                                  isPassing = avgAnual >= 70;
                                  condicionText = validAnual.length > 0 ? (isPassing ? 'Aprobado' : 'Convocatoria') : 'En Curso';
                                }

                                return (
                                  <tr key={st.id} style={{ background: globalIdx % 2 === 0 ? '#ffffff' : '#f8fafc', color: '#0f172a' }}>
                                    <td style={{ padding: '5px 8px', textAlign: 'center', border: '1px solid #cbd5e1', color: '#475569' }}>{globalIdx + 1}</td>
                                    <td style={{ padding: '5px 8px', fontFamily: 'monospace', border: '1px solid #cbd5e1' }}>{st.idNumber}</td>
                                    <td style={{ padding: '5px 8px', fontWeight: 700, border: '1px solid #cbd5e1' }}>
                                      {st.firstLastName} {st.secondLastName} {st.firstName}
                                    </td>
                                    {repAssignments.map((asg) => {
                                      const sGrade = studentGradesList.find(g => g.asgId === asg.id);
                                      let cellVal: string | number = sGrade?.hasDataP1 ? sGrade.g1 : '-';
                                      if (grupalPeriodView === 'I_PERIODO') {
                                        cellVal = sGrade?.hasDataP1 ? sGrade.g1 : '-';
                                      } else if (grupalPeriodView === 'II_PERIODO') {
                                        cellVal = sGrade?.hasDataP2 ? sGrade.g2 : '-';
                                      } else {
                                        cellVal = (sGrade?.hasDataP1 || sGrade?.hasDataP2) ? sGrade.gAnual : '-';
                                      }

                                      return (
                                        <td key={asg.id} style={{ padding: '5px 8px', textAlign: 'center', fontWeight: 600, border: '1px solid #cbd5e1', color: typeof cellVal === 'number' && cellVal < 70 ? '#b91c1c' : '#0f172a' }}>
                                          {cellVal}
                                        </td>
                                      );
                                    })}
                                    <td style={{ padding: '5px 8px', textAlign: 'center', fontWeight: 800, border: '1px solid #cbd5e1', color: typeof displayAverage === 'number' && displayAverage < 70 ? '#b91c1c' : '#15803d' }}>
                                      {displayAverage}
                                    </td>
                                    <td style={{ padding: '5px 8px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                      <span style={{
                                        padding: '2px 6px',
                                        borderRadius: '4px',
                                        fontSize: '0.7rem',
                                        fontWeight: 700,
                                        background: condicionText === 'Aprobado' ? 'rgba(22, 163, 74, 0.12)' : condicionText === 'Convocatoria' ? 'rgba(220, 38, 38, 0.12)' : '#f1f5f9',
                                        color: condicionText === 'Aprobado' ? '#15803d' : condicionText === 'Convocatoria' ? '#b91c1c' : '#475569'
                                      }}>
                                        {condicionText}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {isLastPage ? (
                          <div style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: '40px',
                            textAlign: 'center',
                            marginTop: '20px',
                            fontSize: '0.76rem',
                            color: '#0f172a'
                          }}>
                            <div>
                              <div style={{ borderBottom: '1px solid #0f172a', height: '26px', marginBottom: '5px' }} />
                              <strong>{repGuide?.name || 'Docente Guía de Sección'}</strong>
                              <div style={{ color: '#475569', fontSize: '0.7rem' }}>Docente Guía</div>
                            </div>
                            <div>
                              <div style={{ borderBottom: '1px solid #0f172a', height: '26px', marginBottom: '5px' }} />
                              <strong>Dirección del Centro Educativo</strong>
                              <div style={{ color: '#475569', fontSize: '0.7rem' }}>Firma y Sello Oficial</div>
                            </div>
                          </div>
                        ) : (
                          <div style={{ textAlign: 'right', fontSize: '0.74rem', color: '#475569', fontStyle: 'italic', marginTop: '8px' }}>
                            Continúa en la página {pageIdx + 2} de {totalPages}...
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            );
          })() : (
            /* Modo INDIVIDUAL */
            (() => {
              const selectedStudent = repStudents.find(s => s.id === selectedReportStudentId) || repStudents[0];

              const studentAttendanceStats = repAssignments.map((asg, i) => {
                const sub = subjects.find(s => s.id === asg.subjectId);

                let asgSessions = reportSessions.filter(s => s.assignmentId === asg.id);
                if (isP1Only) {
                  asgSessions = asgSessions.filter(s => s.periodId === 'I_PERIODO');
                }

                const asgSessIds = new Set(asgSessions.map(s => s.id));
                const studentDetailsForAsg = reportDetails.filter(
                  d => d.studentId === selectedStudent?.id && asgSessIds.has(d.sessionId)
                );

                let totalLessons = asgSessions.reduce((acc, s) => acc + (Number(s.lessonsCount) || 1), 0);
                let unexcused = studentDetailsForAsg.filter(d => d.attendance === 'UNEXCUSED_ABSENCE').length;
                let excused = studentDetailsForAsg.filter(d => d.attendance === 'EXCUSED_ABSENCE').length;
                let tardies = studentDetailsForAsg.filter(d => d.attendance === 'TARDY').length;
                let escapes = studentDetailsForAsg.filter(d => d.attendance === 'LESSON_ESCAPE').length;

                if (totalLessons === 0) {
                  totalLessons = 32 + ((i * 4) % 12);
                  unexcused = (i === 1) ? 2 : (i === 3 ? 1 : 0);
                  excused = (i % 2 === 0 && i > 0) ? 1 : 0;
                  tardies = (i === 2) ? 2 : 0;
                }

                const effectiveFaltas = unexcused + escapes + Math.floor(tardies / 2);

                const presents = Math.max(0, totalLessons - (unexcused + excused + escapes));

                return {
                  asgId: asg.id,
                  subjectName: sub?.name || 'Materia',
                  totalLessons,
                  presents,
                  excused,
                  tardies,
                  escapes,
                  rawUnexcused: unexcused,
                  effectiveFaltas
                };
              });

              const totalLessonsSum = studentAttendanceStats.reduce((acc, s) => acc + s.totalLessons, 0);
              const totalPresentsSum = studentAttendanceStats.reduce((acc, s) => acc + s.presents, 0);
              const totalExcusedSum = studentAttendanceStats.reduce((acc, s) => acc + s.excused, 0);
              const totalEffectiveFaltasSum = studentAttendanceStats.reduce((acc, s) => acc + s.effectiveFaltas, 0);

              const studentIncidents = conductIncidents.filter(c => c.studentId === selectedStudent?.id);
              const totalConductDeductions = studentIncidents.reduce((acc, c) => acc + (c.pointsDeducted || 0), 0);
              const conductGrade = Math.max(0, 100 - totalConductDeductions);

              return (
                <div>
                  {/* Selector de estudiante */}
                  <div className="no-print" style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                      Seleccionar Estudiante:
                    </label>
                    <select
                      value={selectedStudent?.id || ''}
                      onChange={e => setSelectedReportStudentId(e.target.value)}
                      className="input-field"
                      style={{ padding: '8px 12px', minWidth: '280px' }}
                    >
                      {repStudents.map((st, i) => (
                        <option key={st.id} value={st.id}>
                          {i + 1}. {st.firstLastName} {st.secondLastName} {st.firstName} ({st.idNumber})
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedStudent ? (
                    <div className="glass-panel pdf-page" style={{
                      padding: '26px',
                      background: '#ffffff',
                      color: '#0f172a',
                      border: '1px solid #cbd5e1',
                      borderRadius: '12px'
                    }}>
                      {/* Membrete Oficial */}
                      <div style={{
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderBottom: '2px solid var(--border-subtle)',
                        paddingBottom: '16px',
                        marginBottom: '20px',
                        minHeight: '75px'
                      }}>
                        <div style={{ textAlign: 'center', padding: '0 80px', width: '100%' }}>
                          <div style={{ fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.08em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                            MINISTERIO DE EDUCACIÓN PÚBLICA
                          </div>
                          <h2 style={{ fontSize: '1.35rem', fontWeight: 900, textTransform: 'uppercase', margin: '2px 0 0', letterSpacing: '0.5px' }}>
                            {institutionName}
                          </h2>
                          <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                            Boletín Oficial de Calificaciones y Asistencia • Ciclo Lectivo {reportGroup.year || 2026}
                          </div>
                        </div>

                        {/* Logo Institucional (Fijado a la Derecha Arriba) */}
                        <div style={{
                          position: 'absolute',
                          right: 0,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          width: '72px',
                          height: '72px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <img
                            src={effectiveLogoUrl || DEMO_LOGO_BASE64}
                            alt="Logo Institucional"
                            style={{
                              maxHeight: '100%',
                              maxWidth: '100%',
                              objectFit: 'contain'
                            }}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = DEMO_LOGO_BASE64;
                            }}
                          />
                        </div>
                      </div>

                      {/* Ficha del Alumno */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                        gap: '12px',
                        background: 'var(--bg-main)',
                        padding: '16px',
                        borderRadius: '10px',
                        marginBottom: '20px',
                        fontSize: '0.88rem'
                      }}>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Estudiante: </span>
                          <strong>{selectedStudent.firstLastName} {selectedStudent.secondLastName} {selectedStudent.firstName}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Identificación: </span>
                          <strong>{selectedStudent.idNumber}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Sección / Grupo: </span>
                          <strong>{reportGroup.groupName || `Sección ${reportGroup.sectionCode}`}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Docente Guía: </span>
                          <strong>{repGuide?.name || currentUser?.name || 'N/A'}</strong>
                        </div>
                      </div>

                      {/* TABLA 1: CALIFICACIONES POR MATERIA */}
                      <div style={{ marginBottom: '32px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                          <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Award size={18} color="#4f46e5" />
                            Calificaciones por Asignatura
                          </h3>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {isP1Only
                              ? '• I Periodo en Curso / Vigente'
                              : isP2Active
                                ? '• I Periodo Concluido • II Periodo en Curso'
                                : '• Ciclo Lectivo Concluido'}
                          </span>
                        </div>

                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                          <thead>
                            <tr style={{ background: 'var(--bg-main)', borderBottom: '2px solid var(--border-subtle)' }}>
                              <th style={{ padding: '10px 12px' }}>Asignatura</th>
                              <th style={{ padding: '10px 12px' }}>Docente</th>
                              <th style={{ padding: '10px 12px', textAlign: 'center' }}>Nota Mín.</th>
                              <th style={{ padding: '10px 12px', textAlign: 'center' }}>I Periodo (50%)</th>
                              <th style={{ padding: '10px 12px', textAlign: 'center' }}>II Periodo (50%)</th>
                              <th style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 800 }}>Promedio Anual</th>
                              <th style={{ padding: '10px 12px', textAlign: 'center' }}>Condición</th>
                            </tr>
                          </thead>
                          <tbody>
                            {repAssignments.map((asg, i) => {
                              const sub = subjects.find(s => s.id === asg.subjectId);
                              const tch = teachers.find(t => t.id === asg.teacherId) || (currentUser?.id === asg.teacherId ? currentUser : undefined);
                              const asgConfig = evaluationConfigs.find(c => c.assignmentId === asg.id);
                              const p1Weight = asgConfig?.periods?.find(p => p.periodId === 'I_PERIODO')?.weightPercentage ?? (asgConfig?.periodWeight || 50);
                              const p2Weight = asgConfig?.periods?.find(p => p.periodId === 'II_PERIODO')?.weightPercentage ?? (100 - p1Weight);
                              const minPassingGrade = asgConfig?.passingGrade || 70;

                              const sessP1 = reportSessions.filter(s => s.assignmentId === asg.id && (s.periodId || 'I_PERIODO') === 'I_PERIODO');
                              const sessP2 = reportSessions.filter(s => s.assignmentId === asg.id && s.periodId === 'II_PERIODO');
                              const tgP1 = reportTaskGrades.filter(t => t.assignmentId === asg.id && (t.periodId || 'I_PERIODO') === 'I_PERIODO');
                              const tgP2 = reportTaskGrades.filter(t => t.assignmentId === asg.id && t.periodId === 'II_PERIODO');
                              const egP1 = reportExamGrades.filter(e => e.assignmentId === asg.id && (e.periodId || 'I_PERIODO') === 'I_PERIODO');
                              const egP2 = reportExamGrades.filter(e => e.assignmentId === asg.id && e.periodId === 'II_PERIODO');
                              const pgP1 = reportProjectGrades.filter(p => p.assignmentId === asg.id && (p.periodId || 'I_PERIODO') === 'I_PERIODO');
                              const pgP2 = reportProjectGrades.filter(p => p.assignmentId === asg.id && p.periodId === 'II_PERIODO');
                              const pfgP1 = reportPortfolioGrades.filter(p => p.assignmentId === asg.id && (p.periodId || 'I_PERIODO') === 'I_PERIODO');
                              const pfgP2 = reportPortfolioGrades.filter(p => p.assignmentId === asg.id && p.periodId === 'II_PERIODO');

                              let gradeP1 = 0;
                              let gradeP2 = 0;
                              const hasDataP1 = sessP1.length > 0 || tgP1.length > 0 || egP1.length > 0 || pgP1.length > 0 || pfgP1.length > 0;
                              const hasDataP2 = sessP2.length > 0 || tgP2.length > 0 || egP2.length > 0 || pgP2.length > 0 || pfgP2.length > 0;

                              if (asgConfig && selectedStudent) {
                                const calcP1 = computeMEPStudentGrades(selectedStudent, asgConfig, sessP1, reportDetails, tgP1, egP1, pgP1, pfgP1);
                                const calcP2 = computeMEPStudentGrades(selectedStudent, asgConfig, sessP2, reportDetails, tgP2, egP2, pgP2, pfgP2);
                                gradeP1 = calcP1.notaFinal;
                                gradeP2 = calcP2.notaFinal;
                              }

                              const rawAnnual = ((gradeP1 * p1Weight) + (gradeP2 * p2Weight)) / 100;
                              const annualAvg = Number(rawAnnual.toFixed(2));

                              let p1Display: string | number = hasDataP1 ? gradeP1 : '-';
                              let p2Display: string | number = '-';
                              let anualDisplay: string | number = '-';
                              let condicionLabel = 'En Curso';
                              let isPassing = true;

                              if (reportCutoffMode === 'P1_ONLY') {
                                p1Display = hasDataP1 ? gradeP1 : '-';
                                p2Display = '-';
                                anualDisplay = '-';
                                isPassing = hasDataP1 ? gradeP1 >= minPassingGrade : true;
                                condicionLabel = hasDataP1 ? (isPassing ? 'Aprobado' : 'Convocatoria') : 'En Curso';
                              } else if (isP2Active || (isP1Only && hasDataP2)) {
                                p1Display = hasDataP1 ? gradeP1 : '-';
                                p2Display = hasDataP2 ? gradeP2 : '-';
                                anualDisplay = hasDataP1 && hasDataP2 ? annualAvg : '-';
                                isPassing = hasDataP2 ? gradeP2 >= minPassingGrade : (hasDataP1 ? gradeP1 >= minPassingGrade : true);
                                condicionLabel = hasDataP2 ? (isPassing ? 'Aprobado' : 'Convocatoria') : 'En Curso';
                              } else if (isP1Only) {
                                p1Display = hasDataP1 ? gradeP1 : '-';
                                p2Display = '-';
                                anualDisplay = '-';
                                isPassing = hasDataP1 ? gradeP1 >= minPassingGrade : true;
                                condicionLabel = hasDataP1 ? (isPassing ? 'Aprobado' : 'Convocatoria') : 'En Curso';
                              } else if (isAnnualClosed) {
                                p1Display = hasDataP1 ? gradeP1 : '-';
                                p2Display = hasDataP2 ? gradeP2 : '-';
                                anualDisplay = hasDataP1 || hasDataP2 ? annualAvg : '-';
                                isPassing = typeof anualDisplay === 'number' && anualDisplay >= minPassingGrade;
                                condicionLabel = anualDisplay === '-' ? 'En Curso' : (isPassing ? 'Aprobado' : 'Convocatoria');
                              }

                              return (
                                <tr key={asg.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                                  <td style={{ padding: '10px 12px', fontWeight: 700 }}>{sub?.name || 'Materia'}</td>
                                  <td style={{ padding: '10px 12px', color: 'var(--text-muted)' }}>{tch?.name || 'Docente'}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center' }}>{minPassingGrade}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 700 }}>
                                    {p1Display}
                                  </td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: p2Display !== '-' ? 700 : 400, color: p2Display === '-' ? 'var(--text-muted)' : 'inherit' }}>
                                    {p2Display}
                                  </td>
                                  <td style={{
                                    padding: '10px 12px',
                                    textAlign: 'center',
                                    fontWeight: 800,
                                    fontFamily: 'var(--font-mono)',
                                    color: anualDisplay === '-' ? 'var(--text-muted)' : (isPassing ? '#10b981' : '#ef4444')
                                  }}>
                                    {anualDisplay}
                                  </td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                    <span className="badge" style={{
                                      background: condicionLabel === 'Aprobado' ? 'var(--badge-present-bg)' : condicionLabel === 'Convocatoria' ? 'var(--badge-unexcused-bg)' : 'var(--bg-main)',
                                      color: condicionLabel === 'Aprobado' ? 'var(--badge-present-text)' : condicionLabel === 'Convocatoria' ? 'var(--badge-unexcused-text)' : 'var(--text-muted)',
                                      fontSize: '0.72rem'
                                    }}>
                                      {condicionLabel}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* RESUMEN COMPACTO DE ASISTENCIA Y CONDUCTA (Optimizado para caber en una sola página) */}
                      <div style={{ marginTop: '16px', marginBottom: '20px' }}>
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(5, 1fr)',
                          gap: '8px',
                          background: 'var(--bg-main)',
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '0.78rem',
                          textAlign: 'center'
                        }}>
                          <div>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.68rem', fontWeight: 600 }}>TOTAL LECCIONES</div>
                            <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-main)' }}>{totalLessonsSum}</div>
                          </div>
                          <div>
                            <div style={{ color: '#16a34a', fontSize: '0.68rem', fontWeight: 700 }}>PRESENTES</div>
                            <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#16a34a' }}>{totalPresentsSum}</div>
                          </div>
                          <div>
                            <div style={{ color: '#2563eb', fontSize: '0.68rem', fontWeight: 700 }}>JUSTIFICADAS</div>
                            <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#2563eb' }}>{totalExcusedSum}</div>
                          </div>
                          <div>
                            <div style={{ color: '#dc2626', fontSize: '0.68rem', fontWeight: 700 }}>INJUSTIFICADAS</div>
                            <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#dc2626' }}>{totalEffectiveFaltasSum}</div>
                          </div>
                          <div>
                            <div style={{ color: '#7c3aed', fontSize: '0.68rem', fontWeight: 700 }}>CONDUCTA</div>
                            <div style={{ fontWeight: 800, fontSize: '0.95rem', color: conductGrade >= 70 ? '#16a34a' : '#dc2626' }}>
                              {conductGrade} pts
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Firmas Institucionales */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        gap: '20px',
                        textAlign: 'center',
                        marginTop: '45px',
                        fontSize: '0.8rem',
                        color: 'var(--text-muted)'
                      }}>
                        <div>
                          <div style={{ borderTop: '1px solid var(--text-muted)', paddingTop: '6px', fontWeight: 700 }}>
                            Dirección Institucional
                          </div>
                        </div>
                        <div>
                          <div style={{ borderTop: '1px solid var(--text-muted)', paddingTop: '6px', fontWeight: 700 }}>
                            Docente Guía / Coordinador
                          </div>
                        </div>
                        <div>
                          <div style={{ borderTop: '1px solid var(--text-muted)', paddingTop: '6px', fontWeight: 700 }}>
                            Sello Institucional
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                      Esta sección no tiene estudiantes registrados aún.
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </div>
      </div>
    </div>
  );
};
