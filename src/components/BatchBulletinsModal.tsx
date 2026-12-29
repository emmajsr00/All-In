import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  Printer,
  X,
  Users,
  CheckCircle,
  AlertTriangle,
  Award,
  ChevronDown,
  Download,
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
  TeacherAssignment,
  User,
  ConductIncident
} from '../types';
import { db } from '../db';
import { computeMEPStudentGrades } from '../utils/gradeCalculations';
import { DEMO_LOGO_BASE64 } from '../assets/demoLogo';
import { downloadElementAsPDF, printElement } from '../utils/pdfExport';

interface BatchBulletinsModalProps {
  institutionName: string;
  institutionLogoUrl?: string;
  group: Group;
  subject?: Subject;
  teacherName?: string;
  students: Student[];
  allSubjects: Subject[];
  allAssignments: TeacherAssignment[];
  allConfigs: EvaluationConfig[];
  allSessions: ClassSession[];
  allSessionDetails: SessionStudentDetail[];
  allTaskGrades: TaskGrade[];
  allExamGrades: ExamGrade[];
  allProjectGrades: ProjectGrade[];
  allPortfolioGrades: PortfolioGrade[];
  teachers?: User[];
  initialPeriod?: 'I_PERIODO' | 'II_PERIODO' | 'ANUAL';
  onClose: () => void;
}

export const BatchBulletinsModal: React.FC<BatchBulletinsModalProps> = ({
  institutionName,
  institutionLogoUrl,
  group,
  subject,
  teacherName = 'Docente a Cargo',
  students,
  allSubjects,
  allAssignments,
  allConfigs,
  allSessions,
  allSessionDetails,
  allTaskGrades,
  allExamGrades,
  allProjectGrades,
  allPortfolioGrades,
  teachers = [],
  initialPeriod = 'I_PERIODO',
  onClose
}) => {
  const [period, setPeriod] = useState<'I_PERIODO' | 'II_PERIODO' | 'ANUAL'>(initialPeriod);
  const [reportScope, setReportScope] = useState<'CURRENT_SUBJECT' | 'ALL_SUBJECTS'>(subject ? 'CURRENT_SUBJECT' : 'ALL_SUBJECTS');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(students.map(s => s.id));
  const [showStudentPicker, setShowStudentPicker] = useState(false);

  const effectiveLogo = institutionLogoUrl || DEMO_LOGO_BASE64;

  const [dbAssignments, setDbAssignments] = useState<TeacherAssignment[]>([]);
  const [dbSubjects, setDbSubjects] = useState<Subject[]>([]);
  const [dbConfigs, setDbConfigs] = useState<EvaluationConfig[]>([]);
  const [dbSessions, setDbSessions] = useState<ClassSession[]>([]);
  const [dbDetails, setDbDetails] = useState<SessionStudentDetail[]>([]);
  const [dbTaskGrades, setDbTaskGrades] = useState<TaskGrade[]>([]);
  const [dbExamGrades, setDbExamGrades] = useState<ExamGrade[]>([]);
  const [dbProjectGrades, setDbProjectGrades] = useState<ProjectGrade[]>([]);
  const [dbPortfolioGrades, setDbPortfolioGrades] = useState<PortfolioGrade[]>([]);
  const [dbConductIncidents, setDbConductIncidents] = useState<ConductIncident[]>([]);
  const [dbTeachers, setDbTeachers] = useState<User[]>([]);

  useEffect(() => {
    let isMounted = true;
    const loadGroupData = async () => {
      try {
        const asgs = await db.assignments.where('groupId').equals(group.id).toArray();
        const asgIds = asgs.map(a => a.id);

        const [subs, cfgs, sess, tgs, egs, pgs, pfgs, conds, usrs] = await Promise.all([
          db.subjects.toArray(),
          asgIds.length > 0 ? db.evaluationConfigs.where('assignmentId').anyOf(asgIds).toArray() : [],
          asgIds.length > 0 ? db.classSessions.where('assignmentId').anyOf(asgIds).toArray() : [],
          asgIds.length > 0 ? db.taskGrades.where('assignmentId').anyOf(asgIds).toArray() : [],
          asgIds.length > 0 ? db.examGrades.where('assignmentId').anyOf(asgIds).toArray() : [],
          asgIds.length > 0 ? db.projectGrades.where('assignmentId').anyOf(asgIds).toArray() : [],
          asgIds.length > 0 ? db.portfolioGrades.where('assignmentId').anyOf(asgIds).toArray() : [],
          db.conductIncidents.where('groupId').equals(group.id).toArray(),
          db.users.toArray()
        ]);

        const sessIds = sess.map(s => s.id);
        const dts = sessIds.length > 0 ? await db.sessionDetails.where('sessionId').anyOf(sessIds).toArray() : [];

        if (isMounted) {
          setDbAssignments(asgs);
          setDbSubjects(subs);
          setDbConfigs(cfgs);
          setDbSessions(sess);
          setDbDetails(dts);
          setDbTaskGrades(tgs);
          setDbExamGrades(egs);
          setDbProjectGrades(pgs);
          setDbPortfolioGrades(pfgs);
          setDbConductIncidents(conds);
          setDbTeachers(usrs);
        }
      } catch (err) {
        console.error('Error cargando datos para boletines:', err);
      }
    };
    loadGroupData();
    return () => { isMounted = false; };
  }, [group.id]);

  const effectiveAssignments = dbAssignments.length > 0 ? dbAssignments : (allAssignments.length > 0 ? allAssignments : (subject ? [{ id: 'curr', groupId: group.id, subjectId: subject.id, teacherId: '' }] : []));
  const effectiveSubjects = dbSubjects.length > 0 ? dbSubjects : allSubjects;
  const effectiveConfigs = dbConfigs.length > 0 ? dbConfigs : allConfigs;
  const effectiveSessions = dbSessions.length > 0 ? dbSessions : allSessions;
  const effectiveDetails = dbDetails.length > 0 ? dbDetails : allSessionDetails;
  const effectiveTaskGrades = dbTaskGrades.length > 0 ? dbTaskGrades : allTaskGrades;
  const effectiveExamGrades = dbExamGrades.length > 0 ? dbExamGrades : allExamGrades;
  const effectiveProjectGrades = dbProjectGrades.length > 0 ? dbProjectGrades : allProjectGrades;
  const effectivePortfolioGrades = dbPortfolioGrades.length > 0 ? dbPortfolioGrades : allPortfolioGrades;
  const effectiveTeachers = dbTeachers.length > 0 ? dbTeachers : teachers;
  const effectiveConduct = dbConductIncidents;

  const repGuide = effectiveTeachers.find(t => t.id === group.guideTeacherId) || teachers.find(t => t.id === group.guideTeacherId);

  const toggleSelectAll = () => {
    if (selectedStudentIds.length === students.length) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(students.map(s => s.id));
    }
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const batchContainerRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState('');

  const handlePrint = () => {
    if (batchContainerRef.current) {
      printElement(batchContainerRef.current, {
        orientation: 'portrait',
        title: `Boletines_${group.sectionCode}`
      });
    } else {
      window.print();
    }
  };

  const handleDownloadPDF = async () => {
    if (!batchContainerRef.current || activeStudents.length === 0) return;
    setIsExporting(true);
    setExportProgress('');
    try {
      const scopeLabel = reportScope === 'CURRENT_SUBJECT' && subject ? subject.name.replace(/\s+/g, '_') : 'General';
      const singleLabel = activeStudents.length === 1
        ? `_${activeStudents[0].firstLastName}_${activeStudents[0].firstName}`.replace(/\s+/g, '_')
        : '';
      const filename = `Boletin${activeStudents.length === 1 ? '' : 'es'}_${group.sectionCode}${singleLabel}_${scopeLabel}_${period}.pdf`;

      await downloadElementAsPDF(batchContainerRef.current, {
        filename,
        orientation: 'portrait',
        format: 'letter',
        marginMm: 8,
        onProgress: (current, total) => {
          setExportProgress(`(${current}/${total})`);
        }
      });
    } catch (err) {
      console.error('Error al generar boletines en PDF:', err);
      alert('Ocurrió un error al generar los boletines en PDF. Puede usar la opción de Imprimir.');
    } finally {
      setIsExporting(false);
      setExportProgress('');
    }
  };

  // Filtrar solo los estudiantes seleccionados para el reporte masivo
  const activeStudents = students.filter(s => selectedStudentIds.includes(s.id));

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
      zIndex: 250,
      padding: '16px'
    }}>
      <div className="glass-panel" style={{
        width: '100%',
        maxWidth: '1000px',
        maxHeight: '94vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-card)',
        borderRadius: '14px',
        overflow: 'hidden',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)'
      }}>
        {/* Controles Superiores (NO SE IMPRIMEN) */}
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
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)'
            }}>
              <FileText size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                Impresión Masiva de Boletines
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Sección {group.sectionCode} • Un estudiante por página con salto automático
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Selector de Periodo */}
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as any)}
              className="input-field"
              style={{ padding: '6px 12px', fontSize: '0.82rem', fontWeight: 700 }}
            >
              <option value="I_PERIODO">I Periodo</option>
              <option value="II_PERIODO">II Periodo</option>
              <option value="ANUAL">Consolidado Anual</option>
            </select>

            {/* Alcance del reporte */}
            {subject && (
              <select
                value={reportScope}
                onChange={(e) => setReportScope(e.target.value as any)}
                className="input-field"
                style={{ padding: '6px 12px', fontSize: '0.82rem', fontWeight: 700 }}
              >
                <option value="CURRENT_SUBJECT">Solo {subject.name}</option>
                <option value="ALL_SUBJECTS">Todas las Materias (Boletín Completo)</option>
              </select>
            )}

            {/* Botón de Descargar PDF */}
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={isExporting || activeStudents.length === 0}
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
                cursor: isExporting || activeStudents.length === 0 ? 'not-allowed' : 'pointer',
                boxShadow: '0 2px 8px rgba(16, 185, 129, 0.35)',
                opacity: isExporting || activeStudents.length === 0 ? 0.65 : 1
              }}
              title="Descargar los boletines seleccionados en PDF"
            >
              {isExporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              <span>
                {isExporting
                  ? `Generando PDF ${exportProgress}`
                  : activeStudents.length === 1
                    ? 'Descargar 1 Boletín'
                    : `Descargar ${activeStudents.length} Boletines`}
              </span>
            </button>

            {/* Botón de Imprimir en Navegador */}
            <button
              type="button"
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
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '4px'
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Barra de Filtro de Selección de Estudiantes: 1 solo, varios o todos (NO SE IMPRIME) */}
        <div className="no-print" style={{
          padding: '10px 20px',
          background: 'var(--bg-main)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          fontSize: '0.82rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, color: 'var(--text-muted)' }}>Estudiante(s):</span>
              <select
                value={
                  selectedStudentIds.length === students.length
                    ? 'ALL'
                    : selectedStudentIds.length === 1
                      ? selectedStudentIds[0]
                      : 'CUSTOM'
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'ALL') {
                    setSelectedStudentIds(students.map(s => s.id));
                  } else if (val !== 'CUSTOM') {
                    setSelectedStudentIds([val]);
                  }
                }}
                className="input-field"
                style={{ padding: '6px 10px', fontSize: '0.82rem', fontWeight: 700, minWidth: '250px' }}
                title="Elegí un solo estudiante o todos los de la sección"
              >
                <option value="ALL">👥 Todos los estudiantes ({students.length})</option>
                {selectedStudentIds.length !== students.length && selectedStudentIds.length !== 1 && (
                  <option value="CUSTOM">✅ Selección personalizada ({selectedStudentIds.length})</option>
                )}
                {students.map((st, idx) => (
                  <option key={st.id} value={st.id}>
                    {idx + 1}. {st.firstLastName} {st.secondLastName} {st.firstName}
                  </option>
                ))}
              </select>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Mostrando <strong>{selectedStudentIds.length}</strong> de <strong>{students.length}</strong>
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setShowStudentPicker(prev => !prev)}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.75rem', padding: '5px 10px', fontWeight: 700 }}
              >
                <Users size={13} />
                <span>{showStudentPicker ? 'Ocultar lista' : 'Elegir varios'}</span>
                <ChevronDown size={13} style={{ transform: showStudentPicker ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
              </button>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.75rem', padding: '5px 10px' }}
              >
                {selectedStudentIds.length === students.length ? 'Deseleccionar Todos' : 'Seleccionar Todos'}
              </button>
            </div>
          </div>

          {showStudentPicker && (
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6px',
              maxHeight: '130px',
              overflowY: 'auto',
              padding: '8px 10px',
              borderRadius: '10px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)'
            }}>
              {students.map((st) => {
                const checked = selectedStudentIds.includes(st.id);
                return (
                  <label
                    key={st.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px',
                      borderRadius: '8px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: checked ? 'rgba(79, 70, 229, 0.14)' : 'var(--bg-card)',
                      border: `1px solid ${checked ? '#4f46e5' : 'var(--border-subtle)'}`,
                      color: checked ? '#4f46e5' : 'var(--text-muted)'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStudent(st.id)}
                      style={{ accentColor: '#4f46e5' }}
                    />
                    <span>{st.firstLastName} {st.secondLastName} {st.firstName}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Contenedor Imprimible */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px', background: '#525659' }}>
          <div ref={batchContainerRef} className="batch-bulletins-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {activeStudents.map((st, sIdx) => {
              // Calcular materias para este estudiante
              const subjectsToRender = (reportScope === 'CURRENT_SUBJECT' && subject)
                ? [
                  {
                    asgId: allAssignments[0]?.id || 'current',
                    subjectName: subject.name,
                    teacher: teacherName,
                    config: effectiveConfigs.find(c => c.assignmentId === allAssignments[0]?.id) || allConfigs[0]
                  }
                ]
                : effectiveAssignments.map(asg => {
                  const sub = effectiveSubjects.find(s => s.id === asg.subjectId);
                  const t = effectiveTeachers.find(u => u.id === asg.teacherId);
                  const cfg = effectiveConfigs.find(c => c.assignmentId === asg.id);
                  return {
                    asgId: asg.id,
                    subjectName: sub?.name || 'Materia',
                    teacher: t?.name || (asg.id === allAssignments[0]?.id ? teacherName : 'Docente Asignado'),
                    config: cfg
                  };
                });

              return (
                <div
                  key={st.id}
                  className="page-break pdf-page"
                  style={{
                    maxWidth: '800px',
                    margin: '0 auto',
                    background: '#ffffff',
                    padding: '36px 42px',
                    borderRadius: '8px',
                    boxShadow: '0 4px 15px rgba(0,0,0,0.12)',
                    fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
                    color: '#0f172a',
                    minHeight: '1020px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between'
                  }}
                >
                  <div>
                    {/* Encabezado Oficial Centrado con Logo a la Derecha */}
                    <div style={{
                      position: 'relative',
                      borderBottom: '2px solid #0f172a',
                      paddingBottom: '14px',
                      marginBottom: '16px',
                      minHeight: '80px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      <div style={{ textAlign: 'center', padding: '0 85px', width: '100%' }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.08em', color: '#334155', textTransform: 'uppercase' }}>
                          REPÚBLICA DE COSTA RICA • MINISTERIO DE EDUCACIÓN PÚBLICA
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: '4px 0' }}>
                          {institutionName.toUpperCase()}
                        </div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#1d4ed8' }}>
                          INFORME OFICIAL DE RENDIMIENTO ACADÉMICO • {period === 'ANUAL' ? 'CONSOLIDADO ANUAL' : period.replace('_', ' ')}
                        </div>
                      </div>

                      <div style={{
                        position: 'absolute',
                        right: 0,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: '72px',
                        height: '72px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: '#ffffff'
                      }}>
                        <img
                          src={effectiveLogo}
                          alt="Logo Institucional"
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = DEMO_LOGO_BASE64;
                          }}
                        />
                      </div>
                    </div>

                    {/* Datos del Estudiante */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: '1.4fr 1fr',
                      gap: '10px',
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      padding: '12px 16px',
                      borderRadius: '6px',
                      marginBottom: '18px',
                      fontSize: '0.84rem'
                    }}>
                      <div>
                        <div><strong>Estudiante:</strong> {st.firstLastName} {st.secondLastName} {st.firstName}</div>
                        <div><strong>Cédula / Identificación:</strong> {st.idNumber}</div>
                        <div><strong>Sección:</strong> Sección {group.sectionCode} • Ciclo Lectivo {group.year || 2026}</div>
                      </div>
                      <div>
                        <div><strong>Docente Guía:</strong> {repGuide?.name || 'N/A'}</div>
                        <div><strong>Adecuación Curricular:</strong> {st.accommodation === 'SIGNIFICANT' ? 'Significativa' : st.accommodation === 'NON_SIGNIFICANT' ? 'No Significativa' : 'Ninguna'}</div>
                        <div><strong>Fecha de Emisión:</strong> {new Date().toLocaleDateString('es-CR')}</div>
                      </div>
                    </div>

                    {/* Tabla de Calificaciones */}
                    <div style={{ marginBottom: '20px' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', marginBottom: '6px', color: '#334155' }}>
                        Desglose de Rendimiento Académico por Materia
                      </div>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                        <thead>
                          <tr style={{ background: '#0f172a', color: 'white' }}>
                            <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #0f172a' }}>Asignatura</th>
                            <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #0f172a' }}>Docente</th>
                            <th style={{ padding: '8px 10px', textAlign: 'center', border: '1px solid #0f172a', width: '85px' }}>I Periodo {period === 'ANUAL' ? '(50%)' : ''}</th>
                            <th style={{ padding: '8px 10px', textAlign: 'center', border: '1px solid #0f172a', width: '85px' }}>II Periodo {period === 'ANUAL' ? '(50%)' : ''}</th>
                            <th style={{ padding: '8px 10px', textAlign: 'center', border: '1px solid #0f172a', width: '95px' }}>{period === 'ANUAL' ? 'Promedio Anual' : 'Promedio'}</th>
                            <th style={{ padding: '8px 10px', textAlign: 'center', border: '1px solid #0f172a', width: '110px' }}>Condición</th>
                          </tr>
                        </thead>
                        <tbody>
                          {subjectsToRender.map((subItem, idx) => {
                            const asgId = subItem.asgId;
                            const asgConfig = subItem.config || allConfigs[0];
                            const passingGrade = asgConfig?.passingGrade || 70;
                            const p1Weight = asgConfig?.periods?.find(p => p.periodId === 'I_PERIODO')?.weightPercentage || 50;
                            const p2Weight = asgConfig?.periods?.find(p => p.periodId === 'II_PERIODO')?.weightPercentage || 50;

                            // Filtrar sesiones y notas para la materia
                            const sessP1 = effectiveSessions.filter(s => (s.assignmentId === asgId || (asgId === 'current' && s.assignmentId === allAssignments[0]?.id)) && (s.periodId || 'I_PERIODO') === 'I_PERIODO');
                            const sessP2 = effectiveSessions.filter(s => (s.assignmentId === asgId || (asgId === 'current' && s.assignmentId === allAssignments[0]?.id)) && s.periodId === 'II_PERIODO');

                            const tgP1 = effectiveTaskGrades.filter(t => (t.assignmentId === asgId || (asgId === 'current' && t.assignmentId === allAssignments[0]?.id)) && (t.periodId || 'I_PERIODO') === 'I_PERIODO');
                            const tgP2 = effectiveTaskGrades.filter(t => (t.assignmentId === asgId || (asgId === 'current' && t.assignmentId === allAssignments[0]?.id)) && t.periodId === 'II_PERIODO');

                            const egP1 = effectiveExamGrades.filter(e => (e.assignmentId === asgId || (asgId === 'current' && e.assignmentId === allAssignments[0]?.id)) && (e.periodId || 'I_PERIODO') === 'I_PERIODO');
                            const egP2 = effectiveExamGrades.filter(e => (e.assignmentId === asgId || (asgId === 'current' && e.assignmentId === allAssignments[0]?.id)) && e.periodId === 'II_PERIODO');

                            const pgP1 = effectiveProjectGrades.filter(p => (p.assignmentId === asgId || (asgId === 'current' && p.assignmentId === allAssignments[0]?.id)) && (p.periodId || 'I_PERIODO') === 'I_PERIODO');
                            const pgP2 = effectiveProjectGrades.filter(p => (p.assignmentId === asgId || (asgId === 'current' && p.assignmentId === allAssignments[0]?.id)) && p.periodId === 'II_PERIODO');

                            const pfgP1 = effectivePortfolioGrades.filter(p => (p.assignmentId === asgId || (asgId === 'current' && p.assignmentId === allAssignments[0]?.id)) && (p.periodId || 'I_PERIODO') === 'I_PERIODO');
                            const pfgP2 = effectivePortfolioGrades.filter(p => (p.assignmentId === asgId || (asgId === 'current' && p.assignmentId === allAssignments[0]?.id)) && p.periodId === 'II_PERIODO');

                            let gradeP1 = 0;
                            let gradeP2 = 0;
                            const hasDataP1 = sessP1.length > 0 || tgP1.length > 0 || egP1.length > 0 || pgP1.length > 0 || pfgP1.length > 0;
                            const hasDataP2 = sessP2.length > 0 || tgP2.length > 0 || egP2.length > 0 || pgP2.length > 0 || pfgP2.length > 0;

                            if (asgConfig) {
                              const calcP1 = computeMEPStudentGrades(st, asgConfig, sessP1, effectiveDetails, tgP1, egP1, pgP1, pfgP1);
                              const calcP2 = computeMEPStudentGrades(st, asgConfig, sessP2, effectiveDetails, tgP2, egP2, pgP2, pfgP2);
                              gradeP1 = calcP1.notaFinal;
                              gradeP2 = calcP2.notaFinal;
                            }

                            const rawAnnual = ((gradeP1 * p1Weight) + (gradeP2 * p2Weight)) / 100;
                            const annualAvg = Number(rawAnnual.toFixed(2));

                            let p1Display: string | number = hasDataP1 ? gradeP1 : '-';
                            let p2Display: string | number = '-';
                            let finalDisplay: string | number = '-';
                            let isPassing = true;

                            if (period === 'I_PERIODO') {
                              p1Display = hasDataP1 ? gradeP1 : '-';
                              p2Display = '-';
                              finalDisplay = p1Display;
                              isPassing = (typeof p1Display === 'number' ? p1Display : 0) >= passingGrade;
                            } else if (period === 'II_PERIODO') {
                              p1Display = hasDataP1 ? gradeP1 : '-';
                              p2Display = hasDataP2 ? gradeP2 : '-';
                              finalDisplay = p2Display;
                              isPassing = (typeof p2Display === 'number' ? p2Display : 0) >= passingGrade;
                            } else {
                              // ANUAL (Cierre Anual): Muestra exactamente I P, II P y Promedio Anual real sin redondear
                              p1Display = hasDataP1 ? gradeP1 : '-';
                              p2Display = hasDataP2 ? gradeP2 : '-';
                              finalDisplay = hasDataP1 || hasDataP2 ? annualAvg : '-';
                              isPassing = (typeof finalDisplay === 'number' ? finalDisplay : 0) >= passingGrade;
                            }

                            return (
                              <tr key={idx} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                                <td style={{ padding: '7px 10px', border: '1px solid #cbd5e1', fontWeight: 700 }}>
                                  {subItem.subjectName}
                                </td>
                                <td style={{ padding: '7px 10px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}>
                                  {subItem.teacher}
                                </td>
                                <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                                  {p1Display}
                                </td>
                                <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                                  {p2Display}
                                </td>
                                <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 800 }}>
                                  {finalDisplay}
                                </td>
                                <td style={{ padding: '7px 10px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 800, color: isPassing ? '#15803d' : '#b91c1c' }}>
                                  {finalDisplay === '-' ? 'En Curso' : isPassing ? 'Aprobado' : 'Convocatoria'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Resumen de Asistencia y Calificación de Conducta (Datos reales del estudiante) */}
                    {(() => {
                      const asgIdsSet = new Set(subjectsToRender.map(s => s.asgId === 'current' ? (allAssignments[0]?.id || '') : s.asgId));
                      const stSessions = effectiveSessions.filter(s => {
                        if (!asgIdsSet.has(s.assignmentId)) return false;
                        if (period === 'I_PERIODO') return (s.periodId || 'I_PERIODO') === 'I_PERIODO';
                        if (period === 'II_PERIODO') return s.periodId === 'II_PERIODO';
                        return true; // ANUAL
                      });
                      const stSessIds = new Set(stSessions.map(s => s.id));
                      const stDetails = effectiveDetails.filter(d => d.studentId === st.id && stSessIds.has(d.sessionId));

                      const totalLessons = stSessions.reduce((acc, s) => acc + (Number(s.lessonsCount) || 1), 0);
                      const unexcused = stDetails.filter(d => d.attendance === 'UNEXCUSED_ABSENCE').length;
                      const excused = stDetails.filter(d => d.attendance === 'EXCUSED_ABSENCE').length;
                      const tardies = stDetails.filter(d => d.attendance === 'TARDY').length;
                      const escapes = stDetails.filter(d => d.attendance === 'LESSON_ESCAPE').length;
                      const effectiveFaltas = unexcused + escapes + Math.floor(tardies / 2);
                      const presents = Math.max(0, totalLessons - (unexcused + excused + escapes));

                      // Conducta institucional calculada de boletas reales
                      const stIncidents = effectiveConduct.filter(c => c.studentId === st.id && (period === 'ANUAL' || (c.periodId || 'I_PERIODO') === period));
                      const deductions = stIncidents.reduce((acc, c) => acc + (c.pointsDeducted || 0), 0);
                      const conductGrade = Math.max(0, 100 - deductions);

                      return (
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(5, 1fr)',
                          gap: '8px',
                          marginBottom: '14px',
                          textAlign: 'center'
                        }}>
                          <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                            <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700 }}>LECCIONES</div>
                            <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>{totalLessons}</div>
                          </div>
                          <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                            <div style={{ fontSize: '0.68rem', color: '#15803d', fontWeight: 700 }}>PRESENTES</div>
                            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#15803d' }}>{presents}</div>
                          </div>
                          <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                            <div style={{ fontSize: '0.68rem', color: '#f59e0b', fontWeight: 700 }}>JUSTIFICADAS</div>
                            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#f59e0b' }}>{excused}</div>
                          </div>
                          <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f8fafc' }}>
                            <div style={{ fontSize: '0.68rem', color: '#b91c1c', fontWeight: 700 }}>INJUSTIFICADAS</div>
                            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#b91c1c' }}>{effectiveFaltas}</div>
                          </div>
                          <div style={{ border: '1px solid #cbd5e1', padding: '6px', borderRadius: '4px', background: '#f0fdf4' }}>
                            <div style={{ fontSize: '0.68rem', color: '#15803d', fontWeight: 800 }}>CONDUCTA</div>
                            <div style={{ fontSize: '0.95rem', fontWeight: 900, color: conductGrade >= 70 ? '#15803d' : '#b91c1c' }}>
                              {conductGrade}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Firmas Oficiales al Pie */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '20px',
                    textAlign: 'center',
                    fontSize: '0.75rem',
                    borderTop: '1px solid #cbd5e1',
                    paddingTop: '16px',
                    marginTop: '8px'
                  }}>
                    <div>
                      <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '4px', height: '18px' }}></div>
                      <div style={{ fontWeight: 700 }}>{repGuide?.name || teacherName}</div>
                      <div style={{ color: '#64748b', fontSize: '0.7rem' }}>Docente Guía / Asignado</div>
                    </div>
                    <div>
                      <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '4px', height: '18px' }}></div>
                      <div style={{ fontWeight: 700 }}>Dirección de la Institución</div>
                      <div style={{ color: '#64748b', fontSize: '0.7rem' }}>Firma y Sello Oficial</div>
                    </div>
                    <div>
                      <div style={{ borderBottom: '1px solid #0f172a', marginBottom: '4px', height: '18px' }}></div>
                      <div style={{ fontWeight: 700 }}>Padre / Encargado Legal</div>
                      <div style={{ color: '#64748b', fontSize: '0.7rem' }}>Firma de Recibido y Cédula</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
