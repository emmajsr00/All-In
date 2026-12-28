import React, { useState, useEffect, useRef } from 'react';
import {
  Printer,
  X,
  Users,
  User,
  Download,
  Award,
  Loader2
} from 'lucide-react';
import type {
  Group,
  Subject,
  Student,
  EvaluationConfig,
  ClassSession,
  SessionStudentDetail,
  TaskGrade,
  ExamGrade,
  ProjectGrade,
  PortfolioGrade,
  ConductIncident
} from '../types';
import { db } from '../db';
import { computeMEPStudentGrades, computeAnnualConsolidatedStudent, type AnnualConsolidatedStudent } from '../utils/gradeCalculations';
import { DEMO_LOGO_BASE64 } from '../assets/demoLogo';
import { downloadElementAsPDF, printElement } from '../utils/pdfExport';

interface PDFReportModalProps {
  institutionName: string;
  institutionLogoUrl?: string;
  group: Group;
  subject: Subject;
  teacherName: string;
  periodId: 'I_PERIODO' | 'II_PERIODO';
  periodName: string;
  selectedPeriodMode?: 'I_PERIODO' | 'II_PERIODO' | 'CONSOLIDADO_ANUAL';
  students: Student[];
  config: EvaluationConfig;
  sessions: ClassSession[];
  sessionDetails: SessionStudentDetail[];
  taskGrades: TaskGrade[];
  examGrades: ExamGrade[];
  projectGrades: ProjectGrade[];
  portfolioGrades: PortfolioGrade[];
  initialStudentId?: string;
  onClose: () => void;
}

export const PDFReportModal: React.FC<PDFReportModalProps> = ({
  institutionName,
  institutionLogoUrl,
  group,
  subject,
  teacherName,
  periodId,
  periodName,
  selectedPeriodMode,
  students,
  config,
  sessions,
  sessionDetails,
  taskGrades,
  examGrades,
  projectGrades,
  portfolioGrades,
  initialStudentId,
  onClose
}) => {
  // Cargar logotipo de la institución si no se proporcionó directamente
  const [effectiveLogoUrl, setEffectiveLogoUrl] = useState<string>(institutionLogoUrl || DEMO_LOGO_BASE64);

  React.useEffect(() => {
    if (institutionLogoUrl) {
      setEffectiveLogoUrl(institutionLogoUrl);
      return;
    }
    if (group?.institutionId) {
      db.institutions.get(group.institutionId).then(inst => {
        if (inst?.logoUrl) {
          setEffectiveLogoUrl(inst.logoUrl);
        } else {
          // Fallback a logo demo si la institución no tiene foto
          setEffectiveLogoUrl(DEMO_LOGO_BASE64);
        }
      }).catch(() => {
        setEffectiveLogoUrl(DEMO_LOGO_BASE64);
      });
    } else {
      setEffectiveLogoUrl(DEMO_LOGO_BASE64);
    }
  }, [group, institutionLogoUrl]);
  // Modo de exportación: INDIVIDUAL (Ficha individual vertical) o GRUPAL (Reporte grupal horizontal)
  const [reportType, setReportType] = useState<'INDIVIDUAL' | 'GRUPAL'>('INDIVIDUAL');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudentId || students[0]?.id || ''
  );
  // Observaciones y recomendaciones por estudiante
  const [observations, setObservations] = useState<Record<string, string>>({});

  // Conducta del estudiante
  const [allConductIncidents, setAllConductIncidents] = useState<ConductIncident[]>([]);

  useEffect(() => {
    if (group?.id) {
      db.conductIncidents.where('groupId').equals(group.id).toArray().then(cond => {
        setAllConductIncidents(cond);
      }).catch(err => console.error(err));
    }
  }, [group?.id]);

  // Permitir cerrar modal con tecla Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const PRESET_OBSERVATIONS = [
    'Excelente desempeño, dedicación y constancia académica durante el periodo evaluado.',
    'Muy buen rendimiento académico y participación activa en el aula.',
    'Desempeño satisfactorio. Se sugiere reforzar el cumplimiento de tareas y puntualidad.',
    'Se requiere mayor acompañamiento en el hogar y refuerzo en los componentes evaluativos.',
    'Demuestra gran potencial, se le motiva a ser más constante con la entrega de trabajos y lecciones.',
    'Debe presentar estrategia de promoción / recuperación según normativa institucional vigente.'
  ];

  // Filtrar sesiones y calificaciones pertenecientes al periodo actual
  const periodSessions = sessions.filter(s => s.periodId === periodId);
  const periodTasks = taskGrades.filter(t => t.periodId === periodId);
  const periodExams = examGrades.filter(e => e.periodId === periodId);
  const periodProjects = projectGrades.filter(p => p.periodId === periodId);
  const periodPortfolios = portfolioGrades.filter(p => p.periodId === periodId);

  // Calcular notas de todos los estudiantes para el periodo actual
  const allComputed = students.map(st => {
    const studentGrades = computeMEPStudentGrades(
      st,
      config,
      periodSessions,
      sessionDetails,
      periodTasks,
      periodExams,
      periodProjects,
      periodPortfolios
    );
    return {
      student: st,
      grades: studentGrades
    };
  });

  // Si está en modo Consolidado Anual, calcular formalmente el I Periodo y II Periodo separados
  const isAnnual = selectedPeriodMode === 'CONSOLIDADO_ANUAL' || periodName.includes('Anual');

  const p1Computed = students.map(st =>
    computeMEPStudentGrades(
      st,
      config,
      sessions.filter(s => (s.periodId || 'I_PERIODO') === 'I_PERIODO'),
      sessionDetails,
      taskGrades.filter(tg => (tg.periodId || 'I_PERIODO') === 'I_PERIODO'),
      examGrades.filter(eg => (eg.periodId || 'I_PERIODO') === 'I_PERIODO'),
      projectGrades.filter(pg => (pg.periodId || 'I_PERIODO') === 'I_PERIODO'),
      portfolioGrades.filter(pfg => (pfg.periodId || 'I_PERIODO') === 'I_PERIODO')
    )
  );

  const p2Computed = students.map(st =>
    computeMEPStudentGrades(
      st,
      config,
      sessions.filter(s => s.periodId === 'II_PERIODO'),
      sessionDetails,
      taskGrades.filter(tg => tg.periodId === 'II_PERIODO'),
      examGrades.filter(eg => eg.periodId === 'II_PERIODO'),
      projectGrades.filter(pg => pg.periodId === 'II_PERIODO'),
      portfolioGrades.filter(pfg => pfg.periodId === 'II_PERIODO')
    )
  );

  const p1Weight = config.periods?.find(p => p.periodId === 'I_PERIODO')?.weightPercentage || 50;
  const p2Weight = config.periods?.find(p => p.periodId === 'II_PERIODO')?.weightPercentage || 50;

  const annualComputed = students.map(st => {
    const g1 = p1Computed.find(p => p.studentId === st.id)!;
    const g2 = p2Computed.find(p => p.studentId === st.id)!;
    const rec = (config.recoveryGrades || []).find(r => r.studentId === st.id);
    return computeAnnualConsolidatedStudent(
      st,
      g1,
      g2,
      config.passingGrade || 70,
      p1Weight,
      p2Weight,
      rec?.convocatoria1,
      rec?.convocatoria2
    );
  });

  const selectedStudentData = allComputed.find(s => s.student.id === selectedStudentId) || allComputed[0];
  const selectedStudentAnnual = annualComputed.find(a => a.studentId === selectedStudentId) || annualComputed[0];
  const selectedStudentP1 = p1Computed.find(p => p.studentId === selectedStudentId) || p1Computed[0];
  const selectedStudentP2 = p2Computed.find(p => p.studentId === selectedStudentId) || p2Computed[0];

  // Estadísticas del grupo (respetando modo Anual vs Periodo)
  const passingCount = isAnnual
    ? annualComputed.filter(a => a.finalCondition.includes('Aprobado')).length
    : allComputed.filter(s => s.grades.condicion === 'Aprobado').length;
  const failingCount = isAnnual
    ? annualComputed.length - passingCount
    : allComputed.filter(s => s.grades.condicion === 'Aplazado').length;
  const groupAverage = isAnnual
    ? (annualComputed.length > 0
        ? (annualComputed.reduce((acc, curr) => acc + curr.annualAverage, 0) / annualComputed.length).toFixed(1)
        : '0')
    : (allComputed.length > 0
        ? (allComputed.reduce((acc, curr) => acc + curr.grades.notaFinal, 0) / allComputed.length).toFixed(1)
        : '0');

  const reportAreaRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);

  const handlePrint = () => {
    if (reportAreaRef.current) {
      printElement(reportAreaRef.current, {
        orientation: reportType === 'GRUPAL' ? 'landscape' : 'portrait',
        title: `Reporte_${group.sectionCode}_${subject.name.replace(/\s+/g, '_')}`
      });
    } else {
      window.print();
    }
  };

  const handleDownloadPDF = async () => {
    if (!reportAreaRef.current) return;
    setIsExporting(true);
    try {
      const orientation = reportType === 'GRUPAL' ? 'landscape' : 'portrait';
      const studentName = selectedStudentData?.student
        ? `${selectedStudentData.student.firstLastName}_${selectedStudentData.student.firstName}`.replace(/\s+/g, '_')
        : 'Estudiante';
      const filename = reportType === 'INDIVIDUAL'
        ? `Boletin_${studentName}_${group.sectionCode}.pdf`
        : `Reporte_Oficial_Calificaciones_${group.sectionCode}_${subject.name.replace(/\s+/g, '_')}.pdf`;

      await downloadElementAsPDF(reportAreaRef.current, {
        filename,
        orientation,
        format: 'letter',
        marginMm: 8
      });
    } catch (err) {
      console.error('Error al generar PDF:', err);
      alert('Ocurrió un error al generar el archivo PDF. Puede usar la opción de Imprimir.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="printable-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.8)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200,
        padding: '16px'
      }}
    >
      <div className="glass-panel printable-modal-card" style={{
        width: '100%',
        maxWidth: reportType === 'GRUPAL' ? '1100px' : '900px',
        maxHeight: '94vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.6)',
        overflow: 'hidden'
      }}>
        {/* Barra Superior / Controles (NO SE IMPRIME) */}
        <div className="no-print" style={{
          padding: '16px 20px',
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              boxShadow: '0 2px 8px rgba(220, 38, 38, 0.3)'
            }}>
              <Printer size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
                Generar Reporte Oficial PDF
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Estructura de actas según formato oficial MEP / Control de Estudiantes
              </p>
            </div>
          </div>

          {/* Selector de Tipo de Reporte (Individual vs Grupal) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              display: 'flex',
              background: 'var(--bg-main)',
              padding: '4px',
              borderRadius: '8px',
              border: '1px solid var(--border-subtle)'
            }}>
              <button
                onClick={() => setReportType('INDIVIDUAL')}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  background: reportType === 'INDIVIDUAL' ? '#4f46e5' : 'transparent',
                  color: reportType === 'INDIVIDUAL' ? '#ffffff' : 'var(--text-main)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: reportType === 'INDIVIDUAL' ? '0 1px 4px rgba(79, 70, 229, 0.4)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                <User size={15} />
                <span>Ficha Individual (Vertical)</span>
              </button>
              <button
                onClick={() => setReportType('GRUPAL')}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  background: reportType === 'GRUPAL' ? '#4f46e5' : 'transparent',
                  color: reportType === 'GRUPAL' ? '#ffffff' : 'var(--text-main)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: reportType === 'GRUPAL' ? '0 1px 4px rgba(79, 70, 229, 0.4)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                <Users size={15} />
                <span>Reporte Grupal (Horizontal)</span>
              </button>
            </div>

            {reportType === 'INDIVIDUAL' && (
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-card)',
                  color: 'var(--text-main)',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  maxWidth: '220px'
                }}
              >
                {students.map(st => (
                  <option key={st.id} value={st.id} style={{ background: 'var(--bg-card)', color: 'var(--text-main)' }}>
                    {st.firstLastName} {st.secondLastName} {st.firstName}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={handleDownloadPDF}
              disabled={isExporting}
              className="btn btn-primary"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#ffffff',
                border: 'none',
                padding: '8px 16px',
                borderRadius: '8px',
                fontWeight: 700,
                cursor: isExporting ? 'not-allowed' : 'pointer',
                opacity: isExporting ? 0.8 : 1,
                boxShadow: '0 2px 8px rgba(16, 185, 129, 0.35)'
              }}
              title="Descargar archivo PDF directamente a tu dispositivo sin cortes"
            >
              {isExporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              <span>{isExporting ? 'Generando PDF...' : 'Descargar PDF'}</span>
            </button>

            <button
              onClick={handlePrint}
              disabled={isExporting}
              className="btn btn-secondary"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.82rem',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-main)',
                cursor: 'pointer'
              }}
              title="Abrir diálogo de impresión del navegador"
            >
              <Printer size={15} />
              <span>Imprimir</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                cursor: 'pointer',
                padding: '8px 14px',
                borderRadius: '8px',
                fontWeight: 800,
                fontSize: '0.82rem',
                transition: 'all 0.15s ease'
              }}
              title="Cerrar reporte (Esc)"
            >
              <X size={17} />
              <span>Cerrar</span>
            </button>
          </div>
        </div>

        {/* CONTENIDO IMPRIMIBLE CON ESTILO OFICIAL (PREVIEW & PRINT) */}
        <div
          ref={reportAreaRef}
          className="printable-modal-body printable-report-area"
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '24px',
            background: '#ffffff',
            color: '#0f172a'
          }}
        >
          {/* ========================================================
              VISTA 1: FICHA INDIVIDUAL (VERTICAL / PORTRAIT)
             ======================================================== */}
          {reportType === 'INDIVIDUAL' && selectedStudentData && (() => {
            const cotWeight = config.rubrics.find(r => r.key === 'cotidiano')?.percentage || 0;
            const tarWeight = config.rubrics.find(r => r.key === 'tareas')?.percentage || 0;
            const evaWeight = config.rubrics.find(r => r.key === 'evaluaciones')?.percentage || 0;
            const proWeight = config.rubrics.find(r => r.key === 'proyectos')?.percentage || 0;
            const porWeight = config.rubrics.find(r => r.key === 'portafolio')?.percentage || 0;
            const asisWeight = config.rubrics.find(r => r.key === 'asistencia')?.percentage || 0;

            const cotNota = cotWeight > 0 ? (selectedStudentData.grades.cotidianoPts / cotWeight * 100).toFixed(1) : '100.0';
            const tarNota = tarWeight > 0 ? (selectedStudentData.grades.tareasPts / tarWeight * 100).toFixed(1) : '100.0';
            const evaNota = evaWeight > 0 ? (selectedStudentData.grades.evaluacionesPts / evaWeight * 100).toFixed(1) : '100.0';
            const proNota = proWeight > 0 ? (selectedStudentData.grades.proyectosPts / proWeight * 100).toFixed(1) : '100.0';
            const porNota = porWeight > 0 ? (selectedStudentData.grades.portafolioPts / porWeight * 100).toFixed(1) : '100.0';
            const asisNota = asisWeight > 0 ? (selectedStudentData.grades.asistenciaPts / asisWeight * 100).toFixed(1) : '100.0';

            return (
              <div
                className="pdf-printable-page pdf-page"
                style={{
                  maxWidth: '780px',
                  margin: '0 auto',
                  background: '#ffffff',
                  padding: '36px 42px',
                  borderRadius: '8px',
                  boxShadow: '0 4px 15px rgba(0,0,0,0.06)',
                  fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
                  color: '#0f172a'
                }}
              >
                {/* Encabezado Oficial MEP con Logo a la Derecha */}
                <div style={{
                  position: 'relative',
                  borderBottom: '2px solid #0f172a',
                  paddingBottom: '14px',
                  marginBottom: '18px',
                  minHeight: '80px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {/* Texto Centrado como en el formato oficial original */}
                  <div style={{ textAlign: 'center', padding: '0 85px', width: '100%' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.08em', color: '#334155', textTransform: 'uppercase' }}>
                      REPÚBLICA DE COSTA RICA • MINISTERIO DE EDUCACIÓN PÚBLICA
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: '4px 0' }}>
                      {institutionName.toUpperCase()}
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#1d4ed8' }}>
                      {isAnnual
                        ? `INFORME OFICIAL DE RENDIMIENTO ACADÉMICO ANUAL • CIERRE ANUAL`
                        : `INFORME DE RENDIMIENTO ACADÉMICO INDIVIDUAL • ${periodName.toUpperCase()}`}
                    </div>
                  </div>

                  {/* Logo Institucional fijado a la Derecha Arriba */}
                  <div style={{
                    position: 'absolute',
                    right: 0,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: '74px',
                    height: '74px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#ffffff',
                    flexShrink: 0
                  }}>
                    <img
                      src={effectiveLogoUrl || DEMO_LOGO_BASE64}
                      alt="Logo Institución"
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = DEMO_LOGO_BASE64;
                      }}
                    />
                  </div>
                </div>

                {/* Ficha de Información del Estudiante y Asignatura */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1.2fr 1fr',
                  gap: '12px',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  padding: '12px 16px',
                  borderRadius: '6px',
                  marginBottom: '18px',
                  fontSize: '0.84rem',
                  color: '#0f172a'
                }}>
                  <div>
                    <div><strong>Estudiante:</strong> {selectedStudentData.student.firstLastName} {selectedStudentData.student.secondLastName} {selectedStudentData.student.firstName}</div>
                    <div><strong>Cédula / Identificación:</strong> {selectedStudentData.student.idNumber}</div>
                    <div><strong>Adecuación Curricular:</strong> {
                      selectedStudentData.student.accommodation === 'NON_SIGNIFICANT' ? 'No Significativa' :
                        selectedStudentData.student.accommodation === 'SIGNIFICANT' ? 'Significativa' :
                          selectedStudentData.student.accommodation === 'ACCESS' ? 'De Acceso' : 'Ninguna'
                    }</div>
                  </div>
                  <div>
                    <div><strong>Asignatura:</strong> {subject.name}</div>
                    <div><strong>Nivel y Sección:</strong> Sección {group.sectionCode}</div>
                    <div><strong>Docente:</strong> {teacherName}</div>
                  </div>
                </div>

                {/* ========================================================
                    CONTENIDO: MODO ANUAL vs MODO UNIPERIÓDICO
                   ======================================================== */}
                {isAnnual ? (
                  <>
                    {/* FORMATO OFICIAL BOLETÍN INDIVIDUAL PARA LA ASIGNATURA */}
                    {(() => {
                      const minPassingGrade = config?.passingGrade || 70;
                      const gradeP1 = selectedStudentP1?.notaFinal ?? 0;
                      const gradeP2 = selectedStudentP2?.notaFinal ?? 0;
                      const annualAvg = selectedStudentAnnual?.annualAverage ?? 0;
                      const isPassing = annualAvg >= minPassingGrade;

                      // Convocatorias: SOLO SI NO APROBÓ
                      const rec = (config?.recoveryGrades || []).find(r => r.studentId === selectedStudentId);
                      const conv1 = !isPassing ? rec?.convocatoria1 : undefined;
                      const conv2 = !isPassing ? rec?.convocatoria2 : undefined;

                      // Asistencia de la asignatura
                      const totalLessonsAnnual = (selectedStudentP1?.totalLessons || 0) + (selectedStudentP2?.totalLessons || 0);
                      const unexcusedAnnual = (selectedStudentP1?.unexcusedAbsences || 0) + (selectedStudentP2?.unexcusedAbsences || 0);
                      const excusedAnnual = (selectedStudentP1?.excusedAbsences || 0) + (selectedStudentP2?.excusedAbsences || 0);
                      const tardiesAnnual = (selectedStudentP1?.tardies || 0) + (selectedStudentP2?.tardies || 0);
                      const escapesAnnual = (selectedStudentP1?.lessonEscapes || 0) + (selectedStudentP2?.lessonEscapes || 0);
                      const presentsAnnual = Math.max(0, totalLessonsAnnual - (unexcusedAnnual + excusedAnnual + escapesAnnual));

                      // Conducta general del estudiante
                      const studentIncidents = allConductIncidents.filter(i => i.studentId === selectedStudentId);
                      const totalConductDeductions = studentIncidents.reduce((acc, curr) => acc + (curr.pointsDeducted || 0), 0);
                      const conductGrade = Math.max(0, 100 - totalConductDeductions);

                      return (
                        <>
                          <div style={{ marginBottom: '20px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                              <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Award size={18} color="#4f46e5" />
                                Calificación por Asignatura
                              </div>
                              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                • Ciclo Lectivo Concluido (Cierre Anual)
                              </span>
                            </div>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                              <thead>
                                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                                  <th style={{ padding: '8px 10px', textAlign: 'left', color: '#334155', fontWeight: 800 }}>Asignatura</th>
                                  <th style={{ padding: '8px 10px', textAlign: 'left', color: '#334155', fontWeight: 800 }}>Docente</th>
                                  <th style={{ padding: '8px 10px', textAlign: 'center', color: '#334155', fontWeight: 800, width: '75px' }}>Nota Mín.</th>
                                  <th style={{ padding: '8px 10px', textAlign: 'center', color: '#334155', fontWeight: 800, width: '95px' }}>I Periodo (50%)</th>
                                  <th style={{ padding: '8px 10px', textAlign: 'center', color: '#334155', fontWeight: 800, width: '95px' }}>II Periodo (50%)</th>
                                  <th style={{ padding: '8px 10px', textAlign: 'center', color: '#334155', fontWeight: 900, width: '105px' }}>Promedio Anual</th>
                                  <th style={{ padding: '8px 10px', textAlign: 'center', color: '#334155', fontWeight: 800, width: '105px' }}>Condición</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
                                  <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0f172a' }}>{subject.name}</td>
                                  <td style={{ padding: '10px 12px', color: '#475569', fontSize: '0.82rem' }}>{teacherName}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569' }}>{minPassingGrade}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 600 }}>{gradeP1}</td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 600 }}>{gradeP2}</td>
                                  <td style={{
                                    padding: '10px 12px',
                                    textAlign: 'center',
                                    fontWeight: 900,
                                    fontSize: '1rem',
                                    color: isPassing ? '#15803d' : '#b91c1c'
                                  }}>
                                    {annualAvg}
                                  </td>
                                  <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                    <span style={{
                                      background: isPassing ? '#dcfce7' : '#fee2e2',
                                      color: isPassing ? '#15803d' : '#b91c1c',
                                      padding: '4px 10px',
                                      borderRadius: '4px',
                                      fontWeight: 800,
                                      fontSize: '0.74rem',
                                      display: 'inline-block'
                                    }}>
                                      {isPassing ? 'Aprobado' : 'Convocatoria'}
                                    </span>
                                  </td>
                                </tr>
                                {/* Detalle si presentó Convocatoria (SOLO SI NO APROBÓ) */}
                                {!isPassing && (conv1 !== undefined || conv2 !== undefined) && (
                                  <tr style={{ background: '#fffbeb', fontSize: '0.78rem' }}>
                                    <td colSpan={7} style={{ padding: '6px 12px', border: '1px solid #cbd5e1', textAlign: 'right' }}>
                                      <strong>Estrategias de Promoción:</strong>{' '}
                                      1° Convocatoria: <strong>{conv1 ?? '-'} pts</strong>{' '}
                                      • 2° Convocatoria: <strong>{conv2 ?? '-'} pts</strong>
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>

                          {/* Resumen de Asistencia y Calificación de Conducta (5 cajitas idénticas al boletín) */}
                          <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(5, 1fr)',
                            gap: '8px',
                            marginBottom: '16px',
                            textAlign: 'center'
                          }}>
                            <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                              <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700 }}>LECCIONES</div>
                              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>{totalLessonsAnnual}</div>
                            </div>
                            <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                              <div style={{ fontSize: '0.68rem', color: '#15803d', fontWeight: 700 }}>PRESENTES</div>
                              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#15803d' }}>{presentsAnnual}</div>
                            </div>
                            <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                              <div style={{ fontSize: '0.68rem', color: '#f59e0b', fontWeight: 700 }}>JUSTIFICADAS</div>
                              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#f59e0b' }}>{excusedAnnual}</div>
                            </div>
                            <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                              <div style={{ fontSize: '0.68rem', color: '#b91c1c', fontWeight: 700 }}>INJUSTIFICADAS</div>
                              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#b91c1c' }}>{unexcusedAnnual}</div>
                            </div>
                            <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f0fdf4' }}>
                              <div style={{ fontSize: '0.68rem', color: '#15803d', fontWeight: 800 }}>CONDUCTA</div>
                              <div style={{ fontSize: '0.95rem', fontWeight: 900, color: conductGrade >= 70 ? '#15803d' : '#b91c1c' }}>
                                {conductGrade} pts
                              </div>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </>
                ) : (
                  <>
                    {/* Tabla de Rubros Evaluativos Oficiales para un solo Periodo */}
                    <div style={{ marginBottom: '18px' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', color: '#334155' }}>
                        Desglose de Calificaciones por Rubros
                      </div>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                        <thead>
                          <tr style={{ background: '#0f172a', color: 'white' }}>
                            <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #0f172a' }}>Componente Evaluativo</th>
                            <th style={{ padding: '8px 10px', textAlign: 'center', border: '1px solid #0f172a', width: '90px' }}>Valor %</th>
                            <th style={{ padding: '8px 10px', textAlign: 'center', border: '1px solid #0f172a', width: '110px' }}>Calificación</th>
                            <th style={{ padding: '8px 10px', textAlign: 'center', border: '1px solid #0f172a', width: '110px' }}>% Obtenido</th>
                          </tr>
                        </thead>
                        <tbody>
                          {/* Trabajo Cotidiano */}
                          <tr>
                            <td style={{ padding: '7px 10px', border: '1px solid #cbd5e1', fontWeight: 600 }}>Trabajo Cotidiano</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{cotWeight}%</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{cotNota}</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>{selectedStudentData.grades.cotidianoPts}%</td>
                          </tr>

                          {/* Tareas */}
                          <tr>
                            <td style={{ padding: '7px 10px', border: '1px solid #cbd5e1', fontWeight: 600 }}>Tareas</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{tarWeight}%</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{tarNota}</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>{selectedStudentData.grades.tareasPts}%</td>
                          </tr>

                          {/* Evaluaciones */}
                          <tr>
                            <td style={{ padding: '7px 10px', border: '1px solid #cbd5e1', fontWeight: 600 }}>Evaluaciones (Pruebas / Exámenes)</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{evaWeight}%</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{evaNota}</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>{selectedStudentData.grades.evaluacionesPts}%</td>
                          </tr>

                          {/* Proyectos (si aplica) */}
                          {config.rubrics.some(r => r.key === 'proyectos' && r.percentage > 0) && (
                            <tr>
                              <td style={{ padding: '7px 10px', border: '1px solid #cbd5e1', fontWeight: 600 }}>Proyecto Escolar</td>
                              <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{proWeight}%</td>
                              <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{proNota}</td>
                              <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>{selectedStudentData.grades.proyectosPts}%</td>
                            </tr>
                          )}

                          {/* Portafolio (si aplica) */}
                          {config.rubrics.some(r => r.key === 'portafolio' && r.percentage > 0) && (
                            <tr>
                              <td style={{ padding: '7px 10px', border: '1px solid #cbd5e1', fontWeight: 600 }}>Portafolio de Evidencias</td>
                              <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{porWeight}%</td>
                              <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{porNota}</td>
                              <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>{selectedStudentData.grades.portafolioPts}%</td>
                            </tr>
                          )}

                          {/* Asistencia */}
                          <tr>
                            <td style={{ padding: '7px 10px', border: '1px solid #cbd5e1', fontWeight: 600 }}>Asistencia y Puntualidad</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{asisWeight}%</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1' }}>{asisNota}</td>
                            <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>{selectedStudentData.grades.asistenciaPts}%</td>
                          </tr>

                          {/* Fila Total y Condición del Periodo */}
                          <tr style={{ background: '#f8fafc', fontWeight: 800 }}>
                            <td colSpan={3} style={{ padding: '10px', border: '2px solid #0f172a', textAlign: 'right', fontSize: '0.9rem' }}>
                              CALIFICACIÓN FINAL DEL PERIODO:
                            </td>
                            <td style={{
                              padding: '10px',
                              textAlign: 'center',
                              border: '2px solid #0f172a',
                              fontSize: '1.15rem',
                              color: selectedStudentData.grades.notaFinal >= config.passingGrade ? '#16a34a' : '#dc2626'
                            }}>
                              {selectedStudentData.grades.notaFinal}
                            </td>
                          </tr>
                          <tr style={{ background: '#f1f5f9' }}>
                            <td colSpan={3} style={{ padding: '8px 10px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 700 }}>
                              CONDICIÓN ACADÉMICA DEL PERIODO:
                            </td>
                            <td style={{
                              padding: '8px 10px',
                              textAlign: 'center',
                              border: '1px solid #cbd5e1',
                              fontWeight: 800,
                              color: selectedStudentData.grades.condicion === 'Aprobado' ? '#16a34a' : '#dc2626'
                            }}>
                              {selectedStudentData.grades.condicion.toUpperCase()}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Desglose Detallado de Asistencia del Periodo */}
                    <div style={{ marginBottom: '18px' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', color: '#334155' }}>
                        Control y Registro de Asistencia
                      </div>
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(5, 1fr)',
                        gap: '8px',
                        textAlign: 'center',
                        fontSize: '0.8rem'
                      }}>
                        <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                          <div style={{ color: '#334155', fontWeight: 600, fontSize: '0.7rem' }}>Total Lecciones</div>
                          <div style={{ fontWeight: 800, fontSize: '1rem', color: '#0f172a' }}>{selectedStudentData.grades.totalLessons}</div>
                        </div>
                        <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                          <div style={{ color: '#15803d', fontWeight: 700, fontSize: '0.7rem' }}>Presentes</div>
                          <div style={{ fontWeight: 800, fontSize: '1rem', color: '#15803d' }}>
                            {Math.max(0, selectedStudentData.grades.totalLessons - (selectedStudentData.grades.unexcusedAbsences + selectedStudentData.grades.excusedAbsences + selectedStudentData.grades.lessonEscapes))}
                          </div>
                        </div>
                        <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                          <div style={{ color: '#b91c1c', fontWeight: 700, fontSize: '0.7rem' }}>Ausencias Injust.</div>
                          <div style={{ fontWeight: 800, fontSize: '1rem', color: '#b91c1c' }}>{selectedStudentData.grades.unexcusedAbsences}</div>
                        </div>
                        <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                          <div style={{ color: '#1d4ed8', fontWeight: 700, fontSize: '0.7rem' }}>Ausencias Just.</div>
                          <div style={{ fontWeight: 800, fontSize: '1rem', color: '#1d4ed8' }}>{selectedStudentData.grades.excusedAbsences}</div>
                        </div>
                        <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                          <div style={{ color: '#b45309', fontWeight: 700, fontSize: '0.7rem' }}>Tardías</div>
                          <div style={{ fontWeight: 800, fontSize: '1rem', color: '#b45309' }}>
                            {selectedStudentData.grades.tardies}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Espacio para Observaciones del Docente */}
                {(() => {
                  const currentObs = observations[selectedStudentId] ?? (
                    selectedStudentData.grades.condicion === 'Aprobado'
                      ? 'Excelente desempeño y constancia académica durante el periodo evaluado.'
                      : 'Se requiere mayor acompañamiento en casa y refuerzo en los componentes evaluativos.'
                  );

                  return (
                    <div style={{
                      border: '1px solid #cbd5e1',
                      padding: '12px 14px',
                      borderRadius: '6px',
                      marginBottom: '26px',
                      minHeight: '65px',
                      fontSize: '0.82rem',
                      background: '#f8fafc'
                    }}>
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '6px',
                        flexWrap: 'wrap',
                        gap: '8px'
                      }}>
                        <div style={{ fontWeight: 700, color: '#1e293b' }}>
                          Observaciones y Recomendaciones del Docente:
                        </div>
                        {/* Selector de plantilla de observación rápida (no se imprime) */}
                        <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600 }}>Elegir sugerencia:</span>
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value) {
                                setObservations(prev => ({ ...prev, [selectedStudentId]: e.target.value }));
                              }
                            }}
                            style={{
                              fontSize: '0.75rem',
                              padding: '3px 8px',
                              borderRadius: '5px',
                              border: '1px solid #cbd5e1',
                              background: 'white',
                              color: '#1e293b',
                              cursor: 'pointer',
                              maxWidth: '250px'
                            }}
                          >
                            <option value="">-- Seleccionar sugerencia oficial --</option>
                            {PRESET_OBSERVATIONS.map((preset, idx) => (
                              <option key={idx} value={preset}>
                                {preset.length > 50 ? preset.slice(0, 48) + '...' : preset}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Editor en pantalla (editable para el docente) */}
                      <textarea
                        className="no-print"
                        value={currentObs}
                        onChange={(e) => {
                          const val = e.target.value;
                          setObservations(prev => ({ ...prev, [selectedStudentId]: val }));
                        }}
                        placeholder="Escriba o elija una observación personalizada para este estudiante..."
                        rows={2}
                        style={{
                          width: '100%',
                          border: '1px solid #cbd5e1',
                          borderRadius: '4px',
                          padding: '6px 10px',
                          fontSize: '0.82rem',
                          color: '#334155',
                          background: '#ffffff',
                          fontFamily: 'inherit',
                          resize: 'vertical',
                          boxSizing: 'border-box',
                          lineHeight: '1.4'
                        }}
                      />

                      {/* Texto formateado para impresión oficial */}
                      <div
                        className="print-only"
                        style={{
                          display: 'none',
                          color: '#334155',
                          fontStyle: 'italic',
                          whiteSpace: 'pre-wrap',
                          lineHeight: '1.4'
                        }}
                      >
                        {currentObs}
                      </div>
                    </div>
                  );
                })()}

                {/* Firmas Oficiales */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  gap: '20px',
                  textAlign: 'center',
                  marginTop: '36px',
                  fontSize: '0.78rem'
                }}>
                  <div>
                    <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '6px', height: '35px' }}></div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{teacherName}</div>
                    <div style={{ color: '#475569' }}>Firma del Docente</div>
                  </div>
                  <div>
                    <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '6px', height: '35px' }}></div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>Padre / Encargado Legal</div>
                    <div style={{ color: '#475569' }}>Firma y Cédula</div>
                  </div>
                  <div>
                    <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '6px', height: '35px' }}></div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>Dirección / Administración</div>
                    <div style={{ color: '#475569' }}>Sello de la Institución</div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ========================================================
              VISTA 2: REPORTE GRUPAL (HORIZONTAL / LANDSCAPE)
              Paginación inteligente: ≤ 20 estudiantes = 1 sola hoja;
              > 20 estudiantes = múltiples hojas con encabezado oficial + logo en cada hoja
             ======================================================== */}
          {reportType === 'GRUPAL' && (() => {
            const hasProyectos = config.rubrics.some(r => r.key === 'proyectos' && r.percentage > 0);
            const hasPortafolio = config.rubrics.some(r => r.key === 'portafolio' && r.percentage > 0);

            const paginateList = <T,>(items: T[]): { rows: T[]; startIndex: number }[] => {
              const MAX_SINGLE_PAGE = 20;
              const MAX_PER_INTERMEDIATE = 22;
              const MAX_LAST_PAGE = 19;

              if (items.length <= MAX_SINGLE_PAGE) {
                return [{ rows: items, startIndex: 0 }];
              }

              const pages: { rows: T[]; startIndex: number }[] = [];
              let cursor = 0;
              while (cursor < items.length) {
                const remaining = items.length - cursor;
                if (remaining <= MAX_LAST_PAGE) {
                  pages.push({ rows: items.slice(cursor), startIndex: cursor });
                  break;
                }
                const chunkSize =
                  remaining <= MAX_PER_INTERMEDIATE
                    ? Math.ceil(remaining / 2)
                    : MAX_PER_INTERMEDIATE;
                pages.push({ rows: items.slice(cursor, cursor + chunkSize), startIndex: cursor });
                cursor += chunkSize;
              }
              return pages;
            };

            const annualPages = paginateList(annualComputed);
            const periodPages = paginateList(allComputed);
            const totalPages = isAnnual ? annualPages.length : periodPages.length;

            const renderGrupalHeader = (pageIndex: number) => (
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '2px solid #0f172a',
                paddingBottom: '10px',
                marginBottom: '12px'
              }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.08em', color: '#334155', textTransform: 'uppercase' }}>
                    MINISTERIO DE EDUCACIÓN PÚBLICA • ACTA OFICIAL DE CALIFICACIONES
                  </div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>
                    {institutionName.toUpperCase()}
                  </div>
                  <div style={{ fontSize: '0.94rem', fontWeight: 900, color: '#1d4ed8', letterSpacing: '0.03em' }}>
                    {isAnnual ? 'ACTA OFICIAL CONSOLIDADO ANUAL Y CONVOCATORIAS (MEP)' : `ACTA DE CALIFICACIONES • ${periodName.toUpperCase()}`}
                  </div>
                </div>

                <div style={{ textAlign: 'right', fontSize: '0.8rem', color: '#0f172a', marginRight: '16px' }}>
                  <div><strong>Materia:</strong> {subject.name}</div>
                  <div><strong>Sección:</strong> Sección {group.sectionCode}</div>
                  <div><strong>Docente:</strong> {teacherName}</div>
                  {totalPages > 1 && (
                    <div style={{ fontWeight: 800, color: '#1d4ed8', marginTop: '2px' }}>
                      Página {pageIndex + 1} de {totalPages}
                    </div>
                  )}
                </div>

                {/* Logo Institucional (Derecha Arriba) */}
                <div style={{
                  width: '66px',
                  height: '66px',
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
            );

            const renderGrupalFooter = () => (
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1.2fr 2fr',
                gap: '20px',
                alignItems: 'end',
                marginTop: '14px',
                fontSize: '0.78rem',
                color: '#0f172a'
              }}>
                {/* Cuadro Estadístico */}
                <div style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '8px 12px',
                  background: '#f8fafc'
                }}>
                  <div style={{ fontWeight: 800, marginBottom: '4px', fontSize: '0.8rem', color: '#0f172a' }}>
                    Resumen del Grupo:
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                    <div>Total Alumnos: <strong>{students.length}</strong></div>
                    <div>Promedio: <strong>{groupAverage}</strong></div>
                    <div style={{ color: '#15803d' }}>Aprobados: <strong>{passingCount}</strong></div>
                    <div style={{ color: '#b91c1c' }}>Aplazados: <strong>{failingCount}</strong></div>
                  </div>
                </div>

                {/* Firmas */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', textAlign: 'center' }}>
                  <div>
                    <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '5px', height: '26px' }}></div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{teacherName}</div>
                    <div style={{ color: '#475569', fontSize: '0.7rem' }}>Docente a Cargo</div>
                  </div>
                  <div>
                    <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '5px', height: '26px' }}></div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>Dirección del Centro Educativo</div>
                    <div style={{ color: '#475569', fontSize: '0.7rem' }}>Firma y Sello Oficial</div>
                  </div>
                </div>
              </div>
            );

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                {isAnnual
                  ? annualPages.map((page, pageIdx) => {
                      const isLastPage = pageIdx === annualPages.length - 1;
                      return (
                        <div
                          key={`annual-page-${pageIdx}`}
                          className="pdf-printable-page pdf-page"
                          style={{
                            maxWidth: '1020px',
                            width: '100%',
                            margin: '0 auto',
                            background: '#ffffff',
                            padding: '20px 26px',
                            borderRadius: '8px',
                            boxShadow: '0 4px 15px rgba(0,0,0,0.06)',
                            fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
                            color: '#0f172a'
                          }}
                        >
                          {renderGrupalHeader(pageIdx)}

                          <div style={{ overflowX: 'auto', marginBottom: '10px' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem' }}>
                              <thead>
                                <tr style={{ background: '#0f172a', color: 'white' }}>
                                  <th style={{ padding: '6px 8px', width: '30px', textAlign: 'center', border: '1px solid #0f172a' }}>#</th>
                                  <th style={{ padding: '6px 10px', textAlign: 'left', border: '1px solid #0f172a' }}>Estudiante</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '95px' }}>Cédula</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '90px' }}>I Periodo (50%)</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '90px' }}>II Periodo (50%)</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '100px', background: '#1e293b', color: '#ffffff' }}>Promedio Anual</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '90px' }}>1° Convocatoria</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '90px' }}>2° Convocatoria</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '100px' }}>Condición Final</th>
                                </tr>
                              </thead>
                              <tbody>
                                {page.rows.map((a, idx) => {
                                  const globalIdx = page.startIndex + idx;
                                  const isPassing = a.finalCondition.includes('Aprobado');
                                  return (
                                    <tr key={a.studentId} style={{ background: globalIdx % 2 === 0 ? 'white' : '#f8fafc', color: '#0f172a' }}>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', color: '#475569' }}>{globalIdx + 1}</td>
                                      <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                                        {a.student.firstLastName} {a.student.secondLastName} {a.student.firstName}
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>
                                        {a.student.idNumber}
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                                        {a.period1Grade}
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                                        {a.period2Grade}
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 800, color: a.annualAverage >= config.passingGrade ? '#15803d' : '#b91c1c' }}>
                                        {a.annualAverage}
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                        {a.convocatoria1 !== undefined ? a.convocatoria1 : '-'}
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                        {a.convocatoria2 !== undefined ? a.convocatoria2 : '-'}
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>
                                        <span style={{
                                          padding: '2px 6px',
                                          borderRadius: '4px',
                                          fontSize: '0.7rem',
                                          background: isPassing ? 'rgba(22, 163, 74, 0.12)' : 'rgba(220, 38, 38, 0.12)',
                                          color: isPassing ? '#15803d' : '#b91c1c'
                                        }}>
                                          {a.finalCondition}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {isLastPage ? (
                            renderGrupalFooter()
                          ) : (
                            <div style={{ textAlign: 'right', fontSize: '0.74rem', color: '#475569', fontStyle: 'italic', marginTop: '8px' }}>
                              Continúa en la página {pageIdx + 2} de {totalPages}...
                            </div>
                          )}
                        </div>
                      );
                    })
                  : periodPages.map((page, pageIdx) => {
                      const isLastPage = pageIdx === periodPages.length - 1;
                      return (
                        <div
                          key={`period-page-${pageIdx}`}
                          className="pdf-printable-page pdf-page"
                          style={{
                            maxWidth: '1020px',
                            width: '100%',
                            margin: '0 auto',
                            background: '#ffffff',
                            padding: '20px 26px',
                            borderRadius: '8px',
                            boxShadow: '0 4px 15px rgba(0,0,0,0.06)',
                            fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
                            color: '#0f172a'
                          }}
                        >
                          {renderGrupalHeader(pageIdx)}

                          <div style={{ overflowX: 'auto', marginBottom: '10px' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem' }}>
                              <thead>
                                <tr style={{ background: '#0f172a', color: 'white' }}>
                                  <th style={{ padding: '6px 8px', width: '30px', textAlign: 'center', border: '1px solid #0f172a' }}>#</th>
                                  <th style={{ padding: '6px 10px', textAlign: 'left', border: '1px solid #0f172a' }}>Estudiante</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '95px' }}>Cédula</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '110px' }}>Trabajo Cotidiano</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '75px' }}>Tareas</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '95px' }}>Evaluaciones</th>
                                  {hasProyectos && (
                                    <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '85px' }}>Proyecto</th>
                                  )}
                                  {hasPortafolio && (
                                    <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '85px' }}>Portafolio</th>
                                  )}
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '85px' }}>Asistencia</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '95px', background: '#1e293b', color: '#ffffff' }}>Calificación Final</th>
                                  <th style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #0f172a', width: '95px' }}>Condición</th>
                                </tr>
                              </thead>
                              <tbody>
                                {page.rows.map((item, idx) => {
                                  const globalIdx = page.startIndex + idx;
                                  const isPassing = item.grades.condicion === 'Aprobado';
                                  return (
                                    <tr key={item.student.id} style={{ background: globalIdx % 2 === 0 ? 'white' : '#f8fafc', color: '#0f172a' }}>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', color: '#475569' }}>{globalIdx + 1}</td>
                                      <td style={{ padding: '4px 8px', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                                        {item.student.firstLastName} {item.student.secondLastName} {item.student.firstName}
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>
                                        {item.student.idNumber}
                                      </td>
                                      <td style={{ padding: '4px 6px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                        {item.grades.cotidianoPts}%
                                      </td>
                                      <td style={{ padding: '4px 6px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                        {item.grades.tareasPts}%
                                      </td>
                                      <td style={{ padding: '4px 6px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                        {item.grades.evaluacionesPts}%
                                      </td>
                                      {hasProyectos && (
                                        <td style={{ padding: '4px 6px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                          {item.grades.proyectosPts}%
                                        </td>
                                      )}
                                      {hasPortafolio && (
                                        <td style={{ padding: '4px 6px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                          {item.grades.portafolioPts}%
                                        </td>
                                      )}
                                      <td style={{ padding: '4px 6px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                        {item.grades.asistenciaPts}%
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 800, color: isPassing ? '#15803d' : '#b91c1c' }}>
                                        {item.grades.notaFinal}
                                      </td>
                                      <td style={{ padding: '4px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>
                                        <span style={{
                                          padding: '2px 6px',
                                          borderRadius: '4px',
                                          fontSize: '0.7rem',
                                          background: isPassing ? 'rgba(22, 163, 74, 0.12)' : 'rgba(220, 38, 38, 0.12)',
                                          color: isPassing ? '#15803d' : '#b91c1c'
                                        }}>
                                          {item.grades.condicion}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {isLastPage ? (
                            renderGrupalFooter()
                          ) : (
                            <div style={{ textAlign: 'right', fontSize: '0.74rem', color: '#475569', fontStyle: 'italic', marginTop: '8px' }}>
                              Continúa en la página {pageIdx + 2} de {totalPages}...
                            </div>
                          )}
                        </div>
                      );
                    })}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
