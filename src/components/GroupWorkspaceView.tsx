import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  FileSpreadsheet,
  CalendarCheck,
  Target,
  CheckSquare,
  FileText,
  FolderGit2,
  FolderArchive,
  UserCheck,
  SlidersHorizontal,
  Download,
  Plus,
  Trash2,
  CheckCircle,
  AlertCircle,
  Clock,
  Sparkles,
  Search,
  BookOpen,
  Printer,
  AlertTriangle,
  Percent,
  Hash,
  Filter,
  FileDown,
  Calendar,
  Award,
  UserPlus,
  Users,
  Edit3,
  ShieldAlert,
  X,
  Loader2,
  MessageSquare,
  LayoutGrid,
  Table2,
  Layers,
  Scale,
  BellRing
} from 'lucide-react';
import type {
  Group,
  Subject,
  TeacherAssignment,
  Student,
  EvaluationConfig,
  ClassSession,
  SessionStudentDetail,
  TaskGrade,
  ExamGrade,
  ProjectGrade,
  PortfolioGrade,
  LearningIndicator,
  RubricSubItemDef,
  ProjectAdvanceDef,
  ProjectAdvanceGradeEntry,
  RecoveryExamGrade,
  AcademicPeriodConfig,
  UserRole,
  User,
  ParentAlertAutoRules
} from '../types';
import {
  computeMEPStudentGrades,
  computeAnnualConsolidatedStudent,
  type StudentCalculatedGrades,
  type AnnualConsolidatedStudent
} from '../utils/gradeCalculations';
import {
  exportGradebookToExcel,
  exportStudentDossierToExcel,
  exportAnnualConsolidatedToExcel,
  exportAttendanceGroupToExcel,
  exportAttendanceStudentToExcel
} from '../utils/excelExport';
import { formatDateDMY } from '../utils/dateUtils';
import { db } from '../db';
import { IS_DEMO_MODE } from '../lib/appMode';
import { appConfirm, notifyToast } from '../lib/uiNotify';
import { countActiveAlertRules, mergeAlertRules } from '../utils/alertEngine';
import { downloadElementAsPDF, printElement } from '../utils/pdfExport';
import { PeriodDatesModal } from './PeriodDatesModal';
import { AddStudentModal } from './AddStudentModal';
import { ImportStudentsModal } from './ImportStudentsModal';
import { EditStudentModal } from './EditStudentModal';
import { PDFReportModal } from './PDFReportModal';
import { AttendancePDFReportModal } from './AttendancePDFReportModal';
import { SeaReportModal } from './SeaReportModal';
import { BatchBulletinsModal } from './BatchBulletinsModal';
import { ConductIncidentsModal } from './ConductIncidentsModal';
import { ConfirmModal } from './ConfirmModal';
import { ParentAlertsView } from './ParentAlertsView';



interface GroupWorkspaceViewProps {
  institutionId?: string;
  institutionName: string;
  institutionLogoUrl?: string;
  institutionAlertRules?: ParentAlertAutoRules;
  currentUser?: User;
  teachers?: User[];
  userRole?: UserRole;
  assignment: TeacherAssignment;
  group: Group;
  subject: Subject;
  teacherName: string;
  students: Student[];
  config: EvaluationConfig;
  indicators: LearningIndicator[];
  sessions: ClassSession[];
  sessionDetails: SessionStudentDetail[];
  taskGrades: TaskGrade[];
  examGrades: ExamGrade[];
  projectGrades: ProjectGrade[];
  portfolioGrades: PortfolioGrade[];
  liveScheduledClass?: {
    assignment: TeacherAssignment;
    group: Group;
    subject: Subject;
    startTime: string;
    endTime: string;
    lessonsCount: number;
    classroom?: string;
  } | null;
  suggestedLessonsCount?: number;
  assignmentPendingAlertsCount?: number;
  groupPendingAlertsCount?: number;
  totalInstitutionPendingAlertsCount?: number;
  onOpenGroupAlerts?: () => void;
  onOpenAllAlerts?: () => void;
  onSwitchToAssignment?: (assignment: TeacherAssignment, suggestedLessonsCount?: number) => void;
  onBackToDashboard: () => void;
  onOpenRubricsConfig: () => void;
  onDataChanged: () => void;
}

type TabType =
  | 'REGISTRO_GENERAL'
  | 'ESTUDIANTES'
  | 'ASISTENCIA'
  | 'COTIDIANO'
  | 'TAREAS'
  | 'EVALUACIONES'
  | 'PROYECTOS'
  | 'PORTAFOLIO'
  | 'INDICADORES'
  | 'INDIVIDUAL'
  | 'ALERTAS';

type DossierViewMode = 'ALL' | 'ASISTENCIA' | 'COTIDIANO' | 'TAREAS' | 'EVALUACIONES' | 'PROYECTOS';

export const GroupWorkspaceView: React.FC<GroupWorkspaceViewProps> = ({
  institutionId,
  institutionName,
  institutionLogoUrl,
  institutionAlertRules,
  currentUser,
  teachers = [],
  userRole,
  assignment,
  group,
  subject,
  teacherName,
  students,
  config,
  indicators,
  sessions,
  sessionDetails,
  taskGrades,
  examGrades,
  projectGrades,
  portfolioGrades,
  liveScheduledClass,
  suggestedLessonsCount,
  assignmentPendingAlertsCount = 0,
  groupPendingAlertsCount = 0,
  totalInstitutionPendingAlertsCount = 0,
  onOpenGroupAlerts,
  onOpenAllAlerts,
  onSwitchToAssignment,
  onBackToDashboard,
  onOpenRubricsConfig,
  onDataChanged
}) => {
  const isAdminOrDirector = userRole === 'DIRECTOR' || userRole === 'ADMIN' || userRole === 'DEVELOPER';
  const [activeTab, setActiveTabState] = useState<TabType>(() => {
    const saved = localStorage.getItem('allin_nav_workspace_tab') as TabType | null;
    const validTabs: TabType[] = [
      'REGISTRO_GENERAL', 'ESTUDIANTES', 'ASISTENCIA', 'COTIDIANO',
      'TAREAS', 'EVALUACIONES', 'PROYECTOS', 'PORTAFOLIO', 'INDICADORES', 'INDIVIDUAL', 'ALERTAS'
    ];
    return saved && validTabs.includes(saved) ? saved : 'REGISTRO_GENERAL';
  });
  const setActiveTab = (tab: TabType) => {
    setActiveTabState(tab);
    localStorage.setItem('allin_nav_workspace_tab', tab);
  };
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [dossierMode, setDossierMode] = useState<DossierViewMode>('ALL');

  // Modo de ingreso de calificación: 'GRADE' (Nota 0-100), 'POINTS' (Puntos) o 'PERCENTAGE' (Porcentaje %)
  const [scoringInputMode, setScoringInputMode] = useState<'GRADE' | 'POINTS' | 'PERCENTAGE'>('POINTS');

  const computeScoreTriplet = (
    inputValue: number,
    mode: 'GRADE' | 'POINTS' | 'PERCENTAGE',
    maxPct: number,
    totalPts: number
  ) => {
    const safePts = Math.max(1, totalPts || 100);
    const safePct = Math.max(0, maxPct || 0);
    let finalPct = 0;
    let finalPts = 0;
    if (mode === 'GRADE') {
      const grade100 = Math.min(100, Math.max(0, inputValue));
      finalPct = (grade100 / 100) * safePct;
      finalPts = (grade100 / 100) * safePts;
    } else if (mode === 'POINTS') {
      finalPts = Math.min(safePts, Math.max(0, inputValue));
      finalPct = (finalPts / safePts) * safePct;
    } else {
      finalPct = Math.min(safePct, Math.max(0, inputValue));
      finalPts = safePct > 0 ? (finalPct / safePct) * safePts : 0;
    }
    return {
      finalPct: Number(finalPct.toFixed(2)),
      finalPts: Number(finalPts.toFixed(1))
    };
  };

  const getGrade100 = (pctEarned: number, maxPct: number): number => {
    if (!maxPct || maxPct <= 0) return 0;
    return Number(Math.min(100, Math.max(0, (pctEarned / maxPct) * 100)).toFixed(1));
  };

  const renderScoringModeToggle = () => (
    <div style={{
      display: 'inline-flex',
      background: 'var(--bg-surface)',
      borderRadius: '8px',
      padding: '3px',
      border: '1px solid var(--border-subtle)',
      gap: '2px',
      flexWrap: 'wrap'
    }}>
      <button
        type="button"
        onClick={() => setScoringInputMode('GRADE')}
        className={`btn btn-sm ${scoringInputMode === 'GRADE' ? 'btn-primary' : 'btn-secondary'}`}
        style={{ fontSize: '0.74rem', padding: '4px 9px' }}
        title="Digitar la nota en escala de 0 a 100"
      >
        <Award size={13} />
        <span>Nota (0-100)</span>
      </button>
      <button
        type="button"
        onClick={() => setScoringInputMode('POINTS')}
        className={`btn btn-sm ${scoringInputMode === 'POINTS' ? 'btn-primary' : 'btn-secondary'}`}
        style={{ fontSize: '0.74rem', padding: '4px 9px' }}
        title="Digitar los puntos obtenidos según el puntaje total"
      >
        <Hash size={13} />
        <span>Puntos (Pts)</span>
      </button>
      <button
        type="button"
        onClick={() => setScoringInputMode('PERCENTAGE')}
        className={`btn btn-sm ${scoringInputMode === 'PERCENTAGE' ? 'btn-primary' : 'btn-secondary'}`}
        style={{ fontSize: '0.74rem', padding: '4px 9px' }}
        title="Digitar el porcentaje directo ganado"
      >
        <Percent size={13} />
        <span>Porcentaje (%)</span>
      </button>
    </div>
  );

  // Modal Flotante Personalizado para Confirmar Eliminación (Sin usar confirm() nativo)
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  // Modal para agregar una nueva sesión/clase
  const [showAddSessionModal, setShowAddSessionModal] = useState(false);
  const [newSessionDate, setNewSessionDate] = useState(new Date().toISOString().split('T')[0]);
  const [newSessionLessonsStr, setNewSessionLessonsStr] = useState(
    suggestedLessonsCount ? String(suggestedLessonsCount) : '2'
  );
  const [newSessionTopic, setNewSessionTopic] = useState('');
  const [newSessionIndicatorId, setNewSessionIndicatorId] = useState<string>(indicators[0]?.id || '');

  React.useEffect(() => {
    if (suggestedLessonsCount && suggestedLessonsCount >= 1) {
      setNewSessionLessonsStr(String(suggestedLessonsCount));
    }
  }, [assignment.id, suggestedLessonsCount]);

  // Estudiante activo resaltado al calificar
  const [activeGradingStudentId, setActiveGradingStudentId] = useState<string | null>(null);

  // Navegación ultra-rápida estilo Excel para calificar (Enter o flechas)
  const handleExcelKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    rowIndex: number,
    colIndex: number,
    totalRows: number,
    tableId: string
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextRow = rowIndex + 1 < totalRows ? rowIndex + 1 : 0;
      const selector = `[data-excel-table="${tableId}"][data-row="${nextRow}"][data-col="${colIndex}"]`;
      const target = document.querySelector<HTMLInputElement | HTMLSelectElement>(selector);
      if (target) {
        target.focus();
        if ('select' in target) (target as HTMLInputElement).select?.();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevRow = rowIndex - 1 >= 0 ? rowIndex - 1 : totalRows - 1;
      const selector = `[data-excel-table="${tableId}"][data-row="${prevRow}"][data-col="${colIndex}"]`;
      const target = document.querySelector<HTMLInputElement | HTMLSelectElement>(selector);
      if (target) {
        target.focus();
        if ('select' in target) (target as HTMLInputElement).select?.();
      }
    }
  };

  // Modal para nuevo indicador de planeamiento (Habilidad / Área 100% manual)
  const [showAddIndicatorModal, setShowAddIndicatorModal] = useState(false);
  const [newIndCode, setNewIndCode] = useState(`IND-0${indicators.length + 1}`);
  const [newIndSkill, setNewIndSkill] = useState('');
  const [newIndDesc, setNewIndDesc] = useState('');
  const [newIndL1, setNewIndL1] = useState('');
  const [newIndL2, setNewIndL2] = useState('');
  const [newIndL3, setNewIndL3] = useState('');

  // Modales para agregar / editar sub-ítems (Tareas, Evaluaciones, Proyectos con o sin Avances)
  const [showAddItemModal, setShowAddItemModal] = useState<'TAREA' | 'EVALUACION' | 'PROYECTO' | null>(null);
  const [editingProjectDefId, setEditingProjectDefId] = useState<string | null>(null);
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemPercentage, setNewItemPercentage] = useState<number>(5);
  const [newItemTotalPoints, setNewItemTotalPoints] = useState<number>(100);
  const [newProjectGradingMode, setNewProjectGradingMode] = useState<'SINGLE' | 'ADVANCES'>('SINGLE');
  const [newProjectAdvances, setNewProjectAdvances] = useState<ProjectAdvanceDef[]>([]);

  // Detección móvil (<= 900px) y vista rápida de 1 sola clase (Hoy / Recién creada) para Asistencia, Cotidiano y Proyectos
  const [isMobileScreen, setIsMobileScreen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 900px)').matches : false
  );
  const [attendanceViewMode, setAttendanceViewMode] = useState<'CARDS' | 'TABLE'>(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches ? 'CARDS' : 'TABLE'
  );
  const [cotidianoViewMode, setCotidianoViewMode] = useState<'CARDS' | 'TABLE'>(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches ? 'CARDS' : 'TABLE'
  );
  const [projectsViewMode, setProjectsViewMode] = useState<'CARDS' | 'TABLE'>(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches ? 'CARDS' : 'TABLE'
  );
  const [selectedQuickAttSessionId, setSelectedQuickAttSessionId] = useState<string>('');
  const [selectedQuickCotSessionId, setSelectedQuickCotSessionId] = useState<string>('');
  const [selectedQuickProjectId, setSelectedQuickProjectId] = useState<string>('');
  const [includeCotidianoInAttCards, setIncludeCotidianoInAttCards] = useState<boolean>(true);
  const [recentlyCreatedSessionId, setRecentlyCreatedSessionId] = useState<string | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 900px)');
    const onChange = (e: MediaQueryListEvent) => {
      setIsMobileScreen(e.matches);
      if (e.matches) {
        setAttendanceViewMode('CARDS');
        setCotidianoViewMode('CARDS');
        setProjectsViewMode('CARDS');
      }
    };
    setIsMobileScreen(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Modales de Estudiantes (Agregar Individual con Hacienda e Importar desde Excel)
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [showImportStudentsModal, setShowImportStudentsModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [showPDFReportModal, setShowPDFReportModal] = useState(false);
  const [showSeaReportModal, setShowSeaReportModal] = useState(false);
  const [showBatchBulletinsModal, setShowBatchBulletinsModal] = useState(false);
  const [showExportAttendanceModal, setShowExportAttendanceModal] = useState(false);
  const [showAttendancePDFModal, setShowAttendancePDFModal] = useState(false);
  const [exportAttendanceSelectedStudentId, setExportAttendanceSelectedStudentId] = useState<string>('');
  const [conductModalStudent, setConductModalStudent] = useState<Student | null>(null);
  const attendanceScrollRef = useRef<HTMLDivElement>(null);

  // Modal de Observaciones de Clase por Estudiante (Bitácora rápida)
  const [studentObservationModal, setStudentObservationModal] = useState<{
    sessionId: string;
    studentId: string;
    studentName: string;
    sessionDate: string;
    lessonsCount: number;
    initialObservation: string;
  } | null>(null);
  const [currentObservationText, setCurrentObservationText] = useState('');

  const openStudentObservation = (sess: ClassSession, stId: string, stName: string, currentObs?: string) => {
    setStudentObservationModal({
      sessionId: sess.id,
      studentId: stId,
      studentName: stName,
      sessionDate: sess.date,
      lessonsCount: sess.lessonsCount,
      initialObservation: currentObs || ''
    });
    setCurrentObservationText(currentObs || '');
  };

  // Función para eliminar un estudiante de TODOS los registros (igual a Control_Estudiantes.xlsm)
  const handleDeleteStudent = (st: Student) => {
    setConfirmModal({
      isOpen: true,
      title: 'Eliminar Estudiante del Sistema',
      message: `¿Desea eliminar al estudiante "${st.firstLastName} ${st.secondLastName || ''} ${st.firstName}" de TODOS los registros? Esta acción eliminará al estudiante y todas sus notas, asistencias y cotidianos de este grupo.`,
      onConfirm: async () => {
        try {
          await db.students.delete(st.id);
          const details = await db.sessionDetails.where('studentId').equals(st.id).toArray();
          if (details.length > 0) {
            await db.sessionDetails.bulkDelete(details.map(d => d.id));
          }
          const tg = await db.taskGrades.where('studentId').equals(st.id).toArray();
          if (tg.length > 0) await db.taskGrades.bulkDelete(tg.map(t => t.id));

          const eg = await db.examGrades.where('studentId').equals(st.id).toArray();
          if (eg.length > 0) await db.examGrades.bulkDelete(eg.map(e => e.id));

          const pg = await db.projectGrades.where('studentId').equals(st.id).toArray();
          if (pg.length > 0) await db.projectGrades.bulkDelete(pg.map(p => p.id));

          const pfg = await db.portfolioGrades.where('studentId').equals(st.id).toArray();
          if (pfg.length > 0) await db.portfolioGrades.bulkDelete(pfg.map(p => p.id));

          setConfirmModal(null);
          onDataChanged();
        } catch (err: any) {
          alert('Error al eliminar estudiante: ' + (err?.message || err));
        }
      }
    });
  };


  // Periodos Académicos y Detección Automática por Calendario
  const defaultPeriods: AcademicPeriodConfig[] = [
    {
      periodId: 'I_PERIODO',
      name: 'I Periodo',
      startDate: '2026-02-09',
      endDate: '2026-06-26',
      weightPercentage: 50
    },
    {
      periodId: 'II_PERIODO',
      name: 'II Periodo',
      startDate: '2026-07-13',
      endDate: '2026-12-11',
      weightPercentage: 50
    }
  ];

  const periodConfigs: AcademicPeriodConfig[] = (config.periods && config.periods.length >= 2)
    ? config.periods
    : defaultPeriods;

  // Carga automática del periodo según la fecha actual del sistema
  // Si la fecha actual supera el cierre del I Periodo, automáticamente carga el II Periodo.
  // Pero el docente siempre puede cambiar manualmente al I Periodo o a Consolidado Anual.
  const determineAutoPeriod = (): 'I_PERIODO' | 'II_PERIODO' => {
    const today = new Date().toISOString().split('T')[0];
    const p1 = periodConfigs.find(p => p.periodId === 'I_PERIODO');
    const p2 = periodConfigs.find(p => p.periodId === 'II_PERIODO');
    if (p1?.endDate && today > p1.endDate) {
      return 'II_PERIODO';
    }
    if (p2?.startDate && today >= p2.startDate) {
      return 'II_PERIODO';
    }
    return 'I_PERIODO';
  };

  const [selectedPeriod, setSelectedPeriod] = useState<'I_PERIODO' | 'II_PERIODO' | 'CONSOLIDADO_ANUAL'>(determineAutoPeriod);
  const [attendancePeriodFilter, setAttendancePeriodFilter] = useState<'I_PERIODO' | 'II_PERIODO' | 'ANUAL'>(determineAutoPeriod);
  const [cotidianoPeriodFilter, setCotidianoPeriodFilter] = useState<'I_PERIODO' | 'II_PERIODO' | 'ANUAL'>(determineAutoPeriod);
  const [newSessionPeriodId, setNewSessionPeriodId] = useState<'I_PERIODO' | 'II_PERIODO'>(determineAutoPeriod);
  const [showPeriodDatesModal, setShowPeriodDatesModal] = useState(false);

  // Periodo activo para ingresar notas / clases
  const currentPeriodId: 'I_PERIODO' | 'II_PERIODO' = selectedPeriod === 'CONSOLIDADO_ANUAL' ? 'II_PERIODO' : selectedPeriod;

  // Sesiones y métricas para el módulo de Asistencia (filtradas por I Periodo, II Periodo o Todo el Año)
  const attendanceSessionsToDisplay = (
    attendancePeriodFilter === 'ANUAL'
      ? [...sessions]
      : sessions.filter(s => (s.periodId || 'I_PERIODO') === attendancePeriodFilter)
  ).sort((a, b) => a.date.localeCompare(b.date));

  // Sesiones y métricas para el módulo de Trabajo Cotidiano (filtradas por I Periodo, II Periodo o Todo el Año)
  const cotidianoSessionsToDisplay = (
    cotidianoPeriodFilter === 'ANUAL'
      ? [...sessions]
      : sessions.filter(s => (s.periodId || 'I_PERIODO') === cotidianoPeriodFilter)
  ).sort((a, b) => a.date.localeCompare(b.date));

  const asistenciaWeightValue = config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5;

  const getAttendanceMetrics = (studentId: string) => {
    let unexcused = 0;
    let escapes = 0;
    let tardies = 0;
    let excused = 0;
    let presents = 0;
    let totalLessonsCount = 0;

    attendanceSessionsToDisplay.forEach(sess => {
      const lessons = sess.lessonsCount || 1;
      totalLessonsCount += lessons;
      const det = sessionDetails.find(d => d.sessionId === sess.id && d.studentId === studentId);
      const att = det?.attendance || 'PRESENT';

      if (att === 'UNEXCUSED_ABSENCE') unexcused += lessons;
      else if (att === 'LESSON_ESCAPE') escapes += lessons;
      else if (att === 'TARDY') tardies += 1;
      else if (att === 'EXCUSED_ABSENCE') excused += lessons;
      else presents += lessons;
    });

    const tardiesEffective = Math.floor(tardies / 2);
    const lostLessons = unexcused + escapes + tardiesEffective;
    const finalAsisPercent = totalLessonsCount > 0
      ? Math.max(0, Number(((1 - (lostLessons / totalLessonsCount)) * asistenciaWeightValue).toFixed(2)))
      : 0;

    return {
      unexcused,
      escapes,
      tardies,
      excused,
      presents,
      totalLessonsCount,
      finalAsisPercent
    };
  };

  // Filtrar registros correspondientes al periodo seleccionado
  const activeSessions = sessions.filter(s => (s.periodId || 'I_PERIODO') === currentPeriodId);
  const activeTaskGrades = taskGrades.filter(tg => (tg.periodId || 'I_PERIODO') === currentPeriodId);
  const activeExamGrades = examGrades.filter(eg => (eg.periodId || 'I_PERIODO') === currentPeriodId);
  const activeProjectGrades = projectGrades.filter(pg => (pg.periodId || 'I_PERIODO') === currentPeriodId);
  const activePortfolioGrades = portfolioGrades.filter(pfg => (pfg.periodId || 'I_PERIODO') === currentPeriodId);

  // Calcular todas las notas del periodo seleccionado con la fórmula oficial del MEP
  const calculatedStudents: StudentCalculatedGrades[] = students.map(st =>
    computeMEPStudentGrades(
      st,
      config,
      activeSessions,
      sessionDetails,
      activeTaskGrades,
      activeExamGrades,
      activeProjectGrades,
      activePortfolioGrades
    )
  );

  // Calcular notas de I Periodo para consolidado anual
  const p1Students = students.map(st =>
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

  // Calcular notas de II Periodo para consolidado anual
  const p2Students = students.map(st =>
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

  const p1Weight = periodConfigs.find(p => p.periodId === 'I_PERIODO')?.weightPercentage || 50;
  const p2Weight = periodConfigs.find(p => p.periodId === 'II_PERIODO')?.weightPercentage || 50;

  // Consolidado Anual con Convocatorias (MEP)
  const annualConsolidatedStudents: AnnualConsolidatedStudent[] = students.map(st => {
    const g1 = p1Students.find(p => p.studentId === st.id)!;
    const g2 = p2Students.find(p => p.studentId === st.id)!;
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

  const filteredList = calculatedStudents.filter(c => {
    const full = `${c.student.firstLastName} ${c.student.secondLastName} ${c.student.firstName} ${c.student.idNumber}`.toLowerCase();
    return full.includes(searchTerm.toLowerCase());
  });

  const cotWeightValue = config.rubrics.find(r => r.key === 'cotidiano')?.percentage || 25;

  // Lista calculada para Trabajo Cotidiano según el periodo seleccionado (I Periodo, II Periodo o Anual)
  const cotidianoStudentsList = filteredList.map(item => {
    if (cotidianoPeriodFilter === 'I_PERIODO') {
      const p1Data = p1Students.find(p => p.studentId === item.studentId);
      return {
        ...item,
        cotidianoPts: p1Data ? p1Data.cotidianoPts : item.cotidianoPts,
        puntosCotidianoObtenidos: p1Data ? p1Data.puntosCotidianoObtenidos : item.puntosCotidianoObtenidos,
        totalLessons: p1Data ? p1Data.totalLessons : item.totalLessons
      };
    } else if (cotidianoPeriodFilter === 'II_PERIODO') {
      const p2Data = p2Students.find(p => p.studentId === item.studentId);
      return {
        ...item,
        cotidianoPts: p2Data ? p2Data.cotidianoPts : item.cotidianoPts,
        puntosCotidianoObtenidos: p2Data ? p2Data.puntosCotidianoObtenidos : item.puntosCotidianoObtenidos,
        totalLessons: p2Data ? p2Data.totalLessons : item.totalLessons
      };
    } else {
      const p1Data = p1Students.find(p => p.studentId === item.studentId);
      const p2Data = p2Students.find(p => p.studentId === item.studentId);
      const ptsObt = (p1Data?.puntosCotidianoObtenidos || 0) + (p2Data?.puntosCotidianoObtenidos || 0);
      const totL = (p1Data?.totalLessons || 0) + (p2Data?.totalLessons || 0);
      const avgPct = totL > 0 ? Number(((ptsObt / totL) * cotWeightValue).toFixed(2)) : 0;
      return {
        ...item,
        cotidianoPts: avgPct,
        puntosCotidianoObtenidos: Number(ptsObt.toFixed(2)),
        totalLessons: totL
      };
    }
  });

  const filteredAnnualList = annualConsolidatedStudents.filter(a => {
    const full = `${a.student.firstLastName} ${a.student.secondLastName} ${a.student.firstName} ${a.student.idNumber}`.toLowerCase();
    return full.includes(searchTerm.toLowerCase());
  });

  const passingCount = calculatedStudents.filter(c => c.condicion === 'Aprobado').length;
  const failingCount = calculatedStudents.length - passingCount;
  const avgGrade = (calculatedStudents.reduce((acc, curr) => acc + curr.notaFinal, 0) / (calculatedStudents.length || 1)).toFixed(1);
  const totalLessons = activeSessions.reduce((acc, s) => acc + (Number(s.lessonsCount) || 0), 0);

  // Estadísticas del Consolidado Anual
  const annualPassingCount = annualConsolidatedStudents.filter(a => a.finalCondition.includes('Aprobado')).length;
  const annualFailingCount = annualConsolidatedStudents.length - annualPassingCount;
  const annualInRecoveryCount = annualConsolidatedStudents.filter(a => a.annualCondition === 'Aplazado').length;
  const annualAvgGrade = (annualConsolidatedStudents.reduce((acc, curr) => acc + curr.annualAverage, 0) / (annualConsolidatedStudents.length || 1)).toFixed(1);

  // Filtrar definiciones de tareas, exámenes y proyectos correspondientes al periodo activo
  const activeTaskDefinitions = (config.taskDefinitions || []).filter(t => !t.periodId || t.periodId === currentPeriodId);
  const activeExamDefinitions = (config.examDefinitions || []).filter(e => !e.periodId || e.periodId === currentPeriodId);
  const activeProjectDefinitions = (config.projectDefinitions || []).filter(p => !p.periodId || p.periodId === currentPeriodId);

  // Rubro caps y sumas actuales (específicas del periodo activo)
  const tareasMaxWeight = config.rubrics.find(r => r.key === 'tareas')?.percentage || 10;
  const tareasCurrentSum = activeTaskDefinitions.reduce((acc, t) => acc + Number(t.percentage), 0);

  const evaluacionesMaxWeight = config.rubrics.find(r => r.key === 'evaluaciones')?.percentage || 45;
  const evaluacionesCurrentSum = activeExamDefinitions.reduce((acc, e) => acc + Number(e.percentage), 0);

  const proyectosMaxWeight = config.rubrics.find(r => r.key === 'proyectos')?.percentage || 15;
  const proyectosCurrentSum = activeProjectDefinitions.reduce((acc, p) => acc + Number(p.percentage), 0);

  // Registrar nueva clase/lección en el periodo activo
  const handleCreateSession = async () => {
    const targetPeriod = newSessionPeriodId;
    const newSession: ClassSession = {
      id: `sess-${Date.now()}`,
      assignmentId: assignment.id,
      periodId: targetPeriod,
      date: newSessionDate,
      lessonsCount: Math.max(1, parseInt(newSessionLessonsStr) || 2),
      topic: newSessionTopic.trim() || 'Lección Regular',
      indicatorId: newSessionIndicatorId || undefined
    };

    await db.classSessions.add(newSession);

    const detailsToInsert: SessionStudentDetail[] = students.map(s => ({
      id: `dtl-${newSession.id}-${s.id}`,
      sessionId: newSession.id,
      studentId: s.id,
      attendance: 'PRESENT',
      cotidianoLevel: 3
    }));

    await db.sessionDetails.bulkAdd(detailsToInsert);
    // Seleccionar automáticamente la clase recién registrada en la vista rápida (móvil/clase activa)
    setSelectedQuickAttSessionId(newSession.id);
    setSelectedQuickCotSessionId(newSession.id);
    setRecentlyCreatedSessionId(newSession.id);
    if (attendancePeriodFilter !== 'ANUAL' && attendancePeriodFilter !== newSession.periodId) {
      setAttendancePeriodFilter(newSession.periodId);
    }
    if (cotidianoPeriodFilter !== 'ANUAL' && cotidianoPeriodFilter !== newSession.periodId) {
      setCotidianoPeriodFilter(newSession.periodId);
    }
    setShowAddSessionModal(false);
    setNewSessionTopic('');
    onDataChanged();

    // Desplazar automáticamente el scroll hacia la derecha para que la nueva fecha quede a la vista
    setTimeout(() => {
      if (attendanceScrollRef.current) {
        attendanceScrollRef.current.scrollTo({
          left: attendanceScrollRef.current.scrollWidth,
          behavior: 'smooth'
        });
      }
    }, 150);
  };

  // Crear nuevo indicador con habilidad/área manual
  const handleCreateIndicator = async () => {
    if (!newIndDesc.trim()) return;

    const newInd: LearningIndicator = {
      id: `ind-${Date.now()}`,
      assignmentId: assignment.id,
      code: newIndCode.trim() || `IND-0${indicators.length + 1}`,
      skillArea: newIndSkill.trim() || 'General / Competencia',
      description: newIndDesc.trim(),
      initialLevelDesc: newIndL1.trim() || 'Desempeño con apoyo.',
      intermediateLevelDesc: newIndL2.trim() || 'Desempeño autónomo básico.',
      advancedLevelDesc: newIndL3.trim() || 'Desempeño fluido y completo.'
    };

    await db.indicators.add(newInd);
    setShowAddIndicatorModal(false);
    setNewIndDesc('');
    setNewIndSkill('');
    setNewIndL1('');
    setNewIndL2('');
    setNewIndL3('');
    onDataChanged();
  };

  // Eliminar un indicador con modal personalizado
  const handleDeleteIndicator = (indId: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Eliminar Indicador del Planeamiento',
      message: '¿Estás seguro de que deseas eliminar este indicador de aprendizaje? Las clases existentes conservarán sus registros.',
      onConfirm: async () => {
        await db.indicators.delete(indId);
        setConfirmModal(null);
        onDataChanged();
      }
    });
  };

  // Actualizar asistencia o cotidiano
  const handleUpdateSessionDetail = async (
    sessionId: string,
    studentId: string,
    updates: Partial<SessionStudentDetail>
  ) => {
    const existing = sessionDetails.find(d => d.sessionId === sessionId && d.studentId === studentId);
    if (existing) {
      await db.sessionDetails.update(existing.id, updates);
    } else {
      await db.sessionDetails.add({
        id: `dtl-${sessionId}-${studentId}`,
        sessionId,
        studentId,
        attendance: updates.attendance || 'PRESENT',
        cotidianoLevel: updates.cotidianoLevel !== undefined ? updates.cotidianoLevel : 3
      });
    }
    onDataChanged();
  };

  // Marcar masivamente la asistencia de todos los estudiantes en una sesión
  const handleSetAllAttendance = async (
    sessionId: string,
    status: 'PRESENT' | 'UNEXCUSED_ABSENCE' | 'LESSON_ESCAPE' | 'TARDY' | 'EXCUSED_ABSENCE'
  ) => {
    const toPut: SessionStudentDetail[] = [];
    for (const st of students) {
      const existing = sessionDetails.find(d => d.sessionId === sessionId && d.studentId === st.id);
      if (existing) {
        toPut.push({
          ...existing,
          attendance: status
        });
      } else {
        toPut.push({
          id: `dtl-${sessionId}-${st.id}`,
          sessionId,
          studentId: st.id,
          attendance: status,
          cotidianoLevel: 3
        });
      }
    }
    await db.sessionDetails.bulkPut(toPut);
    onDataChanged();
  };

  // Helpers para construir avances predeterminados de un proyecto
  const buildDefaultProjectAdvances = (totalPct: number, basePts: number = 100): ProjectAdvanceDef[] => {
    const safePct = Math.max(1, Number(totalPct) || 10);
    const first = Number((safePct / 2).toFixed(2));
    const second = Number((safePct - first).toFixed(2));
    const now = Date.now();
    return [
      { id: `adv-${now}-1`, number: 1, title: 'Avance 1', percentage: first, totalPoints: basePts },
      { id: `adv-${now}-2`, number: 2, title: 'Entrega Final', percentage: second, totalPoints: basePts }
    ];
  };

  const openNewProjectModal = () => {
    const defaultPct = Math.max(1, Number((proyectosMaxWeight - proyectosCurrentSum).toFixed(2)));
    setEditingProjectDefId(null);
    setNewItemTitle(`Proyecto ${activeProjectDefinitions.length + 1}`);
    setNewItemPercentage(defaultPct);
    setNewItemTotalPoints(100);
    setNewProjectGradingMode('SINGLE');
    setNewProjectAdvances(buildDefaultProjectAdvances(defaultPct, 100));
    setShowAddItemModal('PROYECTO');
  };

  const openEditProjectModal = (p: RubricSubItemDef) => {
    setEditingProjectDefId(p.id);
    setNewItemTitle(p.title);
    setNewItemPercentage(p.percentage);
    setNewItemTotalPoints(p.totalPoints || 100);
    const isAdv = p.gradingMode === 'ADVANCES' && (p.advances?.length || 0) > 0;
    setNewProjectGradingMode(isAdv ? 'ADVANCES' : 'SINGLE');
    setNewProjectAdvances(
      isAdv && p.advances
        ? p.advances.map((a, idx) => ({ ...a, number: idx + 1 }))
        : buildDefaultProjectAdvances(p.percentage, p.totalPoints || 100)
    );
    setShowAddItemModal('PROYECTO');
  };

  const handleEqualSplitProjectAdvances = () => {
    if (newProjectAdvances.length === 0) return;
    const total = Math.max(0.5, Number(newItemPercentage) || 0);
    const count = newProjectAdvances.length;
    const each = Number((total / count).toFixed(2));
    const redistributed = newProjectAdvances.map((adv, idx) => {
      if (idx === count - 1) {
        const sumPrev = Number((each * (count - 1)).toFixed(2));
        return { ...adv, percentage: Math.max(0.1, Number((total - sumPrev).toFixed(2))) };
      }
      return { ...adv, percentage: each };
    });
    setNewProjectAdvances(redistributed);
  };

  // Agregar o editar sub-ítem con puntos totales, valor porcentual y (en Proyectos) avances opcionales
  const handleAddSubItem = async () => {
    if (!newItemTitle.trim()) return;

    if (showAddItemModal === 'TAREA') {
      const remaining = tareasMaxWeight - tareasCurrentSum;
      if (newItemPercentage > remaining + 0.001) {
        alert(`No puedes exceder el porcentaje del rubro. Disponible: ${remaining.toFixed(2)}%`);
        return;
      }
      const newDef: RubricSubItemDef = {
        id: `tdef-${Date.now()}`,
        number: activeTaskDefinitions.length + 1,
        title: newItemTitle.trim(),
        percentage: newItemPercentage,
        periodId: currentPeriodId,
        totalPoints: newItemTotalPoints || 100
      };
      const updated = {
        ...config,
        taskDefinitions: [...(config.taskDefinitions || []), newDef]
      };
      await db.evaluationConfigs.put(updated);
    } else if (showAddItemModal === 'EVALUACION') {
      const remaining = evaluacionesMaxWeight - evaluacionesCurrentSum;
      if (newItemPercentage > remaining + 0.001) {
        alert(`No puedes exceder el porcentaje del rubro. Disponible: ${remaining.toFixed(2)}%`);
        return;
      }
      const newDef: RubricSubItemDef = {
        id: `edef-${Date.now()}`,
        number: activeExamDefinitions.length + 1,
        title: newItemTitle.trim(),
        percentage: newItemPercentage,
        periodId: currentPeriodId,
        totalPoints: newItemTotalPoints || 100
      };
      const updated = {
        ...config,
        examDefinitions: [...(config.examDefinitions || []), newDef]
      };
      await db.evaluationConfigs.put(updated);
    } else if (showAddItemModal === 'PROYECTO') {
      const existingEditing = editingProjectDefId
        ? (config.projectDefinitions || []).find(p => p.id === editingProjectDefId)
        : undefined;
      const availablePct = proyectosMaxWeight - (proyectosCurrentSum - (existingEditing?.percentage || 0));
      if (newItemPercentage <= 0) {
        alert('El valor porcentual del proyecto debe ser mayor a 0%.');
        return;
      }
      if (newItemPercentage > availablePct + 0.001) {
        alert(`No puedes exceder el porcentaje del rubro. Disponible: ${availablePct.toFixed(2)}%`);
        return;
      }

      let normalizedAdvances: ProjectAdvanceDef[] | undefined = undefined;
      if (newProjectGradingMode === 'ADVANCES') {
        const cleaned = newProjectAdvances
          .map((a, idx) => ({
            id: a.id || `adv-${Date.now()}-${idx + 1}`,
            number: idx + 1,
            title: a.title.trim() || `Avance ${idx + 1}`,
            percentage: Math.max(0, Number(a.percentage) || 0),
            totalPoints: Math.max(1, Number(a.totalPoints) || 100)
          }))
          .filter(a => a.percentage > 0);

        if (cleaned.length === 0) {
          alert('Agrega al menos 1 avance con un valor porcentual mayor a 0%.');
          return;
        }
        const advSum = Number(cleaned.reduce((acc, a) => acc + a.percentage, 0).toFixed(2));
        if (advSum > newItemPercentage + 0.01) {
          alert(`La suma de los avances (${advSum}%) excede el valor total del proyecto (${newItemPercentage}%). Ajusta los porcentajes o usa "Repartir % igual".`);
          return;
        }
        normalizedAdvances = cleaned;
      }

      if (existingEditing) {
        const updatedDef: RubricSubItemDef = {
          ...existingEditing,
          title: newItemTitle.trim(),
          percentage: newItemPercentage,
          totalPoints: newItemTotalPoints || 100,
          gradingMode: newProjectGradingMode,
          advances: normalizedAdvances
        };
        const updatedProjects = (config.projectDefinitions || []).map(p =>
          p.id === existingEditing.id ? updatedDef : p
        );
        await db.evaluationConfigs.put({
          ...config,
          projectDefinitions: updatedProjects
        });

        // Recalcular notas existentes si el proyecto está en modo AVANCES o cambió su tope
        const existingGrades = await db.projectGrades
          .where('assignmentId')
          .equals(assignment.id)
          .filter(g => (g.projectId === existingEditing.id || g.projectNumber === existingEditing.number) && (g.periodId || 'I_PERIODO') === currentPeriodId)
          .toArray();

        if (existingGrades.length > 0) {
          const recalculated = existingGrades.map(g => {
            if (newProjectGradingMode === 'ADVANCES' && normalizedAdvances) {
              const map: Record<string, ProjectAdvanceGradeEntry> = {};
              let sumPct = 0;
              normalizedAdvances.forEach(adv => {
                const prev = g.advanceGrades?.[adv.id];
                if (prev) {
                  const cappedPct = Number(Math.min(adv.percentage, Math.max(0, Number(prev.percentageEarned) || 0)).toFixed(2));
                  const advPts = adv.percentage > 0 ? Number(((cappedPct / adv.percentage) * (adv.totalPoints || 100)).toFixed(1)) : 0;
                  map[adv.id] = { percentageEarned: cappedPct, pointsEarned: advPts };
                  sumPct += cappedPct;
                }
              });
              const finalPct = Number(Math.min(newItemPercentage, sumPct).toFixed(2));
              const finalPts = newItemPercentage > 0 ? Number(((finalPct / newItemPercentage) * (newItemTotalPoints || 100)).toFixed(1)) : 0;
              return { ...g, projectId: existingEditing.id, advanceGrades: map, percentageEarned: finalPct, pointsEarned: finalPts };
            }
            const cappedPct = Number(Math.min(newItemPercentage, Math.max(0, Number(g.percentageEarned) || 0)).toFixed(2));
            const finalPts = newItemPercentage > 0 ? Number(((cappedPct / newItemPercentage) * (newItemTotalPoints || 100)).toFixed(1)) : 0;
            return { ...g, projectId: existingEditing.id, percentageEarned: cappedPct, pointsEarned: finalPts };
          });
          await db.projectGrades.bulkPut(recalculated);
        }
      } else {
        const newDef: RubricSubItemDef = {
          id: `pdef-${Date.now()}`,
          number: activeProjectDefinitions.length + 1,
          title: newItemTitle.trim(),
          percentage: newItemPercentage,
          periodId: currentPeriodId,
          totalPoints: newItemTotalPoints || 100,
          gradingMode: newProjectGradingMode,
          advances: normalizedAdvances
        };
        const updated = {
          ...config,
          projectDefinitions: [...(config.projectDefinitions || []), newDef]
        };
        await db.evaluationConfigs.put(updated);
      }
    }

    setShowAddItemModal(null);
    setEditingProjectDefId(null);
    setNewItemTitle('');
    onDataChanged();
  };

  // ELIMINAR SUB-ÍTEMS CON MODAL FLOTANTE PERSONALIZADO
  const handleDeleteTask = (taskId: string, taskTitle: string) => {
    setConfirmModal({
      isOpen: true,
      title: `Eliminar ${taskTitle}`,
      message: `¿Estás seguro de que deseas eliminar esta tarea? Se liberará su porcentaje (${config.taskDefinitions.find(t => t.id === taskId)?.percentage}%) y se removerán las notas asignadas a los alumnos.`,
      onConfirm: async () => {
        const updatedTasks = (config.taskDefinitions || []).filter(t => t.id !== taskId);
        await db.evaluationConfigs.put({ ...config, taskDefinitions: updatedTasks });
        const gradesToDelete = await db.taskGrades.where('assignmentId').equals(assignment.id).filter(t => t.taskId === taskId).toArray();
        if (gradesToDelete.length > 0) {
          await db.taskGrades.bulkDelete(gradesToDelete.map(g => g.id));
        }
        setConfirmModal(null);
        onDataChanged();
      }
    });
  };

  const handleDeleteExam = (examId: string, examTitle: string) => {
    setConfirmModal({
      isOpen: true,
      title: `Eliminar ${examTitle}`,
      message: `¿Estás seguro de que deseas eliminar esta evaluación? Se liberará su porcentaje y se borrarán las notas asociadas.`,
      onConfirm: async () => {
        const updatedExams = (config.examDefinitions || []).filter(e => e.id !== examId);
        await db.evaluationConfigs.put({ ...config, examDefinitions: updatedExams });
        const gradesToDelete = await db.examGrades.where('assignmentId').equals(assignment.id).filter(e => e.examId === examId).toArray();
        if (gradesToDelete.length > 0) {
          await db.examGrades.bulkDelete(gradesToDelete.map(g => g.id));
        }
        setConfirmModal(null);
        onDataChanged();
      }
    });
  };

  const handleDeleteProject = (projectId: string, projectTitle: string) => {
    setConfirmModal({
      isOpen: true,
      title: `Eliminar ${projectTitle}`,
      message: `¿Estás seguro de que deseas eliminar este proyecto? Se liberará su porcentaje.`,
      onConfirm: async () => {
        const updated = (config.projectDefinitions || []).filter(p => p.id !== projectId);
        await db.evaluationConfigs.put({ ...config, projectDefinitions: updated });
        const gradesToDelete = await db.projectGrades.where('assignmentId').equals(assignment.id).filter(p => p.projectId === projectId).toArray();
        if (gradesToDelete.length > 0) {
          await db.projectGrades.bulkDelete(gradesToDelete.map(g => g.id));
        }
        setConfirmModal(null);
        onDataChanged();
      }
    });
  };

  // Conversión tri-direccional Nota (0-100) <-> Puntos <-> Porcentaje
  const handleUpdateTaskByPointsOrPct = async (
    studentId: string,
    tDef: RubricSubItemDef,
    inputValue: number,
    mode: 'GRADE' | 'POINTS' | 'PERCENTAGE'
  ) => {
    const { finalPct, finalPts } = computeScoreTriplet(inputValue, mode, tDef.percentage, tDef.totalPoints || 100);

    const existing = taskGrades.find(g =>
      g.assignmentId === assignment.id &&
      g.studentId === studentId &&
      (g.taskId === tDef.id || g.taskNumber === tDef.number) &&
      (g.periodId || 'I_PERIODO') === currentPeriodId
    );
    if (existing) {
      await db.taskGrades.update(existing.id, { percentageEarned: finalPct, pointsEarned: finalPts, taskId: tDef.id });
    } else {
      await db.taskGrades.add({
        id: `tg-${studentId}-${tDef.id}-${currentPeriodId}`,
        assignmentId: assignment.id,
        studentId,
        periodId: currentPeriodId,
        taskId: tDef.id,
        taskNumber: tDef.number,
        percentageEarned: finalPct,
        pointsEarned: finalPts
      });
    }
    onDataChanged();
  };

  const handleUpdateExamByPointsOrPct = async (
    studentId: string,
    eDef: RubricSubItemDef,
    inputValue: number,
    mode: 'GRADE' | 'POINTS' | 'PERCENTAGE'
  ) => {
    const { finalPct, finalPts } = computeScoreTriplet(inputValue, mode, eDef.percentage, eDef.totalPoints || 100);

    const existing = examGrades.find(g =>
      g.assignmentId === assignment.id &&
      g.studentId === studentId &&
      (g.examId === eDef.id || g.examNumber === eDef.number) &&
      (g.periodId || 'I_PERIODO') === currentPeriodId
    );
    if (existing) {
      await db.examGrades.update(existing.id, { percentageEarned: finalPct, pointsEarned: finalPts, examId: eDef.id });
    } else {
      await db.examGrades.add({
        id: `eg-${studentId}-${eDef.id}-${currentPeriodId}`,
        assignmentId: assignment.id,
        studentId,
        periodId: currentPeriodId,
        examId: eDef.id,
        examNumber: eDef.number,
        percentageEarned: finalPct,
        pointsEarned: finalPts
      });
    }
    onDataChanged();
  };

  const handleUpdateProjectByPointsOrPct = async (
    studentId: string,
    pDef: RubricSubItemDef,
    inputValue: number,
    mode: 'GRADE' | 'POINTS' | 'PERCENTAGE'
  ) => {
    const { finalPct, finalPts } = computeScoreTriplet(inputValue, mode, pDef.percentage, pDef.totalPoints || 100);

    const existing = projectGrades.find(g =>
      g.assignmentId === assignment.id &&
      g.studentId === studentId &&
      (g.projectId === pDef.id || g.projectNumber === pDef.number) &&
      (g.periodId || 'I_PERIODO') === currentPeriodId
    );
    if (existing) {
      await db.projectGrades.update(existing.id, { percentageEarned: finalPct, pointsEarned: finalPts, projectId: pDef.id });
    } else {
      await db.projectGrades.add({
        id: `pg-${studentId}-${pDef.id}-${currentPeriodId}`,
        assignmentId: assignment.id,
        studentId,
        periodId: currentPeriodId,
        projectId: pDef.id,
        projectNumber: pDef.number,
        percentageEarned: finalPct,
        pointsEarned: finalPts
      });
    }
    onDataChanged();
  };

  // Calificar un avance específico de un proyecto y recalcular la nota total del proyecto automáticamente
  const handleUpdateProjectAdvanceByPointsOrPct = async (
    studentId: string,
    pDef: RubricSubItemDef,
    advance: ProjectAdvanceDef,
    inputValue: number,
    mode: 'GRADE' | 'POINTS' | 'PERCENTAGE'
  ) => {
    const { finalPct: advPct, finalPts: advPts } = computeScoreTriplet(
      inputValue,
      mode,
      advance.percentage,
      advance.totalPoints || 100
    );

    const existing = projectGrades.find(g =>
      g.assignmentId === assignment.id &&
      g.studentId === studentId &&
      (g.projectId === pDef.id || g.projectNumber === pDef.number) &&
      (g.periodId || 'I_PERIODO') === currentPeriodId
    );

    const nextAdvanceGrades: Record<string, ProjectAdvanceGradeEntry> = {
      ...(existing?.advanceGrades || {}),
      [advance.id]: {
        percentageEarned: advPct,
        pointsEarned: advPts
      }
    };

    // Sumar el porcentaje ganado de cada avance definido para obtener la nota real del proyecto
    const definedAdvances = pDef.advances || [];
    const totalEarnedPct = definedAdvances.reduce((acc, adv) => {
      const entry = nextAdvanceGrades[adv.id];
      return acc + (entry ? Math.min(adv.percentage, Math.max(0, Number(entry.percentageEarned) || 0)) : 0);
    }, 0);

    const finalPct = Number(Math.min(pDef.percentage, totalEarnedPct).toFixed(2));
    const projectBasePts = pDef.totalPoints || 100;
    const finalPts = pDef.percentage > 0 ? Number(((finalPct / pDef.percentage) * projectBasePts).toFixed(1)) : 0;

    if (existing) {
      await db.projectGrades.update(existing.id, {
        projectId: pDef.id,
        percentageEarned: finalPct,
        pointsEarned: finalPts,
        advanceGrades: nextAdvanceGrades
      });
    } else {
      await db.projectGrades.add({
        id: `pg-${studentId}-${pDef.id}-${currentPeriodId}`,
        assignmentId: assignment.id,
        studentId,
        periodId: currentPeriodId,
        projectId: pDef.id,
        projectNumber: pDef.number,
        percentageEarned: finalPct,
        pointsEarned: finalPts,
        advanceGrades: nextAdvanceGrades
      });
    }
    onDataChanged();
  };

  // Actualizar nota de Convocatoria (I Convocatoria y II Convocatoria)
  const handleUpdateConvocatoria = async (studentId: string, convNum: 1 | 2, val: number | undefined) => {
    const currentRecs = config.recoveryGrades || [];
    const existingIdx = currentRecs.findIndex(r => r.studentId === studentId);
    let updatedRecs: RecoveryExamGrade[];
    if (existingIdx >= 0) {
      updatedRecs = [...currentRecs];
      updatedRecs[existingIdx] = {
        ...updatedRecs[existingIdx],
        [convNum === 1 ? 'convocatoria1' : 'convocatoria2']: val
      };
    } else {
      updatedRecs = [
        ...currentRecs,
        {
          id: `rec-${assignment.id}-${studentId}`,
          assignmentId: assignment.id,
          studentId,
          [convNum === 1 ? 'convocatoria1' : 'convocatoria2']: val
        }
      ];
    }
    await db.evaluationConfigs.update(config.id, { recoveryGrades: updatedRecs });
    onDataChanged();
  };

  // Guardar fechas y ponderaciones de periodos
  const handleSavePeriodDates = async (updatedPeriods: AcademicPeriodConfig[]) => {
    await db.evaluationConfigs.update(config.id, { periods: updatedPeriods });
    onDataChanged();
  };

  // Exportar Consolidado Anual a Excel
  const handleExportAnnualExcel = () => {
    exportAnnualConsolidatedToExcel(
      institutionName,
      group.sectionCode,
      subject.name,
      teacherName,
      config.passingGrade || 70,
      p1Weight,
      p2Weight,
      annualConsolidatedStudents.map(a => ({
        studentId: a.studentId,
        idNumber: a.student.idNumber,
        fullName: `${a.student.firstLastName} ${a.student.secondLastName} ${a.student.firstName}`,
        period1Grade: a.period1Grade,
        period2Grade: a.period2Grade,
        annualAverage: a.annualAverage,
        annualCondition: a.annualCondition,
        convocatoria1: a.convocatoria1,
        convocatoria2: a.convocatoria2,
        finalCondition: a.finalCondition
      }))
    );
  };


  const handleExportExcel = () => {
    exportGradebookToExcel(
      institutionName,
      group.sectionCode,
      subject.name,
      teacherName,
      students,
      config,
      calculatedStudents.map(c => ({
        studentId: c.studentId,
        asistencia: c.asistenciaPts,
        cotidiano: c.cotidianoPts,
        tareas: c.tareasPts,
        evaluaciones: c.evaluacionesPts,
        proyectos: c.proyectosPts,
        portafolio: c.portafolioPts,
        notaFinal: c.notaFinal,
        condicion: c.condicion
      }))
    );
  };

  const handleExportSingleStudentExcel = () => {
    if (!selectedStudentComputed) return;
    exportStudentDossierToExcel(
      institutionName,
      group.sectionCode,
      subject.name,
      teacherName,
      selectedStudentComputed,
      sessions,
      sessionDetails
    );
  };

  const dossierPrintRef = useRef<HTMLDivElement>(null);
  const [isDownloadingDossier, setIsDownloadingDossier] = useState(false);
  const [isFillingDemoGrades, setIsFillingDemoGrades] = useState(false);

  // Exclusivo MODO DEMO: genera notas y asistencias realistas al azar para I y II Periodo
  const handleFillRandomDemoGrades = async () => {
    if (!IS_DEMO_MODE || students.length === 0 || isFillingDemoGrades) return;
    if (!(await appConfirm(`¿Generar notas, asistencias y cotidiano al azar en I y II Periodo para los ${students.length} estudiantes de ${subject.name}?`, { title: 'Llenar notas de prueba (Demo)', confirmLabel: 'Sí, generar notas', variant: 'warning' }))) {
      return;
    }

    setIsFillingDemoGrades(true);
    try {
      const periodsList: Array<'I_PERIODO' | 'II_PERIODO'> = ['I_PERIODO', 'II_PERIODO'];
      const tarRubric = config.rubrics.find(r => r.key === 'tareas');
      const evaRubric = config.rubrics.find(r => r.key === 'evaluaciones');
      const proRubric = config.rubrics.find(r => r.key === 'proyectos');
      const porRubric = config.rubrics.find(r => r.key === 'portafolio');

      const nextTaskDefs = [...(config.taskDefinitions || [])];
      const nextExamDefs = [...(config.examDefinitions || [])];
      const nextProjDefs = [...(config.projectDefinitions || [])];
      let configChanged = false;

      for (const pId of periodsList) {
        if (tarRubric?.enabled && tarRubric.percentage > 0) {
          const existing = nextTaskDefs.filter(t => (t.periodId || 'I_PERIODO') === pId);
          if (existing.length === 0) {
            const half = Number((tarRubric.percentage / 2).toFixed(2));
            const rest = Number((tarRubric.percentage - half).toFixed(2));
            nextTaskDefs.push(
              { id: `demo-t1-${assignment.id}-${pId}`, number: 1, title: `Tarea 1 (${pId === 'I_PERIODO' ? 'I P' : 'II P'})`, percentage: half, periodId: pId, totalPoints: 20, scoringMode: 'POINTS' },
              { id: `demo-t2-${assignment.id}-${pId}`, number: 2, title: `Tarea 2 (${pId === 'I_PERIODO' ? 'I P' : 'II P'})`, percentage: rest, periodId: pId, totalPoints: 20, scoringMode: 'POINTS' }
            );
            configChanged = true;
          }
        }
        if (evaRubric?.enabled && evaRubric.percentage > 0) {
          const existing = nextExamDefs.filter(e => (e.periodId || 'I_PERIODO') === pId);
          if (existing.length === 0) {
            const part1 = Number((evaRubric.percentage * 0.45).toFixed(2));
            const part2 = Number((evaRubric.percentage - part1).toFixed(2));
            nextExamDefs.push(
              { id: `demo-e1-${assignment.id}-${pId}`, number: 1, title: `I Prueba (${pId === 'I_PERIODO' ? 'I P' : 'II P'})`, percentage: part1, periodId: pId, totalPoints: 40, scoringMode: 'POINTS' },
              { id: `demo-e2-${assignment.id}-${pId}`, number: 2, title: `II Prueba (${pId === 'I_PERIODO' ? 'I P' : 'II P'})`, percentage: part2, periodId: pId, totalPoints: 50, scoringMode: 'POINTS' }
            );
            configChanged = true;
          }
        }
        if (proRubric?.enabled && proRubric.percentage > 0) {
          const existing = nextProjDefs.filter(p => (p.periodId || 'I_PERIODO') === pId);
          if (existing.length === 0) {
            nextProjDefs.push({
              id: `demo-p1-${assignment.id}-${pId}`,
              number: 1,
              title: `Proyecto (${pId === 'I_PERIODO' ? 'I P' : 'II P'})`,
              percentage: proRubric.percentage,
              periodId: pId,
              totalPoints: 30,
              scoringMode: 'POINTS'
            });
            configChanged = true;
          }
        }
      }

      if (configChanged) {
        await db.evaluationConfigs.put({
          ...config,
          taskDefinitions: nextTaskDefs,
          examDefinitions: nextExamDefs,
          projectDefinitions: nextProjDefs
        });
      }

      const randFactor = (isStruggling: boolean) => {
        const min = isStruggling ? 0.48 : 0.72;
        const max = isStruggling ? 0.72 : 1.0;
        return min + Math.random() * (max - min);
      };

      const newSessions: ClassSession[] = [];
      const newDetails: SessionStudentDetail[] = [];
      const newTasks: TaskGrade[] = [];
      const newExams: ExamGrade[] = [];
      const newProjects: ProjectGrade[] = [];
      const newPortfolios: PortfolioGrade[] = [];

      const existingSess = await db.classSessions.where('assignmentId').equals(assignment.id).toArray();

      for (const pId of periodsList) {
        const periodSess = existingSess.filter(s => (s.periodId || 'I_PERIODO') === pId);
        let sessionsToFill = periodSess;

        if (periodSess.length === 0) {
          const sampleDates = pId === 'I_PERIODO'
            ? ['2026-03-04', '2026-03-18', '2026-04-08']
            : ['2026-07-22', '2026-08-12', '2026-09-02'];
          sessionsToFill = sampleDates.map((d, i) => ({
            id: `demo-sess-${assignment.id}-${pId}-${i + 1}`,
            assignmentId: assignment.id,
            periodId: pId,
            date: d,
            lessonsCount: 2,
            topic: `Clase demostrativa ${i + 1} (${pId === 'I_PERIODO' ? 'I Periodo' : 'II Periodo'})`
          }));
          newSessions.push(...sessionsToFill);
        }

        const pTasks = nextTaskDefs.filter(t => (t.periodId || 'I_PERIODO') === pId);
        const pExams = nextExamDefs.filter(e => (e.periodId || 'I_PERIODO') === pId);
        const pProjects = nextProjDefs.filter(p => (p.periodId || 'I_PERIODO') === pId);

        students.forEach((st, idx) => {
          // En Modo Demo garantizamos que el primer estudiante (idx === 0) acumule ausencias,
          // cotidiano bajo, tarea sin entregar y prueba baja para disparar alertas reales de demostración.
          const isDemoAlertCase = idx === 0;
          const isStruggling = isDemoAlertCase || idx % 6 === 4; // ~16% con rendimiento bajo realista

          sessionsToFill.forEach((sess, sIdx) => {
            const roll = Math.random();
            const att: SessionStudentDetail['attendance'] =
              isDemoAlertCase && (sIdx === 0 || sIdx === 1)
                ? 'UNEXCUSED_ABSENCE'
                : isStruggling && sIdx === 1
                  ? 'UNEXCUSED_ABSENCE'
                  : roll < 0.06
                    ? 'UNEXCUSED_ABSENCE'
                    : roll < 0.12
                      ? 'TARDY'
                      : 'PRESENT';
            const cot: 0 | 1 | 2 | 3 =
              att === 'UNEXCUSED_ABSENCE'
                ? 0
                : isDemoAlertCase
                  ? 1
                  : isStruggling
                    ? (Math.random() < 0.55 ? 1 : 2)
                    : (Math.random() < 0.28 ? 2 : 3);

            newDetails.push({
              id: `dtl-${sess.id}-${st.id}`,
              sessionId: sess.id,
              studentId: st.id,
              attendance: att,
              cotidianoLevel: cot
            });
          });

          pTasks.forEach((tDef, tIdx) => {
            const isMissingDemo = isDemoAlertCase && tIdx === 0;
            const f = isMissingDemo ? 0 : randFactor(isStruggling);
            const totalPts = tDef.totalPoints || 20;
            const pct = Number((tDef.percentage * f).toFixed(2));
            const pts = Number((totalPts * f).toFixed(1));
            newTasks.push({
              id: `tg-${st.id}-${tDef.id}-${pId}`,
              assignmentId: assignment.id,
              studentId: st.id,
              periodId: pId,
              taskId: tDef.id,
              taskNumber: tDef.number,
              percentageEarned: pct,
              pointsEarned: pts
            });
          });

          pExams.forEach((eDef, eIdx) => {
            const f = isDemoAlertCase && eIdx === 0 ? 0.54 : randFactor(isStruggling);
            const totalPts = eDef.totalPoints || 50;
            const pct = Number((eDef.percentage * f).toFixed(2));
            const pts = Number((totalPts * f).toFixed(1));
            newExams.push({
              id: `eg-${st.id}-${eDef.id}-${pId}`,
              assignmentId: assignment.id,
              studentId: st.id,
              periodId: pId,
              examId: eDef.id,
              examNumber: eDef.number,
              percentageEarned: pct,
              pointsEarned: pts
            });
          });

          pProjects.forEach(pDef => {
            const totalPts = pDef.totalPoints || 100;
            if (pDef.gradingMode === 'ADVANCES' && pDef.advances && pDef.advances.length > 0) {
              const advanceGrades: Record<string, ProjectAdvanceGradeEntry> = {};
              let sumPct = 0;
              pDef.advances.forEach(adv => {
                const f = randFactor(isStruggling);
                const advBase = adv.totalPoints || 100;
                const advPct = Number((adv.percentage * f).toFixed(2));
                const advPts = Number((advBase * f).toFixed(1));
                advanceGrades[adv.id] = { percentageEarned: advPct, pointsEarned: advPts };
                sumPct += advPct;
              });
              const finalPct = Number(Math.min(pDef.percentage, sumPct).toFixed(2));
              const finalPts = pDef.percentage > 0 ? Number(((finalPct / pDef.percentage) * totalPts).toFixed(1)) : 0;
              newProjects.push({
                id: `pg-${st.id}-${pDef.id}-${pId}`,
                assignmentId: assignment.id,
                studentId: st.id,
                periodId: pId,
                projectId: pDef.id,
                projectNumber: pDef.number,
                percentageEarned: finalPct,
                pointsEarned: finalPts,
                advanceGrades
              });
              return;
            }
            const f = randFactor(isStruggling);
            const pct = Number((pDef.percentage * f).toFixed(2));
            const pts = Number((totalPts * f).toFixed(1));
            newProjects.push({
              id: `pg-${st.id}-${pDef.id}-${pId}`,
              assignmentId: assignment.id,
              studentId: st.id,
              periodId: pId,
              projectId: pDef.id,
              projectNumber: pDef.number,
              percentageEarned: pct,
              pointsEarned: pts
            });
          });

          if (porRubric?.enabled && porRubric.percentage > 0) {
            const f = randFactor(isStruggling);
            newPortfolios.push({
              id: `pfg-${st.id}-${assignment.id}-${pId}`,
              assignmentId: assignment.id,
              studentId: st.id,
              periodId: pId,
              percentageEarned: Number((porRubric.percentage * f).toFixed(2)),
              pointsEarned: Number((100 * f).toFixed(1))
            });
          }
        });
      }

      if (newSessions.length > 0) await db.classSessions.bulkPut(newSessions);
      if (newDetails.length > 0) await db.sessionDetails.bulkPut(newDetails);
      if (newTasks.length > 0) await db.taskGrades.bulkPut(newTasks);
      if (newExams.length > 0) await db.examGrades.bulkPut(newExams);
      if (newProjects.length > 0) await db.projectGrades.bulkPut(newProjects);
      if (newPortfolios.length > 0) await db.portfolioGrades.bulkPut(newPortfolios);

      // En Modo Demo, si la institución aún no tenía reglas de alertas activadas, activamos reglas de muestra
      // para que al presionar el dado se dispare de inmediato al menos una alerta visible para probar el flujo.
      const targetInstId = institutionId || group.institutionId;
      if (targetInstId) {
        const inst = await db.institutions.get(targetInstId);
        if (inst) {
          const currentRules = mergeAlertRules(inst.alertRules, inst.email || '');
          if (countActiveAlertRules(currentRules) === 0) {
            await db.institutions.update(inst.id, {
              alertRules: {
                ...currentRules,
                absences: { ...currentRules.absences, enabled: true, minUnexcused: 2 },
                lowCotidiano: { ...currentRules.lowCotidiano, enabled: true, maxLevel: 1, minLowCount: 3 },
                missingTasks: { ...currentRules.missingTasks, enabled: true, minMissingCount: 1 },
                lowExams: { ...currentRules.lowExams, enabled: true, mode: 'BELOW_MIN', minScore100: 65 },
                lowAverage: { ...currentRules.lowAverage, enabled: true, minGrade: 70, requireExamAndTask: true, scope: 'BOTH' },
                dismissedSignals: {}
              }
            });
          }
        }
      }

      onDataChanged();
      notifyToast(`Se generaron notas, asistencias y cotidiano de prueba en I y II Periodo para ${students.length} estudiantes.`, 'success', 'Notas Demo Generadas');
    } catch (err) {
      console.error('Error llenando notas demo:', err);
      alert('No se pudieron generar las notas de prueba.');
    } finally {
      setIsFillingDemoGrades(false);
    }
  };

  const handleDownloadDossierPDF = async () => {
    if (!dossierPrintRef.current || !selectedStudentComputed) return;
    setIsDownloadingDossier(true);
    try {
      const studentName = `${selectedStudentComputed.student.firstLastName}_${selectedStudentComputed.student.firstName}`.replace(/\s+/g, '_');
      const periodLabel = selectedPeriod === 'I_PERIODO' ? 'I_Periodo' : selectedPeriod === 'II_PERIODO' ? 'II_Periodo' : 'Consolidado_Anual';
      const filename = `Expediente_${studentName}_${group.sectionCode}_${periodLabel}.pdf`;
      await downloadElementAsPDF(dossierPrintRef.current, {
        filename,
        orientation: 'portrait',
        format: 'letter',
        marginMm: 8
      });
    } catch (err) {
      console.error('Error al descargar PDF del expediente:', err);
      alert('Ocurrió un error al descargar el PDF. Puede usar la opción de Imprimir.');
    } finally {
      setIsDownloadingDossier(false);
    }
  };

  const handlePrintDossier = () => {
    if (dossierPrintRef.current) {
      printElement(dossierPrintRef.current, {
        orientation: 'portrait',
        title: `Expediente_${selectedStudentComputed?.student.firstLastName || 'Estudiante'}_${group.sectionCode}`
      });
    } else {
      window.print();
    }
  };

  const handleExportAttendanceGroupExcel = () => {
    const periodLabel = selectedPeriod === 'I_PERIODO' ? 'I Periodo' : selectedPeriod === 'II_PERIODO' ? 'II Periodo' : 'Consolidado Anual';
    const asisWeight = config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5;
    exportAttendanceGroupToExcel(
      institutionName,
      group.sectionCode,
      subject.name,
      teacherName,
      periodLabel,
      students,
      sessions,
      sessionDetails,
      asisWeight
    );
  };

  const handleExportAttendanceSingleStudentExcel = (stId?: string) => {
    const targetId = stId || exportAttendanceSelectedStudentId || students[0]?.id;
    const targetStudent = students.find(s => s.id === targetId);
    if (!targetStudent) return;
    const periodLabel = selectedPeriod === 'I_PERIODO' ? 'I Periodo' : selectedPeriod === 'II_PERIODO' ? 'II Periodo' : 'Consolidado Anual';
    const asisWeight = config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5;
    exportAttendanceStudentToExcel(
      institutionName,
      group.sectionCode,
      subject.name,
      teacherName,
      periodLabel,
      targetStudent,
      sessions,
      sessionDetails,
      asisWeight
    );
  };

  const isPortafolioEnabled = config.rubrics.some(r => r.key === 'portafolio' && r.enabled);
  const selectedStudentComputed = calculatedStudents.find(c => c.studentId === selectedStudentId);

  // Menú lateral ordenado según tus requerimientos
  const navMenuItems: { id: TabType; label: string; icon: React.ReactNode; badge?: string; badgeTone?: 'danger' | 'neutral' }[] = [
    {
      id: 'REGISTRO_GENERAL',
      label: selectedPeriod === 'CONSOLIDADO_ANUAL' ? 'Consolidado Anual' : 'Registro General',
      icon: <FileSpreadsheet size={16} />,
      badge: selectedPeriod === 'CONSOLIDADO_ANUAL' ? 'Anual' : selectedPeriod === 'I_PERIODO' ? 'I P' : 'II P'
    },
    ...(isAdminOrDirector ? [{ id: 'ESTUDIANTES' as TabType, label: 'Lista de Estudiantes', icon: <Users size={16} color="#6366f1" />, badge: `${students.length}` }] : []),
    { id: 'ASISTENCIA', label: 'Asistencia', icon: <CalendarCheck size={16} color="#4f46e5" />, badge: `${config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5}%` },
    { id: 'COTIDIANO', label: 'Trabajo Cotidiano', icon: <Target size={16} color="#06b6d4" />, badge: `${config.rubrics.find(r => r.key === 'cotidiano')?.percentage || 25}%` },
    { id: 'TAREAS', label: 'Tareas', icon: <CheckSquare size={16} />, badge: `${tareasMaxWeight}%` },
    { id: 'EVALUACIONES', label: 'Evaluaciones', icon: <FileText size={16} />, badge: `${evaluacionesMaxWeight}%` },
    { id: 'PROYECTOS', label: 'Proyectos', icon: <FolderGit2 size={16} />, badge: `${proyectosMaxWeight}%` },
    ...(isPortafolioEnabled ? [{ id: 'PORTAFOLIO' as TabType, label: 'Portafolio', icon: <FolderArchive size={16} />, badge: `${config.rubrics.find(r => r.key === 'portafolio')?.percentage}%` }] : []),
    { id: 'INDICADORES', label: 'Indicadores / Planeamiento', icon: <BookOpen size={16} color="#8b5cf6" />, badge: `${indicators.length}` },
    { id: 'INDIVIDUAL', label: 'Expediente Individual', icon: <UserCheck size={16} color="#06b6d4" /> },
    {
      id: 'ALERTAS',
      label: 'Alertas',
      icon: <BellRing size={16} color={assignmentPendingAlertsCount > 0 ? '#ef4444' : '#f59e0b'} />,
      badge: assignmentPendingAlertsCount > 0 ? `${assignmentPendingAlertsCount > 99 ? '99+' : assignmentPendingAlertsCount}` : '0',
      badgeTone: assignmentPendingAlertsCount > 0 ? 'danger' : 'neutral'
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Banner Inteligente: Aviso si el docente abrió una clase distinta a la que le corresponde en este momento según su horario */}
      {liveScheduledClass && liveScheduledClass.assignment.id !== assignment.id && (
        <div
          className="glass-panel no-print"
          style={{
            padding: '12px 18px',
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.14) 0%, rgba(217, 119, 6, 0.08) 100%)',
            border: '1.5px solid rgba(245, 158, 11, 0.45)',
            borderRadius: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 320px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: '#f59e0b',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <Clock size={18} />
            </div>
            <div style={{ fontSize: '0.88rem', lineHeight: 1.35 }}>
              <div style={{ fontWeight: 800, color: '#b45309' }}>
                En este momento la clase que debes evaluar es:
              </div>
              <div style={{ fontWeight: 900, color: 'var(--text-main)', marginTop: '2px' }}>
                {liveScheduledClass.group.groupName || `Sección ${liveScheduledClass.group.sectionCode}`} — {liveScheduledClass.subject.name}{' '}
                <span style={{ fontWeight: 700, color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                  ({liveScheduledClass.startTime} – {liveScheduledClass.endTime} • {liveScheduledClass.lessonsCount} {liveScheduledClass.lessonsCount === 1 ? 'lección' : 'lecciones'}
                  {liveScheduledClass.classroom ? ` • 📍 ${liveScheduledClass.classroom}` : ''})
                </span>
              </div>
            </div>
          </div>

          {onSwitchToAssignment && (
            <button
              type="button"
              onClick={() => onSwitchToAssignment(liveScheduledClass.assignment, liveScheduledClass.lessonsCount)}
              className="btn btn-primary btn-sm"
              style={{
                background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                border: 'none',
                fontWeight: 800,
                padding: '8px 14px',
                color: '#ffffff',
                flexShrink: 0
              }}
            >
              Ir a evaluar esa clase ({liveScheduledClass.lessonsCount} lec.) →
            </button>
          )}
        </div>
      )}

      {/* Top Header & Actions Bar */}
      <div className="glass-panel no-print workspace-top-bar" style={{
        padding: '16px 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', minWidth: 0 }}>
          <button onClick={onBackToDashboard} className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} />
            Volver al Panel
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 800 }}>
                Sección {group.sectionCode}
              </span>
              <span style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                {subject.name}
              </span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {institutionName} • Docente: {teacherName} • Total Lecciones: <strong>{totalLessons} lecciones</strong> ({activeSessions.length} clases)
            </div>
          </div>
        </div>

        {/* SELECTOR DE PERIODOS CON BOTÓN DE FECHAS */}
        <div className="workspace-period-bar" style={{
          display: 'flex',
          alignItems: 'center',
          background: 'var(--bg-main)',
          padding: '4px',
          borderRadius: '12px',
          border: '1px solid var(--border-subtle)',
          gap: '4px',
          flexWrap: 'wrap',
          maxWidth: '100%'
        }}>
          <button
            onClick={() => {
              setSelectedPeriod('I_PERIODO');
              setAttendancePeriodFilter('I_PERIODO');
              setCotidianoPeriodFilter('I_PERIODO');
              setNewSessionPeriodId('I_PERIODO');
            }}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              border: 'none',
              background: selectedPeriod === 'I_PERIODO' ? 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)' : 'transparent',
              color: selectedPeriod === 'I_PERIODO' ? 'white' : 'var(--text-main)',
              fontWeight: selectedPeriod === 'I_PERIODO' ? 800 : 600,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s ease'
            }}
          >
            I Periodo
            <span style={{
              fontSize: '0.7rem',
              opacity: selectedPeriod === 'I_PERIODO' ? 0.9 : 0.6
            }}>({p1Weight}%)</span>
          </button>

          <button
            onClick={() => {
              setSelectedPeriod('II_PERIODO');
              setAttendancePeriodFilter('II_PERIODO');
              setCotidianoPeriodFilter('II_PERIODO');
              setNewSessionPeriodId('II_PERIODO');
            }}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              border: 'none',
              background: selectedPeriod === 'II_PERIODO' ? 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)' : 'transparent',
              color: selectedPeriod === 'II_PERIODO' ? 'white' : 'var(--text-main)',
              fontWeight: selectedPeriod === 'II_PERIODO' ? 800 : 600,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s ease'
            }}
          >
            II Periodo
            <span style={{
              fontSize: '0.7rem',
              opacity: selectedPeriod === 'II_PERIODO' ? 0.9 : 0.6
            }}>({p2Weight}%)</span>
          </button>

          <button
            onClick={() => {
              setSelectedPeriod('CONSOLIDADO_ANUAL');
              setAttendancePeriodFilter('ANUAL');
              setCotidianoPeriodFilter('ANUAL');
            }}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              border: 'none',
              background: selectedPeriod === 'CONSOLIDADO_ANUAL' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'transparent',
              color: selectedPeriod === 'CONSOLIDADO_ANUAL' ? 'white' : 'var(--text-main)',
              fontWeight: selectedPeriod === 'CONSOLIDADO_ANUAL' ? 800 : 600,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s ease'
            }}
          >
            <Sparkles size={14} />
            Consolidado Anual
          </button>

          <div style={{ width: '1px', height: '20px', background: 'var(--border-subtle)', margin: '0 2px' }} />

          <button
            onClick={() => setShowPeriodDatesModal(true)}
            title="Configurar Fechas de Inicio y Finalización del Calendario Escolar"
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid transparent',
              background: 'transparent',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '0.78rem',
              fontWeight: 600
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-main)'; e.currentTarget.style.backgroundColor = 'var(--bg-surface)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <Calendar size={14} color="#6366f1" />
            Fechas
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            onClick={() => setActiveTab('ALERTAS')}
            className="btn btn-secondary btn-sm"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderColor: assignmentPendingAlertsCount > 0 ? 'rgba(239, 68, 68, 0.5)' : undefined,
              background: activeTab === 'ALERTAS'
                ? 'var(--primary-gradient)'
                : assignmentPendingAlertsCount > 0
                  ? 'rgba(239, 68, 68, 0.1)'
                  : undefined,
              color: activeTab === 'ALERTAS'
                ? '#ffffff'
                : assignmentPendingAlertsCount > 0
                  ? '#ef4444'
                  : undefined,
              fontWeight: assignmentPendingAlertsCount > 0 ? 800 : 700
            }}
            title={`Ver alertas de la Sección ${group.sectionCode} en ${subject.name}`}
          >
            <BellRing size={14} color={activeTab === 'ALERTAS' ? '#ffffff' : assignmentPendingAlertsCount > 0 ? '#ef4444' : '#f59e0b'} />
            Alertas Clase
            {assignmentPendingAlertsCount > 0 && (
              <span
                style={{
                  minWidth: '18px',
                  height: '18px',
                  padding: '0 5px',
                  borderRadius: '999px',
                  background: activeTab === 'ALERTAS' ? '#ffffff' : '#ef4444',
                  color: activeTab === 'ALERTAS' ? '#dc2626' : '#ffffff',
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  lineHeight: 1
                }}
              >
                {assignmentPendingAlertsCount > 99 ? '99+' : assignmentPendingAlertsCount}
              </span>
            )}
          </button>
          <button onClick={onOpenRubricsConfig} className="btn btn-secondary btn-sm" title="Personalizar porcentajes y rubros evaluativos">
            <SlidersHorizontal size={14} color="#6366f1" />
            Configurar Rubros
          </button>
          {isAdminOrDirector && (
            <button
              onClick={() => setShowAddStudentModal(true)}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
              title="Agregar estudiante nuevo con autocompletado por cédula o manual"
            >
              <UserPlus size={14} color="#6366f1" />
              + Estudiante
            </button>
          )}
          <button
            onClick={() => setShowPDFReportModal(true)}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
            title="Generar Ficha Individual o Reporte Grupal Oficial en PDF"
          >
            <Printer size={14} color="#ef4444" />
            Reporte PDF
          </button>
          <button
            onClick={() => setShowBatchBulletinsModal(true)}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
            title="Imprimir todos los boletines de la sección juntos (un estudiante por página)"
          >
            <Users size={14} color="#4f46e5" />
            Boletines Masivos
          </button>
          {selectedPeriod === 'CONSOLIDADO_ANUAL' ? (
            <button onClick={handleExportAnnualExcel} className="btn btn-primary btn-sm" style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)' }}>
              <Download size={14} />
              Exportar Consolidado (.xlsx)
            </button>
          ) : (
            <button onClick={handleExportExcel} className="btn btn-primary btn-sm" style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)' }}>
              <Download size={14} />
              Exportar {selectedPeriod === 'I_PERIODO' ? 'I Per' : 'II Per'} (.xlsx)
            </button>
          )}
        </div>
      </div>

      {/* WORKSPACE LAYOUT: SIDEBAR IZQUIERDO + CONTENIDO DERECHO */}
      <div className="workspace-main-grid">

        {/* SIDEBAR LATERAL IZQUIERDO */}
        <aside className="glass-panel no-print workspace-sidebar">
          <div className="workspace-sidebar-header" style={{ padding: '8px 12px 10px', borderBottom: '1px solid var(--border-subtle)', marginBottom: '4px' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Módulos de Calificación
            </div>
          </div>

          <div className="workspace-sidebar-tabs">
            {navMenuItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className="workspace-nav-btn"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid transparent',
                  background: activeTab === item.id ? 'var(--primary-gradient)' : 'transparent',
                  color: activeTab === item.id ? 'white' : 'var(--text-main)',
                  fontWeight: activeTab === item.id ? 700 : 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  fontFamily: 'inherit',
                  textAlign: 'left',
                  flexShrink: 0,
                  gap: '6px'
                }}
                onMouseEnter={(e) => {
                  if (activeTab !== item.id) e.currentTarget.style.backgroundColor = 'var(--bg-surface)';
                }}
                onMouseLeave={(e) => {
                  if (activeTab !== item.id) e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
                  <span style={{ flexShrink: 0, display: 'inline-flex' }}>{item.icon}</span>
                  <span style={{ lineHeight: 1.25 }}>{item.label}</span>
                </div>

                {item.badge && (
                  <span style={{
                    fontSize: '0.72rem',
                    padding: '2px 6px',
                    borderRadius: item.badgeTone === 'danger' ? '999px' : '6px',
                    minWidth: item.badgeTone === 'danger' ? '20px' : undefined,
                    textAlign: 'center',
                    background: item.badgeTone === 'danger'
                      ? (activeTab === item.id ? '#ffffff' : '#ef4444')
                      : (activeTab === item.id ? 'rgba(255, 255, 255, 0.25)' : 'var(--bg-surface)'),
                    color: item.badgeTone === 'danger'
                      ? (activeTab === item.id ? '#dc2626' : '#ffffff')
                      : (activeTab === item.id ? 'white' : 'var(--text-muted)'),
                    fontWeight: item.badgeTone === 'danger' ? 800 : 700,
                    marginLeft: '6px'
                  }}>
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Accesos rápidos de reportes */}
          <div className="workspace-sidebar-footer" style={{ marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <button
              onClick={() => setShowPDFReportModal(true)}
              className="btn btn-secondary btn-sm"
              style={{ width: '100%', justifyContent: 'flex-start', gap: '7px', fontSize: '0.78rem' }}
              title="Generar Ficha Individual o Reporte Grupal Oficial en PDF"
            >
              <Printer size={14} color="#ef4444" />
              <span>Reporte Oficial PDF</span>
            </button>
            <button
              onClick={() => setShowBatchBulletinsModal(true)}
              className="btn btn-secondary btn-sm"
              style={{ width: '100%', justifyContent: 'flex-start', gap: '7px', fontSize: '0.78rem' }}
              title="Imprimir todos los boletines de la sección juntos (un estudiante por página)"
            >
              <Users size={14} color="#4f46e5" />
              <span>Boletines Masivos</span>
            </button>
            {IS_DEMO_MODE && (
              <button
                type="button"
                onClick={() => void handleFillRandomDemoGrades()}
                disabled={isFillingDemoGrades || students.length === 0}
                className="btn btn-sm"
                style={{
                  width: '100%',
                  justifyContent: 'flex-start',
                  gap: '7px',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  background: 'rgba(245, 158, 11, 0.14)',
                  color: '#d97706',
                  border: '1px solid rgba(245, 158, 11, 0.35)'
                }}
                title="Exclusivo Modo Demo: rellena asistencia, cotidiano, tareas y exámenes al azar en I y II Periodo"
              >
                <Sparkles size={14} />
                <span>{isFillingDemoGrades ? 'Llenando...' : '🎲 Llenar Notas Demo'}</span>
              </button>
            )}
          </div>
        </aside>

        {/* CONTENIDO PRINCIPAL DERECHO */}
        <div style={{ minWidth: 0 }}>
          {/* ========================================================
              TAB 1: REGISTRO GENERAL DE CALIFICACIONES
             ======================================================== */}
          {activeTab === 'REGISTRO_GENERAL' && (
            selectedPeriod === 'CONSOLIDADO_ANUAL' ? (
              <div className="glass-panel" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                {/* Header del Consolidado Anual */}
                <div style={{
                  padding: '16px 22px',
                  background: 'var(--bg-surface)',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '14px'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span className="badge" style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: 'white', fontWeight: 800 }}>
                        Consolidado Anual Oficial
                      </span>
                      <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                        Consolidado Anual de Calificaciones y Convocatorias (MEP)
                      </h3>
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                      Fórmula MEP: {p1Weight}% (I Periodo) + {p2Weight}% (II Periodo) = Promedio Anual (100%). Nota mínima de aprobación: <strong>{config.passingGrade} pts</strong>.
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Search size={15} color="#64748b" />
                      <input
                        type="text"
                        placeholder="Buscar estudiante o cédula..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-main)',
                          color: 'var(--text-main)',
                          fontSize: '0.85rem',
                          outline: 'none',
                          width: '230px'
                        }}
                      />
                    </div>

                    <button
                      onClick={handleExportAnnualExcel}
                      className="btn btn-primary btn-sm"
                      style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)' }}
                    >
                      <Download size={14} />
                      Exportar Consolidado (.xlsx)
                    </button>
                  </div>
                </div>


                {/* Fila de Tarjetas Resumen de Rendimiento Anual */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '12px',
                  padding: '16px 22px',
                  background: 'rgba(0,0,0,0.02)',
                  borderBottom: '1px solid var(--border-subtle)'
                }}>
                  <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(79, 70, 229, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4f46e5' }}>
                      <FileSpreadsheet size={20} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Total Alumnos</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{students.length}</div>
                    </div>
                  </div>

                  <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
                      <CheckCircle size={20} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Aprobados Directos</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981' }}>
                        {annualConsolidatedStudents.filter(a => a.annualCondition === 'Aprobado').length}
                      </div>
                    </div>
                  </div>

                  <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f59e0b' }}>
                      <AlertTriangle size={20} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>En Convocatoria</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f59e0b' }}>
                        {annualInRecoveryCount}
                      </div>
                    </div>
                  </div>

                  <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(5, 150, 105, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                      <Award size={20} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Promovidos Convocatoria</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669' }}>
                        {annualConsolidatedStudents.filter(a => a.finalCondition.includes('Convocatoria')).length}
                      </div>
                    </div>
                  </div>

                  <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6366f1' }}>
                      <Percent size={20} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Promedio Anual</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#6366f1' }}>{annualAvgGrade}</div>
                    </div>
                  </div>
                </div>

                {/* Tabla Maestra del Consolidado Anual */}
                <div style={{ overflowX: 'auto', maxHeight: '72vh' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                    <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 10, borderBottom: '2px solid var(--border-subtle)' }}>
                      <tr>
                        <th style={{ padding: '12px 14px', width: '35px', color: 'var(--text-muted)' }}>#</th>
                        <th style={{ padding: '12px 14px', color: 'var(--text-muted)' }}>Estudiante</th>
                        <th style={{ padding: '12px 14px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>Cédula</th>
                        <th style={{ padding: '12px 12px', textAlign: 'center' }}>
                          <div style={{ fontWeight: 700 }}>I Periodo</div>
                          <div style={{ fontSize: '0.72rem', color: '#4f46e5', fontWeight: 800 }}>{p1Weight}%</div>
                        </th>
                        <th style={{ padding: '12px 12px', textAlign: 'center' }}>
                          <div style={{ fontWeight: 700 }}>II Periodo</div>
                          <div style={{ fontSize: '0.72rem', color: '#4f46e5', fontWeight: 800 }}>{p2Weight}%</div>
                        </th>
                        <th style={{ padding: '12px 14px', textAlign: 'center', background: 'rgba(79, 70, 229, 0.08)' }}>
                          <div style={{ fontWeight: 800, color: '#4f46e5' }}>PROMEDIO ANUAL</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>100%</div>
                        </th>
                        <th style={{ padding: '12px 12px', textAlign: 'center' }}>Condición Anual</th>
                        <th style={{ padding: '12px 12px', textAlign: 'center', background: 'rgba(245, 158, 11, 0.06)' }}>
                          <div style={{ fontWeight: 700, color: '#f59e0b' }}>1° Convocatoria</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Pase: {config.passingGrade} pts</div>
                        </th>
                        <th style={{ padding: '12px 12px', textAlign: 'center', background: 'rgba(245, 158, 11, 0.06)' }}>
                          <div style={{ fontWeight: 700, color: '#f59e0b' }}>2° Convocatoria</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Pase: {config.passingGrade} pts</div>
                        </th>
                        <th style={{ padding: '12px 14px', textAlign: 'center' }}>Condición Final</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAnnualList.map((item, idx) => {
                        const isAplazado = item.annualCondition === 'Aplazado';
                        const isConv1Failed = isAplazado && item.convocatoria1 !== undefined && item.convocatoria1 < (config.passingGrade || 70);

                        return (
                          <tr
                            key={item.studentId}
                            className={`grading-row ${activeGradingStudentId === item.studentId ? 'is-active-grading' : ''}`}
                            onMouseEnter={() => setActiveGradingStudentId(item.studentId)}
                            onClick={() => setActiveGradingStudentId(item.studentId)}
                            style={{ borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                          >
                            <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontWeight: 600 }}>{idx + 1}</td>
                            <td style={{ padding: '10px 14px', fontWeight: 700 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span>{item.student.firstLastName} {item.student.secondLastName} {item.student.firstName}</span>
                                {item.student.accommodation && item.student.accommodation !== 'NONE' && (
                                  <span className="badge" style={{ fontSize: '0.68rem', padding: '1px 5px', background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6' }}>
                                    Adecuación
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                              {item.student.idNumber}
                            </td>

                            <td style={{ padding: '10px 12px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                              {item.period1Grade}
                            </td>

                            <td style={{ padding: '10px 12px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                              {item.period2Grade}
                            </td>

                            <td style={{
                              padding: '10px 14px',
                              textAlign: 'center',
                              fontWeight: 900,
                              fontSize: '0.95rem',
                              fontFamily: 'var(--font-mono)',
                              background: 'rgba(79, 70, 229, 0.05)',
                              color: item.annualAverage >= (config.passingGrade || 70) ? '#10b981' : '#ef4444'
                            }}>
                              {item.annualAverage}
                            </td>

                            <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                              <span className="badge" style={{
                                background: item.annualCondition === 'Aprobado' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                                color: item.annualCondition === 'Aprobado' ? '#10b981' : '#f59e0b',
                                fontWeight: 800,
                                fontSize: '0.78rem'
                              }}>
                                {item.annualCondition}
                              </span>
                            </td>

                            {/* 1° Convocatoria */}
                            <td style={{ padding: '8px 12px', textAlign: 'center', background: 'rgba(245, 158, 11, 0.03)' }}>
                              {isAplazado ? (
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="1"
                                  placeholder="Nota..."
                                  value={item.convocatoria1 !== undefined ? item.convocatoria1 : ''}
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                                    handleUpdateConvocatoria(item.studentId, 1, val);
                                  }}
                                  style={{
                                    width: '70px',
                                    padding: '5px 8px',
                                    textAlign: 'center',
                                    borderRadius: '6px',
                                    border: '1px solid #f59e0b',
                                    background: 'var(--bg-main)',
                                    color: 'var(--text-main)',
                                    fontWeight: 800,
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '0.85rem'
                                  }}
                                />
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>-</span>
                              )}
                            </td>

                            {/* 2° Convocatoria */}
                            <td style={{ padding: '8px 12px', textAlign: 'center', background: 'rgba(245, 158, 11, 0.03)' }}>
                              {isConv1Failed ? (
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="1"
                                  placeholder="Nota..."
                                  value={item.convocatoria2 !== undefined ? item.convocatoria2 : ''}
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                                    handleUpdateConvocatoria(item.studentId, 2, val);
                                  }}
                                  style={{
                                    width: '70px',
                                    padding: '5px 8px',
                                    textAlign: 'center',
                                    borderRadius: '6px',
                                    border: '1px solid #f59e0b',
                                    background: 'var(--bg-main)',
                                    color: 'var(--text-main)',
                                    fontWeight: 800,
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '0.85rem'
                                  }}
                                />
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>-</span>
                              )}
                            </td>

                            {/* Condición Final */}
                            <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                              <span className="badge" style={{
                                background: item.finalCondition.includes('Aprobado')
                                  ? 'rgba(16, 185, 129, 0.15)'
                                  : item.finalCondition === 'Reprobado'
                                    ? 'rgba(239, 68, 68, 0.15)'
                                    : 'rgba(245, 158, 11, 0.15)',
                                color: item.finalCondition.includes('Aprobado')
                                  ? '#10b981'
                                  : item.finalCondition === 'Reprobado'
                                    ? '#ef4444'
                                    : '#f59e0b',
                                fontWeight: 800,
                                fontSize: '0.8rem'
                              }}>
                                {item.finalCondition}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="glass-panel" style={{ overflow: 'hidden' }}>
                <div style={{
                  padding: '14px 20px',
                  background: 'var(--bg-surface)',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Search size={15} color="#64748b" />
                    <input
                      type="text"
                      placeholder="Filtrar por estudiante o cédula..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-main)',
                        color: 'var(--text-main)',
                        fontSize: '0.85rem',
                        outline: 'none',
                        width: '240px'
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '14px', alignItems: 'center', fontSize: '0.82rem' }}>
                    <span>Pase: <strong style={{ color: '#4f46e5' }}>{config.passingGrade} pts</strong></span>
                    <span>Promedio: <strong>{avgGrade}</strong></span>
                    <span style={{ color: '#16a34a', fontWeight: 700 }}>● {passingCount} Aprobados</span>
                    {failingCount > 0 && <span style={{ color: '#dc2626', fontWeight: 700 }}>● {failingCount} Aplazados</span>}
                  </div>
                </div>

                <div style={{ overflowX: 'auto', maxHeight: '72vh' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                    <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 10, borderBottom: '2px solid var(--border-subtle)' }}>
                      <tr>
                        <th style={{ padding: '12px 14px', width: '35px', color: 'var(--text-muted)' }}>#</th>
                        <th style={{ padding: '12px 14px', color: 'var(--text-muted)' }}>Estudiante</th>
                        <th style={{ padding: '12px 14px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>Cédula</th>

                        {config.rubrics.filter(r => r.enabled).map(r => (
                          <th key={r.id} style={{ padding: '12px 10px', textAlign: 'center' }}>
                            <div style={{ fontWeight: 700 }}>{r.label}</div>
                            <div style={{ fontSize: '0.72rem', color: '#6366f1', fontWeight: 800 }}>{r.percentage}%</div>
                          </th>
                        ))}

                        <th style={{ padding: '12px 14px', textAlign: 'center', background: 'rgba(79, 70, 229, 0.08)' }}>
                          <div style={{ fontWeight: 800, color: '#4f46e5' }}>NOTA FINAL</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>100%</div>
                        </th>
                        <th style={{ padding: '12px 14px', textAlign: 'center' }}>Condición</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredList.map((item, idx) => (
                        <tr
                          key={item.studentId}
                          className={`grading-row ${activeGradingStudentId === item.studentId ? 'is-active-grading' : ''}`}
                          onMouseEnter={() => setActiveGradingStudentId(item.studentId)}
                          onClick={() => setActiveGradingStudentId(item.studentId)}
                          style={{ borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                        >
                          <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontWeight: 600 }}>{idx + 1}</td>
                          <td style={{ padding: '10px 14px', fontWeight: 700 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                              <span>{item.student.firstLastName} {item.student.secondLastName} {item.student.firstName}</span>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }} className="no-print">
                                <button
                                  onClick={(e) => { e.stopPropagation(); setConductModalStudent(item.student); }}
                                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px', color: '#f59e0b' }}
                                  title="Boletas de Conducta y Acciones Correctivas MEP"
                                >
                                  <ShieldAlert size={15} />
                                </button>
                                {isAdminOrDirector && (
                                  <>
                                    <button
                                      onClick={(e) => { e.stopPropagation(); setEditingStudent(item.student); }}
                                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px', color: 'var(--text-muted)' }}
                                      title="Editar estudiante"
                                    >
                                      <Edit3 size={13} />
                                    </button>
                                    <button
                                      onClick={(e) => { e.stopPropagation(); handleDeleteStudent(item.student); }}
                                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px', color: '#ef4444' }}
                                      title="Eliminar estudiante"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            {item.student.idNumber}
                          </td>

                          {config.rubrics.filter(r => r.enabled).map(r => {
                            let val = 0;
                            if (r.key === 'asistencia') val = item.asistenciaPts;
                            else if (r.key === 'cotidiano') val = item.cotidianoPts;
                            else if (r.key === 'tareas') val = item.tareasPts;
                            else if (r.key === 'evaluaciones') val = item.evaluacionesPts;
                            else if (r.key === 'proyectos') val = item.proyectosPts;
                            else if (r.key === 'portafolio') val = item.portafolioPts;

                            return (
                              <td key={r.id} style={{ padding: '10px', textAlign: 'center', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                                {val}
                              </td>
                            );
                          })}

                          <td style={{
                            padding: '10px 14px',
                            textAlign: 'center',
                            fontWeight: 800,
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.95rem',
                            background: 'rgba(79, 70, 229, 0.05)',
                            color: item.notaFinal >= config.passingGrade ? '#10b981' : '#ef4444'
                          }}>
                            {item.notaFinal}
                          </td>

                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            <span className="badge" style={{
                              background: item.condicion === 'Aprobado' ? 'var(--badge-present-bg)' : 'var(--badge-absent-bg)',
                              color: item.condicion === 'Aprobado' ? 'var(--badge-present-text)' : 'var(--badge-absent-text)'
                            }}>
                              {item.condicion === 'Aprobado' ? <CheckCircle size={12} /> : <AlertCircle size={12} />}
                              {item.condicion}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}

          {/* ========================================================
              TAB: NÓMINA Y GESTIÓN DE ESTUDIANTES
             ======================================================== */}
          {activeTab === 'ESTUDIANTES' && (
            <div className="glass-panel" style={{ overflow: 'hidden' }}>
              <div style={{
                padding: '16px 20px',
                background: 'var(--bg-surface)',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Users size={20} color="#6366f1" />
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>
                      Nómina Oficial de Estudiantes ({students.length})
                    </h3>
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Administra los datos personales, adecuaciones curriculares y contactos del encargado legal
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Search size={15} color="#64748b" />
                    <input
                      type="text"
                      placeholder="Buscar por nombre o cédula..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-main)',
                        color: 'var(--text-main)',
                        fontSize: '0.85rem',
                        outline: 'none',
                        width: '240px'
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Tabla de Estudiantes */}
              <div style={{ overflowX: 'auto', maxHeight: '72vh' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 10, borderBottom: '2px solid var(--border-subtle)' }}>
                    <tr>
                      <th style={{ padding: '12px 14px', width: '40px', color: 'var(--text-muted)' }}>#</th>
                      <th style={{ padding: '12px 14px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', width: '130px' }}>Cédula / ID</th>
                      <th style={{ padding: '12px 14px', color: 'var(--text-muted)' }}>Apellidos y Nombres</th>
                      <th style={{ padding: '12px 14px', color: 'var(--text-muted)', width: '180px' }}>Adecuación Curricular</th>
                      <th style={{ padding: '12px 14px', color: 'var(--text-muted)' }}>Encargado Legal</th>
                      <th style={{ padding: '12px 14px', textAlign: 'center', width: '150px' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students
                      .filter(s => {
                        const term = searchTerm.toLowerCase();
                        const fullName = `${s.firstLastName} ${s.secondLastName || ''} ${s.firstName}`.toLowerCase();
                        return fullName.includes(term) || s.idNumber.toLowerCase().includes(term);
                      })
                      .map((st, idx) => {
                        const accomBadge =
                          st.accommodation === 'NON_SIGNIFICANT' ? { label: 'No Significativa', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.12)' } :
                            st.accommodation === 'SIGNIFICANT' ? { label: 'Significativa', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.12)' } :
                              st.accommodation === 'ACCESS' ? { label: 'De Acceso', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)' } :
                                { label: 'Ninguna', color: '#64748b', bg: 'rgba(100, 116, 139, 0.1)' };

                        return (
                          <tr key={st.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '11px 14px', color: 'var(--text-muted)', fontWeight: 600 }}>{idx + 1}</td>
                            <td style={{ padding: '11px 14px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-main)' }}>
                              {st.idNumber}
                            </td>
                            <td style={{ padding: '11px 14px', fontWeight: 700 }}>
                              <div>{st.firstLastName} {st.secondLastName} {st.firstName}</div>
                              {st.studentEmail && (
                                <div style={{ fontSize: '0.74rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '2px' }}>
                                  {st.studentEmail}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '11px 14px' }}>
                              <span style={{
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                background: accomBadge.bg,
                                color: accomBadge.color
                              }}>
                                {accomBadge.label}
                              </span>
                            </td>
                            <td style={{ padding: '11px 14px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                              {(st.guardianName || st.parentContact || st.guardianRelation || st.guardianEmail) ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                  {st.guardianName && (
                                    <div style={{ fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                      <span>{st.guardianName}</span>
                                      {st.guardianRelation && (
                                        <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '1px 6px', borderRadius: '6px', background: 'rgba(2, 132, 199, 0.12)', color: '#0284c7' }}>
                                          {st.guardianRelation}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                  {!st.guardianName && st.guardianRelation && (
                                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0284c7' }}>{st.guardianRelation}</span>
                                  )}
                                  {st.parentContact && (
                                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                      Tel: {st.parentContact}
                                    </div>
                                  )}
                                  {st.guardianEmail && (
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                      {st.guardianEmail}
                                    </div>
                                  )}
                                </div>
                              ) : '—'}
                            </td>
                            <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                <button
                                  onClick={() => setEditingStudent(st)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem' }}
                                  title="Editar información del estudiante"
                                >
                                  <Edit3 size={13} color="#4f46e5" />
                                  <span>Editar</span>
                                </button>
                                <button
                                  onClick={() => handleDeleteStudent(st)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', color: '#ef4444' }}
                                  title="Eliminar estudiante de todos los registros"
                                >
                                  <Trash2 size={13} color="#ef4444" />
                                  <span>Eliminar</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ========================================================
              TAB 2: ASISTENCIA (CON COLUMNAS FIJAS / STICKY EN SCROLL)
             ======================================================== */}
          {activeTab === 'ASISTENCIA' && (
            <div className="glass-panel" style={{ overflow: 'hidden' }}>
              <div style={{
                padding: '14px 20px',
                background: 'var(--bg-surface)',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <CalendarCheck size={18} color="#4f46e5" />
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                        Control de Asistencia por Fecha y Lecciones
                      </h3>
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Columnas fijadas: desplázate horizontalmente para ver las fechas de clase sin perder el nombre.
                    </p>
                  </div>

                  {/* Selector de Periodo de Asistencia (I Periodo / II Periodo / Todo el Año) */}
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    background: 'var(--bg-card-solid)',
                    padding: '3px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    gap: '4px'
                  }}>
                    <button
                      type="button"
                      onClick={() => setAttendancePeriodFilter('I_PERIODO')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: attendancePeriodFilter === 'I_PERIODO' ? '#4f46e5' : 'transparent',
                        color: attendancePeriodFilter === 'I_PERIODO' ? '#ffffff' : 'var(--text-muted)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      I Periodo
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttendancePeriodFilter('II_PERIODO')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: attendancePeriodFilter === 'II_PERIODO' ? '#4f46e5' : 'transparent',
                        color: attendancePeriodFilter === 'II_PERIODO' ? '#ffffff' : 'var(--text-muted)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      II Periodo
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttendancePeriodFilter('ANUAL')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: attendancePeriodFilter === 'ANUAL' ? '#10b981' : 'transparent',
                        color: attendancePeriodFilter === 'ANUAL' ? '#ffffff' : 'var(--text-muted)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      Todo el Año (Anual)
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {/* Selector de vista: Tarjetas (rápida móvil) vs Tabla completa */}
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    background: 'var(--bg-card-solid)',
                    padding: '3px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    gap: '3px'
                  }}>
                    <button
                      type="button"
                      onClick={() => setAttendanceViewMode('CARDS')}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        background: attendanceViewMode === 'CARDS' ? '#4f46e5' : 'transparent',
                        color: attendanceViewMode === 'CARDS' ? '#ffffff' : 'var(--text-muted)'
                      }}
                      title="Vista rápida por clase en tarjetas táctiles (ideal para teléfono)"
                    >
                      <LayoutGrid size={13} />
                      <span>Tarjetas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttendanceViewMode('TABLE')}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        background: attendanceViewMode === 'TABLE' ? '#4f46e5' : 'transparent',
                        color: attendanceViewMode === 'TABLE' ? '#ffffff' : 'var(--text-muted)'
                      }}
                      title="Vista matriz completa por fechas"
                    >
                      <Table2 size={13} />
                      <span>Tabla</span>
                    </button>
                  </div>

                  <button
                    onClick={() => setShowAttendancePDFModal(true)}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', borderColor: '#ef4444', color: '#ef4444', fontWeight: 700 }}
                    title="Generar e imprimir Reporte Oficial de Asistencia y Ausencias en PDF"
                  >
                    <Printer size={15} color="#ef4444" />
                    <span>Reporte PDF</span>
                  </button>
                  <button
                    onClick={() => {
                      setNewSessionPeriodId(attendancePeriodFilter === 'II_PERIODO' ? 'II_PERIODO' : 'I_PERIODO');
                      setShowAddSessionModal(true);
                    }}
                    className="btn btn-primary btn-sm"
                  >
                    <Plus size={15} />
                    + Registrar Fecha / Clase
                  </button>
                </div>
              </div>

              {/* VISTA RÁPIDA EN TARJETAS (IDEAL PARA TELÉFONO, 1 TOQUE SIN SCROLL HORIZONTAL) */}
              {attendanceViewMode === 'CARDS' ? (
                <div style={{ padding: isMobileScreen ? '12px' : '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {attendanceSessionsToDisplay.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '36px 18px', color: 'var(--text-muted)', background: 'var(--bg-surface)', borderRadius: '14px', border: '1px dashed var(--border-subtle)' }}>
                      <CalendarCheck size={32} style={{ margin: '0 auto 10px', opacity: 0.5 }} />
                      <div style={{ fontWeight: 800, marginBottom: '4px' }}>
                        No hay fechas registradas en {attendancePeriodFilter === 'ANUAL' ? 'el año' : attendancePeriodFilter === 'I_PERIODO' ? 'el I Periodo' : 'el II Periodo'}
                      </div>
                      <p style={{ fontSize: '0.82rem', margin: '0 0 14px' }}>
                        Crea una clase para pasar lista con un toque.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setNewSessionPeriodId(attendancePeriodFilter === 'II_PERIODO' ? 'II_PERIODO' : 'I_PERIODO');
                          setShowAddSessionModal(true);
                        }}
                        className="btn btn-primary btn-sm"
                      >
                        <Plus size={15} /> + Registrar Primera Clase
                      </button>
                    </div>
                  ) : (() => {
                    const todayISO = new Date().toISOString().split('T')[0];
                    const todaySession = attendanceSessionsToDisplay.find(s => s.date === todayISO);
                    const activeAttSession =
                      attendanceSessionsToDisplay.find(s => s.id === selectedQuickAttSessionId) ||
                      todaySession ||
                      attendanceSessionsToDisplay[attendanceSessionsToDisplay.length - 1];
                    const isTodaySess = activeAttSession.date === todayISO;
                    const isNewlyCreated = activeAttSession.id === recentlyCreatedSessionId;

                    const quickAttOptions = [
                      { key: 'PRESENT', label: 'P', full: 'Presente', bg: 'var(--badge-present-bg)', text: 'var(--badge-present-text)', border: '#16a34a' },
                      { key: 'UNEXCUSED_ABSENCE', label: 'AI', full: 'Aus. Inj.', bg: 'var(--badge-absent-bg)', text: 'var(--badge-absent-text)', border: '#dc2626' },
                      { key: 'TARDY', label: 'T', full: 'Tardía', bg: 'var(--badge-tardy-bg)', text: 'var(--badge-tardy-text)', border: '#4f46e5' },
                      { key: 'LESSON_ESCAPE', label: 'ESC', full: 'Escape', bg: 'rgba(245, 158, 11, 0.2)', text: '#d97706', border: '#d97706' },
                      { key: 'EXCUSED_ABSENCE', label: 'AJ', full: 'Aus. Just.', bg: 'var(--badge-excused-bg)', text: 'var(--badge-excused-text)', border: '#10b981' }
                    ] as const;

                    const quickCotLevels = [
                      { level: 3 as const, label: 'N3', desc: 'Avanz.', bg: 'rgba(16, 185, 129, 0.16)', text: '#16a34a', border: '#16a34a' },
                      { level: 2 as const, label: 'N2', desc: 'Interm.', bg: 'rgba(245, 158, 11, 0.16)', text: '#d97706', border: '#d97706' },
                      { level: 1 as const, label: 'N1', desc: 'Inicial', bg: 'rgba(239, 68, 68, 0.14)', text: '#dc2626', border: '#dc2626' },
                      { level: 0 as const, label: '0', desc: 'No ev.', bg: 'rgba(148, 163, 184, 0.18)', text: '#64748b', border: '#64748b' }
                    ] as const;

                    return (
                      <>
                        {/* Selector simple de UNA sola clase activa (Hoy o recién registrada) */}
                        <div style={{
                          padding: '12px',
                          borderRadius: '14px',
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-main)' }}>
                                Clase activa:
                              </span>
                              {isTodaySess && (
                                <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.16)', color: '#10b981', fontWeight: 800, fontSize: '0.7rem' }}>
                                  📅 Clase de Hoy
                                </span>
                              )}
                              {isNewlyCreated && !isTodaySess && (
                                <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.16)', color: '#4f46e5', fontWeight: 800, fontSize: '0.7rem' }}>
                                  ✨ Recién registrada
                                </span>
                              )}
                            </div>

                            {!todaySession && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNewSessionDate(todayISO);
                                  setNewSessionPeriodId(attendancePeriodFilter === 'II_PERIODO' ? 'II_PERIODO' : 'I_PERIODO');
                                  setShowAddSessionModal(true);
                                }}
                                className="btn btn-primary btn-sm"
                                style={{ fontSize: '0.74rem', padding: '5px 10px' }}
                              >
                                <Plus size={13} /> + Registrar Clase de Hoy
                              </button>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <select
                              className="input-field"
                              value={activeAttSession.id}
                              onChange={(e) => setSelectedQuickAttSessionId(e.target.value)}
                              style={{
                                flex: 1,
                                minWidth: '180px',
                                padding: '9px 12px',
                                borderRadius: '10px',
                                border: '1.5px solid rgba(79, 70, 229, 0.35)',
                                background: 'var(--bg-card-solid)',
                                color: 'var(--text-main)',
                                fontWeight: 800,
                                fontSize: '0.86rem'
                              }}
                            >
                              {[...attendanceSessionsToDisplay].reverse().map(sess => (
                                <option key={sess.id} value={sess.id}>
                                  {sess.date === todayISO ? '📅 HOY • ' : ''}{formatDateDMY(sess.date)} ({sess.lessonsCount} lec. • {(sess.periodId || 'I_PERIODO') === 'I_PERIODO' ? 'I P' : 'II P'}){sess.topic ? ` — ${sess.topic}` : ''}
                                </option>
                              ))}
                            </select>

                            <label style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '7px 10px',
                              borderRadius: '10px',
                              background: includeCotidianoInAttCards ? 'rgba(6, 182, 212, 0.14)' : 'var(--bg-card-solid)',
                              border: `1px solid ${includeCotidianoInAttCards ? 'rgba(6, 182, 212, 0.45)' : 'var(--border-subtle)'}`,
                              cursor: 'pointer',
                              fontSize: '0.76rem',
                              fontWeight: 800,
                              color: includeCotidianoInAttCards ? '#0891b2' : 'var(--text-muted)',
                              userSelect: 'none'
                            }}>
                              <input
                                type="checkbox"
                                checked={includeCotidianoInAttCards}
                                onChange={(e) => setIncludeCotidianoInAttCards(e.target.checked)}
                                style={{ accentColor: '#06b6d4' }}
                              />
                              <span>Evaluar Cotidiano aquí</span>
                            </label>
                          </div>
                        </div>

                        {/* Barra de acción masiva para la clase seleccionada */}
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '8px',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)'
                        }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-main)' }}>
                            Marcar todos ({formatDateDMY(activeAttSession.date)}):
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            {quickAttOptions.map(opt => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => handleSetAllAttendance(activeAttSession.id, opt.key)}
                                style={{
                                  background: opt.bg,
                                  color: opt.text,
                                  border: `1.5px solid ${opt.border}`,
                                  borderRadius: '8px',
                                  padding: '6px 10px',
                                  fontSize: '0.76rem',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  minWidth: '40px'
                                }}
                                title={`Marcar a todos como ${opt.full}`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Lista de estudiantes: Nombre + SOLO la clase activa (Asistencia y opcionalmente Cotidiano) */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {filteredList.map((item, idx) => {
                            const metrics = getAttendanceMetrics(item.studentId);
                            const det = sessionDetails.find(d => d.sessionId === activeAttSession.id && d.studentId === item.studentId) || {
                              attendance: 'PRESENT',
                              cotidianoLevel: 3,
                              observation: undefined as string | undefined
                            };

                            return (
                              <div
                                key={item.studentId}
                                style={{
                                  padding: '12px',
                                  borderRadius: '14px',
                                  background: 'var(--bg-card-solid)',
                                  border: '1px solid var(--border-subtle)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '9px',
                                  boxShadow: 'var(--shadow-sm)'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                                  <div style={{ minWidth: 0 }}>
                                    <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-main)', lineHeight: 1.25 }}>
                                      <span style={{ color: 'var(--text-muted)', marginRight: '6px', fontSize: '0.8rem' }}>{idx + 1}.</span>
                                      {item.student.firstLastName} {item.student.secondLastName} {item.student.firstName}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '3px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                      <span style={{ color: '#dc2626', fontWeight: 700 }}>AI:{metrics.unexcused}</span>
                                      <span style={{ color: '#d97706', fontWeight: 700 }}>ESC:{metrics.escapes}</span>
                                      <span style={{ color: '#4f46e5', fontWeight: 700 }}>T:{metrics.tardies}</span>
                                      <span style={{ color: '#16a34a', fontWeight: 700 }}>AJ:{metrics.excused}</span>
                                    </div>
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                    <span style={{
                                      padding: '4px 8px',
                                      borderRadius: '8px',
                                      background: 'rgba(79, 70, 229, 0.12)',
                                      color: '#4f46e5',
                                      fontWeight: 900,
                                      fontSize: '0.78rem',
                                      fontFamily: 'var(--font-mono)'
                                    }}>
                                      Asis {metrics.finalAsisPercent}%
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => openStudentObservation(
                                        activeAttSession,
                                        item.studentId,
                                        `${item.student.firstLastName} ${item.student.secondLastName || ''} ${item.student.firstName}`.trim(),
                                        det.observation
                                      )}
                                      style={{
                                        position: 'relative',
                                        width: '34px',
                                        height: '34px',
                                        borderRadius: '8px',
                                        border: det.observation ? '1.5px solid #06b6d4' : '1px solid var(--border-subtle)',
                                        background: det.observation ? 'rgba(6, 182, 212, 0.15)' : 'var(--bg-surface)',
                                        color: det.observation ? '#0891b2' : 'var(--text-muted)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer'
                                      }}
                                      title={det.observation ? `Observación: "${det.observation}"` : 'Agregar observación'}
                                    >
                                      <MessageSquare size={15} />
                                    </button>
                                  </div>
                                </div>

                                {/* Botones de Asistencia de la clase activa */}
                                <div style={{
                                  display: 'grid',
                                  gridTemplateColumns: 'repeat(5, 1fr)',
                                  gap: '5px'
                                }}>
                                  {quickAttOptions.map(opt => {
                                    const isSelected = det.attendance === opt.key;
                                    return (
                                      <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => handleUpdateSessionDetail(activeAttSession.id, item.studentId, { attendance: opt.key as any })}
                                        style={{
                                          padding: '8px 3px',
                                          borderRadius: '10px',
                                          background: isSelected ? opt.bg : 'var(--bg-surface)',
                                          color: isSelected ? opt.text : 'var(--text-muted)',
                                          border: isSelected ? `2px solid ${opt.border}` : '1px solid var(--border-subtle)',
                                          fontWeight: isSelected ? 900 : 700,
                                          fontSize: '0.8rem',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          lineHeight: 1.1,
                                          minHeight: '42px'
                                        }}
                                        title={opt.full}
                                      >
                                        <span>{opt.label}</span>
                                        <span style={{ fontSize: '0.58rem', opacity: 0.85, marginTop: '2px' }}>{opt.full}</span>
                                      </button>
                                    );
                                  })}
                                </div>

                                {/* Cotidiano integrado en la misma tarjeta (opcional) */}
                                {includeCotidianoInAttCards && (
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    paddingTop: '6px',
                                    borderTop: '1px dashed var(--border-subtle)'
                                  }}>
                                    <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#0891b2', flexShrink: 0 }}>
                                      Cotidiano:
                                    </span>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px', flex: 1 }}>
                                      {quickCotLevels.map(opt => {
                                        const isSelected = det.cotidianoLevel === opt.level;
                                        return (
                                          <button
                                            key={opt.level}
                                            type="button"
                                            onClick={() => handleUpdateSessionDetail(activeAttSession.id, item.studentId, { cotidianoLevel: opt.level })}
                                            style={{
                                              padding: '6px 3px',
                                              borderRadius: '8px',
                                              background: isSelected ? opt.bg : 'var(--bg-surface)',
                                              color: isSelected ? opt.text : 'var(--text-muted)',
                                              border: isSelected ? `1.5px solid ${opt.border}` : '1px solid var(--border-subtle)',
                                              fontWeight: isSelected ? 900 : 700,
                                              fontSize: '0.74rem',
                                              cursor: 'pointer',
                                              minHeight: '34px'
                                            }}
                                            title={`Cotidiano ${opt.label} (${opt.desc})`}
                                          >
                                            {opt.label} <span style={{ fontSize: '0.62rem', opacity: 0.85 }}>{opt.desc}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div ref={attendanceScrollRef} style={{ overflowX: 'auto', maxHeight: '72vh', position: 'relative', WebkitOverflowScrolling: 'touch' }}>
                  <table className="mobile-unstick-table" style={{
                    width: `${600 + (Math.max(1, attendanceSessionsToDisplay.length) * 170)}px`,
                    minWidth: '100%',
                    tableLayout: 'fixed',
                    borderCollapse: 'separate',
                    borderSpacing: 0,
                    textAlign: 'left',
                    fontSize: '0.82rem'
                  }}>
                    <colgroup>
                      <col style={{ width: '40px' }} />
                      <col style={{ width: '210px' }} />
                      <col style={{ width: '95px' }} />
                      <col style={{ width: '75px' }} />
                      <col style={{ width: '45px' }} />
                      <col style={{ width: '45px' }} />
                      <col style={{ width: '45px' }} />
                      <col style={{ width: '45px' }} />
                      {attendanceSessionsToDisplay.map(sess => (
                        <col key={sess.id} style={{ width: '170px' }} />
                      ))}
                      {attendanceSessionsToDisplay.length === 0 && (
                        <col style={{ width: '320px' }} />
                      )}
                    </colgroup>
                    <thead style={{ position: 'sticky', top: 0, zIndex: 40 }}>
                      <tr>
                        <th style={{
                          position: 'sticky',
                          left: 0,
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '12px 6px',
                          width: '40px',
                          minWidth: '40px',
                          maxWidth: '40px',
                          textAlign: 'center',
                          boxSizing: 'border-box',
                          borderBottom: '2px solid var(--border-subtle)',
                          borderRight: '1px solid var(--border-subtle)'
                        }}>#</th>

                        <th style={{
                          position: 'sticky',
                          left: '40px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '12px 10px',
                          width: '210px',
                          minWidth: '210px',
                          maxWidth: '210px',
                          boxSizing: 'border-box',
                          borderBottom: '2px solid var(--border-subtle)'
                        }}>Estudiante</th>

                        <th style={{
                          position: 'sticky',
                          left: '250px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '12px 6px',
                          width: '95px',
                          minWidth: '95px',
                          maxWidth: '95px',
                          boxSizing: 'border-box',
                          fontFamily: 'var(--font-mono)',
                          borderBottom: '2px solid var(--border-subtle)'
                        }}>Cédula</th>

                        <th style={{
                          position: 'sticky',
                          left: '345px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '8px 4px',
                          textAlign: 'center',
                          fontWeight: 800,
                          color: '#4f46e5',
                          width: '75px',
                          minWidth: '75px',
                          maxWidth: '75px',
                          boxSizing: 'border-box',
                          borderBottom: '2px solid var(--border-subtle)'
                        }}>
                          <div>% ASIS</div>
                          <div style={{ fontSize: '0.68rem' }}>{config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5}%</div>
                        </th>

                        <th style={{
                          position: 'sticky',
                          left: '420px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '8px 2px',
                          textAlign: 'center',
                          width: '45px',
                          minWidth: '45px',
                          maxWidth: '45px',
                          boxSizing: 'border-box',
                          borderBottom: '2px solid var(--border-subtle)',
                          color: '#dc2626',
                          fontWeight: 800
                        }}>AI</th>

                        <th style={{
                          position: 'sticky',
                          left: '465px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '8px 2px',
                          textAlign: 'center',
                          width: '45px',
                          minWidth: '45px',
                          maxWidth: '45px',
                          boxSizing: 'border-box',
                          borderBottom: '2px solid var(--border-subtle)',
                          color: '#d97706',
                          fontWeight: 800
                        }}>ESC</th>

                        <th style={{
                          position: 'sticky',
                          left: '510px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '8px 2px',
                          textAlign: 'center',
                          width: '45px',
                          minWidth: '45px',
                          maxWidth: '45px',
                          boxSizing: 'border-box',
                          borderBottom: '2px solid var(--border-subtle)',
                          color: '#4f46e5',
                          fontWeight: 800
                        }}>T</th>

                        <th style={{
                          position: 'sticky',
                          left: '555px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '8px 2px',
                          textAlign: 'center',
                          width: '45px',
                          minWidth: '45px',
                          maxWidth: '45px',
                          boxSizing: 'border-box',
                          borderBottom: '2px solid var(--border-subtle)',
                          borderRight: '2px solid #6366f1',
                          boxShadow: '4px 0 10px rgba(0,0,0,0.18)',
                          color: '#16a34a',
                          fontWeight: 800
                        }}>AJ</th>

                        {attendanceSessionsToDisplay.map(sess => (
                          <th key={sess.id} style={{
                            padding: '8px 10px',
                            textAlign: 'center',
                            borderLeft: '1px solid var(--border-subtle)',
                            borderBottom: '2px solid var(--border-subtle)',
                            background: 'var(--bg-surface)',
                            backgroundColor: 'var(--bg-surface)',
                            width: '170px',
                            minWidth: '170px',
                            maxWidth: '170px',
                            boxSizing: 'border-box',
                            zIndex: 10
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                              <span style={{ fontWeight: 800, color: '#4f46e5', fontSize: '0.88rem' }}>{formatDateDMY(sess.date)}</span>
                              {attendancePeriodFilter === 'ANUAL' && (
                                <span style={{
                                  fontSize: '0.62rem',
                                  fontWeight: 800,
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  background: (sess.periodId || 'I_PERIODO') === 'I_PERIODO' ? 'rgba(79, 70, 229, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                                  color: (sess.periodId || 'I_PERIODO') === 'I_PERIODO' ? '#4f46e5' : '#059669'
                                }}>
                                  {(sess.periodId || 'I_PERIODO') === 'I_PERIODO' ? 'I P' : 'II P'}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '6px' }}>{sess.lessonsCount} Lecciones</div>

                            {/* Botones de acción masiva: Marcar a todos en esta lección */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '3px',
                              background: 'var(--bg-card)',
                              padding: '3px 4px',
                              borderRadius: '6px',
                              border: '1px solid var(--border-subtle)'
                            }}>
                              <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-muted)', marginRight: '2px' }}>
                                Todos:
                              </span>
                              <button
                                type="button"
                                onClick={() => handleSetAllAttendance(sess.id, 'PRESENT')}
                                style={{
                                  background: 'var(--badge-present-bg)',
                                  color: 'var(--badge-present-text)',
                                  border: '1px solid #16a34a',
                                  borderRadius: '4px',
                                  padding: '2px 5px',
                                  fontSize: '0.65rem',
                                  fontWeight: 800,
                                  cursor: 'pointer'
                                }}
                                title="Marcar a TODOS los estudiantes como Presentes"
                              >
                                P
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetAllAttendance(sess.id, 'UNEXCUSED_ABSENCE')}
                                style={{
                                  background: 'var(--badge-absent-bg)',
                                  color: 'var(--badge-absent-text)',
                                  border: '1px solid #dc2626',
                                  borderRadius: '4px',
                                  padding: '2px 4px',
                                  fontSize: '0.65rem',
                                  fontWeight: 800,
                                  cursor: 'pointer'
                                }}
                                title="Marcar a TODOS como Ausencia Injustificada"
                              >
                                AI
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetAllAttendance(sess.id, 'TARDY')}
                                style={{
                                  background: 'var(--badge-tardy-bg)',
                                  color: 'var(--badge-tardy-text)',
                                  border: '1px solid #4f46e5',
                                  borderRadius: '4px',
                                  padding: '2px 4px',
                                  fontSize: '0.65rem',
                                  fontWeight: 800,
                                  cursor: 'pointer'
                                }}
                                title="Marcar a TODOS como Tardía"
                              >
                                T
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetAllAttendance(sess.id, 'LESSON_ESCAPE')}
                                style={{
                                  background: 'rgba(245, 158, 11, 0.15)',
                                  color: '#d97706',
                                  border: '1px solid #d97706',
                                  borderRadius: '4px',
                                  padding: '2px 4px',
                                  fontSize: '0.65rem',
                                  fontWeight: 800,
                                  cursor: 'pointer'
                                }}
                                title="Marcar a TODOS como Escape de Lección"
                              >
                                ESC
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetAllAttendance(sess.id, 'EXCUSED_ABSENCE')}
                                style={{
                                  background: 'var(--badge-excused-bg)',
                                  color: 'var(--badge-excused-text)',
                                  border: '1px solid #10b981',
                                  borderRadius: '4px',
                                  padding: '2px 4px',
                                  fontSize: '0.65rem',
                                  fontWeight: 800,
                                  cursor: 'pointer'
                                }}
                                title="Marcar a TODOS como Ausencia Justificada"
                              >
                                AJ
                              </button>
                            </div>
                          </th>
                        ))}

                        {attendanceSessionsToDisplay.length === 0 && (
                          <th style={{
                            padding: '24px 16px',
                            textAlign: 'center',
                            color: 'var(--text-muted)',
                            fontStyle: 'italic',
                            width: '320px',
                            borderBottom: '2px solid var(--border-subtle)',
                            background: 'var(--bg-surface)'
                          }}>
                            No hay fechas registradas para {attendancePeriodFilter === 'ANUAL' ? 'el año' : attendancePeriodFilter === 'I_PERIODO' ? 'el I Periodo' : 'el II Periodo'}.
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredList.map((item, idx) => {
                        const metrics = getAttendanceMetrics(item.studentId);
                        return (
                          <tr
                            key={item.studentId}
                            className={`grading-row ${activeGradingStudentId === item.studentId ? 'is-active-grading' : ''}`}
                            onMouseEnter={() => setActiveGradingStudentId(item.studentId)}
                            onClick={() => setActiveGradingStudentId(item.studentId)}
                          >
                            <td style={{
                              position: 'sticky',
                              left: 0,
                              zIndex: 25,
                              background: 'var(--bg-card-solid)',
                              backgroundColor: 'var(--bg-card-solid)',
                              padding: '8px 6px',
                              width: '40px',
                              minWidth: '40px',
                              maxWidth: '40px',
                              textAlign: 'center',
                              boxSizing: 'border-box',
                              color: 'var(--text-muted)',
                              borderBottom: '1px solid var(--border-subtle)',
                              borderRight: '1px solid var(--border-subtle)'
                            }}>{idx + 1}</td>

                            <td style={{
                              position: 'sticky',
                              left: '40px',
                              zIndex: 25,
                              background: 'var(--bg-card-solid)',
                              backgroundColor: 'var(--bg-card-solid)',
                              padding: '8px 10px',
                              width: '210px',
                              minWidth: '210px',
                              maxWidth: '210px',
                              boxSizing: 'border-box',
                              fontWeight: 700,
                              borderBottom: '1px solid var(--border-subtle)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }} title={`${item.student.firstLastName} ${item.student.secondLastName || ''} ${item.student.firstName}`}>
                              {item.student.firstLastName} {item.student.secondLastName} {item.student.firstName}
                            </td>

                            <td style={{
                              position: 'sticky',
                              left: '250px',
                              zIndex: 25,
                              background: 'var(--bg-card-solid)',
                              backgroundColor: 'var(--bg-card-solid)',
                              padding: '8px 6px',
                              width: '95px',
                              minWidth: '95px',
                              maxWidth: '95px',
                              boxSizing: 'border-box',
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.78rem',
                              color: 'var(--text-muted)',
                              borderBottom: '1px solid var(--border-subtle)'
                            }}>
                              {item.student.idNumber}
                            </td>

                            <td style={{
                              position: 'sticky',
                              left: '345px',
                              zIndex: 25,
                              background: 'var(--bg-card-solid)',
                              backgroundColor: 'var(--bg-card-solid)',
                              padding: '8px 4px',
                              width: '75px',
                              minWidth: '75px',
                              maxWidth: '75px',
                              boxSizing: 'border-box',
                              textAlign: 'center',
                              fontWeight: 800,
                              fontFamily: 'var(--font-mono)',
                              color: '#4f46e5',
                              borderBottom: '1px solid var(--border-subtle)'
                            }}>
                              {metrics.finalAsisPercent}%
                            </td>

                            <td style={{
                              position: 'sticky',
                              left: '420px',
                              zIndex: 25,
                              background: 'var(--bg-card-solid)',
                              backgroundColor: 'var(--bg-card-solid)',
                              padding: '8px 2px',
                              width: '45px',
                              minWidth: '45px',
                              maxWidth: '45px',
                              boxSizing: 'border-box',
                              textAlign: 'center',
                              color: '#dc2626',
                              fontWeight: 700,
                              borderBottom: '1px solid var(--border-subtle)'
                            }}>{metrics.unexcused}</td>

                            <td style={{
                              position: 'sticky',
                              left: '465px',
                              zIndex: 25,
                              background: 'var(--bg-card-solid)',
                              backgroundColor: 'var(--bg-card-solid)',
                              padding: '8px 2px',
                              width: '45px',
                              minWidth: '45px',
                              maxWidth: '45px',
                              boxSizing: 'border-box',
                              textAlign: 'center',
                              color: '#d97706',
                              fontWeight: 700,
                              borderBottom: '1px solid var(--border-subtle)'
                            }}>{metrics.escapes}</td>

                            <td style={{
                              position: 'sticky',
                              left: '510px',
                              zIndex: 25,
                              background: 'var(--bg-card-solid)',
                              backgroundColor: 'var(--bg-card-solid)',
                              padding: '8px 2px',
                              width: '45px',
                              minWidth: '45px',
                              maxWidth: '45px',
                              boxSizing: 'border-box',
                              textAlign: 'center',
                              color: '#4f46e5',
                              fontWeight: 700,
                              borderBottom: '1px solid var(--border-subtle)'
                            }}>{metrics.tardies}</td>

                            <td style={{
                              position: 'sticky',
                              left: '555px',
                              zIndex: 25,
                              background: 'var(--bg-card-solid)',
                              backgroundColor: 'var(--bg-card-solid)',
                              padding: '8px 2px',
                              width: '45px',
                              minWidth: '45px',
                              maxWidth: '45px',
                              boxSizing: 'border-box',
                              textAlign: 'center',
                              color: '#16a34a',
                              fontWeight: 700,
                              borderBottom: '1px solid var(--border-subtle)',
                              borderRight: '2px solid #6366f1',
                              boxShadow: '4px 0 10px rgba(0,0,0,0.18)'
                            }}>{metrics.excused}</td>

                            {attendanceSessionsToDisplay.map(sess => {
                              const det = sessionDetails.find(d => d.sessionId === sess.id && d.studentId === item.studentId) || {
                                attendance: 'PRESENT',
                                cotidianoLevel: 3,
                                observation: undefined as string | undefined
                              };

                              const attOptions = [
                                { key: 'PRESENT', label: 'P', title: 'Presente', bg: 'var(--badge-present-bg)', text: 'var(--badge-present-text)', border: '#16a34a' },
                                { key: 'UNEXCUSED_ABSENCE', label: 'AI', title: 'Ausencia Injustificada', bg: 'var(--badge-absent-bg)', text: 'var(--badge-absent-text)', border: '#dc2626' },
                                { key: 'TARDY', label: 'T', title: 'Tardía', bg: 'var(--badge-tardy-bg)', text: 'var(--badge-tardy-text)', border: '#4f46e5' },
                                { key: 'LESSON_ESCAPE', label: 'ESC', title: 'Escape de Lección', bg: 'rgba(245, 158, 11, 0.2)', text: '#d97706', border: '#d97706' },
                                { key: 'EXCUSED_ABSENCE', label: 'AJ', title: 'Ausencia Justificada', bg: 'var(--badge-excused-bg)', text: 'var(--badge-excused-text)', border: '#10b981' }
                              ];

                              return (
                                <td key={sess.id} style={{
                                  padding: '6px 8px',
                                  textAlign: 'center',
                                  borderLeft: '1px solid var(--border-subtle)',
                                  borderBottom: '1px solid var(--border-subtle)',
                                  whiteSpace: 'nowrap'
                                }}>
                                  <div style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    background: 'var(--bg-main)',
                                    padding: '3px 4px',
                                    borderRadius: '8px',
                                    border: '1px solid var(--border-subtle)'
                                  }}>
                                    {attOptions.map(opt => {
                                      const isSelected = det.attendance === opt.key;
                                      return (
                                        <button
                                          key={opt.key}
                                          type="button"
                                          onFocus={() => setActiveGradingStudentId(item.studentId)}
                                          onClick={() => handleUpdateSessionDetail(sess.id, item.studentId, { attendance: opt.key as any })}
                                          style={{
                                            background: isSelected ? opt.bg : 'transparent',
                                            color: isSelected ? opt.text : 'var(--text-muted)',
                                            border: isSelected ? `1.5px solid ${opt.border}` : '1px solid transparent',
                                            borderRadius: '5px',
                                            padding: '3px 6px',
                                            fontSize: '0.73rem',
                                            fontWeight: isSelected ? 900 : 600,
                                            cursor: 'pointer',
                                            transition: 'all 0.15s ease',
                                            boxShadow: isSelected ? '0 1px 4px rgba(0,0,0,0.1)' : 'none'
                                          }}
                                          title={opt.title}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}

                                    <button
                                      type="button"
                                      onClick={() => openStudentObservation(
                                        sess,
                                        item.studentId,
                                        `${item.student.firstLastName} ${item.student.secondLastName || ''} ${item.student.firstName}`.trim(),
                                        det.observation
                                      )}
                                      style={{
                                        position: 'relative',
                                        background: det.observation ? 'rgba(6, 182, 212, 0.15)' : 'transparent',
                                        color: det.observation ? '#0891b2' : 'var(--text-muted)',
                                        border: det.observation ? '1px solid rgba(6, 182, 212, 0.4)' : '1px solid transparent',
                                        borderRadius: '5px',
                                        padding: '3px 5px',
                                        fontSize: '0.73rem',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        transition: 'all 0.15s ease'
                                      }}
                                      title={det.observation ? `Observación: "${det.observation}" (clic para ver/editar)` : 'Agregar observación para este estudiante'}
                                    >
                                      <MessageSquare size={12} />
                                      {det.observation && (
                                        <span style={{
                                          position: 'absolute',
                                          top: '-2px',
                                          right: '-2px',
                                          width: '6px',
                                          height: '6px',
                                          borderRadius: '50%',
                                          background: '#06b6d4',
                                          boxShadow: '0 0 4px #06b6d4'
                                        }} />
                                      )}
                                    </button>
                                  </div>
                                </td>
                              );
                            })}

                            {attendanceSessionsToDisplay.length === 0 && (
                              <td style={{
                                padding: '12px 16px',
                                textAlign: 'center',
                                color: 'var(--text-muted)',
                                fontStyle: 'italic',
                                borderBottom: '1px solid var(--border-subtle)'
                              }}>
                                —
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ========================================================
              TAB 3: TRABAJO COTIDIANO (LIGADO A INDICADORES)
             ======================================================== */}
          {activeTab === 'COTIDIANO' && (
            <div className="glass-panel" style={{ overflow: 'hidden' }}>
              <div style={{
                padding: '14px 20px',
                background: 'var(--bg-surface)',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Target size={18} color="#06b6d4" />
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>
                      Evaluación de Trabajo Cotidiano por Clase e Indicadores
                    </h3>
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '4px 0 0' }}>
                    {cotidianoPeriodFilter === 'ANUAL' ? 'Consolidado Anual' : cotidianoPeriodFilter === 'I_PERIODO' ? 'I Periodo' : 'II Periodo'} •
                    Total Lecciones: <strong>{cotidianoSessionsToDisplay.reduce((acc, s) => acc + (s.lessonsCount || 1), 0)} lecciones</strong> ({cotidianoSessionsToDisplay.length} clases).
                    Nivel 3 = 100%, Nivel 2 = 50%, Nivel 1 = 25%.
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {/* Filtro de Periodo en Cotidiano (I Periodo, II Periodo o Anual) */}
                  <div style={{
                    display: 'flex',
                    background: 'var(--bg-main)',
                    padding: '3px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)'
                  }}>
                    <button
                      type="button"
                      onClick={() => setCotidianoPeriodFilter('I_PERIODO')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: cotidianoPeriodFilter === 'I_PERIODO' ? '#06b6d4' : 'transparent',
                        color: cotidianoPeriodFilter === 'I_PERIODO' ? '#ffffff' : 'var(--text-muted)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      I Periodo
                    </button>
                    <button
                      type="button"
                      onClick={() => setCotidianoPeriodFilter('II_PERIODO')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: cotidianoPeriodFilter === 'II_PERIODO' ? '#06b6d4' : 'transparent',
                        color: cotidianoPeriodFilter === 'II_PERIODO' ? '#ffffff' : 'var(--text-muted)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      II Periodo
                    </button>
                    <button
                      type="button"
                      onClick={() => setCotidianoPeriodFilter('ANUAL')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: cotidianoPeriodFilter === 'ANUAL' ? '#10b981' : 'transparent',
                        color: cotidianoPeriodFilter === 'ANUAL' ? '#ffffff' : 'var(--text-muted)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      Todo el Año (Anual)
                    </button>
                  </div>

                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    background: 'var(--bg-main)',
                    padding: '3px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    gap: '3px'
                  }}>
                    <button
                      type="button"
                      onClick={() => setCotidianoViewMode('CARDS')}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        background: cotidianoViewMode === 'CARDS' ? '#06b6d4' : 'transparent',
                        color: cotidianoViewMode === 'CARDS' ? '#ffffff' : 'var(--text-muted)'
                      }}
                    >
                      <LayoutGrid size={13} />
                      <span>Tarjetas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCotidianoViewMode('TABLE')}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        background: cotidianoViewMode === 'TABLE' ? '#06b6d4' : 'transparent',
                        color: cotidianoViewMode === 'TABLE' ? '#ffffff' : 'var(--text-muted)'
                      }}
                    >
                      <Table2 size={13} />
                      <span>Tabla</span>
                    </button>
                  </div>

                  <button
                    onClick={() => {
                      setNewSessionPeriodId(cotidianoPeriodFilter === 'II_PERIODO' ? 'II_PERIODO' : 'I_PERIODO');
                      setShowAddSessionModal(true);
                    }}
                    className="btn btn-primary btn-sm"
                  >
                    <Plus size={15} />
                    + Nueva Clase de Cotidiano
                  </button>
                </div>
              </div>

              {cotidianoViewMode === 'CARDS' ? (
                <div style={{ padding: isMobileScreen ? '12px' : '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {cotidianoSessionsToDisplay.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '36px 18px', color: 'var(--text-muted)', background: 'var(--bg-surface)', borderRadius: '14px', border: '1px dashed var(--border-subtle)' }}>
                      <Target size={32} style={{ margin: '0 auto 10px', opacity: 0.5 }} />
                      <div style={{ fontWeight: 800 }}>No hay clases de cotidiano registradas</div>
                    </div>
                  ) : (() => {
                    const todayISO = new Date().toISOString().split('T')[0];
                    const todayCotSession = cotidianoSessionsToDisplay.find(s => s.date === todayISO);
                    const activeCotSession =
                      cotidianoSessionsToDisplay.find(s => s.id === selectedQuickCotSessionId) ||
                      todayCotSession ||
                      cotidianoSessionsToDisplay[cotidianoSessionsToDisplay.length - 1];
                    const cotLevels = [
                      { level: 3 as const, label: '3', desc: 'Avanzado', bg: 'rgba(16, 185, 129, 0.16)', text: '#16a34a', border: '#16a34a' },
                      { level: 2 as const, label: '2', desc: 'Interm.', bg: 'rgba(245, 158, 11, 0.16)', text: '#d97706', border: '#d97706' },
                      { level: 1 as const, label: '1', desc: 'Inicial', bg: 'rgba(239, 68, 68, 0.14)', text: '#dc2626', border: '#dc2626' },
                      { level: 0 as const, label: '0', desc: 'Aus/NE', bg: 'rgba(148, 163, 184, 0.18)', text: '#64748b', border: '#64748b' }
                    ];

                    return (
                      <>
                        <div style={{
                          padding: '10px 12px',
                          borderRadius: '12px',
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>
                              Clase activa de Cotidiano {activeCotSession.date === todayISO ? '📅 (Hoy)' : ''}:
                            </span>
                            {!todayCotSession && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNewSessionDate(todayISO);
                                  setNewSessionPeriodId(cotidianoPeriodFilter === 'II_PERIODO' ? 'II_PERIODO' : 'I_PERIODO');
                                  setShowAddSessionModal(true);
                                }}
                                className="btn btn-primary btn-sm"
                                style={{ fontSize: '0.74rem', padding: '5px 10px' }}
                              >
                                <Plus size={13} /> + Clase de Hoy
                              </button>
                            )}
                          </div>
                          <select
                            className="input-field"
                            value={activeCotSession.id}
                            onChange={(e) => setSelectedQuickCotSessionId(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '9px 12px',
                              borderRadius: '10px',
                              border: '1.5px solid rgba(6, 182, 212, 0.4)',
                              background: 'var(--bg-card-solid)',
                              color: 'var(--text-main)',
                              fontWeight: 800,
                              fontSize: '0.86rem'
                            }}
                          >
                            {[...cotidianoSessionsToDisplay].reverse().map(sess => (
                              <option key={sess.id} value={sess.id}>
                                {sess.date === todayISO ? '📅 HOY • ' : ''}{formatDateDMY(sess.date)} ({sess.lessonsCount} lec.){sess.topic ? ` — ${sess.topic}` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {cotidianoStudentsList.map((item, idx) => {
                            const det = sessionDetails.find(d => d.sessionId === activeCotSession.id && d.studentId === item.studentId) || {
                              attendance: 'PRESENT',
                              cotidianoLevel: 3,
                              observation: undefined as string | undefined
                            };
                            return (
                              <div
                                key={item.studentId}
                                style={{
                                  padding: '12px',
                                  borderRadius: '14px',
                                  background: 'var(--bg-card-solid)',
                                  border: '1px solid var(--border-subtle)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '10px'
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                  <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                                    <span style={{ color: 'var(--text-muted)', marginRight: '6px', fontSize: '0.8rem' }}>{idx + 1}.</span>
                                    {item.student.firstLastName} {item.student.firstName}
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{
                                      padding: '3px 8px',
                                      borderRadius: '8px',
                                      background: 'rgba(6, 182, 212, 0.12)',
                                      color: '#0891b2',
                                      fontWeight: 900,
                                      fontSize: '0.8rem',
                                      fontFamily: 'var(--font-mono)'
                                    }}>
                                      {item.cotidianoPts}%
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => openStudentObservation(
                                        activeCotSession,
                                        item.studentId,
                                        `${item.student.firstLastName} ${item.student.secondLastName || ''} ${item.student.firstName}`.trim(),
                                        det.observation
                                      )}
                                      style={{
                                        width: '32px',
                                        height: '32px',
                                        borderRadius: '8px',
                                        border: det.observation ? '1.5px solid #06b6d4' : '1px solid var(--border-subtle)',
                                        background: det.observation ? 'rgba(6, 182, 212, 0.15)' : 'var(--bg-surface)',
                                        color: det.observation ? '#0891b2' : 'var(--text-muted)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer'
                                      }}
                                    >
                                      <MessageSquare size={14} />
                                    </button>
                                  </div>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                                  {cotLevels.map(opt => {
                                    const isSelected = det.cotidianoLevel === opt.level;
                                    return (
                                      <button
                                        key={opt.level}
                                        type="button"
                                        onClick={() => handleUpdateSessionDetail(activeCotSession.id, item.studentId, { cotidianoLevel: opt.level })}
                                        style={{
                                          padding: '8px 4px',
                                          borderRadius: '10px',
                                          background: isSelected ? opt.bg : 'var(--bg-surface)',
                                          color: isSelected ? opt.text : 'var(--text-muted)',
                                          border: isSelected ? `2px solid ${opt.border}` : '1px solid var(--border-subtle)',
                                          fontWeight: isSelected ? 900 : 700,
                                          fontSize: '0.84rem',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          alignItems: 'center',
                                          minHeight: '44px',
                                          justifyContent: 'center'
                                        }}
                                      >
                                        <span>N{opt.label}</span>
                                        <span style={{ fontSize: '0.62rem', opacity: 0.85 }}>{opt.desc}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div style={{ overflowX: 'auto', maxHeight: '72vh', WebkitOverflowScrolling: 'touch' }}>
                  <table className="mobile-unstick-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                    <thead style={{ position: 'sticky', top: 0, zIndex: 40, borderBottom: '2px solid var(--border-subtle)' }}>
                      <tr>
                        <th style={{
                          position: 'sticky',
                          left: 0,
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '12px 6px',
                          width: '40px',
                          minWidth: '40px',
                          maxWidth: '40px',
                          textAlign: 'center',
                          boxSizing: 'border-box',
                          borderBottom: '2px solid var(--border-subtle)',
                          borderRight: '1px solid var(--border-subtle)'
                        }}>#</th>

                        <th style={{
                          position: 'sticky',
                          left: '40px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '12px 10px',
                          width: '210px',
                          minWidth: '210px',
                          maxWidth: '210px',
                          boxSizing: 'border-box',
                          borderBottom: '2px solid var(--border-subtle)'
                        }}>Estudiante</th>

                        <th style={{
                          position: 'sticky',
                          left: '250px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '10px 8px',
                          width: '110px',
                          minWidth: '110px',
                          maxWidth: '110px',
                          boxSizing: 'border-box',
                          textAlign: 'center',
                          fontWeight: 800,
                          color: '#06b6d4',
                          borderBottom: '2px solid var(--border-subtle)'
                        }}>
                          % COTIDIANO ({cotWeightValue}%)
                        </th>

                        <th style={{
                          position: 'sticky',
                          left: '360px',
                          zIndex: 45,
                          background: 'var(--bg-card-solid)',
                          backgroundColor: 'var(--bg-card-solid)',
                          padding: '10px 8px',
                          width: '105px',
                          minWidth: '105px',
                          maxWidth: '105px',
                          boxSizing: 'border-box',
                          textAlign: 'center',
                          borderBottom: '2px solid var(--border-subtle)',
                          borderRight: '2px solid var(--border-subtle)',
                          boxShadow: '4px 0 8px rgba(0,0,0,0.06)'
                        }}>Ptos Obtenidos</th>

                        {cotidianoSessionsToDisplay.map(sess => (
                          <th key={sess.id} style={{
                            padding: '8px 12px',
                            textAlign: 'center',
                            borderLeft: '1px solid var(--border-subtle)',
                            minWidth: '140px',
                            background: 'var(--bg-card)',
                            borderBottom: '2px solid var(--border-subtle)'
                          }}>
                            <div style={{ fontWeight: 800, color: '#4f46e5' }}>{formatDateDMY(sess.date)}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{sess.lessonsCount} Lecciones</div>
                          </th>
                        ))}

                        {cotidianoSessionsToDisplay.length === 0 && (
                          <th style={{ padding: '16px', color: 'var(--text-muted)', fontStyle: 'italic', textAlign: 'center', borderBottom: '2px solid var(--border-subtle)' }}>
                            No hay clases registradas en {cotidianoPeriodFilter === 'ANUAL' ? 'el año' : cotidianoPeriodFilter === 'I_PERIODO' ? 'el I Periodo' : 'el II Periodo'}.
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {cotidianoStudentsList.map((item, idx) => (
                        <tr
                          key={item.studentId}
                          className={`grading-row ${activeGradingStudentId === item.studentId ? 'is-active-grading' : ''}`}
                          onMouseEnter={() => setActiveGradingStudentId(item.studentId)}
                          onClick={() => setActiveGradingStudentId(item.studentId)}
                          style={{ borderBottom: '1px solid var(--border-subtle)' }}
                        >
                          <td style={{
                            position: 'sticky',
                            left: 0,
                            zIndex: 25,
                            background: 'var(--bg-card-solid)',
                            backgroundColor: 'var(--bg-card-solid)',
                            padding: '8px 6px',
                            width: '40px',
                            minWidth: '40px',
                            maxWidth: '40px',
                            textAlign: 'center',
                            boxSizing: 'border-box',
                            color: 'var(--text-muted)',
                            borderRight: '1px solid var(--border-subtle)'
                          }}>{idx + 1}</td>

                          <td style={{
                            position: 'sticky',
                            left: '40px',
                            zIndex: 25,
                            background: 'var(--bg-card-solid)',
                            backgroundColor: 'var(--bg-card-solid)',
                            padding: '8px 10px',
                            width: '210px',
                            minWidth: '210px',
                            maxWidth: '210px',
                            boxSizing: 'border-box',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}>
                            {item.student.firstLastName} {item.student.firstName}
                          </td>

                          <td style={{
                            position: 'sticky',
                            left: '250px',
                            zIndex: 25,
                            background: 'var(--bg-card-solid)',
                            backgroundColor: 'var(--bg-card-solid)',
                            padding: '8px',
                            width: '110px',
                            minWidth: '110px',
                            maxWidth: '110px',
                            boxSizing: 'border-box',
                            textAlign: 'center',
                            fontWeight: 800,
                            fontFamily: 'var(--font-mono)',
                            color: '#06b6d4',
                            fontSize: '0.9rem'
                          }}>
                            {item.cotidianoPts}%
                          </td>

                          <td style={{
                            position: 'sticky',
                            left: '360px',
                            zIndex: 25,
                            background: 'var(--bg-card-solid)',
                            backgroundColor: 'var(--bg-card-solid)',
                            padding: '8px',
                            width: '105px',
                            minWidth: '105px',
                            maxWidth: '105px',
                            boxSizing: 'border-box',
                            textAlign: 'center',
                            fontFamily: 'var(--font-mono)',
                            color: 'var(--text-muted)',
                            borderRight: '2px solid var(--border-subtle)',
                            boxShadow: '4px 0 8px rgba(0,0,0,0.06)'
                          }}>
                            {item.puntosCotidianoObtenidos} / {item.totalLessons}
                          </td>

                          {cotidianoSessionsToDisplay.map((sess, sessIdx) => {
                            const det = sessionDetails.find(d => d.sessionId === sess.id && d.studentId === item.studentId) || {
                              attendance: 'PRESENT',
                              cotidianoLevel: 3,
                              observation: undefined as string | undefined
                            };

                            return (
                              <td key={sess.id} style={{ padding: '6px 8px', textAlign: 'center', borderLeft: '1px solid var(--border-subtle)' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                                  <select
                                    data-excel-table="cotidiano"
                                    data-row={idx}
                                    data-col={sessIdx}
                                    onKeyDown={(e) => handleExcelKeyDown(e, idx, sessIdx, cotidianoStudentsList.length, 'cotidiano')}
                                    value={det.cotidianoLevel}
                                    onFocus={() => setActiveGradingStudentId(item.studentId)}
                                    onChange={(e) => handleUpdateSessionDetail(sess.id, item.studentId, { cotidianoLevel: parseInt(e.target.value) as any })}
                                    style={{
                                      fontSize: '0.75rem',
                                      padding: '4px 6px',
                                      borderRadius: '6px',
                                      border: '1px solid var(--border-subtle)',
                                      background: 'var(--bg-main)',
                                      color: det.cotidianoLevel === 3 ? '#16a34a' : det.cotidianoLevel === 2 ? '#d97706' : det.cotidianoLevel === 1 ? '#dc2626' : 'var(--text-muted)',
                                      fontWeight: 700,
                                      cursor: 'pointer'
                                    }}
                                  >
                                    <option value={3}>Nivel 3 (Avanzado 1.0)</option>
                                    <option value={2}>Nivel 2 (Intermedio 0.5)</option>
                                    <option value={1}>Nivel 1 (Inicial 0.25)</option>
                                    <option value={0}>0 (Ausente / No eval)</option>
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => openStudentObservation(
                                      sess,
                                      item.studentId,
                                      `${item.student.firstLastName} ${item.student.secondLastName || ''} ${item.student.firstName}`.trim(),
                                      det.observation
                                    )}
                                    style={{
                                      position: 'relative',
                                      background: det.observation ? 'rgba(6, 182, 212, 0.15)' : 'transparent',
                                      color: det.observation ? '#0891b2' : 'var(--text-muted)',
                                      border: det.observation ? '1px solid rgba(6, 182, 212, 0.4)' : '1px solid var(--border-subtle)',
                                      borderRadius: '6px',
                                      padding: '5px',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      transition: 'all 0.15s ease'
                                    }}
                                    title={det.observation ? `Observación: "${det.observation}" (clic para ver/editar)` : 'Agregar nota de clase para este estudiante'}
                                  >
                                    <MessageSquare size={13} />
                                    {det.observation && (
                                      <span style={{
                                        position: 'absolute',
                                        top: '-2px',
                                        right: '-2px',
                                        width: '6px',
                                        height: '6px',
                                        borderRadius: '50%',
                                        background: '#06b6d4',
                                        boxShadow: '0 0 4px #06b6d4'
                                      }} />
                                    )}
                                  </button>
                                </div>
                              </td>
                            );
                          })}

                          {cotidianoSessionsToDisplay.length === 0 && (
                            <td style={{ padding: '12px', textAlign: 'center', color: 'var(--text-muted)' }}>-</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ========================================================
              TAB 4: TAREAS (CALIFICACIÓN NOTA O PORCENTAJE + BORRADO)
             ======================================================== */}
          {activeTab === 'TAREAS' && (
            <div className="glass-panel" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>Registro de Tareas</h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Tope asignado al rubro: <strong>{tareasMaxWeight}%</strong>
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  {renderScoringModeToggle()}

                  <div style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    background: tareasCurrentSum === tareasMaxWeight ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                    border: `1px solid ${tareasCurrentSum === tareasMaxWeight ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: tareasCurrentSum === tareasMaxWeight ? '#10b981' : '#d97706'
                  }}>
                    Asignado: {tareasCurrentSum}% / {tareasMaxWeight}% (Disponible: {(tareasMaxWeight - tareasCurrentSum).toFixed(1)}%)
                  </div>

                  <button
                    onClick={() => {
                      setNewItemTitle(`Tarea ${activeTaskDefinitions.length + 1}`);
                      setNewItemPercentage(Math.max(1, tareasMaxWeight - tareasCurrentSum));
                      setNewItemTotalPoints(100);
                      setShowAddItemModal('TAREA');
                    }}
                    disabled={tareasCurrentSum >= tareasMaxWeight}
                    className="btn btn-primary btn-sm"
                  >
                    <Plus size={15} />
                    + Nueva Tarea
                  </button>
                </div>
              </div>

              {activeTaskDefinitions.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)', background: 'var(--bg-surface)', borderRadius: '12px', border: '1px dashed var(--border-subtle)' }}>
                  <CheckSquare size={32} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                  <div style={{ fontWeight: 700 }}>No hay tareas registradas en el {selectedPeriod === 'I_PERIODO' ? 'I Periodo' : 'II Periodo'}</div>
                  <div style={{ fontSize: '0.85rem', marginTop: '4px' }}>Tienes los {tareasMaxWeight}% del rubro disponibles. Haz clic en "+ Nueva Tarea" para crear una.</div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                    <thead style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                      <tr>
                        <th style={{ padding: '10px 14px' }}>#</th>
                        <th style={{ padding: '10px 14px', minWidth: '180px' }}>Estudiante</th>
                        {activeTaskDefinitions.map(t => (
                          <th key={t.id} style={{ padding: '10px', textAlign: 'center', minWidth: '130px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                              <span style={{ fontWeight: 700 }}>{t.title}</span>
                              <button
                                onClick={() => handleDeleteTask(t.id, t.title)}
                                style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                                title="Eliminar esta tarea y liberar porcentaje"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#6366f1', fontWeight: 800 }}>
                              Valor: {t.percentage}% • Base: {t.totalPoints || 100} pts
                            </div>
                          </th>
                        ))}
                        <th style={{ padding: '10px', textAlign: 'center', fontWeight: 800, color: '#4f46e5' }}>Total Tareas ({tareasMaxWeight}%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredList.map((item, idx) => (
                        <tr
                          key={item.studentId}
                          className={`grading-row ${activeGradingStudentId === item.studentId ? 'is-active-grading' : ''}`}
                          onMouseEnter={() => setActiveGradingStudentId(item.studentId)}
                          onClick={() => setActiveGradingStudentId(item.studentId)}
                          style={{ borderBottom: '1px solid var(--border-subtle)' }}
                        >
                          <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                          <td style={{ padding: '10px 14px', fontWeight: 700 }}>
                            {item.student.firstLastName} {item.student.firstName}
                          </td>

                          {activeTaskDefinitions.map((t, tIdx) => {
                            const tg = taskGrades.find(g => g.assignmentId === assignment.id && g.studentId === item.studentId && (g.taskId === t.id || g.taskNumber === t.number) && (g.periodId || 'I_PERIODO') === currentPeriodId);
                            const pctVal = tg ? tg.percentageEarned : 0;
                            const totalPts = t.totalPoints || 100;
                            const ptsVal = tg && tg.pointsEarned !== undefined ? tg.pointsEarned : (t.percentage > 0 ? Number(((pctVal / t.percentage) * totalPts).toFixed(1)) : 0);
                            const grade100 = getGrade100(pctVal, t.percentage);

                            return (
                              <td key={t.id} style={{ padding: '8px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                  {scoringInputMode === 'GRADE' ? (
                                    <>
                                      <input
                                        type="number"
                                        step="0.5"
                                        max={100}
                                        min={0}
                                        value={grade100}
                                        data-excel-table="tareas"
                                        data-row={idx}
                                        data-col={tIdx}
                                        onKeyDown={(e) => handleExcelKeyDown(e, idx, tIdx, filteredList.length, 'tareas')}
                                        onFocus={(e) => {
                                          setActiveGradingStudentId(item.studentId);
                                          e.target.select();
                                        }}
                                        onChange={(e) => handleUpdateTaskByPointsOrPct(item.studentId, t, parseFloat(e.target.value) || 0, 'GRADE')}
                                        style={{ width: '72px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                      />
                                      <span style={{ fontSize: '0.68rem', color: '#6366f1', fontWeight: 700 }}>
                                        {ptsVal}/{totalPts} pts • {pctVal}%
                                      </span>
                                    </>
                                  ) : scoringInputMode === 'POINTS' ? (
                                    <>
                                      <input
                                        type="number"
                                        step="0.5"
                                        max={totalPts}
                                        min={0}
                                        value={ptsVal}
                                        data-excel-table="tareas"
                                        data-row={idx}
                                        data-col={tIdx}
                                        onKeyDown={(e) => handleExcelKeyDown(e, idx, tIdx, filteredList.length, 'tareas')}
                                        onFocus={(e) => {
                                          setActiveGradingStudentId(item.studentId);
                                          e.target.select();
                                        }}
                                        onChange={(e) => handleUpdateTaskByPointsOrPct(item.studentId, t, parseFloat(e.target.value) || 0, 'POINTS')}
                                        style={{ width: '72px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                      />
                                      <span style={{ fontSize: '0.68rem', color: '#6366f1', fontWeight: 700 }}>
                                        Nota: {grade100} • {pctVal}%
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <input
                                        type="number"
                                        step="0.1"
                                        max={t.percentage}
                                        min={0}
                                        value={pctVal}
                                        data-excel-table="tareas"
                                        data-row={idx}
                                        data-col={tIdx}
                                        onKeyDown={(e) => handleExcelKeyDown(e, idx, tIdx, filteredList.length, 'tareas')}
                                        onFocus={(e) => {
                                          setActiveGradingStudentId(item.studentId);
                                          e.target.select();
                                        }}
                                        onChange={(e) => handleUpdateTaskByPointsOrPct(item.studentId, t, parseFloat(e.target.value) || 0, 'PERCENTAGE')}
                                        style={{ width: '72px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                      />
                                      <span style={{ fontSize: '0.68rem', color: '#10b981', fontWeight: 700 }}>
                                        Nota: {grade100} • {ptsVal}/{totalPts} pts
                                      </span>
                                    </>
                                  )}
                                </div>
                              </td>
                            );
                          })}

                          <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#4f46e5' }}>
                            {item.tareasPts}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ========================================================
              TAB 5: EVALUACIONES (CALIFICACIÓN NOTA O PORCENTAJE + BORRADO)
             ======================================================== */}
          {activeTab === 'EVALUACIONES' && (
            <div className="glass-panel" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>Registro de Evaluaciones / Exámenes</h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Tope asignado a Evaluaciones: <strong>{evaluacionesMaxWeight}%</strong>
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  {renderScoringModeToggle()}

                  <div style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    background: evaluacionesCurrentSum === evaluacionesMaxWeight ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                    border: `1px solid ${evaluacionesCurrentSum === evaluacionesMaxWeight ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: evaluacionesCurrentSum === evaluacionesMaxWeight ? '#10b981' : '#d97706'
                  }}>
                    Asignado: {evaluacionesCurrentSum}% / {evaluacionesMaxWeight}% (Disponible: {(evaluacionesMaxWeight - evaluacionesCurrentSum).toFixed(1)}%)
                  </div>

                  <button
                    onClick={() => {
                      setNewItemTitle(`Evaluación ${activeExamDefinitions.length + 1}`);
                      setNewItemPercentage(Math.max(1, evaluacionesMaxWeight - evaluacionesCurrentSum));
                      setNewItemTotalPoints(100);
                      setShowAddItemModal('EVALUACION');
                    }}
                    disabled={evaluacionesCurrentSum >= evaluacionesMaxWeight}
                    className="btn btn-primary btn-sm"
                  >
                    <Plus size={15} />
                    + Nueva Evaluación
                  </button>
                </div>
              </div>

              {activeExamDefinitions.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)', background: 'var(--bg-surface)', borderRadius: '12px', border: '1px dashed var(--border-subtle)' }}>
                  <FileText size={32} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                  <div style={{ fontWeight: 700 }}>No hay evaluaciones registradas en el {selectedPeriod === 'I_PERIODO' ? 'I Periodo' : 'II Periodo'}</div>
                  <div style={{ fontSize: '0.85rem', marginTop: '4px' }}>Tienes los {evaluacionesMaxWeight}% disponibles. Haz clic en "+ Nueva Evaluación" para crear una.</div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                    <thead style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                      <tr>
                        <th style={{ padding: '10px 14px' }}>#</th>
                        <th style={{ padding: '10px 14px', minWidth: '180px' }}>Estudiante</th>
                        {activeExamDefinitions.map(e => (
                          <th key={e.id} style={{ padding: '10px', textAlign: 'center', minWidth: '140px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                              <span style={{ fontWeight: 700 }}>{e.title}</span>
                              <button
                                onClick={() => handleDeleteExam(e.id, e.title)}
                                style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                                title="Eliminar esta evaluación y liberar porcentaje"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#6366f1', fontWeight: 800 }}>
                              Valor: {e.percentage}% • Base: {e.totalPoints || 100} pts
                            </div>
                          </th>
                        ))}
                        <th style={{ padding: '10px', textAlign: 'center', fontWeight: 800, color: '#4f46e5' }}>Total Evaluaciones ({evaluacionesMaxWeight}%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredList.map((item, idx) => (
                        <tr
                          key={item.studentId}
                          className={`grading-row ${activeGradingStudentId === item.studentId ? 'is-active-grading' : ''}`}
                          onMouseEnter={() => setActiveGradingStudentId(item.studentId)}
                          onClick={() => setActiveGradingStudentId(item.studentId)}
                          style={{ borderBottom: '1px solid var(--border-subtle)' }}
                        >
                          <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                          <td style={{ padding: '10px 14px', fontWeight: 700 }}>
                            {item.student.firstLastName} {item.student.firstName}
                          </td>

                          {activeExamDefinitions.map((e, eIdx) => {
                            const eg = examGrades.find(g => g.assignmentId === assignment.id && g.studentId === item.studentId && (g.examId === e.id || g.examNumber === e.number) && (g.periodId || 'I_PERIODO') === currentPeriodId);
                            const pctVal = eg ? eg.percentageEarned : 0;
                            const totalPts = e.totalPoints || 100;
                            const ptsVal = eg && eg.pointsEarned !== undefined ? eg.pointsEarned : (e.percentage > 0 ? Number(((pctVal / e.percentage) * totalPts).toFixed(1)) : 0);
                            const grade100 = getGrade100(pctVal, e.percentage);

                            return (
                              <td key={e.id} style={{ padding: '8px', textAlign: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                  {scoringInputMode === 'GRADE' ? (
                                    <>
                                      <input
                                        type="number"
                                        step="0.5"
                                        max={100}
                                        min={0}
                                        value={grade100}
                                        data-excel-table="evaluaciones"
                                        data-row={idx}
                                        data-col={eIdx}
                                        onKeyDown={(ev) => handleExcelKeyDown(ev, idx, eIdx, filteredList.length, 'evaluaciones')}
                                        onFocus={(ev) => {
                                          setActiveGradingStudentId(item.studentId);
                                          ev.target.select();
                                        }}
                                        onChange={(ev) => handleUpdateExamByPointsOrPct(item.studentId, e, parseFloat(ev.target.value) || 0, 'GRADE')}
                                        style={{ width: '75px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                      />
                                      <span style={{ fontSize: '0.68rem', color: '#6366f1', fontWeight: 700 }}>
                                        {ptsVal}/{totalPts} pts • {pctVal}%
                                      </span>
                                    </>
                                  ) : scoringInputMode === 'POINTS' ? (
                                    <>
                                      <input
                                        type="number"
                                        step="0.5"
                                        max={totalPts}
                                        min={0}
                                        value={ptsVal}
                                        data-excel-table="evaluaciones"
                                        data-row={idx}
                                        data-col={eIdx}
                                        onKeyDown={(ev) => handleExcelKeyDown(ev, idx, eIdx, filteredList.length, 'evaluaciones')}
                                        onFocus={(ev) => {
                                          setActiveGradingStudentId(item.studentId);
                                          ev.target.select();
                                        }}
                                        onChange={(ev) => handleUpdateExamByPointsOrPct(item.studentId, e, parseFloat(ev.target.value) || 0, 'POINTS')}
                                        style={{ width: '75px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                      />
                                      <span style={{ fontSize: '0.68rem', color: '#6366f1', fontWeight: 700 }}>
                                        Nota: {grade100} • {pctVal}%
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <input
                                        type="number"
                                        step="0.1"
                                        max={e.percentage}
                                        min={0}
                                        value={pctVal}
                                        data-excel-table="evaluaciones"
                                        data-row={idx}
                                        data-col={eIdx}
                                        onKeyDown={(ev) => handleExcelKeyDown(ev, idx, eIdx, filteredList.length, 'evaluaciones')}
                                        onFocus={(ev) => {
                                          setActiveGradingStudentId(item.studentId);
                                          ev.target.select();
                                        }}
                                        onChange={(ev) => handleUpdateExamByPointsOrPct(item.studentId, e, parseFloat(ev.target.value) || 0, 'PERCENTAGE')}
                                        style={{ width: '75px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                      />
                                      <span style={{ fontSize: '0.68rem', color: '#10b981', fontWeight: 700 }}>
                                        Nota: {grade100} • {ptsVal}/{totalPts} pts
                                      </span>
                                    </>
                                  )}
                                </div>
                              </td>
                            );
                          })}

                          <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#4f46e5' }}>
                            {item.evaluacionesPts}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ========================================================
              TAB 6: PROYECTOS (NOTA ÚNICA O DIVIDIDO EN AVANCES + MÓVIL)
             ======================================================== */}
          {activeTab === 'PROYECTOS' && (
            <div className="glass-panel" style={{ padding: isMobileScreen ? '14px' : '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>Registro de Proyectos</h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    Tope asignado a Proyectos: <strong>{proyectosMaxWeight}%</strong> • Puedes calificar con nota única o dividir cada proyecto en avances.
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {/* Selector 3 modos: Nota (0-100) / Puntos (Pts) / Porcentaje (%) */}
                  {renderScoringModeToggle()}

                  {/* Selector Tarjetas (móvil) vs Tabla */}
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    background: 'var(--bg-surface)',
                    padding: '3px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    gap: '3px'
                  }}>
                    <button
                      type="button"
                      onClick={() => setProjectsViewMode('CARDS')}
                      style={{
                        padding: '4px 9px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: projectsViewMode === 'CARDS' ? '#4f46e5' : 'transparent',
                        color: projectsViewMode === 'CARDS' ? '#ffffff' : 'var(--text-muted)'
                      }}
                    >
                      <LayoutGrid size={13} />
                      <span>Tarjetas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProjectsViewMode('TABLE')}
                      style={{
                        padding: '4px 9px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: projectsViewMode === 'TABLE' ? '#4f46e5' : 'transparent',
                        color: projectsViewMode === 'TABLE' ? '#ffffff' : 'var(--text-muted)'
                      }}
                    >
                      <Table2 size={13} />
                      <span>Tabla</span>
                    </button>
                  </div>

                  <div style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    background: proyectosCurrentSum === proyectosMaxWeight ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                    border: `1px solid ${proyectosCurrentSum === proyectosMaxWeight ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: proyectosCurrentSum === proyectosMaxWeight ? '#10b981' : '#d97706'
                  }}>
                    Asignado: {proyectosCurrentSum}% / {proyectosMaxWeight}%
                  </div>

                  {activeProjectDefinitions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetProj =
                          activeProjectDefinitions.find(p => p.id === selectedQuickProjectId) ||
                          activeProjectDefinitions[0];
                        if (targetProj) openEditProjectModal(targetProj);
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{
                        borderColor: 'rgba(99, 102, 241, 0.45)',
                        color: '#4f46e5',
                        fontWeight: 800
                      }}
                      title="Agregar, quitar o editar los avances y porcentajes del proyecto"
                    >
                      <Layers size={14} />
                      <span>Gestionar Avances</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={openNewProjectModal}
                    disabled={proyectosCurrentSum >= proyectosMaxWeight}
                    className="btn btn-primary btn-sm"
                  >
                    <Plus size={15} />
                    + Nuevo Proyecto
                  </button>
                </div>
              </div>

              {activeProjectDefinitions.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)', background: 'var(--bg-surface)', borderRadius: '12px', border: '1px dashed var(--border-subtle)' }}>
                  <FolderGit2 size={32} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                  <div style={{ fontWeight: 700 }}>No hay proyectos registrados en el {selectedPeriod === 'I_PERIODO' ? 'I Periodo' : 'II Periodo'}</div>
                  <div style={{ fontSize: '0.85rem', marginTop: '4px' }}>Tienes {proyectosMaxWeight}% disponibles. Puedes crear proyectos de nota única o divididos en avances.</div>
                </div>
              ) : projectsViewMode === 'CARDS' ? (
                /* VISTA EN TARJETAS PARA PROYECTOS (IDEAL PARA MÓVIL Y AVANCES) */
                (() => {
                  const activeProj =
                    activeProjectDefinitions.find(p => p.id === selectedQuickProjectId) ||
                    activeProjectDefinitions[0];
                  const isAdvancesMode = activeProj.gradingMode === 'ADVANCES' && (activeProj.advances?.length || 0) > 0;
                  const advancesList = isAdvancesMode ? (activeProj.advances || []) : [];

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      {/* Selector de proyecto + acciones */}
                      <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px', WebkitOverflowScrolling: 'touch' }}>
                        {activeProjectDefinitions.map(p => {
                          const isActive = p.id === activeProj.id;
                          const hasAdv = p.gradingMode === 'ADVANCES' && (p.advances?.length || 0) > 0;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedQuickProjectId(p.id)}
                              style={{
                                flexShrink: 0,
                                padding: '8px 12px',
                                borderRadius: '10px',
                                border: isActive ? '1.5px solid #4f46e5' : '1px solid var(--border-subtle)',
                                background: isActive ? 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' : 'var(--bg-surface)',
                                color: isActive ? '#ffffff' : 'var(--text-main)',
                                cursor: 'pointer',
                                textAlign: 'left'
                              }}
                            >
                              <div style={{ fontWeight: 800, fontSize: '0.84rem' }}>{p.title}</div>
                              <div style={{ fontSize: '0.7rem', opacity: isActive ? 0.92 : 0.72 }}>
                                {p.percentage}% • {hasAdv ? `${p.advances?.length} avances` : 'Nota única'}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Cabecera del proyecto activo */}
                      <div style={{
                        padding: '10px 14px',
                        borderRadius: '12px',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '8px'
                      }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span>{activeProj.title}</span>
                            <span className="badge" style={{
                              background: isAdvancesMode ? 'rgba(99, 102, 241, 0.14)' : 'rgba(16, 185, 129, 0.14)',
                              color: isAdvancesMode ? '#4f46e5' : '#059669',
                              fontSize: '0.7rem',
                              fontWeight: 800
                            }}>
                              {isAdvancesMode ? `Por Avances (${advancesList.length})` : 'Nota Única'}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                            Valor total: <strong>{activeProj.percentage}%</strong> • Base: <strong>{activeProj.totalPoints || 100} pts</strong>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => openEditProjectModal(activeProj)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.75rem', padding: '5px 10px' }}
                            title="Configurar modalidad (nota única o avances) y porcentajes"
                          >
                            <Edit3 size={13} />
                            <span>{isAdvancesMode ? 'Editar Avances' : 'Dividir en Avances'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProject(activeProj.id, activeProj.title)}
                            className="btn btn-secondary btn-sm"
                            style={{ color: '#ef4444', padding: '5px 8px' }}
                            title="Eliminar proyecto"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Tarjetas de calificación por estudiante */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {filteredList.map((item, idx) => {
                          const pg = projectGrades.find(g =>
                            g.assignmentId === assignment.id &&
                            g.studentId === item.studentId &&
                            (g.projectId === activeProj.id || g.projectNumber === activeProj.number) &&
                            (g.periodId || 'I_PERIODO') === currentPeriodId
                          );
                          const pctVal = pg ? pg.percentageEarned : 0;
                          const totalPts = activeProj.totalPoints || 100;
                          const ptsVal = pg && pg.pointsEarned !== undefined
                            ? pg.pointsEarned
                            : activeProj.percentage > 0
                              ? Number(((pctVal / activeProj.percentage) * totalPts).toFixed(1))
                              : 0;
                          const projGrade100 = getGrade100(pctVal, activeProj.percentage);

                          return (
                            <div
                              key={item.studentId}
                              style={{
                                padding: '12px',
                                borderRadius: '14px',
                                background: 'var(--bg-card-solid)',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '10px'
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                                <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                                  <span style={{ color: 'var(--text-muted)', marginRight: '6px', fontSize: '0.78rem' }}>{idx + 1}.</span>
                                  {item.student.firstLastName} {item.student.firstName}
                                </div>
                                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                  <div style={{ fontWeight: 900, fontSize: '0.86rem', color: '#4f46e5', fontFamily: 'var(--font-mono)' }}>
                                    {pctVal}% / {activeProj.percentage}%
                                  </div>
                                  <div style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 800 }}>
                                    Nota: {projGrade100} • {ptsVal}/{totalPts} pts
                                  </div>
                                </div>
                              </div>

                              {isAdvancesMode ? (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                                  {advancesList.map(adv => {
                                    const entry = pg?.advanceGrades?.[adv.id];
                                    const advPct = entry ? entry.percentageEarned : 0;
                                    const advBasePts = adv.totalPoints || 100;
                                    const advPts = entry && entry.pointsEarned !== undefined
                                      ? entry.pointsEarned
                                      : adv.percentage > 0
                                        ? Number(((advPct / adv.percentage) * advBasePts).toFixed(1))
                                        : 0;
                                    const advGrade100 = getGrade100(advPct, adv.percentage);

                                    return (
                                      <div
                                        key={adv.id}
                                        style={{
                                          padding: '8px 10px',
                                          borderRadius: '10px',
                                          background: 'var(--bg-surface)',
                                          border: '1px solid var(--border-subtle)',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: '5px'
                                        }}
                                      >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                          <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-main)' }}>{adv.title}</span>
                                          <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#6366f1' }}>{adv.percentage}%</span>
                                        </div>
                                        {scoringInputMode === 'GRADE' ? (
                                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                            <input
                                              type="number"
                                              step="0.5"
                                              min={0}
                                              max={100}
                                              value={advGrade100}
                                              onFocus={(ev) => ev.target.select()}
                                              onChange={(ev) => handleUpdateProjectAdvanceByPointsOrPct(item.studentId, activeProj, adv, parseFloat(ev.target.value) || 0, 'GRADE')}
                                              style={{ width: '74px', padding: '6px', textAlign: 'center', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 800, fontSize: '0.88rem' }}
                                            />
                                            <span style={{ fontSize: '0.7rem', color: '#6366f1', fontWeight: 700, textAlign: 'right' }}>
                                              {advPts}/{advBasePts} pts • {advPct}%
                                            </span>
                                          </div>
                                        ) : scoringInputMode === 'POINTS' ? (
                                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                            <input
                                              type="number"
                                              step="0.5"
                                              min={0}
                                              max={advBasePts}
                                              value={advPts}
                                              onFocus={(ev) => ev.target.select()}
                                              onChange={(ev) => handleUpdateProjectAdvanceByPointsOrPct(item.studentId, activeProj, adv, parseFloat(ev.target.value) || 0, 'POINTS')}
                                              style={{ width: '74px', padding: '6px', textAlign: 'center', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 800, fontSize: '0.88rem' }}
                                            />
                                            <span style={{ fontSize: '0.7rem', color: '#6366f1', fontWeight: 700, textAlign: 'right' }}>
                                              Nota: {advGrade100} • {advPct}%
                                            </span>
                                          </div>
                                        ) : (
                                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                            <input
                                              type="number"
                                              step="0.1"
                                              min={0}
                                              max={adv.percentage}
                                              value={advPct}
                                              onFocus={(ev) => ev.target.select()}
                                              onChange={(ev) => handleUpdateProjectAdvanceByPointsOrPct(item.studentId, activeProj, adv, parseFloat(ev.target.value) || 0, 'PERCENTAGE')}
                                              style={{ width: '74px', padding: '6px', textAlign: 'center', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 800, fontSize: '0.88rem' }}
                                            />
                                            <span style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 700, textAlign: 'right' }}>
                                              Nota: {advGrade100} • {advPts}/{advBasePts} pts
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                                    {scoringInputMode === 'GRADE'
                                      ? 'Nota (0 - 100):'
                                      : scoringInputMode === 'POINTS'
                                        ? `Puntos (0 - ${totalPts} pts):`
                                        : `Porcentaje (0 - ${activeProj.percentage}%):`}
                                  </span>
                                  {scoringInputMode === 'GRADE' ? (
                                    <input
                                      type="number"
                                      step="0.5"
                                      min={0}
                                      max={100}
                                      value={projGrade100}
                                      onFocus={(ev) => ev.target.select()}
                                      onChange={(ev) => handleUpdateProjectByPointsOrPct(item.studentId, activeProj, parseFloat(ev.target.value) || 0, 'GRADE')}
                                      style={{ width: '84px', padding: '6px', textAlign: 'center', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 800, fontSize: '0.9rem' }}
                                    />
                                  ) : scoringInputMode === 'POINTS' ? (
                                    <input
                                      type="number"
                                      step="0.5"
                                      min={0}
                                      max={totalPts}
                                      value={ptsVal}
                                      onFocus={(ev) => ev.target.select()}
                                      onChange={(ev) => handleUpdateProjectByPointsOrPct(item.studentId, activeProj, parseFloat(ev.target.value) || 0, 'POINTS')}
                                      style={{ width: '84px', padding: '6px', textAlign: 'center', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 800, fontSize: '0.9rem' }}
                                    />
                                  ) : (
                                    <input
                                      type="number"
                                      step="0.1"
                                      min={0}
                                      max={activeProj.percentage}
                                      value={pctVal}
                                      onFocus={(ev) => ev.target.select()}
                                      onChange={(ev) => handleUpdateProjectByPointsOrPct(item.studentId, activeProj, parseFloat(ev.target.value) || 0, 'PERCENTAGE')}
                                      style={{ width: '84px', padding: '6px', textAlign: 'center', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 800, fontSize: '0.9rem' }}
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()
              ) : (
                /* VISTA TABLA COMPLETA CON SOPORTE DE AVANCES Y CÁLCULO AUTOMÁTICO */
                <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                    <thead style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                      <tr>
                        <th style={{ padding: '10px 14px' }}>#</th>
                        <th style={{ padding: '10px 14px', minWidth: '180px' }}>Estudiante</th>
                        {activeProjectDefinitions.map(p => {
                          const isAdv = p.gradingMode === 'ADVANCES' && (p.advances?.length || 0) > 0;
                          if (!isAdv) {
                            return (
                              <th key={p.id} style={{ padding: '10px', textAlign: 'center', minWidth: '170px', borderLeft: '1px solid var(--border-subtle)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                  <span style={{ fontWeight: 800 }}>{p.title}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProject(p.id, p.title)}
                                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                                    title="Eliminar este proyecto y liberar porcentaje"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                                <div style={{ fontSize: '0.72rem', color: '#6366f1', fontWeight: 800 }}>
                                  Nota Única • {p.percentage}% • {p.totalPoints || 100} pts
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openEditProjectModal(p)}
                                  style={{
                                    marginTop: '5px',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid rgba(99, 102, 241, 0.35)',
                                    background: 'rgba(99, 102, 241, 0.1)',
                                    color: '#4f46e5',
                                    fontSize: '0.68rem',
                                    fontWeight: 800,
                                    cursor: 'pointer'
                                  }}
                                >
                                  + Dividir en Avances
                                </button>
                              </th>
                            );
                          }

                          return (
                            <React.Fragment key={p.id}>
                              {(p.advances || []).map(adv => (
                                <th key={adv.id} style={{ padding: '10px 8px', textAlign: 'center', minWidth: '138px', borderLeft: '1px solid var(--border-subtle)', background: 'rgba(99, 102, 241, 0.04)' }}>
                                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                    {p.title}
                                  </div>
                                  <div style={{ fontWeight: 800, fontSize: '0.82rem', marginTop: '2px' }}>{adv.title}</div>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                                    Valor: {adv.percentage}% • {adv.totalPoints || 100} pts
                                  </div>
                                </th>
                              ))}
                              <th style={{ padding: '10px 8px', textAlign: 'center', minWidth: '155px', borderLeft: '1px dashed rgba(99, 102, 241, 0.4)', borderRight: '1px solid var(--border-subtle)', background: 'rgba(79, 70, 229, 0.09)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                                  <Layers size={13} color="#4f46e5" />
                                  <span style={{ fontWeight: 800, color: '#4f46e5' }}>{p.title}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProject(p.id, p.title)}
                                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                                    title="Eliminar este proyecto"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                                <div style={{ fontSize: '0.7rem', color: '#4f46e5', fontWeight: 800 }}>
                                  Total Auto ({p.percentage}%)
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openEditProjectModal(p)}
                                  style={{
                                    marginTop: '5px',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid rgba(79, 70, 229, 0.4)',
                                    background: 'rgba(79, 70, 229, 0.14)',
                                    color: '#4f46e5',
                                    fontSize: '0.68rem',
                                    fontWeight: 800,
                                    cursor: 'pointer'
                                  }}
                                >
                                  + Avances / Editar
                                </button>
                              </th>
                            </React.Fragment>
                          );
                        })}
                        <th style={{ padding: '10px', textAlign: 'center', fontWeight: 800, color: '#4f46e5' }}>Total Proyectos ({proyectosMaxWeight}%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredList.map((item, idx) => {
                        let excelColCounter = 0;
                        return (
                          <tr
                            key={item.studentId}
                            className={`grading-row ${activeGradingStudentId === item.studentId ? 'is-active-grading' : ''}`}
                            onMouseEnter={() => setActiveGradingStudentId(item.studentId)}
                            onClick={() => setActiveGradingStudentId(item.studentId)}
                            style={{ borderBottom: '1px solid var(--border-subtle)' }}
                          >
                            <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                            <td style={{ padding: '10px 14px', fontWeight: 700 }}>
                              {item.student.firstLastName} {item.student.firstName}
                            </td>

                            {activeProjectDefinitions.map(p => {
                              const pg = projectGrades.find(g => g.assignmentId === assignment.id && g.studentId === item.studentId && (g.projectId === p.id || g.projectNumber === p.number) && (g.periodId || 'I_PERIODO') === currentPeriodId);
                              const pctVal = pg ? pg.percentageEarned : 0;
                              const totalPts = p.totalPoints || 100;
                              const ptsVal = pg && pg.pointsEarned !== undefined
                                ? pg.pointsEarned
                                : p.percentage > 0
                                  ? Number(((pctVal / p.percentage) * totalPts).toFixed(1))
                                  : 0;
                              const projGrade100 = getGrade100(pctVal, p.percentage);
                              const isAdv = p.gradingMode === 'ADVANCES' && (p.advances?.length || 0) > 0;

                              if (!isAdv) {
                                const colIdx = excelColCounter++;
                                return (
                                  <td key={p.id} style={{ padding: '8px', textAlign: 'center', borderLeft: '1px solid var(--border-subtle)' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                      {scoringInputMode === 'GRADE' ? (
                                        <>
                                          <input
                                            type="number"
                                            step="0.5"
                                            max={100}
                                            min={0}
                                            value={projGrade100}
                                            data-excel-table="proyectos"
                                            data-row={idx}
                                            data-col={colIdx}
                                            onKeyDown={(ev) => handleExcelKeyDown(ev, idx, colIdx, filteredList.length, 'proyectos')}
                                            onFocus={(ev) => {
                                              setActiveGradingStudentId(item.studentId);
                                              ev.target.select();
                                            }}
                                            onChange={(ev) => handleUpdateProjectByPointsOrPct(item.studentId, p, parseFloat(ev.target.value) || 0, 'GRADE')}
                                            style={{ width: '75px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                          />
                                          <span style={{ fontSize: '0.68rem', color: '#6366f1', fontWeight: 700 }}>
                                            {ptsVal}/{totalPts} pts • {pctVal}%
                                          </span>
                                        </>
                                      ) : scoringInputMode === 'POINTS' ? (
                                        <>
                                          <input
                                            type="number"
                                            step="0.5"
                                            max={totalPts}
                                            min={0}
                                            value={ptsVal}
                                            data-excel-table="proyectos"
                                            data-row={idx}
                                            data-col={colIdx}
                                            onKeyDown={(ev) => handleExcelKeyDown(ev, idx, colIdx, filteredList.length, 'proyectos')}
                                            onFocus={(ev) => {
                                              setActiveGradingStudentId(item.studentId);
                                              ev.target.select();
                                            }}
                                            onChange={(ev) => handleUpdateProjectByPointsOrPct(item.studentId, p, parseFloat(ev.target.value) || 0, 'POINTS')}
                                            style={{ width: '75px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                          />
                                          <span style={{ fontSize: '0.68rem', color: '#6366f1', fontWeight: 700 }}>
                                            Nota: {projGrade100} • {pctVal}%
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <input
                                            type="number"
                                            step="0.1"
                                            max={p.percentage}
                                            min={0}
                                            value={pctVal}
                                            data-excel-table="proyectos"
                                            data-row={idx}
                                            data-col={colIdx}
                                            onKeyDown={(ev) => handleExcelKeyDown(ev, idx, colIdx, filteredList.length, 'proyectos')}
                                            onFocus={(ev) => {
                                              setActiveGradingStudentId(item.studentId);
                                              ev.target.select();
                                            }}
                                            onChange={(ev) => handleUpdateProjectByPointsOrPct(item.studentId, p, parseFloat(ev.target.value) || 0, 'PERCENTAGE')}
                                            style={{ width: '75px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                          />
                                          <span style={{ fontSize: '0.68rem', color: '#10b981', fontWeight: 700 }}>
                                            Nota: {projGrade100} • {ptsVal}/{totalPts} pts
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                );
                              }

                              return (
                                <React.Fragment key={p.id}>
                                  {(p.advances || []).map(adv => {
                                    const colIdx = excelColCounter++;
                                    const entry = pg?.advanceGrades?.[adv.id];
                                    const advPct = entry ? entry.percentageEarned : 0;
                                    const advBasePts = adv.totalPoints || 100;
                                    const advPts = entry && entry.pointsEarned !== undefined
                                      ? entry.pointsEarned
                                      : adv.percentage > 0
                                        ? Number(((advPct / adv.percentage) * advBasePts).toFixed(1))
                                        : 0;
                                    const advGrade100 = getGrade100(advPct, adv.percentage);

                                    return (
                                      <td key={adv.id} style={{ padding: '8px', textAlign: 'center', borderLeft: '1px solid var(--border-subtle)' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                          {scoringInputMode === 'GRADE' ? (
                                            <>
                                              <input
                                                type="number"
                                                step="0.5"
                                                max={100}
                                                min={0}
                                                value={advGrade100}
                                                data-excel-table="proyectos"
                                                data-row={idx}
                                                data-col={colIdx}
                                                onKeyDown={(ev) => handleExcelKeyDown(ev, idx, colIdx, filteredList.length, 'proyectos')}
                                                onFocus={(ev) => {
                                                  setActiveGradingStudentId(item.studentId);
                                                  ev.target.select();
                                                }}
                                                onChange={(ev) => handleUpdateProjectAdvanceByPointsOrPct(item.studentId, p, adv, parseFloat(ev.target.value) || 0, 'GRADE')}
                                                style={{ width: '72px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                              />
                                              <span style={{ fontSize: '0.66rem', color: '#6366f1', fontWeight: 700 }}>
                                                {advPts}/{advBasePts} pts • {advPct}%
                                              </span>
                                            </>
                                          ) : scoringInputMode === 'POINTS' ? (
                                            <>
                                              <input
                                                type="number"
                                                step="0.5"
                                                max={advBasePts}
                                                min={0}
                                                value={advPts}
                                                data-excel-table="proyectos"
                                                data-row={idx}
                                                data-col={colIdx}
                                                onKeyDown={(ev) => handleExcelKeyDown(ev, idx, colIdx, filteredList.length, 'proyectos')}
                                                onFocus={(ev) => {
                                                  setActiveGradingStudentId(item.studentId);
                                                  ev.target.select();
                                                }}
                                                onChange={(ev) => handleUpdateProjectAdvanceByPointsOrPct(item.studentId, p, adv, parseFloat(ev.target.value) || 0, 'POINTS')}
                                                style={{ width: '72px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                              />
                                              <span style={{ fontSize: '0.66rem', color: '#6366f1', fontWeight: 700 }}>
                                                Nota: {advGrade100} • {advPct}%
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <input
                                                type="number"
                                                step="0.1"
                                                max={adv.percentage}
                                                min={0}
                                                value={advPct}
                                                data-excel-table="proyectos"
                                                data-row={idx}
                                                data-col={colIdx}
                                                onKeyDown={(ev) => handleExcelKeyDown(ev, idx, colIdx, filteredList.length, 'proyectos')}
                                                onFocus={(ev) => {
                                                  setActiveGradingStudentId(item.studentId);
                                                  ev.target.select();
                                                }}
                                                onChange={(ev) => handleUpdateProjectAdvanceByPointsOrPct(item.studentId, p, adv, parseFloat(ev.target.value) || 0, 'PERCENTAGE')}
                                                style={{ width: '72px', padding: '4px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700 }}
                                              />
                                              <span style={{ fontSize: '0.66rem', color: '#10b981', fontWeight: 700 }}>
                                                Nota: {advGrade100} • {advPts}/{advBasePts} pts
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </td>
                                    );
                                  })}

                                  {/* Columna calculada automáticamente del Proyecto: % + Nota (0-100) + Puntos */}
                                  <td style={{ padding: '8px', textAlign: 'center', borderLeft: '1px dashed rgba(99, 102, 241, 0.4)', borderRight: '1px solid var(--border-subtle)', background: 'rgba(79, 70, 229, 0.05)' }}>
                                    <div style={{ fontWeight: 900, fontFamily: 'var(--font-mono)', color: '#4f46e5', fontSize: '0.88rem' }}>
                                      {pctVal}%
                                    </div>
                                    <div style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 800 }}>
                                      Nota: {projGrade100}
                                    </div>
                                    <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                                      {ptsVal} / {totalPts} pts
                                    </div>
                                  </td>
                                </React.Fragment>
                              );
                            })}

                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#4f46e5' }}>
                              {item.proyectosPts}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ========================================================
              TAB 7: PORTAFOLIO
             ======================================================== */}
          {activeTab === 'PORTAFOLIO' && isPortafolioEnabled && (
            <div className="glass-panel" style={{ padding: '24px' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '8px' }}>Portafolio de Evidencias</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Valor asignado: {config.rubrics.find(r => r.key === 'portafolio')?.percentage}%
              </p>
            </div>
          )}

          {/* ========================================================
              TAB 8: INDICADORES / PLANEAMIENTO (JUSTO ANTES DE EXPEDIENTE)
             ======================================================== */}
          {activeTab === 'INDICADORES' && (
            <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <BookOpen size={20} color="#8b5cf6" />
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                      Aprendizajes e Indicadores del Planeamiento Oficial
                    </h3>
                  </div>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Personaliza las áreas o habilidades según tu especialidad (Matemática, Ciencias, Idiomas, Talleres, etc.).
                  </p>
                </div>

                <button onClick={() => setShowAddIndicatorModal(true)} className="btn btn-primary btn-sm">
                  <Plus size={15} />
                  + Agregar Indicador de Planeamiento
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {indicators.map((ind) => (
                  <div
                    key={ind.id}
                    style={{
                      padding: '16px',
                      borderRadius: '12px',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 700 }}>
                          {ind.code}
                        </span>
                        {ind.skillArea && (
                          <span className="badge" style={{ background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', fontWeight: 700 }}>
                            {ind.skillArea}
                          </span>
                        )}
                      </div>

                      <button
                        onClick={() => handleDeleteIndicator(ind.id)}
                        className="btn btn-secondary btn-sm"
                        style={{ color: '#ef4444', padding: '4px 8px' }}
                        title="Eliminar este indicador"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                      {ind.description}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', marginTop: '6px' }}>
                      <div style={{ background: 'var(--bg-main)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#dc2626' }}>NIVEL INICIAL (1 pt - 25%)</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{ind.initialLevelDesc || 'Con apoyo básico'}</div>
                      </div>
                      <div style={{ background: 'var(--bg-main)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#d97706' }}>NIVEL INTERMEDIO (2 pts - 50%)</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{ind.intermediateLevelDesc || 'Autónomo con dudas menores'}</div>
                      </div>
                      <div style={{ background: 'var(--bg-main)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#16a34a' }}>NIVEL AVANZADO (3 pts - 100%)</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{ind.advancedLevelDesc || 'Dominio completo del aprendizaje'}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ========================================================
              TAB 9: EXPEDIENTE INDIVIDUAL CON REPORTE Y FILTRADO POR RUBRO
             ======================================================== */}
          {activeTab === 'INDIVIDUAL' && selectedStudentComputed && (
            <div className="individual-dossier-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 280px) 1fr', gap: '20px' }}>
              {/* Selector de Estudiante */}
              <div className="glass-panel no-print" style={{ padding: '16px', maxHeight: '78vh', overflowY: 'auto' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 800, marginBottom: '12px' }}>
                  Lista de Estudiantes:
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {students.map((st, idx) => (
                    <button
                      key={st.id}
                      onClick={() => setSelectedStudentId(st.id)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: `1px solid ${selectedStudentId === st.id ? 'var(--border-focus)' : 'var(--border-subtle)'}`,
                        background: selectedStudentId === st.id ? 'var(--bg-surface)' : 'transparent',
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontFamily: 'inherit'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-main)' }}>
                          {idx + 1}. {st.firstLastName} {st.firstName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          Céd: {st.idNumber}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Dossier y Reporte del Estudiante */}
              <div ref={dossierPrintRef} className="glass-panel dossier-print-container" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Header del Expediente */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="badge" style={{ background: '#4f46e5', color: 'white' }}>
                        Expediente Oficial de Calificaciones
                      </span>
                      <span className="badge" style={{ background: 'var(--bg-surface)' }}>
                        Sección {group.sectionCode}
                      </span>
                    </div>
                    <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '6px' }}>
                      {selectedStudentComputed.student.firstLastName} {selectedStudentComputed.student.secondLastName} {selectedStudentComputed.student.firstName}
                    </h2>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      Cédula: <strong>{selectedStudentComputed.student.idNumber}</strong> • Materia: {subject.name} • Institución: {institutionName}
                    </div>
                  </div>

                  {/* Acciones de exportación e impresión */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      onClick={handleExportSingleStudentExcel}
                      className="btn btn-secondary btn-sm no-print"
                      title="Descargar reporte en formato Excel"
                    >
                      <FileDown size={14} color="#10b981" />
                      Exportar Excel
                    </button>
                    <button
                      onClick={handleDownloadDossierPDF}
                      disabled={isDownloadingDossier}
                      className="btn btn-primary btn-sm no-print"
                      style={{
                        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        border: 'none',
                        color: '#ffffff',
                        fontWeight: 700,
                        cursor: isDownloadingDossier ? 'not-allowed' : 'pointer'
                      }}
                      title="Descargar boleta individual en formato PDF directamente a tu dispositivo"
                    >
                      {isDownloadingDossier ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                      {isDownloadingDossier ? 'Generando PDF...' : 'Descargar PDF'}
                    </button>
                    <button
                      onClick={handlePrintDossier}
                      className="btn btn-secondary btn-sm no-print"
                      title="Imprimir boleta desde el navegador"
                    >
                      <Printer size={14} />
                      Imprimir
                    </button>

                    <div style={{ textAlign: 'right', marginLeft: '12px' }}>
                      <div style={{ fontSize: '1.8rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: selectedStudentComputed.notaFinal >= config.passingGrade ? '#10b981' : '#ef4444' }}>
                        {selectedStudentComputed.notaFinal}
                      </div>
                      <span className="badge" style={{
                        background: selectedStudentComputed.condicion === 'Aprobado' ? 'var(--badge-present-bg)' : 'var(--badge-absent-bg)',
                        color: selectedStudentComputed.condicion === 'Aprobado' ? 'var(--badge-present-text)' : 'var(--badge-absent-text)'
                      }}>
                        {selectedStudentComputed.condicion}
                      </span>
                    </div>
                  </div>
                </div>

                {/* FILTRO DE VISTA INDIVIDUAL (Todos los rubros o solo uno en específico) */}
                <div className="no-print" style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'var(--bg-surface)',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  overflowX: 'auto'
                }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Filter size={13} /> Ver Detalle:
                  </span>
                  <button
                    onClick={() => setDossierMode('ALL')}
                    className={`btn btn-sm ${dossierMode === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                  >
                    Reporte Integral
                  </button>
                  <button
                    onClick={() => setDossierMode('ASISTENCIA')}
                    className={`btn btn-sm ${dossierMode === 'ASISTENCIA' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                  >
                    Solo Asistencia y Ausencias
                  </button>
                  <button
                    onClick={() => setDossierMode('COTIDIANO')}
                    className={`btn btn-sm ${dossierMode === 'COTIDIANO' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                  >
                    Solo Trabajo Cotidiano
                  </button>
                  <button
                    onClick={() => setDossierMode('TAREAS')}
                    className={`btn btn-sm ${dossierMode === 'TAREAS' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                  >
                    Solo Tareas
                  </button>
                  <button
                    onClick={() => setDossierMode('EVALUACIONES')}
                    className={`btn btn-sm ${dossierMode === 'EVALUACIONES' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                  >
                    Solo Evaluaciones
                  </button>
                  <button
                    onClick={() => setDossierMode('PROYECTOS')}
                    className={`btn btn-sm ${dossierMode === 'PROYECTOS' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                  >
                    Solo Proyectos
                  </button>
                </div>

                {/* Resumen de Tarjetas Métricas */}
                {(dossierMode === 'ALL' || dossierMode === 'ASISTENCIA' || dossierMode === 'COTIDIANO') && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
                    <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>ASISTENCIA (5%)</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#4f46e5', marginTop: '2px' }}>
                        {selectedStudentComputed.asistenciaPts}%
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {selectedStudentComputed.unexcusedAbsences} Injustificadas • {selectedStudentComputed.tardies} Tardías
                      </div>
                    </div>

                    <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>COTIDIANO (25%)</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#06b6d4', marginTop: '2px' }}>
                        {selectedStudentComputed.cotidianoPts}%
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {selectedStudentComputed.puntosCotidianoObtenidos} de {selectedStudentComputed.totalLessons} pts
                      </div>
                    </div>

                    <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>TAREAS (10%)</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#8b5cf6', marginTop: '2px' }}>
                        {selectedStudentComputed.tareasPts}%
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {selectedStudentComputed.tareasList.length} Tareas entregadas
                      </div>
                    </div>

                    <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>EVALUACIONES (45%)</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981', marginTop: '2px' }}>
                        {selectedStudentComputed.evaluacionesPts}%
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Pruebas comprensivas
                      </div>
                    </div>

                    <div style={{ background: 'var(--bg-surface)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>PROYECTOS (15%)</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f59e0b', marginTop: '2px' }}>
                        {selectedStudentComputed.proyectosPts}%
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Proyecto técnico final
                      </div>
                    </div>
                  </div>
                )}

                {/* VISTA 1: REPORTE INTEGRAL (TABLA GENERAL + CUADRO RESUMEN DE ASISTENCIA CON TOTALES) */}
                {dossierMode === 'ALL' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {/* TABLA GENERAL DE CALIFICACIONES DEL ESTUDIANTE */}
                    <div style={{ background: 'var(--bg-surface)', padding: '18px 20px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                      <h4 style={{ fontSize: '1rem', fontWeight: 800, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FileSpreadsheet size={18} color="#4f46e5" />
                        Tabla General de Calificaciones del Estudiante:
                      </h4>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
                        <thead style={{ background: 'var(--bg-main)', borderBottom: '2px solid var(--border-subtle)' }}>
                          <tr>
                            <th style={{ padding: '10px 14px' }}>Componente / Rubro</th>
                            <th style={{ padding: '10px', textAlign: 'center' }}>Valor Asignado (%)</th>
                            <th style={{ padding: '10px', textAlign: 'center' }}>Detalle / Puntuación Obtenida</th>
                            <th style={{ padding: '10px', textAlign: 'center' }}>Porcentaje Obtenido (%)</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '10px 14px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Target size={15} color="#06b6d4" /> Trabajo Cotidiano
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>{config.rubrics.find(r => r.key === 'cotidiano')?.percentage || 25}%</td>
                            <td style={{ padding: '10px', textAlign: 'center', color: 'var(--text-muted)' }}>
                              {selectedStudentComputed.puntosCotidianoObtenidos} de {selectedStudentComputed.totalLessons} pts acumulados
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#06b6d4', fontSize: '0.95rem' }}>
                              {selectedStudentComputed.cotidianoPts}%
                            </td>
                          </tr>

                          <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '10px 14px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <CheckSquare size={15} color="#8b5cf6" /> Tareas
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>{tareasMaxWeight}%</td>
                            <td style={{ padding: '10px', textAlign: 'center', color: 'var(--text-muted)' }}>
                              {(config.taskDefinitions || []).length} tareas asignadas en periodo
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#8b5cf6', fontSize: '0.95rem' }}>
                              {selectedStudentComputed.tareasPts}%
                            </td>
                          </tr>

                          <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '10px 14px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <FileText size={15} color="#10b981" /> Evaluaciones / Pruebas
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>{evaluacionesMaxWeight}%</td>
                            <td style={{ padding: '10px', textAlign: 'center', color: 'var(--text-muted)' }}>
                              {(config.examDefinitions || []).length} pruebas realizadas
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#10b981', fontSize: '0.95rem' }}>
                              {selectedStudentComputed.evaluacionesPts}%
                            </td>
                          </tr>

                          <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '10px 14px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <FolderGit2 size={15} color="#f59e0b" /> Proyectos
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>{proyectosMaxWeight}%</td>
                            <td style={{ padding: '10px', textAlign: 'center', color: 'var(--text-muted)' }}>
                              {(config.projectDefinitions || []).length} proyecto técnico evaluado
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#f59e0b', fontSize: '0.95rem' }}>
                              {selectedStudentComputed.proyectosPts}%
                            </td>
                          </tr>

                          {isPortafolioEnabled && (
                            <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '10px 14px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <FolderArchive size={15} /> Portafolio de Evidencias
                              </td>
                              <td style={{ padding: '10px', textAlign: 'center' }}>{config.rubrics.find(r => r.key === 'portafolio')?.percentage}%</td>
                              <td style={{ padding: '10px', textAlign: 'center', color: 'var(--text-muted)' }}>Evidencias del estudiante</td>
                              <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)', fontSize: '0.95rem' }}>
                                {selectedStudentComputed.portafolioPts}%
                              </td>
                            </tr>
                          )}

                          <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '10px 14px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <CalendarCheck size={15} color="#4f46e5" /> Asistencia
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>{config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5}%</td>
                            <td style={{ padding: '10px', textAlign: 'center', color: 'var(--text-muted)' }}>
                              Faltas equiv: {selectedStudentComputed.unexcusedAbsences + selectedStudentComputed.lessonEscapes + Math.floor(selectedStudentComputed.tardies / 2)} (AI: {selectedStudentComputed.unexcusedAbsences}, ESC: {selectedStudentComputed.lessonEscapes}, T: {selectedStudentComputed.tardies})
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#4f46e5', fontSize: '0.95rem' }}>
                              {selectedStudentComputed.asistenciaPts}%
                            </td>
                          </tr>
                        </tbody>
                        <tfoot style={{ background: 'var(--bg-main)', borderTop: '2px solid var(--border-subtle)' }}>
                          <tr>
                            <th style={{ padding: '12px 14px', fontWeight: 800, fontSize: '0.95rem' }}>PROMEDIO FINAL PONDERADO</th>
                            <th style={{ padding: '12px', textAlign: 'center', fontWeight: 800 }}>100%</th>
                            <th style={{ padding: '12px', textAlign: 'center' }}>
                              <span className="badge" style={{
                                background: selectedStudentComputed.condicion === 'Aprobado' ? 'var(--badge-present-bg)' : 'var(--badge-absent-bg)',
                                color: selectedStudentComputed.condicion === 'Aprobado' ? 'var(--badge-present-text)' : 'var(--badge-absent-text)',
                                fontWeight: 800
                              }}>
                                Condición: {selectedStudentComputed.condicion}
                              </span>
                            </th>
                            <th style={{ padding: '12px', textAlign: 'center', fontSize: '1.3rem', fontWeight: 900, fontFamily: 'var(--font-mono)', color: selectedStudentComputed.notaFinal >= config.passingGrade ? '#10b981' : '#ef4444' }}>
                              {selectedStudentComputed.notaFinal} / 100
                            </th>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* CUADRO COMO EN ASISTENCIA CON LAS CANTIDADES Y TOTALES DEL ESTUDIANTE */}
                    <div style={{ background: 'var(--bg-surface)', padding: '18px 20px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                        <h4 style={{ fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                          <CalendarCheck size={18} color="#4f46e5" />
                          Cuadro Resumen de Asistencia (Totales del Estudiante):
                        </h4>
                        <span className="badge" style={{ background: 'rgba(79, 70, 229, 0.12)', color: '#4f46e5', fontWeight: 800 }}>
                          Valor: {config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5}% de la nota final
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                        <div style={{ background: 'var(--bg-main)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>LECCIONES TOTALES</div>
                          <div style={{ fontSize: '1.35rem', fontWeight: 900, marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                            {selectedStudentComputed.totalLessons}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>impartidas en periodo</div>
                        </div>

                        <div style={{ background: 'var(--bg-main)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: 700 }}>PRESENTES</div>
                          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#16a34a', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                            {Math.max(0, selectedStudentComputed.totalLessons - (selectedStudentComputed.unexcusedAbsences + selectedStudentComputed.lessonEscapes))}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>lecciones asistidas</div>
                        </div>

                        <div style={{ background: 'var(--bg-main)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#dc2626', fontWeight: 700 }}>INJUSTIFICADAS (AI)</div>
                          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#dc2626', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                            {selectedStudentComputed.unexcusedAbsences}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>ausencias sin justificar</div>
                        </div>

                        <div style={{ background: 'var(--bg-main)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#d97706', fontWeight: 700 }}>ESCAPES (ESC)</div>
                          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#d97706', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                            {selectedStudentComputed.lessonEscapes}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>fugas o retiros</div>
                        </div>

                        <div style={{ background: 'var(--bg-main)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#4f46e5', fontWeight: 700 }}>TARDÍAS (T)</div>
                          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#4f46e5', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                            {selectedStudentComputed.tardies}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>2 tardías = 1 falta</div>
                        </div>

                        <div style={{ background: 'var(--bg-main)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 700 }}>JUSTIFICADAS (AJ)</div>
                          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#059669', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                            {selectedStudentComputed.excusedAbsences}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>con justificación válida</div>
                        </div>

                        <div style={{ background: 'rgba(79, 70, 229, 0.08)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(79, 70, 229, 0.25)', textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#4f46e5', fontWeight: 800 }}>% ASISTENCIA GANADO</div>
                          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#4f46e5', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                            {selectedStudentComputed.asistenciaPts}%
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            de {config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5}%
                          </div>
                        </div>
                      </div>

                      <div style={{ marginTop: '12px', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                        * <strong>Reglamento oficial MEP</strong>: Las ausencias justificadas (AJ) no rebajan puntaje. La pérdida de porcentaje se calcula como: Rebajo = {((config.rubrics.find(r => r.key === 'asistencia')?.percentage || 5) - selectedStudentComputed.asistenciaPts).toFixed(2)}%.
                      </div>
                    </div>

                    {/* BITÁCORA DE OBSERVACIONES PEDAGÓGICAS DE CLASE */}
                    <div style={{
                      marginTop: '20px',
                      background: 'var(--bg-main)',
                      borderRadius: '12px',
                      border: '1px solid var(--border-subtle)',
                      padding: '16px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                        <h4 style={{ fontSize: '0.95rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)' }}>
                          <MessageSquare size={16} color="#0891b2" />
                          Bitácora de Observaciones Pedagógicas y de Clase:
                        </h4>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {sessions.filter(s => {
                            const d = sessionDetails.find(dt => dt.sessionId === s.id && dt.studentId === selectedStudentId);
                            return d && d.observation && d.observation.trim().length > 0;
                          }).length} observación(es) registrada(s)
                        </span>
                      </div>

                      {(() => {
                        const studentObsSessions = sessions
                          .map(s => {
                            const d = sessionDetails.find(dt => dt.sessionId === s.id && dt.studentId === selectedStudentId);
                            return {
                              session: s,
                              detail: d,
                              observation: d?.observation?.trim() || ''
                            };
                          })
                          .filter(item => item.observation.length > 0)
                          .sort((a, b) => b.session.date.localeCompare(a.session.date));

                        if (studentObsSessions.length === 0) {
                          return (
                            <div style={{ padding: '14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem', background: 'var(--bg-card)', borderRadius: '8px', border: '1px dashed var(--border-subtle)' }}>
                              No hay observaciones de clase registradas para este estudiante en el periodo.
                            </div>
                          );
                        }

                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {studentObsSessions.map(item => {
                              const ind = indicators.find(i => i.id === item.session.indicatorId);
                              return (
                                <div key={item.session.id} style={{
                                  background: 'var(--bg-card)',
                                  border: '1px solid var(--border-subtle)',
                                  borderLeft: '4px solid #06b6d4',
                                  borderRadius: '8px',
                                  padding: '10px 14px'
                                }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', flexWrap: 'wrap', gap: '6px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <span style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-main)' }}>
                                        📅 {formatDateDMY(item.session.date)}
                                      </span>
                                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                        ({item.session.lessonsCount} lecc.)
                                      </span>
                                      {item.detail?.cotidianoLevel !== undefined && (
                                        <span className="badge" style={{
                                          fontSize: '0.7rem',
                                          background: item.detail.cotidianoLevel === 3 ? 'rgba(16, 185, 129, 0.12)' : item.detail.cotidianoLevel === 2 ? 'rgba(245, 158, 11, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                                          color: item.detail.cotidianoLevel === 3 ? '#16a34a' : item.detail.cotidianoLevel === 2 ? '#d97706' : '#dc2626'
                                        }}>
                                          Cotidiano Nivel {item.detail.cotidianoLevel}
                                        </span>
                                      )}
                                    </div>
                                    {ind && (
                                      <span style={{ fontSize: '0.72rem', color: '#6366f1', fontWeight: 600 }}>
                                        {ind.code} ({ind.skillArea})
                                      </span>
                                    )}
                                  </div>
                                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: '1.45', whiteSpace: 'pre-wrap' }}>
                                    {item.observation}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {/* VISTA 2: SOLO ASISTENCIA (DESGLOSE SESIÓN POR SESIÓN) */}
                {dossierMode === 'ASISTENCIA' && (
                  <div>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <CalendarCheck size={16} color="#4f46e5" />
                      Historial Detallado de Asistencias y Ausencias del Estudiante:
                    </h4>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                      <thead style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                        <tr>
                          <th style={{ padding: '8px' }}>Fecha</th>
                          <th style={{ padding: '8px' }}>Lecciones</th>
                          <th style={{ padding: '8px' }}>Estado Asistencia</th>
                          <th style={{ padding: '8px' }}>Tema Impartido</th>
                          <th style={{ padding: '8px' }}>Observación de Clase</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sessions.map(sess => {
                          const det = sessionDetails.find(d => d.sessionId === sess.id && d.studentId === selectedStudentId);
                          const att = det?.attendance || 'PRESENT';

                          return (
                            <tr key={sess.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '8px', fontWeight: 700 }}>{formatDateDMY(sess.date)}</td>
                              <td style={{ padding: '8px' }}>{sess.lessonsCount} lecciones</td>
                              <td style={{ padding: '8px' }}>
                                <span className="badge" style={{
                                  background: att === 'PRESENT' ? 'var(--badge-present-bg)' : att === 'UNEXCUSED_ABSENCE' ? 'var(--badge-absent-bg)' : att === 'TARDY' ? 'var(--badge-tardy-bg)' : 'var(--badge-excused-bg)',
                                  color: att === 'PRESENT' ? 'var(--badge-present-text)' : att === 'UNEXCUSED_ABSENCE' ? 'var(--badge-absent-text)' : att === 'TARDY' ? 'var(--badge-tardy-text)' : 'var(--badge-excused-text)'
                                }}>
                                  {att === 'PRESENT' ? 'Presente' : att === 'UNEXCUSED_ABSENCE' ? 'Ausencia Injustificada' : att === 'TARDY' ? 'Llegada Tardía' : att === 'LESSON_ESCAPE' ? 'Escape de Lección' : 'Ausencia Justificada'}
                                </span>
                              </td>
                              <td style={{ padding: '8px', color: 'var(--text-muted)' }}>{sess.topic || 'Clase regular'}</td>
                              <td style={{ padding: '8px', fontSize: '0.8rem' }}>
                                {det?.observation ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(6, 182, 212, 0.1)', color: '#0891b2', padding: '3px 8px', borderRadius: '6px', fontWeight: 600 }}>
                                    💬 {det.observation}
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--text-muted)' }}>—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* VISTA 3: SOLO TRABAJO COTIDIANO (DETALLE POR INDICADOR) */}
                {dossierMode === 'COTIDIANO' && (
                  <div>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Target size={16} color="#06b6d4" />
                      Historial de Desempeño Cotidiano por Indicador:
                    </h4>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                      <thead style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                        <tr>
                          <th style={{ padding: '8px' }}>Fecha</th>
                          <th style={{ padding: '8px' }}>Lecciones</th>
                          <th style={{ padding: '8px' }}>Indicador de Planeamiento</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Nivel de Desempeño</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Puntos Ganados</th>
                          <th style={{ padding: '8px' }}>Observación de Clase</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sessions.map(sess => {
                          const det = sessionDetails.find(d => d.sessionId === sess.id && d.studentId === selectedStudentId);
                          const lvl = det?.cotidianoLevel !== undefined ? det.cotidianoLevel : 3;
                          const ind = indicators.find(i => i.id === sess.indicatorId);
                          const factor = lvl === 3 ? 1.0 : lvl === 2 ? 0.5 : lvl === 1 ? 0.25 : 0;
                          const ptsGained = (sess.lessonsCount * factor).toFixed(2);

                          return (
                            <tr key={sess.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '8px', fontWeight: 700 }}>{formatDateDMY(sess.date)}</td>
                              <td style={{ padding: '8px' }}>{sess.lessonsCount} lecciones</td>
                              <td style={{ padding: '8px' }}>
                                {ind ? (
                                  <div>
                                    <span style={{ fontWeight: 700, color: '#4f46e5' }}>{ind.code} ({ind.skillArea}):</span> {ind.description}
                                  </div>
                                ) : (
                                  <span style={{ color: 'var(--text-muted)' }}>Desempeño general de clase</span>
                                )}
                              </td>
                              <td style={{ padding: '8px', textAlign: 'center' }}>
                                <span className="badge" style={{
                                  background: lvl === 3 ? 'rgba(16, 185, 129, 0.15)' : lvl === 2 ? 'rgba(245, 158, 11, 0.15)' : lvl === 1 ? 'rgba(239, 68, 68, 0.15)' : 'var(--bg-surface)',
                                  color: lvl === 3 ? '#10b981' : lvl === 2 ? '#d97706' : lvl === 1 ? '#dc2626' : 'var(--text-muted)'
                                }}>
                                  Nivel {lvl} ({lvl === 3 ? 'Avanzado 100%' : lvl === 2 ? 'Intermedio 50%' : lvl === 1 ? 'Inicial 25%' : '0%'})
                                </span>
                              </td>
                              <td style={{ padding: '8px', textAlign: 'center', fontWeight: 800, fontFamily: 'var(--font-mono)' }}>
                                {ptsGained} pts
                              </td>
                              <td style={{ padding: '8px', fontSize: '0.8rem' }}>
                                {det?.observation ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(6, 182, 212, 0.1)', color: '#0891b2', padding: '3px 8px', borderRadius: '6px', fontWeight: 600 }}>
                                    💬 {det.observation}
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--text-muted)' }}>—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* VISTA 4: SOLO TAREAS */}
                {dossierMode === 'TAREAS' && (
                  <div>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <CheckSquare size={16} color="#8b5cf6" />
                      Desglose de Tareas Realizadas:
                    </h4>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                      <thead style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                        <tr>
                          <th style={{ padding: '8px' }}>Tarea</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Valor Asignado</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Nota (Pts)</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Porcentaje Obtenido</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(config.taskDefinitions || []).map(t => {
                          const tg = taskGrades.find(g => g.assignmentId === assignment.id && g.studentId === selectedStudentId && (g.taskId === t.id || g.taskNumber === t.number));
                          const pct = tg ? tg.percentageEarned : 0;
                          const totalPts = t.totalPoints || 100;
                          const pts = tg && tg.pointsEarned !== undefined ? tg.pointsEarned : Number(((pct / t.percentage) * totalPts).toFixed(1));

                          return (
                            <tr key={t.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '8px', fontWeight: 700 }}>{t.title}</td>
                              <td style={{ padding: '8px', textAlign: 'center' }}>{t.percentage}%</td>
                              <td style={{ padding: '8px', textAlign: 'center', fontFamily: 'var(--font-mono)' }}>{pts} / {totalPts}</td>
                              <td style={{ padding: '8px', textAlign: 'center', fontWeight: 800, color: '#4f46e5', fontFamily: 'var(--font-mono)' }}>{pct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* VISTA 5: SOLO EVALUACIONES */}
                {dossierMode === 'EVALUACIONES' && (
                  <div>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <FileText size={16} color="#10b981" />
                      Desglose de Evaluaciones / Exámenes:
                    </h4>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                      <thead style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                        <tr>
                          <th style={{ padding: '8px' }}>Evaluación</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Valor Asignado</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Nota (Pts)</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Porcentaje Obtenido</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(config.examDefinitions || []).map(e => {
                          const eg = examGrades.find(g => g.assignmentId === assignment.id && g.studentId === selectedStudentId && (g.examId === e.id || g.examNumber === e.number));
                          const pct = eg ? eg.percentageEarned : 0;
                          const totalPts = e.totalPoints || 100;
                          const pts = eg && eg.pointsEarned !== undefined ? eg.pointsEarned : Number(((pct / e.percentage) * totalPts).toFixed(1));

                          return (
                            <tr key={e.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '8px', fontWeight: 700 }}>{e.title}</td>
                              <td style={{ padding: '8px', textAlign: 'center' }}>{e.percentage}%</td>
                              <td style={{ padding: '8px', textAlign: 'center', fontFamily: 'var(--font-mono)' }}>{pts} / {totalPts}</td>
                              <td style={{ padding: '8px', textAlign: 'center', fontWeight: 800, color: '#4f46e5', fontFamily: 'var(--font-mono)' }}>{pct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* VISTA 6: SOLO PROYECTOS */}
                {dossierMode === 'PROYECTOS' && (
                  <div>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <FolderGit2 size={16} color="#f59e0b" />
                      Desglose de Proyectos Técnicos:
                    </h4>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                      <thead style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                        <tr>
                          <th style={{ padding: '8px' }}>Proyecto</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Valor Asignado</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Nota (Pts)</th>
                          <th style={{ padding: '8px', textAlign: 'center' }}>Porcentaje Obtenido</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(config.projectDefinitions || []).map(p => {
                          const pg = projectGrades.find(g => g.assignmentId === assignment.id && g.studentId === selectedStudentId && (g.projectId === p.id || g.projectNumber === p.number));
                          const pct = pg ? pg.percentageEarned : 0;
                          const totalPts = p.totalPoints || 100;
                          const pts = pg && pg.pointsEarned !== undefined ? pg.pointsEarned : Number(((pct / p.percentage) * totalPts).toFixed(1));

                          return (
                            <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '8px', fontWeight: 700 }}>{p.title}</td>
                              <td style={{ padding: '8px', textAlign: 'center' }}>{p.percentage}%</td>
                              <td style={{ padding: '8px', textAlign: 'center', fontFamily: 'var(--font-mono)' }}>{pts} / {totalPts}</td>
                              <td style={{ padding: '8px', textAlign: 'center', fontWeight: 800, color: '#f59e0b', fontFamily: 'var(--font-mono)' }}>{pct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================
              TAB 10: ALERTAS EXCLUSIVAS DE ESTA SECCIÓN Y MATERIA
             ======================================================== */}
          {activeTab === 'ALERTAS' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {onOpenGroupAlerts && groupPendingAlertsCount > assignmentPendingAlertsCount && (
                <div
                  className="glass-panel no-print"
                  style={{
                    padding: '10px 14px',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                    border: '1px solid rgba(79, 70, 229, 0.25)',
                    background: 'rgba(79, 70, 229, 0.06)'
                  }}
                >
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-main)', fontWeight: 600 }}>
                    Esta vista muestra solo las alertas de <strong>{subject.name}</strong> en la <strong>Sección {group.sectionCode}</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenGroupAlerts}
                    className="btn btn-secondary btn-sm"
                    style={{ fontWeight: 700, fontSize: '0.78rem' }}
                  >
                    Ver todas las alertas de Secc. {group.sectionCode} ({groupPendingAlertsCount})
                  </button>
                </div>
              )}

              <ParentAlertsView
                key={assignment.id}
                institutionId={institutionId || group.institutionId}
                institutionName={institutionName}
                institutionLogoUrl={institutionLogoUrl}
                currentUser={
                  currentUser || {
                    id: assignment.teacherId,
                    name: teacherName,
                    email: '',
                    role: userRole || 'TEACHER',
                    institutionId: institutionId || group.institutionId
                  }
                }
                teachers={teachers}
                groups={[group]}
                subjects={[subject]}
                students={students}
                assignments={[assignment]}
                evaluationConfigs={[config]}
                sessions={sessions}
                sessionDetails={sessionDetails}
                taskGrades={taskGrades}
                examGrades={examGrades}
                projectGrades={projectGrades}
                portfolioGrades={portfolioGrades}
                initialGroupFilterId={group.id}
                scopedSubjectId={subject.id}
                externalAlertRules={institutionAlertRules}
                otherAlertsCount={Math.max(0, totalInstitutionPendingAlertsCount - assignmentPendingAlertsCount)}
                onViewAllAlerts={onOpenAllAlerts || onOpenGroupAlerts}
                onDataChanged={onDataChanged}
              />
            </div>
          )}
        </div>
      </div>

      {/* ========================================================
          MODALES DE APOYO
         ======================================================== */}

      {/* Modal para configurar fechas de inicio y finalización de los periodos */}
      {showPeriodDatesModal && (
        <PeriodDatesModal
          periods={periodConfigs}
          onClose={() => setShowPeriodDatesModal(false)}
          onSave={handleSavePeriodDates}
        />
      )}

      {/* MODAL FLOTANTE PERSONALIZADO DE CONFIRMACIÓN (Eliminar Tareas, Exámenes, Indicadores) */}
      {confirmModal && confirmModal.isOpen && (

        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 200,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{
            width: '100%',
            maxWidth: '440px',
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '50%',
                background: 'rgba(239, 68, 68, 0.15)',
                color: '#ef4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <AlertTriangle size={24} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {confirmModal.title}
                </h3>
              </div>
            </div>

            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
              {confirmModal.message}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <button onClick={() => setConfirmModal(null)} className="btn btn-secondary">
                Cancelar
              </button>
              <button onClick={confirmModal.onConfirm} className="btn btn-danger">
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para crear nueva fecha de clase */}
      {showAddSessionModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '520px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
              + Registrar Nueva Fecha de Clase
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Se agregará la fecha con el número de lecciones y su indicador de planeamiento asociado.
            </p>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Periodo Lectivo:
              </label>
              <select
                value={newSessionPeriodId}
                onChange={(e) => setNewSessionPeriodId(e.target.value as 'I_PERIODO' | 'II_PERIODO')}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontSize: '0.85rem', fontWeight: 700 }}
              >
                <option value="I_PERIODO">I Periodo</option>
                <option value="II_PERIODO">II Periodo</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Fecha de la Clase:
              </label>
              <input
                type="date"
                value={newSessionDate}
                onChange={(e) => setNewSessionDate(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Cantidad de Lecciones Impartidas:
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="Ej. 2"
                value={newSessionLessonsStr}
                onChange={(e) => {
                  const numOnly = e.target.value.replace(/[^0-9]/g, '');
                  setNewSessionLessonsStr(numOnly);
                }}
                onBlur={() => {
                  if (!newSessionLessonsStr || parseInt(newSessionLessonsStr) < 1) {
                    setNewSessionLessonsStr('2');
                  }
                }}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontWeight: 700 }}
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                Escribe directamente el número de lecciones con el teclado (ej. 2, 3 o 4).
              </span>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Indicador del Planeamiento que se Evaluará en Cotidiano:
              </label>
              <select
                value={newSessionIndicatorId}
                onChange={(e) => setNewSessionIndicatorId(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontSize: '0.82rem' }}
              >
                {indicators.map(ind => (
                  <option key={ind.id} value={ind.id}>
                    {ind.code} ({ind.skillArea}): {ind.description.substring(0, 55)}...
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Tema o Detalle Adicional (Opcional):
              </label>
              <input
                type="text"
                placeholder="Ej. Vocabulario técnico, Práctica de laboratorio..."
                value={newSessionTopic}
                onChange={(e) => setNewSessionTopic(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <button onClick={() => setShowAddSessionModal(false)} className="btn btn-secondary">
                Cancelar
              </button>
              <button onClick={handleCreateSession} className="btn btn-primary">
                Guardar e Iniciar Clase
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para crear nuevo indicador (Habilidad/Área MANUAL) */}
      {showAddIndicatorModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '600px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
              + Nuevo Indicador de Aprendizaje (Planeamiento)
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700 }}>Código:</label>
                <input
                  type="text"
                  placeholder="IND-01, MAT-1..."
                  value={newIndCode}
                  onChange={(e) => setNewIndCode(e.target.value)}
                  style={{ width: '100%', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700 }}>Habilidad / Área (Manual):</label>
                <input
                  type="text"
                  list="skillsList"
                  placeholder="Ej. Álgebra, Comprensión Lectora, Taller, Listening..."
                  value={newIndSkill}
                  onChange={(e) => setNewIndSkill(e.target.value)}
                  style={{ width: '100%', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
                />
                <datalist id="skillsList">
                  <option value="Comprensión Lectora" />
                  <option value="Expresión Escrita" />
                  <option value="Resolución de Problemas" />
                  <option value="Álgebra y Geometría" />
                  <option value="Indagación Científica" />
                  <option value="Procedimientos de Taller" />
                  <option value="Listening" />
                  <option value="Reading" />
                  <option value="Spoken Interaction" />
                  <option value="Writing" />
                </datalist>
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 700 }}>Descripción del Aprendizaje Esperado:</label>
              <textarea
                rows={2}
                placeholder="Ej. Aplica fórmulas y procedimientos para la resolución de situaciones del entorno..."
                value={newIndDesc}
                onChange={(e) => setNewIndDesc(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontSize: '0.85rem' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#dc2626' }}>Criterio Nivel Inicial (1 pt):</label>
              <input
                type="text"
                placeholder="Requiere apoyo sustancial..."
                value={newIndL1}
                onChange={(e) => setNewIndL1(e.target.value)}
                style={{ width: '100%', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontSize: '0.82rem' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#d97706' }}>Criterio Nivel Intermedio (2 pts):</label>
              <input
                type="text"
                placeholder="Logra el objetivo con asistencia moderada..."
                value={newIndL2}
                onChange={(e) => setNewIndL2(e.target.value)}
                style={{ width: '100%', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontSize: '0.82rem' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#16a34a' }}>Criterio Nivel Avanzado (3 pts):</label>
              <input
                type="text"
                placeholder="Domina el indicador con autonomía total..."
                value={newIndL3}
                onChange={(e) => setNewIndL3(e.target.value)}
                style={{ width: '100%', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontSize: '0.82rem' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <button onClick={() => setShowAddIndicatorModal(false)} className="btn btn-secondary">
                Cancelar
              </button>
              <button onClick={handleCreateIndicator} className="btn btn-primary">
                Guardar Indicador
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para agregar/editar sub-ítem con Valor Porcentual, Puntos Totales y (en Proyectos) Avances */}
      {showAddItemModal && (() => {
        const editingProj = editingProjectDefId
          ? (config.projectDefinitions || []).find(p => p.id === editingProjectDefId)
          : undefined;
        const maxRubric = showAddItemModal === 'TAREA'
          ? tareasMaxWeight
          : showAddItemModal === 'EVALUACION'
            ? evaluacionesMaxWeight
            : proyectosMaxWeight;
        const availableRubric = showAddItemModal === 'TAREA'
          ? tareasMaxWeight - tareasCurrentSum
          : showAddItemModal === 'EVALUACION'
            ? evaluacionesMaxWeight - evaluacionesCurrentSum
            : proyectosMaxWeight - (proyectosCurrentSum - (editingProj?.percentage || 0));
        const advancesPctSum = Number(
          newProjectAdvances.reduce((acc, a) => acc + (Number(a.percentage) || 0), 0).toFixed(2)
        );
        const advancesExceed = advancesPctSum > (Number(newItemPercentage) || 0) + 0.01;
        const advancesExact = Math.abs(advancesPctSum - (Number(newItemPercentage) || 0)) <= 0.01;

        return (
          <div className="modal-overlay" style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px'
          }}>
            <div className="glass-panel modal-content" style={{
              width: '100%',
              maxWidth: showAddItemModal === 'PROYECTO' && newProjectGradingMode === 'ADVANCES' ? '620px' : '500px',
              maxHeight: '92dvh',
              overflowY: 'auto',
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0 }}>
                  {editingProj
                    ? `Configurar ${editingProj.title}`
                    : `+ Agregar ${showAddItemModal === 'TAREA' ? 'Nueva Tarea' : showAddItemModal === 'EVALUACION' ? 'Nueva Evaluación' : 'Nuevo Proyecto'}`}
                </h3>
                <button
                  type="button"
                  onClick={() => { setShowAddItemModal(null); setEditingProjectDefId(null); }}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '6px', borderRadius: '8px' }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{
                padding: '10px 14px',
                borderRadius: '10px',
                background: 'rgba(79, 70, 229, 0.1)',
                border: '1px solid rgba(79, 70, 229, 0.25)',
                fontSize: '0.8rem',
                color: 'var(--text-main)'
              }}>
                Tope máximo del rubro: <strong>{maxRubric}%</strong> • Disponible:{' '}
                <strong style={{ color: '#10b981' }}>{Math.max(0, availableRubric).toFixed(2)}%</strong>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                  Nombre / Título:
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder={showAddItemModal === 'PROYECTO' ? 'Ej. Proyecto Integrador de Especialidad...' : 'Ej. Tarea 3: Síntesis de lectura...'}
                  value={newItemTitle}
                  onChange={(e) => setNewItemTitle(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    Valor Total (%):
                  </label>
                  <input
                    type="number"
                    className="input-field"
                    step="0.5"
                    min="0.5"
                    max={availableRubric}
                    value={newItemPercentage}
                    onChange={(e) => setNewItemPercentage(parseFloat(e.target.value) || 0)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontWeight: 700 }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    {showAddItemModal === 'PROYECTO' && newProjectGradingMode === 'ADVANCES' ? 'Base Nota Final (Pts):' : 'Puntos Totales / Base Nota:'}
                  </label>
                  <input
                    type="number"
                    className="input-field"
                    step="1"
                    min="1"
                    value={newItemTotalPoints}
                    onChange={(e) => setNewItemTotalPoints(parseInt(e.target.value) || 100)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontWeight: 700 }}
                  />
                </div>
              </div>

              {/* Exclusivo para PROYECTOS: elegir entre Nota Única o Dividido en Avances */}
              {showAddItemModal === 'PROYECTO' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 800, display: 'block', marginBottom: '6px' }}>
                      ¿Cómo deseas calificar este proyecto?
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => setNewProjectGradingMode('SINGLE')}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '12px',
                          border: newProjectGradingMode === 'SINGLE' ? '2px solid #4f46e5' : '1px solid var(--border-subtle)',
                          background: newProjectGradingMode === 'SINGLE' ? 'rgba(79, 70, 229, 0.12)' : 'var(--bg-surface)',
                          color: 'var(--text-main)',
                          textAlign: 'left',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: '0.84rem', color: newProjectGradingMode === 'SINGLE' ? '#4f46e5' : 'var(--text-main)' }}>
                          Nota Única
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                          Se asigna una sola calificación final al proyecto.
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setNewProjectGradingMode('ADVANCES');
                          if (newProjectAdvances.length === 0) {
                            setNewProjectAdvances(buildDefaultProjectAdvances(newItemPercentage, newItemTotalPoints));
                          }
                        }}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '12px',
                          border: newProjectGradingMode === 'ADVANCES' ? '2px solid #4f46e5' : '1px solid var(--border-subtle)',
                          background: newProjectGradingMode === 'ADVANCES' ? 'rgba(79, 70, 229, 0.12)' : 'var(--bg-surface)',
                          color: 'var(--text-main)',
                          textAlign: 'left',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: '0.84rem', color: newProjectGradingMode === 'ADVANCES' ? '#4f46e5' : 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <Layers size={14} /> Dividido en Avances
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                          Cada avance tiene su % y la nota del proyecto se calcula sola.
                        </div>
                      </button>
                    </div>
                  </div>

                  {newProjectGradingMode === 'ADVANCES' && (
                    <div style={{
                      padding: '12px',
                      borderRadius: '12px',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{
                          fontSize: '0.78rem',
                          fontWeight: 800,
                          color: advancesExceed ? '#ef4444' : advancesExact ? '#10b981' : '#d97706'
                        }}>
                          Suma de avances: {advancesPctSum}% / {newItemPercentage}%
                          {advancesExceed ? ' (Excede el valor del proyecto)' : advancesExact ? ' ✓ Completo' : ` (Faltan ${(newItemPercentage - advancesPctSum).toFixed(2)}%)`}
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={handleEqualSplitProjectAdvances}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                            title="Repartir el porcentaje del proyecto equitativamente entre todos los avances"
                          >
                            <Scale size={12} /> Repartir % igual
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const remainingAdvPct = Math.max(0.5, Number(((Number(newItemPercentage) || 0) - advancesPctSum).toFixed(2)));
                              setNewProjectAdvances(prev => [
                                ...prev,
                                {
                                  id: `adv-${Date.now()}-${prev.length + 1}`,
                                  number: prev.length + 1,
                                  title: `Avance ${prev.length + 1}`,
                                  percentage: remainingAdvPct,
                                  totalPoints: 100
                                }
                              ]);
                            }}
                            className="btn btn-primary btn-sm"
                            style={{ fontSize: '0.72rem', padding: '4px 9px' }}
                          >
                            <Plus size={12} /> Agregar Avance
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {newProjectAdvances.map((adv, aIdx) => (
                          <div
                            key={adv.id}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 82px 82px auto',
                              gap: '6px',
                              alignItems: 'center',
                              background: 'var(--bg-card-solid)',
                              padding: '8px',
                              borderRadius: '10px',
                              border: '1px solid var(--border-subtle)'
                            }}
                          >
                            <div>
                              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '2px' }}>Avance {aIdx + 1}</div>
                              <input
                                type="text"
                                value={adv.title}
                                onChange={(e) => setNewProjectAdvances(prev => prev.map(x => x.id === adv.id ? { ...x, title: e.target.value } : x))}
                                placeholder={`Avance ${aIdx + 1}`}
                                style={{ width: '100%', padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontSize: '0.82rem', fontWeight: 600 }}
                              />
                            </div>
                            <div>
                              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#6366f1', marginBottom: '2px' }}>Valor %</div>
                              <input
                                type="number"
                                step="0.5"
                                min="0.1"
                                value={adv.percentage}
                                onChange={(e) => setNewProjectAdvances(prev => prev.map(x => x.id === adv.id ? { ...x, percentage: parseFloat(e.target.value) || 0 } : x))}
                                style={{ width: '100%', padding: '6px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontSize: '0.82rem', fontWeight: 800 }}
                              />
                            </div>
                            <div>
                              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '2px' }}>Base Pts</div>
                              <input
                                type="number"
                                step="1"
                                min="1"
                                value={adv.totalPoints || 100}
                                onChange={(e) => setNewProjectAdvances(prev => prev.map(x => x.id === adv.id ? { ...x, totalPoints: parseInt(e.target.value) || 100 } : x))}
                                style={{ width: '100%', padding: '6px', textAlign: 'center', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', color: 'var(--text-main)', fontSize: '0.82rem', fontWeight: 700 }}
                              />
                            </div>
                            <button
                              type="button"
                              disabled={newProjectAdvances.length <= 1}
                              onClick={() => setNewProjectAdvances(prev => prev.filter(x => x.id !== adv.id))}
                              style={{
                                marginTop: '14px',
                                background: 'none',
                                border: 'none',
                                color: newProjectAdvances.length <= 1 ? 'var(--border-subtle)' : '#ef4444',
                                cursor: newProjectAdvances.length <= 1 ? 'not-allowed' : 'pointer',
                                padding: '6px'
                              }}
                              title="Quitar este avance"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
                {showAddItemModal === 'PROYECTO' && newProjectGradingMode === 'ADVANCES'
                  ? 'Al calificar cada avance (en puntos o %), la nota total del proyecto se irá sumando automáticamente en tiempo real.'
                  : 'Podrás calificar digitando la nota/puntos o digitando el porcentaje directo. El sistema convertirá el valor automáticamente.'}
              </p>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" onClick={() => { setShowAddItemModal(null); setEditingProjectDefId(null); }} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="button" onClick={handleAddSubItem} className="btn btn-primary" disabled={showAddItemModal === 'PROYECTO' && newProjectGradingMode === 'ADVANCES' && advancesExceed}>
                  {editingProj ? 'Guardar Cambios' : 'Guardar y Habilitar'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal para agregar estudiante individual con Hacienda / manual */}
      {showAddStudentModal && (
        <AddStudentModal
          groupId={group.id}
          existingStudents={students}
          onClose={() => setShowAddStudentModal(false)}
          onStudentAdded={() => {
            onDataChanged();
            setShowAddStudentModal(false);
          }}
        />
      )}

      {/* Modal para importar lista completa de estudiantes desde Excel (.xlsx/.xls) */}
      {showImportStudentsModal && (
        <ImportStudentsModal
          groupId={group.id}
          existingStudents={students}
          onClose={() => setShowImportStudentsModal(false)}
          onImportComplete={() => {
            onDataChanged();
            setShowImportStudentsModal(false);
          }}
        />
      )}

      {/* Modal para editar estudiante existente */}
      {editingStudent && (
        <EditStudentModal
          student={editingStudent}
          onClose={() => setEditingStudent(null)}
          onStudentUpdated={() => {
            onDataChanged();
            setEditingStudent(null);
          }}
        />
      )}

      {/* Modal para generar reportes oficiales en PDF (Individual y Grupal) */}
      {showPDFReportModal && (
        <PDFReportModal
          institutionName={institutionName}
          group={group}
          subject={subject}
          teacherName={teacherName}
          periodId={selectedPeriod === 'CONSOLIDADO_ANUAL' ? 'II_PERIODO' : selectedPeriod}
          periodName={selectedPeriod === 'CONSOLIDADO_ANUAL' ? 'Consolidado Anual' : selectedPeriod === 'I_PERIODO' ? 'I Periodo' : 'II Periodo'}
          selectedPeriodMode={selectedPeriod}
          students={students}
          config={config}
          sessions={sessions}
          sessionDetails={sessionDetails}
          taskGrades={taskGrades}
          examGrades={examGrades}
          projectGrades={projectGrades}
          portfolioGrades={portfolioGrades}
          initialStudentId={selectedStudentId}
          onClose={() => setShowPDFReportModal(false)}
        />
      )}

      {/* Modal para generar Reporte Oficial de Asistencia y Ausencias en PDF */}
      {showAttendancePDFModal && (
        <AttendancePDFReportModal
          institutionName={institutionName}
          group={group}
          subject={subject}
          teacherName={teacherName}
          periodName={attendancePeriodFilter === 'ANUAL' ? 'Consolidado Anual' : attendancePeriodFilter === 'I_PERIODO' ? 'I Periodo' : 'II Periodo'}
          students={students}
          config={config}
          sessions={sessions}
          sessionDetails={sessionDetails}
          initialStudentId={selectedStudentId}
          onClose={() => setShowAttendancePDFModal(false)}
        />
      )}

      {/* Modal para exportar Reporte Oficial SEA / Plataformas MEP */}
      {showSeaReportModal && (
        <SeaReportModal
          isOpen={showSeaReportModal}
          onClose={() => setShowSeaReportModal(false)}
          institutionName={institutionName}
          group={group}
          subject={subject}
          teacherName={teacherName}
          records={annualConsolidatedStudents.map(a => {
            const g1 = p1Students.find(p => p.studentId === a.studentId);
            const g2 = p2Students.find(p => p.studentId === a.studentId);
            const totalExcused = (g1?.excusedAbsences || 0) + (g2?.excusedAbsences || 0);
            const totalUnexcused = (g1?.unexcusedAbsences || 0) + (g2?.unexcusedAbsences || 0);

            return {
              student: a.student,
              period1Grade: a.period1Grade,
              period2Grade: a.period2Grade,
              annualAverage: a.annualAverage,
              annualCondition: a.annualCondition,
              convocatoria1: a.convocatoria1,
              convocatoria2: a.convocatoria2,
              finalCondition: a.finalCondition,
              faltasJustificadas: totalExcused,
              faltasInjustificadas: totalUnexcused
            };
          })}
        />
      )}

      {/* Modal para Exportar Ausencias / Asistencia en Excel */}
      {showExportAttendanceModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '16px'
        }}>
          <div className="glass-panel" style={{
            width: '100%',
            maxWidth: '520px',
            background: 'var(--bg-main)',
            borderRadius: '16px',
            border: '1px solid var(--border-subtle)',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column'
          }}>
            {/* Header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-surface)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#10b981'
                }}>
                  <FileSpreadsheet size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>Exportar Registro de Ausencias</h3>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
                    Sección {group.sectionCode} • {subject.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowExportAttendanceModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Opciones */}
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Opción 1: Reporte Grupal */}
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '12px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>1. Reporte Grupal de la Sección</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Nómina completa ({students.length} estudiantes) con % asistencia, desglose de ausencias (AI, ESC, T, AJ) y fecha por fecha.
                  </div>
                </div>
                <button
                  onClick={() => {
                    handleExportAttendanceGroupExcel();
                    setShowExportAttendanceModal(false);
                  }}
                  className="btn btn-primary"
                  style={{
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    fontWeight: 700,
                    width: '100%',
                    padding: '9px'
                  }}
                >
                  <Download size={15} />
                  Descargar Reporte Grupal (.xlsx)
                </button>
              </div>

              {/* Opción 2: Reporte Individual */}
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '12px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>2. Reporte Individual por Estudiante</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Expediente detallado de asistencia y ausencias de un estudiante específico.
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '4px', color: 'var(--text-muted)' }}>
                    Seleccione un Estudiante:
                  </label>
                  <select
                    value={exportAttendanceSelectedStudentId || students[0]?.id || ''}
                    onChange={(e) => setExportAttendanceSelectedStudentId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-main)',
                      color: 'var(--text-main)',
                      fontSize: '0.85rem'
                    }}
                  >
                    {students.map((st, i) => (
                      <option key={st.id} value={st.id}>
                        {i + 1}. {st.firstLastName} {st.secondLastName} {st.firstName} ({st.idNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={() => {
                    handleExportAttendanceSingleStudentExcel();
                    setShowExportAttendanceModal(false);
                  }}
                  className="btn btn-secondary"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    fontWeight: 700,
                    width: '100%',
                    padding: '9px',
                    borderColor: '#10b981',
                    color: '#10b981'
                  }}
                >
                  <Download size={15} />
                  Descargar Ficha Individual (.xlsx)
                </button>
              </div>
            </div>

            {/* Footer */}
            <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', background: 'var(--bg-surface)' }}>
              <button
                type="button"
                onClick={() => setShowExportAttendanceModal(false)}
                className="btn btn-secondary btn-sm"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Impresión Masiva de Boletines */}
      {showBatchBulletinsModal && (
        <BatchBulletinsModal
          institutionName={institutionName}
          group={group}
          subject={subject}
          teacherName={teacherName}
          students={students}
          allSubjects={[subject]}
          allAssignments={[assignment]}
          allConfigs={[config]}
          allSessions={sessions}
          allSessionDetails={sessionDetails}
          allTaskGrades={taskGrades}
          allExamGrades={examGrades}
          allProjectGrades={projectGrades}
          allPortfolioGrades={portfolioGrades}
          initialPeriod={selectedPeriod === 'CONSOLIDADO_ANUAL' ? 'ANUAL' : selectedPeriod}
          onClose={() => setShowBatchBulletinsModal(false)}
        />
      )}

      {/* Modal de Faltas y Boletas de Conducta MEP */}
      {conductModalStudent && (
        <ConductIncidentsModal
          student={conductModalStudent}
          group={group}
          currentSubject={subject}
          institutionName={institutionName}
          onClose={() => setConductModalStudent(null)}
          onDataChanged={onDataChanged}
        />
      )}

      {/* Modal de Observaciones de Clase por Estudiante */}
      {studentObservationModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.55)',
          backdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px'
        }}>
          <div className="glass-panel" style={{
            background: 'var(--bg-card-solid)',
            borderRadius: '16px',
            maxWidth: '540px',
            width: '100%',
            boxShadow: '0 20px 45px rgba(0,0,0,0.3)',
            border: '1px solid var(--border-subtle)',
            overflow: 'hidden'
          }}>
            {/* Header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              background: 'var(--bg-surface)'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '28px',
                    height: '28px',
                    borderRadius: '8px',
                    background: 'rgba(6, 182, 212, 0.15)',
                    color: '#0891b2'
                  }}>
                    <MessageSquare size={16} />
                  </span>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                    Observación de Clase
                  </h3>
                </div>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>
                  {studentObservationModal.studentName}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  📅 Fecha: <strong>{formatDateDMY(studentObservationModal.sessionDate)}</strong> ({studentObservationModal.lessonsCount} lecciones)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStudentObservationModal(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '4px',
                  borderRadius: '6px'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '20px' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '8px' }}>
                Frases rápidas (haz clic para agregar a la nota):
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
                {[
                  '⭐ Excelente participación y trabajo',
                  '⚠️ Trabajo incompleto durante la clase',
                  '📓 No presentó cuaderno o material',
                  '🔔 Llamada de atención / Distraído(a)',
                  '💡 Requiere refuerzo en el indicador',
                  '♿ Adecuación curricular aplicada',
                  '🏥 Indisposición médica / permiso de salida',
                  '⏱️ Llegada tardía justificada'
                ].map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setCurrentObservationText(prev => {
                        const trimmed = prev.trim();
                        if (!trimmed) return tag;
                        if (trimmed.includes(tag)) return trimmed;
                        return `${trimmed}. ${tag}`;
                      });
                    }}
                    style={{
                      fontSize: '0.73rem',
                      fontWeight: 600,
                      padding: '4px 8px',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: currentObservationText.includes(tag) ? 'rgba(6, 182, 212, 0.15)' : 'var(--bg-main)',
                      color: currentObservationText.includes(tag) ? '#0891b2' : 'var(--text-main)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {tag}
                  </button>
                ))}
              </div>

              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px' }}>
                Detalle u observación escrita:
              </label>
              <textarea
                rows={4}
                value={currentObservationText}
                onChange={(e) => setCurrentObservationText(e.target.value)}
                placeholder="Escriba aquí los detalles cualitativos del desempeño, trabajo en clase, conducta o justificación del estudiante..."
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-main)',
                  color: 'var(--text-main)',
                  fontSize: '0.85rem',
                  lineHeight: '1.45',
                  boxSizing: 'border-box',
                  resize: 'vertical'
                }}
                autoFocus
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                  Visible en la bitácora del estudiante y su expediente individual.
                </span>
                {currentObservationText && (
                  <button
                    type="button"
                    onClick={() => setCurrentObservationText('')}
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--text-muted)',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textDecoration: 'underline'
                    }}
                  >
                    Limpiar texto
                  </button>
                )}
              </div>
            </div>

            {/* Footer */}
            <div style={{
              padding: '14px 20px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-surface)'
            }}>
              {studentObservationModal.initialObservation ? (
                <button
                  type="button"
                  onClick={async () => {
                    await handleUpdateSessionDetail(studentObservationModal.sessionId, studentObservationModal.studentId, { observation: '' });
                    setStudentObservationModal(null);
                  }}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    color: '#dc2626',
                    background: 'rgba(220, 38, 38, 0.08)',
                    border: '1px solid rgba(220, 38, 38, 0.25)',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Trash2 size={13} />
                  Eliminar nota
                </button>
              ) : <div />}

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setStudentObservationModal(null)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await handleUpdateSessionDetail(studentObservationModal.sessionId, studentObservationModal.studentId, { observation: currentObservationText.trim() });
                    setStudentObservationModal(null);
                  }}
                  className="btn btn-primary btn-sm"
                  style={{
                    background: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
                    border: 'none',
                    color: '#ffffff',
                    fontWeight: 700
                  }}
                >
                  Guardar Observación
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Personalizado de Confirmación */}
      {confirmModal && confirmModal.isOpen && (
        <ConfirmModal
          isOpen={confirmModal.isOpen}
          title={confirmModal.title}
          message={confirmModal.message}
          type="danger"
          confirmText="Eliminar Definitivamente"
          cancelText="Cancelar"
          onConfirm={() => {
            confirmModal.onConfirm();
            setConfirmModal(null);
          }}
          onClose={() => setConfirmModal(null)}
        />
      )}
    </div>
  );
};
