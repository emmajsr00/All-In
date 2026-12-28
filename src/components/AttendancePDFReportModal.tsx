import React, { useState, useEffect, useRef } from 'react';
import {
  Printer,
  X,
  FileSpreadsheet,
  CalendarCheck,
  User,
  Users,
  CheckCircle2,
  AlertTriangle,
  Award,
  Download,
  Loader2
} from 'lucide-react';
import type { Student, Group, Subject, TeacherAssignment, ClassSession, SessionStudentDetail, EvaluationConfig } from '../types';
import { formatDateDMY } from '../utils/dateUtils';
import { exportAttendanceGroupToExcel, exportAttendanceStudentToExcel } from '../utils/excelExport';
import { DEMO_LOGO_BASE64 } from '../assets/demoLogo';
import { downloadElementAsPDF, printElement } from '../utils/pdfExport';

interface AttendancePDFReportModalProps {
  institutionName: string;
  group: Group;
  subject: Subject;
  teacherName: string;
  periodName: string;
  students: Student[];
  config: EvaluationConfig;
  sessions: ClassSession[];
  sessionDetails: SessionStudentDetail[];
  initialStudentId?: string;
  onClose: () => void;
}

export const AttendancePDFReportModal: React.FC<AttendancePDFReportModalProps> = ({
  institutionName,
  group,
  subject,
  teacherName,
  periodName,
  students,
  config,
  sessions,
  sessionDetails,
  initialStudentId,
  onClose
}) => {
  const [reportView, setReportView] = useState<'GRUPAL' | 'INDIVIDUAL'>('GRUPAL');
  const [periodFilter, setPeriodFilter] = useState<'I_PERIODO' | 'II_PERIODO' | 'ANUAL'>(() => {
    if (periodName.includes('I Periodo')) return 'I_PERIODO';
    if (periodName.includes('II Periodo')) return 'II_PERIODO';
    return 'ANUAL';
  });
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudentId || students[0]?.id || ''
  );

  const attendanceAreaRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState('');

  const handleDownloadPDF = async () => {
    if (!attendanceAreaRef.current) return;
    setIsExporting(true);
    setExportProgress('');
    try {
      const orientation = reportView === 'GRUPAL' ? 'landscape' : 'portrait';
      const filename = reportView === 'GRUPAL'
        ? `Asistencia_${periodFilter}_Seccion_${group.sectionCode}_${subject.name.replace(/\s+/g, '_')}.pdf`
        : `Ficha_Asistencia_${currentStudent?.firstLastName || 'Estudiante'}_${group.sectionCode}.pdf`;

      await downloadElementAsPDF(attendanceAreaRef.current, {
        filename,
        orientation,
        format: 'letter',
        marginMm: 8,
        onProgress: (cur, tot) => {
          if (tot > 1) {
            setExportProgress(`(${cur}/${tot})`);
          }
        }
      });
    } catch (err) {
      console.error('Error al generar PDF de asistencia:', err);
      alert('Ocurrió un error al generar el PDF de asistencia. Puede usar la opción de Imprimir.');
    } finally {
      setIsExporting(false);
      setExportProgress('');
    }
  };

  const handlePrint = () => {
    if (attendanceAreaRef.current) {
      printElement(attendanceAreaRef.current, {
        orientation: reportView === 'GRUPAL' ? 'landscape' : 'portrait',
        title: `Asistencia_${group.sectionCode}_${subject.name.replace(/\s+/g, '_')}`
      });
    } else {
      window.print();
    }
  };

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const p1Sessions = sessions.filter(s => (s.periodId || 'I_PERIODO') === 'I_PERIODO').sort((a, b) => a.date.localeCompare(b.date));
  const p2Sessions = sessions.filter(s => s.periodId === 'II_PERIODO').sort((a, b) => a.date.localeCompare(b.date));

  const sortedSessions = (
    periodFilter === 'ANUAL'
      ? [...sessions]
      : sessions.filter(s => (s.periodId || 'I_PERIODO') === periodFilter)
  ).sort((a, b) => a.date.localeCompare(b.date));

  const asisWeight = config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5;

  const currentPeriodLabel = periodFilter === 'I_PERIODO'
    ? 'I Periodo'
    : periodFilter === 'II_PERIODO'
      ? 'II Periodo'
      : 'Consolidado Anual (Todo el Año)';

  // Selected student
  const currentStudent = students.find(s => s.id === selectedStudentId) || students[0];

  // Helper to compute student attendance summary for any session array
  const computeStatsForSessions = (stId: string, sessList: ClassSession[]) => {
    let unexcused = 0;
    let escapes = 0;
    let tardies = 0;
    let excused = 0;
    let presents = 0;
    let totalLessonsCount = 0;

    sessList.forEach(sess => {
      const lessons = sess.lessonsCount || 1;
      totalLessonsCount += lessons;
      const det = sessionDetails.find(d => d.sessionId === sess.id && d.studentId === stId);
      const att = det?.attendance || 'PRESENT';

      if (att === 'UNEXCUSED_ABSENCE') unexcused += lessons;
      else if (att === 'LESSON_ESCAPE') escapes += lessons;
      else if (att === 'TARDY') tardies += 1;
      else if (att === 'EXCUSED_ABSENCE') excused += lessons;
      else presents += lessons;
    });

    const tardiesEffective = Math.floor(tardies / 2);
    const lostLessons = unexcused + escapes + tardiesEffective;
    const finalPercent = totalLessonsCount > 0
      ? Math.max(0, Number(((1 - (lostLessons / totalLessonsCount)) * asisWeight).toFixed(2)))
      : asisWeight;

    return {
      unexcused,
      escapes,
      tardies,
      excused,
      presents,
      totalLessonsCount,
      finalPercent
    };
  };

  const getStudentStats = (stId: string) => computeStatsForSessions(stId, sortedSessions);
  const currentStudentStats = currentStudent ? getStudentStats(currentStudent.id) : null;

  // Handle excel export
  const handleExportExcel = () => {
    if (reportView === 'GRUPAL') {
      exportAttendanceGroupToExcel(
        institutionName,
        group.sectionCode,
        subject.name,
        teacherName,
        currentPeriodLabel,
        students,
        sortedSessions,
        sessionDetails,
        asisWeight
      );
    } else if (currentStudent) {
      exportAttendanceStudentToExcel(
        institutionName,
        group.sectionCode,
        subject.name,
        teacherName,
        currentPeriodLabel,
        currentStudent,
        sortedSessions,
        sessionDetails,
        asisWeight
      );
    }
  };

  // Render common signature block for group sheets
  const renderSignatures = () => (
    <div
      style={{
        marginTop: '20px',
        paddingTop: '16px',
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: '20px',
        textAlign: 'center',
        fontSize: '0.72rem',
        color: '#334155',
        pageBreakInside: 'avoid'
      }}
    >
      <div>
        <div style={{ borderBottom: '1px solid #64748b', height: '36px', marginBottom: '6px' }} />
        <strong>{teacherName}</strong>
        <div>Docente de la Asignatura</div>
      </div>

      <div>
        <div style={{ borderBottom: '1px solid #64748b', height: '36px', marginBottom: '6px' }} />
        <strong>Dirección / Coordinación</strong>
        <div>Visto Bueno y Sello Oficial</div>
      </div>

      <div>
        <div style={{ borderBottom: '1px solid #64748b', height: '36px', marginBottom: '6px' }} />
        <strong>Comité de Evaluación / Guía</strong>
        <div>Firma y Verificación MEP</div>
      </div>
    </div>
  );

  // Render a clean group attendance sheet for a single period (auto-paginated with official header on every page)
  const renderGrupalPeriodTable = (periodTitle: string, sessList: ClassSession[], subtitleExtra?: string) => {
    const MAX_SINGLE = 20;
    const MAX_INTERMEDIATE = 22;
    const MAX_LAST = 19;

    const studentPages: { rows: Student[]; startIndex: number }[] = [];
    if (students.length <= MAX_SINGLE) {
      studentPages.push({ rows: students, startIndex: 0 });
    } else {
      let cursor = 0;
      while (cursor < students.length) {
        const remaining = students.length - cursor;
        if (remaining <= MAX_LAST) {
          studentPages.push({ rows: students.slice(cursor), startIndex: cursor });
          break;
        }
        const chunkSize = remaining <= MAX_INTERMEDIATE ? Math.ceil(remaining / 2) : MAX_INTERMEDIATE;
        studentPages.push({ rows: students.slice(cursor, cursor + chunkSize), startIndex: cursor });
        cursor += chunkSize;
      }
    }

    return (
      <>
        {studentPages.map((pg, pageIdx) => {
          const isLastPage = pageIdx === studentPages.length - 1;
          const totalPages = studentPages.length;
          return (
            <div key={`${periodTitle}-p-${pageIdx}`} className="pdf-page" style={{ marginBottom: '28px' }}>
              {/* Header Institucional de Hoja */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottom: '2px solid #0f172a',
                  paddingBottom: '10px',
                  marginBottom: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <img
                    src={DEMO_LOGO_BASE64}
                    alt="Logo Institucional"
                    style={{ width: '44px', height: '44px', objectFit: 'contain' }}
                  />
                  <div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                      Ministerio de Educación Pública • República de Costa Rica
                    </div>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0f172a', margin: '2px 0' }}>
                      {institutionName}
                    </h2>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      Registro de Asistencia y Ausencias • <strong>{periodTitle}</strong> {subtitleExtra ? `• ${subtitleExtra}` : ''}
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right', fontSize: '0.76rem', color: '#475569' }}>
                  <div><strong>Periodo:</strong> {periodTitle}</div>
                  <div><strong>Sección:</strong> {group.sectionCode}</div>
                  <div><strong>Asignatura:</strong> {subject.name}</div>
                  <div><strong>Docente:</strong> {teacherName}</div>
                  <div>
                    <strong>Emisión:</strong> {formatDateDMY(new Date().toISOString())}
                    {totalPages > 1 && <strong style={{ color: '#1d4ed8', marginLeft: '8px' }}>• Pág. {pageIdx + 1}/{totalPages}</strong>}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <h4 style={{ fontSize: '0.88rem', fontWeight: 800, textTransform: 'uppercase', color: '#0f172a', margin: 0 }}>
                  Nómina de Asistencia • {periodTitle}
                </h4>
                <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  Total Estudiantes: <strong>{students.length}</strong> • Lecciones Registradas: <strong>{sessList.reduce((acc, s) => acc + (s.lessonsCount || 1), 0)}</strong>
                </span>
              </div>

              <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                      <th style={{ padding: '5px 6px', width: '28px', textAlign: 'center' }}>#</th>
                      <th style={{ padding: '5px 6px', width: '85px', fontFamily: 'monospace' }}>Cédula</th>
                      <th style={{ padding: '5px 8px', minWidth: '150px' }}>Estudiante</th>
                      <th style={{ padding: '5px 6px', textAlign: 'center', width: '60px', background: '#eef2ff', color: '#3730a3', fontWeight: 800 }}>
                        % ({asisWeight}%)
                      </th>
                      <th style={{ padding: '5px 5px', textAlign: 'center', width: '35px', color: '#dc2626', fontWeight: 800 }}>AI</th>
                      <th style={{ padding: '5px 5px', textAlign: 'center', width: '35px', color: '#d97706', fontWeight: 800 }}>ESC</th>
                      <th style={{ padding: '5px 5px', textAlign: 'center', width: '35px', color: '#4f46e5', fontWeight: 800 }}>T</th>
                      <th style={{ padding: '5px 5px', textAlign: 'center', width: '35px', color: '#16a34a', fontWeight: 800 }}>AJ</th>
                      <th style={{ padding: '5px 5px', textAlign: 'center', width: '40px', color: '#166534', fontWeight: 800 }}>Pres.</th>
                      <th style={{ padding: '5px 5px', textAlign: 'center', width: '40px', fontWeight: 700 }}>Total</th>
                      {sessList.map(sess => (
                        <th
                          key={sess.id}
                          style={{
                            padding: '3px 4px',
                            textAlign: 'center',
                            borderLeft: '1px solid #e2e8f0',
                            minWidth: '45px',
                            fontSize: '0.68rem'
                          }}
                        >
                          <div style={{ fontWeight: 800, color: '#3730a3' }}>{formatDateDMY(sess.date).substring(0, 5)}</div>
                          <div style={{ fontSize: '0.6rem', color: '#64748b' }}>{sess.lessonsCount}L</div>
                        </th>
                      ))}
                      {sessList.length === 0 && (
                        <th style={{ padding: '8px', color: '#64748b', fontStyle: 'italic', textAlign: 'center' }}>
                          Sin fechas de clase registradas en este periodo
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {pg.rows.map((st, idx) => {
                      const globalIdx = pg.startIndex + idx;
                      const stats = computeStatsForSessions(st.id, sessList);

                      return (
                        <tr
                          key={st.id}
                          style={{
                            borderBottom: '1px solid #e2e8f0',
                            background: globalIdx % 2 === 0 ? '#ffffff' : '#f8fafc'
                          }}
                        >
                          <td style={{ padding: '4px 6px', textAlign: 'center', color: '#64748b' }}>{globalIdx + 1}</td>
                          <td style={{ padding: '4px 6px', fontFamily: 'monospace', fontSize: '0.7rem' }}>{st.idNumber}</td>
                          <td style={{ padding: '4px 8px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                            {st.firstLastName} {st.secondLastName} {st.firstName}
                          </td>
                          <td style={{ padding: '4px 6px', textAlign: 'center', fontWeight: 800, background: '#f8fafc', color: stats.finalPercent >= (asisWeight * 0.8) ? '#16a34a' : '#dc2626' }}>
                            {stats.finalPercent}%
                          </td>
                          <td style={{ padding: '4px 5px', textAlign: 'center', color: stats.unexcused > 0 ? '#dc2626' : '#64748b', fontWeight: stats.unexcused > 0 ? 800 : 500 }}>
                            {stats.unexcused}
                          </td>
                          <td style={{ padding: '4px 5px', textAlign: 'center', color: stats.escapes > 0 ? '#d97706' : '#64748b', fontWeight: stats.escapes > 0 ? 800 : 500 }}>
                            {stats.escapes}
                          </td>
                          <td style={{ padding: '4px 5px', textAlign: 'center', color: stats.tardies > 0 ? '#4f46e5' : '#64748b', fontWeight: stats.tardies > 0 ? 800 : 500 }}>
                            {stats.tardies}
                          </td>
                          <td style={{ padding: '4px 5px', textAlign: 'center', color: stats.excused > 0 ? '#16a34a' : '#64748b', fontWeight: stats.excused > 0 ? 800 : 500 }}>
                            {stats.excused}
                          </td>
                          <td style={{ padding: '4px 5px', textAlign: 'center', color: '#166534', fontWeight: 700 }}>
                            {stats.presents}
                          </td>
                          <td style={{ padding: '4px 5px', textAlign: 'center', fontWeight: 700 }}>
                            {stats.totalLessonsCount}
                          </td>

                          {sessList.map(sess => {
                            const det = sessionDetails.find(d => d.sessionId === sess.id && d.studentId === st.id);
                            const att = det?.attendance || 'PRESENT';

                            const label = att === 'PRESENT' ? 'P' : att === 'UNEXCUSED_ABSENCE' ? 'AI' : att === 'LESSON_ESCAPE' ? 'ESC' : att === 'TARDY' ? 'T' : 'AJ';
                            const color = att === 'PRESENT' ? '#166534' : att === 'UNEXCUSED_ABSENCE' ? '#dc2626' : att === 'LESSON_ESCAPE' ? '#d97706' : att === 'TARDY' ? '#4f46e5' : '#0891b2';
                            const bg = att === 'PRESENT' ? '#f0fdf4' : att === 'UNEXCUSED_ABSENCE' ? '#fee2e2' : att === 'LESSON_ESCAPE' ? '#fef3c7' : att === 'TARDY' ? '#e0e7ff' : '#ecfeff';

                            return (
                              <td
                                key={sess.id}
                                style={{
                                  padding: '3px 4px',
                                  textAlign: 'center',
                                  borderLeft: '1px solid #e2e8f0',
                                  fontWeight: 800,
                                  fontSize: '0.66rem',
                                  color,
                                  background: att === 'PRESENT' ? 'transparent' : bg
                                }}
                              >
                                {label}
                              </td>
                            );
                          })}
                          {sessList.length === 0 && (
                            <td style={{ padding: '6px', textAlign: 'center', color: '#94a3b8' }}>—</td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {isLastPage ? (
                <>
                  {/* Simbología Oficial MEP */}
                  <div style={{ marginTop: '10px', padding: '6px 12px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.68rem', display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                    <div><strong>Simbología MEP:</strong></div>
                    <div><span style={{ color: '#166534', fontWeight: 800 }}>P</span>: Presente</div>
                    <div><span style={{ color: '#dc2626', fontWeight: 800 }}>AI</span>: Aus. Injustificada</div>
                    <div><span style={{ color: '#d97706', fontWeight: 800 }}>ESC</span>: Fuga / Escape</div>
                    <div><span style={{ color: '#4f46e5', fontWeight: 800 }}>T</span>: Tardía (2 T = 1 AI)</div>
                    <div><span style={{ color: '#0891b2', fontWeight: 800 }}>AJ</span>: Aus. Justificada</div>
                  </div>
                  {renderSignatures()}
                </>
              ) : (
                <div style={{ textAlign: 'right', fontSize: '0.72rem', color: '#475569', fontStyle: 'italic', marginTop: '8px' }}>
                  Continúa en la página {pageIdx + 2} de {totalPages}...
                </div>
              )}
            </div>
          );
        })}
      </>
    );
  };

  // Render the final consolidated annual summary table (fits perfectly on 1 standard page)
  const renderGrupalAnnualSummaryTable = () => (
    <div className="pdf-page" style={{ marginBottom: '32px' }}>
      {/* Header Institucional de Hoja */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '2px solid #0f172a',
          paddingBottom: '12px',
          marginBottom: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <img
            src={DEMO_LOGO_BASE64}
            alt="Logo Institucional"
            style={{ width: '44px', height: '44px', objectFit: 'contain' }}
          />
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              Ministerio de Educación Pública • República de Costa Rica
            </div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0f172a', margin: '2px 0' }}>
              {institutionName}
            </h2>
            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
              Acta de Consolidado Anual de Asistencia y Ausencias Acumuladas (MEP)
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'right', fontSize: '0.76rem', color: '#475569' }}>
          <div><strong>Periodo:</strong> Consolidado Anual Oficial</div>
          <div><strong>Sección:</strong> {group.sectionCode}</div>
          <div><strong>Asignatura:</strong> {subject.name}</div>
          <div><strong>Docente:</strong> {teacherName}</div>
          <div><strong>Fecha de Emisión:</strong> {formatDateDMY(new Date().toISOString())}</div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <h4 style={{ fontSize: '0.88rem', fontWeight: 800, textTransform: 'uppercase', color: '#0f172a', margin: 0 }}>
          Resumen Anual Acumulado de Asistencia y Control de Faltas
        </h4>
        <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
          Total Estudiantes: <strong>{students.length}</strong> • Lecciones Año: <strong>{sessions.reduce((acc, s) => acc + (s.lessonsCount || 1), 0)}</strong>
        </span>
      </div>

      <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.76rem', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
              <th style={{ padding: '6px 8px', width: '28px', textAlign: 'center' }}>#</th>
              <th style={{ padding: '6px 8px', width: '90px', fontFamily: 'monospace' }}>Cédula</th>
              <th style={{ padding: '6px 8px', minWidth: '160px' }}>Estudiante</th>
              <th style={{ padding: '6px 8px', textAlign: 'center', width: '70px', color: '#4f46e5', fontWeight: 800 }}>% I P ({asisWeight}%)</th>
              <th style={{ padding: '6px 8px', textAlign: 'center', width: '70px', color: '#4f46e5', fontWeight: 800 }}>% II P ({asisWeight}%)</th>
              <th style={{ padding: '6px 8px', textAlign: 'center', width: '75px', background: '#eef2ff', color: '#3730a3', fontWeight: 900 }}>% Prom. Anual</th>
              <th style={{ padding: '6px 6px', textAlign: 'center', width: '45px', color: '#dc2626', fontWeight: 800 }}>AI</th>
              <th style={{ padding: '6px 6px', textAlign: 'center', width: '45px', color: '#d97706', fontWeight: 800 }}>ESC</th>
              <th style={{ padding: '6px 6px', textAlign: 'center', width: '45px', color: '#4f46e5', fontWeight: 800 }}>T</th>
              <th style={{ padding: '6px 6px', textAlign: 'center', width: '45px', color: '#16a34a', fontWeight: 800 }}>AJ</th>
              <th style={{ padding: '6px 6px', textAlign: 'center', width: '55px', fontWeight: 700 }}>Total Lecc.</th>
              <th style={{ padding: '6px 8px', textAlign: 'center', width: '90px', fontWeight: 800 }}>Condición</th>
            </tr>
          </thead>
          <tbody>
            {students.map((st, idx) => {
              const s1 = computeStatsForSessions(st.id, p1Sessions);
              const s2 = computeStatsForSessions(st.id, p2Sessions);
              const sAnual = computeStatsForSessions(st.id, sessions);
              const avgPercent = Number(((s1.finalPercent + s2.finalPercent) / 2).toFixed(2));
              const isRegular = avgPercent >= (asisWeight * 0.7);

              return (
                <tr
                  key={st.id}
                  style={{
                    borderBottom: '1px solid #e2e8f0',
                    background: idx % 2 === 0 ? '#ffffff' : '#f8fafc'
                  }}
                >
                  <td style={{ padding: '6px 8px', textAlign: 'center', color: '#64748b' }}>{idx + 1}</td>
                  <td style={{ padding: '6px 8px', fontFamily: 'monospace', fontSize: '0.72rem' }}>{st.idNumber}</td>
                  <td style={{ padding: '6px 8px', fontWeight: 700 }}>
                    {st.firstLastName} {st.secondLastName} {st.firstName}
                  </td>
                  <td style={{ padding: '6px 8px', textAlign: 'center', fontWeight: 700, color: s1.finalPercent >= (asisWeight * 0.8) ? '#16a34a' : '#dc2626' }}>
                    {s1.finalPercent}%
                  </td>
                  <td style={{ padding: '6px 8px', textAlign: 'center', fontWeight: 700, color: s2.finalPercent >= (asisWeight * 0.8) ? '#16a34a' : '#dc2626' }}>
                    {s2.finalPercent}%
                  </td>
                  <td style={{ padding: '6px 8px', textAlign: 'center', fontWeight: 900, background: '#eef2ff', color: avgPercent >= (asisWeight * 0.8) ? '#16a34a' : '#dc2626' }}>
                    {avgPercent}%
                  </td>
                  <td style={{ padding: '6px 6px', textAlign: 'center', color: sAnual.unexcused > 0 ? '#dc2626' : '#64748b', fontWeight: sAnual.unexcused > 0 ? 800 : 500 }}>
                    {sAnual.unexcused}
                  </td>
                  <td style={{ padding: '6px 6px', textAlign: 'center', color: sAnual.escapes > 0 ? '#d97706' : '#64748b', fontWeight: sAnual.escapes > 0 ? 800 : 500 }}>
                    {sAnual.escapes}
                  </td>
                  <td style={{ padding: '6px 6px', textAlign: 'center', color: sAnual.tardies > 0 ? '#4f46e5' : '#64748b', fontWeight: sAnual.tardies > 0 ? 800 : 500 }}>
                    {sAnual.tardies}
                  </td>
                  <td style={{ padding: '6px 6px', textAlign: 'center', color: sAnual.excused > 0 ? '#16a34a' : '#64748b', fontWeight: sAnual.excused > 0 ? 800 : 500 }}>
                    {sAnual.excused}
                  </td>
                  <td style={{ padding: '6px 6px', textAlign: 'center', fontWeight: 700 }}>
                    {sAnual.totalLessonsCount}
                  </td>
                  <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                    <span style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      background: isRegular ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                      color: isRegular ? '#166534' : '#991b1b'
                    }}>
                      {isRegular ? 'Aprobado' : 'Alerta Inasistencia'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {renderSignatures()}
    </div>
  );

  // Render an individual student sheet for a period
  const renderIndividualPeriodSection = (periodTitle: string, sessList: ClassSession[], showConsolidatedTable = false) => {
    if (!currentStudent) return null;
    const stats = computeStatsForSessions(currentStudent.id, sessList);
    const s1 = computeStatsForSessions(currentStudent.id, p1Sessions);
    const s2 = computeStatsForSessions(currentStudent.id, p2Sessions);
    const sAnual = computeStatsForSessions(currentStudent.id, sessions);
    const avgPercent = Number(((s1.finalPercent + s2.finalPercent) / 2).toFixed(2));

    return (
      <div className="pdf-page" style={{ marginBottom: '32px' }}>
        {/* Header Institucional de Hoja */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '2px solid #0f172a',
            paddingBottom: '12px',
            marginBottom: '14px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <img
              src={DEMO_LOGO_BASE64}
              alt="Logo Institucional"
              style={{ width: '44px', height: '44px', objectFit: 'contain' }}
            />
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#475569', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                Ministerio de Educación Pública • República de Costa Rica
              </div>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0f172a', margin: '2px 0' }}>
                {institutionName}
              </h2>
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                Ficha Individual de Asistencia • <strong>{periodTitle}</strong>
              </div>
            </div>
          </div>

          <div style={{ textAlign: 'right', fontSize: '0.76rem', color: '#475569' }}>
            <div><strong>Periodo:</strong> {periodTitle}</div>
            <div><strong>Sección:</strong> {group.sectionCode}</div>
            <div><strong>Asignatura:</strong> {subject.name}</div>
            <div><strong>Docente:</strong> {teacherName}</div>
            <div><strong>Fecha:</strong> {formatDateDMY(new Date().toISOString())}</div>
          </div>
        </div>

        {/* Student Info Card */}
        <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '12px 16px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#4f46e5', textTransform: 'uppercase' }}>
                Expediente del Estudiante • {periodTitle}
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a', margin: '2px 0' }}>
                {currentStudent.firstLastName} {currentStudent.secondLastName} {currentStudent.firstName}
              </h3>
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                Cédula / Identificación: <strong style={{ fontFamily: 'monospace', color: '#0f172a' }}>{currentStudent.idNumber}</strong>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>
                Porcentaje en Asistencia ({periodTitle}):
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 900, color: stats.finalPercent >= (asisWeight * 0.8) ? '#16a34a' : '#dc2626' }}>
                {stats.finalPercent}% <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>de {asisWeight}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '8px', marginBottom: '14px' }}>
          <div style={{ background: '#f8fafc', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', textAlign: 'center' }}>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#64748b' }}>LECCIONES</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>{stats.totalLessonsCount}</div>
          </div>
          <div style={{ background: '#f0fdf4', padding: '8px', borderRadius: '6px', border: '1px solid #bbf7d0', textAlign: 'center' }}>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#166534' }}>PRESENTES</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#166534' }}>{stats.presents}</div>
          </div>
          <div style={{ background: '#fee2e2', padding: '8px', borderRadius: '6px', border: '1px solid #fca5a5', textAlign: 'center' }}>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#991b1b' }}>AUS. INJUST.</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#dc2626' }}>{stats.unexcused}</div>
          </div>
          <div style={{ background: '#fef3c7', padding: '8px', borderRadius: '6px', border: '1px solid #fde68a', textAlign: 'center' }}>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#92400e' }}>ESCAPES</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#d97706' }}>{stats.escapes}</div>
          </div>
          <div style={{ background: '#e0e7ff', padding: '8px', borderRadius: '6px', border: '1px solid #c7d2fe', textAlign: 'center' }}>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#3730a3' }}>TARDÍAS</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#4f46e5' }}>{stats.tardies}</div>
          </div>
          <div style={{ background: '#ecfeff', padding: '8px', borderRadius: '6px', border: '1px solid #a5f3fc', textAlign: 'center' }}>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#155e75' }}>JUSTIFICADAS</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0891b2' }}>{stats.excused}</div>
          </div>
        </div>

        {/* Breakdown table */}
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '6px', overflow: 'hidden', marginBottom: '14px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                <th style={{ padding: '6px 10px', width: '110px' }}>Fecha</th>
                <th style={{ padding: '6px 10px', width: '70px', textAlign: 'center' }}>Lecciones</th>
                <th style={{ padding: '6px 10px', width: '150px', textAlign: 'center' }}>Condición</th>
                <th style={{ padding: '6px 10px' }}>Tema / Detalle Impartido</th>
              </tr>
            </thead>
            <tbody>
              {sessList.map((sess) => {
                const det = sessionDetails.find(d => d.sessionId === sess.id && d.studentId === currentStudent.id);
                const att = det?.attendance || 'PRESENT';

                const label = att === 'PRESENT'
                  ? 'Presente'
                  : att === 'UNEXCUSED_ABSENCE'
                    ? 'Ausencia Injustificada'
                    : att === 'LESSON_ESCAPE'
                      ? 'Escape de Lección'
                      : att === 'TARDY'
                        ? 'Llegada Tardía'
                        : 'Ausencia Justificada';

                const color = att === 'PRESENT' ? '#166534' : att === 'UNEXCUSED_ABSENCE' ? '#991b1b' : att === 'LESSON_ESCAPE' ? '#92400e' : att === 'TARDY' ? '#3730a3' : '#155e75';
                const bg = att === 'PRESENT' ? 'transparent' : att === 'UNEXCUSED_ABSENCE' ? '#fee2e2' : att === 'LESSON_ESCAPE' ? '#fef3c7' : att === 'TARDY' ? '#e0e7ff' : '#ecfeff';

                return (
                  <tr key={sess.id} style={{ borderBottom: '1px solid #e2e8f0', background: bg }}>
                    <td style={{ padding: '5px 10px', fontWeight: 700, fontFamily: 'monospace' }}>
                      {formatDateDMY(sess.date)}
                    </td>
                    <td style={{ padding: '5px 10px', textAlign: 'center', fontWeight: 700 }}>
                      {sess.lessonsCount}
                    </td>
                    <td style={{ padding: '5px 10px', textAlign: 'center' }}>
                      <span style={{ color, fontWeight: 800 }}>{label}</span>
                    </td>
                    <td style={{ padding: '5px 10px', color: '#64748b' }}>
                      {sess.topic || 'Desarrollo de contenidos curriculares'}
                    </td>
                  </tr>
                );
              })}
              {sessList.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: '12px', textAlign: 'center', color: '#94a3b8', fontStyle: 'italic' }}>
                    Sin fechas de clase registradas en {periodTitle}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Cuadro Consolidado Anual opcional */}
        {showConsolidatedTable && (
          <div style={{ marginTop: '14px', marginBottom: '14px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '12px' }}>
            <h5 style={{ fontSize: '0.82rem', fontWeight: 800, margin: '0 0 8px 0', textTransform: 'uppercase', color: '#0f172a' }}>
              Resumen Comparativo y Consolidado Anual del Estudiante
            </h5>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: '#e2e8f0' }}>
                  <th style={{ padding: '5px 8px' }}>Periodo</th>
                  <th style={{ padding: '5px 8px', textAlign: 'center' }}>% Obtenido</th>
                  <th style={{ padding: '5px 8px', textAlign: 'center' }}>AI</th>
                  <th style={{ padding: '5px 8px', textAlign: 'center' }}>ESC</th>
                  <th style={{ padding: '5px 8px', textAlign: 'center' }}>T</th>
                  <th style={{ padding: '5px 8px', textAlign: 'center' }}>AJ</th>
                  <th style={{ padding: '5px 8px', textAlign: 'center' }}>Presentes</th>
                  <th style={{ padding: '5px 8px', textAlign: 'center' }}>Total Lecciones</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: '1px solid #cbd5e1' }}>
                  <td style={{ padding: '5px 8px', fontWeight: 700 }}>I Periodo</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center', fontWeight: 800, color: s1.finalPercent >= (asisWeight * 0.8) ? '#16a34a' : '#dc2626' }}>{s1.finalPercent}%</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s1.unexcused}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s1.escapes}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s1.tardies}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s1.excused}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s1.presents}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s1.totalLessonsCount}</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #cbd5e1' }}>
                  <td style={{ padding: '5px 8px', fontWeight: 700 }}>II Periodo</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center', fontWeight: 800, color: s2.finalPercent >= (asisWeight * 0.8) ? '#16a34a' : '#dc2626' }}>{s2.finalPercent}%</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s2.unexcused}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s2.escapes}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s2.tardies}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s2.excused}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s2.presents}</td>
                  <td style={{ padding: '5px 8px', textAlign: 'center' }}>{s2.totalLessonsCount}</td>
                </tr>
                <tr style={{ background: '#eef2ff', fontWeight: 900 }}>
                  <td style={{ padding: '6px 8px', color: '#3730a3' }}>PROMEDIO ANUAL</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center', color: avgPercent >= (asisWeight * 0.8) ? '#16a34a' : '#dc2626' }}>{avgPercent}%</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center' }}>{sAnual.unexcused}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center' }}>{sAnual.escapes}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center' }}>{sAnual.tardies}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center' }}>{sAnual.excused}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center' }}>{sAnual.presents}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'center' }}>{sAnual.totalLessonsCount}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Firmas individuales */}
        <div
          style={{
            marginTop: '20px',
            paddingTop: '16px',
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '20px',
            textAlign: 'center',
            fontSize: '0.72rem',
            color: '#334155',
            pageBreakInside: 'avoid'
          }}
        >
          <div>
            <div style={{ borderBottom: '1px solid #64748b', height: '36px', marginBottom: '6px' }} />
            <strong>{teacherName}</strong>
            <div>Docente de la Asignatura</div>
          </div>

          <div>
            <div style={{ borderBottom: '1px solid #64748b', height: '36px', marginBottom: '6px' }} />
            <strong>Dirección Institucional</strong>
            <div>Firma y Sello Oficial</div>
          </div>

          <div>
            <div style={{ borderBottom: '1px solid #64748b', height: '36px', marginBottom: '6px' }} />
            <strong>Padre / Encargado Legal</strong>
            <div>Firma de Enterado(a)</div>
          </div>
        </div>
      </div>
    );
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
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '16px'
      }}
    >
      <div
        className="glass-panel printable-modal-card"
        style={{
          width: reportView === 'GRUPAL' ? '1100px' : '880px',
          maxWidth: '96vw',
          maxHeight: '94vh',
          background: 'var(--bg-main)',
          borderRadius: '16px',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        {/* Top Control Bar (Hidden on print) */}
        <div
          className="no-print"
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            background: 'var(--bg-surface)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(79, 70, 229, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#4f46e5'
              }}
            >
              <CalendarCheck size={20} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>
                Reporte Oficial de Asistencia y Ausencias
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
                Formato Oficial MEP • Sección {group.sectionCode} • {currentPeriodLabel}
              </p>
            </div>
          </div>

          {/* Controls: View type + Period + Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Toggle Grupal vs Individual */}
            <div
              style={{
                display: 'flex',
                background: 'var(--bg-main)',
                padding: '3px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <button
                type="button"
                onClick={() => setReportView('GRUPAL')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: reportView === 'GRUPAL' ? '#4f46e5' : 'transparent',
                  color: reportView === 'GRUPAL' ? '#ffffff' : 'var(--text-muted)',
                  transition: 'all 0.15s ease'
                }}
              >
                <Users size={14} />
                <span>Acta Grupal</span>
              </button>
              <button
                type="button"
                onClick={() => setReportView('INDIVIDUAL')}
                style={{
                  padding: '5px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: reportView === 'INDIVIDUAL' ? '#4f46e5' : 'transparent',
                  color: reportView === 'INDIVIDUAL' ? '#ffffff' : 'var(--text-muted)',
                  transition: 'all 0.15s ease'
                }}
              >
                <User size={14} />
                <span>Ficha Individual</span>
              </button>
            </div>

            {/* Toggle Periodo: I Periodo, II Periodo, Anual */}
            <div
              style={{
                display: 'flex',
                background: 'var(--bg-main)',
                padding: '3px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <button
                type="button"
                onClick={() => setPeriodFilter('I_PERIODO')}
                style={{
                  padding: '5px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: periodFilter === 'I_PERIODO' ? '#4f46e5' : 'transparent',
                  color: periodFilter === 'I_PERIODO' ? '#ffffff' : 'var(--text-muted)',
                  transition: 'all 0.15s ease'
                }}
              >
                I Periodo
              </button>
              <button
                type="button"
                onClick={() => setPeriodFilter('II_PERIODO')}
                style={{
                  padding: '5px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: periodFilter === 'II_PERIODO' ? '#4f46e5' : 'transparent',
                  color: periodFilter === 'II_PERIODO' ? '#ffffff' : 'var(--text-muted)',
                  transition: 'all 0.15s ease'
                }}
              >
                II Periodo
              </button>
              <button
                type="button"
                onClick={() => setPeriodFilter('ANUAL')}
                style={{
                  padding: '5px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: periodFilter === 'ANUAL' ? '#10b981' : 'transparent',
                  color: periodFilter === 'ANUAL' ? '#ffffff' : 'var(--text-muted)',
                  transition: 'all 0.15s ease'
                }}
              >
                Todo el Año
              </button>
            </div>

            {/* Selector de estudiante para reporte individual */}
            {reportView === 'INDIVIDUAL' && (
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-main)',
                  color: 'var(--text-main)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  maxWidth: '200px'
                }}
              >
                {students.map((st, i) => (
                  <option key={st.id} value={st.id}>
                    {i + 1}. {st.firstLastName} {st.firstName}
                  </option>
                ))}
              </select>
            )}

            {/* Exportar Excel */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                borderColor: '#10b981',
                color: '#10b981',
                fontWeight: 700
              }}
              title="Descargar en Excel"
            >
              <FileSpreadsheet size={14} />
              <span>Excel</span>
            </button>

            {/* Descargar PDF Directo */}
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={isExporting}
              className="btn btn-primary btn-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                borderColor: '#059669',
                fontWeight: 700,
                boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)',
                cursor: isExporting ? 'not-allowed' : 'pointer'
              }}
              title="Descargar archivo PDF completo sin cortes directamente a tu dispositivo"
            >
              {isExporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span>{isExporting ? `Generando PDF ${exportProgress}` : 'Descargar PDF'}</span>
            </button>

            {/* Imprimir / Guardar PDF */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={isExporting}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontWeight: 700
              }}
              title="Imprimir desde el navegador"
            >
              <Printer size={14} />
              <span>Imprimir</span>
            </button>

            {/* Cerrar modal */}
            <button
              type="button"
              onClick={onClose}
              style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                padding: '6px 12px',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.78rem',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <X size={16} />
              <span>Cerrar</span>
            </button>
          </div>
        </div>

        {/* Printable Body Content */}
        <div
          ref={attendanceAreaRef}
          className="printable-modal-body printable-attendance-area"
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '24px',
            background: '#ffffff',
            color: '#0f172a'
          }}
        >
          {/* VIEW 1: REPORTE GRUPAL */}
          {reportView === 'GRUPAL' && (
            <div>
              {periodFilter === 'I_PERIODO' && (
                renderGrupalPeriodTable('I Periodo', p1Sessions)
              )}

              {periodFilter === 'II_PERIODO' && (
                renderGrupalPeriodTable('II Periodo', p2Sessions)
              )}

              {periodFilter === 'ANUAL' && (
                <div>
                  {/* Hoja 1: I Periodo */}
                  {renderGrupalPeriodTable('I Periodo', p1Sessions, 'Hoja 1 de 3')}

                  {/* Salto de página */}
                  <div className="page-break" style={{ pageBreakBefore: 'always', breakBefore: 'page', marginTop: '24px', paddingTop: '16px', borderTop: '2px dashed #cbd5e1' }} />

                  {/* Hoja 2: II Periodo */}
                  {renderGrupalPeriodTable('II Periodo', p2Sessions, 'Hoja 2 de 3')}

                  {/* Salto de página */}
                  <div className="page-break" style={{ pageBreakBefore: 'always', breakBefore: 'page', marginTop: '24px', paddingTop: '16px', borderTop: '2px dashed #cbd5e1' }} />

                  {/* Hoja 3: Resumen Consolidado Anual Acumulado */}
                  {renderGrupalAnnualSummaryTable()}
                </div>
              )}
            </div>
          )}

          {/* VIEW 2: FICHA INDIVIDUAL DE ASISTENCIA */}
          {reportView === 'INDIVIDUAL' && currentStudent && (
            <div>
              {periodFilter === 'I_PERIODO' && (
                renderIndividualPeriodSection('I Periodo', p1Sessions)
              )}

              {periodFilter === 'II_PERIODO' && (
                renderIndividualPeriodSection('II Periodo', p2Sessions)
              )}

              {periodFilter === 'ANUAL' && (
                <div>
                  {/* Hoja 1: I Periodo */}
                  {renderIndividualPeriodSection('I Periodo', p1Sessions)}

                  {/* Salto de página */}
                  <div className="page-break" style={{ pageBreakBefore: 'always', breakBefore: 'page', marginTop: '24px', paddingTop: '16px', borderTop: '2px dashed #cbd5e1' }} />

                  {/* Hoja 2: II Periodo y Consolidado Anual */}
                  {renderIndividualPeriodSection('II Periodo', p2Sessions, true)}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
