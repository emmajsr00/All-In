import type {
  ClassSession,
  ConductIncident,
  EvaluationConfig,
  ExamGrade,
  Group,
  ParentAlertAutoRules,
  ParentAlertCategory,
  ParentAlertPriority,
  PortfolioGrade,
  ProjectGrade,
  SessionStudentDetail,
  Student,
  Subject,
  TaskGrade,
  TeacherAssignment,
  User
} from '../types';
import { computeMEPStudentGrades } from './gradeCalculations';
import { formatDateDMY } from './dateUtils';

export interface AlertBaselineSnapshot {
  unexcused?: number;
  escapes?: number;
  tardies?: number;
  count?: number;
}

export interface SuggestedAlertItem {
  id: string;
  signature: string; // Cambia cada vez que aumenta la acumulación (ej. 3 -> 4 ausencias) para reactivar alertas descartadas
  baselineSnapshot?: AlertBaselineSnapshot; // Conteo real en el momento del envío para reiniciar el bloque del estudiante
  student: Student;
  group: Group;
  subject?: Subject;
  teacherName: string;
  teacherEmail?: string;
  category: ParentAlertCategory;
  priority: ParentAlertPriority;
  title: string;
  reasonBadge: string;
  suggestedMessage: string;
}

export const DEFAULT_ALERT_RULES: ParentAlertAutoRules = {
  absences: { enabled: false, minUnexcused: 3, alertOnEscape: true, minTardies: 0 },
  lowCotidiano: { enabled: false, maxLevel: 1, minLowCount: 3 },
  missingTasks: { enabled: false, minMissingCount: 1 },
  lowExams: { enabled: false, mode: 'BELOW_MIN', minScore100: 65 },
  lowAverage: { enabled: false, minGrade: 70, requireExamAndTask: true, scope: 'BOTH' },
  conduct: { enabled: false, level: 'GRAVE_OR_HIGHER' },
  channels: {
    whatsappEnabled: true,
    emailEnabled: true,
    countryCode: '506',
    ccEmail: ''
  },
  dismissedSignals: {},
  sentBaselines: {}
};

export function mergeAlertRules(saved?: ParentAlertAutoRules, fallbackInstitutionEmail = ''): ParentAlertAutoRules {
  if (!saved) {
    return {
      ...DEFAULT_ALERT_RULES,
      channels: {
        ...DEFAULT_ALERT_RULES.channels!,
        ccEmail: fallbackInstitutionEmail
      },
      dismissedSignals: {},
      sentBaselines: {}
    };
  }
  return {
    absences: { ...DEFAULT_ALERT_RULES.absences, ...(saved.absences || {}) },
    lowCotidiano: {
      ...DEFAULT_ALERT_RULES.lowCotidiano,
      ...(saved.lowCotidiano || {}),
      minLowCount: Math.max(1, Number(saved.lowCotidiano?.minLowCount ?? 1))
    },
    missingTasks: { ...DEFAULT_ALERT_RULES.missingTasks, ...(saved.missingTasks || {}) },
    lowExams: {
      ...DEFAULT_ALERT_RULES.lowExams,
      ...(saved.lowExams || {}),
      mode: saved.lowExams?.mode || 'BELOW_MIN'
    },
    lowAverage: {
      ...DEFAULT_ALERT_RULES.lowAverage,
      ...(saved.lowAverage || {}),
      requireExamAndTask: saved.lowAverage?.requireExamAndTask !== false,
      scope: saved.lowAverage?.scope || 'BOTH'
    },
    conduct: { ...DEFAULT_ALERT_RULES.conduct, ...(saved.conduct || {}) },
    channels: {
      ...DEFAULT_ALERT_RULES.channels!,
      ...(saved.channels || {}),
      ccEmail: saved.channels?.ccEmail?.trim() || fallbackInstitutionEmail
    },
    dismissedSignals: { ...(saved.dismissedSignals || {}) },
    sentBaselines: { ...(saved.sentBaselines || {}) }
  };
}

export function countActiveAlertRules(rules: ParentAlertAutoRules): number {
  let count = 0;
  if (rules.absences.enabled) count++;
  if (rules.lowCotidiano.enabled) count++;
  if (rules.missingTasks.enabled) count++;
  if (rules.lowExams.enabled) count++;
  if (rules.lowAverage.enabled) count++;
  if (rules.conduct.enabled) count++;
  return count;
}

export interface ComputeAlertsInput {
  institutionName: string;
  alertRules: ParentAlertAutoRules;
  currentUser: User;
  teachers: User[];
  groups: Group[];
  subjects: Subject[];
  students: Student[];
  assignments: TeacherAssignment[];
  evaluationConfigs: EvaluationConfig[];
  sessions: ClassSession[];
  sessionDetails: SessionStudentDetail[];
  taskGrades: TaskGrade[];
  examGrades: ExamGrade[];
  projectGrades: ProjectGrade[];
  portfolioGrades: PortfolioGrade[];
  conductIncidents?: ConductIncident[];
  /** Si true (default), oculta alertas descartadas/ya enviadas cuya firma no ha cambiado */
  excludeDismissed?: boolean;
}

/**
 * Calcula la proyección porcentual (0-100) de un periodo en función de los rubros
 * que realmente ya tienen evaluación registrada en ese periodo.
 */
function computePeriodProjection(
  st: Student,
  cfg: EvaluationConfig,
  periodId: 'I_PERIODO' | 'II_PERIODO',
  allAsgSessions: ClassSession[],
  sessionDetails: SessionStudentDetail[],
  allAsgTasks: TaskGrade[],
  allAsgExams: ExamGrade[],
  allAsgProjects: ProjectGrade[],
  allAsgPortfolios: PortfolioGrade[]
) {
  const pSessions = allAsgSessions.filter(s => (s.periodId || 'I_PERIODO') === periodId);
  const pTasks = allAsgTasks.filter(t => (t.periodId || 'I_PERIODO') === periodId);
  const pExams = allAsgExams.filter(e => (e.periodId || 'I_PERIODO') === periodId);
  const pProjects = allAsgProjects.filter(p => (p.periodId || 'I_PERIODO') === periodId);
  const pPortfolios = allAsgPortfolios.filter(pf => (pf.periodId || 'I_PERIODO') === periodId);

  const stTaskCount = pTasks.filter(t => t.studentId === st.id).length;
  const stExamCount = pExams.filter(e => e.studentId === st.id).length;

  const calc = computeMEPStudentGrades(st, cfg, pSessions, sessionDetails, pTasks, pExams, pProjects, pPortfolios);

  // Calcular cuánto porcentaje total de la materia se ha evaluado hasta el momento en este periodo
  let evaluatedWeight = 0;
  const asisRubric = cfg.rubrics.find(r => r.key === 'asistencia');
  const cotRubric = cfg.rubrics.find(r => r.key === 'cotidiano');
  const tarRubric = cfg.rubrics.find(r => r.key === 'tareas');
  const evaRubric = cfg.rubrics.find(r => r.key === 'evaluaciones');
  const proRubric = cfg.rubrics.find(r => r.key === 'proyectos');
  const porRubric = cfg.rubrics.find(r => r.key === 'portafolio');

  if (pSessions.length > 0) {
    if (asisRubric?.enabled) evaluatedWeight += asisRubric.percentage;
    if (cotRubric?.enabled) evaluatedWeight += cotRubric.percentage;
  }

  if (tarRubric?.enabled) {
    const gradedDefs = (cfg.taskDefinitions || []).filter(
      td => (td.periodId || 'I_PERIODO') === periodId && pTasks.some(g => g.taskId === td.id)
    );
    const sumTaskWeight = gradedDefs.reduce((acc, d) => acc + (Number(d.percentage) || 0), 0);
    evaluatedWeight += Math.min(tarRubric.percentage, sumTaskWeight);
  }

  if (evaRubric?.enabled) {
    const gradedDefs = (cfg.examDefinitions || []).filter(
      ed => (ed.periodId || 'I_PERIODO') === periodId && pExams.some(g => g.examId === ed.id)
    );
    const sumExamWeight = gradedDefs.reduce((acc, d) => acc + (Number(d.percentage) || 0), 0);
    evaluatedWeight += Math.min(evaRubric.percentage, sumExamWeight);
  }

  if (proRubric?.enabled) {
    const gradedDefs = (cfg.projectDefinitions || []).filter(
      pd => (pd.periodId || 'I_PERIODO') === periodId && pProjects.some(g => g.projectId === pd.id)
    );
    const sumProjWeight = gradedDefs.reduce((acc, d) => acc + (Number(d.percentage) || 0), 0);
    evaluatedWeight += Math.min(proRubric.percentage, sumProjWeight);
  }

  if (porRubric?.enabled && pPortfolios.some(pf => pf.studentId === st.id && pf.percentageEarned > 0)) {
    evaluatedWeight += porRubric.percentage;
  }

  const projected100 = evaluatedWeight > 0 ? Number(((calc.notaFinal / evaluatedWeight) * 100).toFixed(1)) : 0;

  return {
    notaFinal: calc.notaFinal,
    evaluatedWeight: Number(evaluatedWeight.toFixed(1)),
    projected100,
    hasTask: stTaskCount > 0,
    hasExam: stExamCount > 0
  };
}

export function computeSuggestedParentAlerts(input: ComputeAlertsInput): SuggestedAlertItem[] {
  const {
    institutionName,
    alertRules,
    currentUser,
    teachers,
    groups,
    subjects,
    students,
    assignments,
    evaluationConfigs,
    sessions,
    sessionDetails,
    taskGrades,
    examGrades,
    projectGrades,
    portfolioGrades,
    conductIncidents = [],
    excludeDismissed = true
  } = input;

  if (countActiveAlertRules(alertRules) === 0) return [];

  const dismissedMap = alertRules.dismissedSignals || {};
  const sentBaselines = alertRules.sentBaselines || {};
  const visibleGroupIds = new Set(groups.map(g => g.id));
  const visibleStudents = students.filter(s => visibleGroupIds.has(s.groupId));
  const list: SuggestedAlertItem[] = [];
  const seenKeys = new Set<string>();

  const pushIfActive = (item: SuggestedAlertItem) => {
    if (seenKeys.has(item.id)) return;
    seenKeys.add(item.id);
    if (excludeDismissed && dismissedMap[item.id] === item.signature) {
      return;
    }
    list.push(item);
  };

  assignments.forEach(asg => {
    if (!visibleGroupIds.has(asg.groupId)) return;
    const grp = groups.find(g => g.id === asg.groupId);
    if (!grp) return;
    const sub = subjects.find(s => s.id === asg.subjectId);
    const asgTeacher =
      teachers.find(t => t.id === asg.teacherId) ||
      (asg.teacherId === currentUser.id ? currentUser : undefined);
    const sourceTeacherName = asgTeacher?.name || currentUser.name;
    const sourceTeacherEmail = asgTeacher?.email || currentUser.email || '';
    const emailFooter = sourceTeacherEmail ? `\nCorreo docente: ${sourceTeacherEmail}` : '';

    const grpStudents = visibleStudents.filter(st => st.groupId === grp.id);
    const asgSessions = sessions.filter(s => s.assignmentId === asg.id);
    const sessIds = new Set(asgSessions.map(s => s.id));
    const cfg = evaluationConfigs.find(c => c.assignmentId === asg.id);
    const asgTaskGrades = taskGrades.filter(t => t.assignmentId === asg.id);
    const asgExamGrades = examGrades.filter(e => e.assignmentId === asg.id);
    const asgProjectGrades = projectGrades.filter(p => p.assignmentId === asg.id);
    const asgPortfolioGrades = portfolioGrades.filter(pf => pf.assignmentId === asg.id);

    const gradedTaskDefs = (cfg?.taskDefinitions || []).filter(td =>
      asgTaskGrades.some(tg => tg.taskId === td.id)
    );

    grpStudents.forEach(st => {
      const fullName = `${st.firstName} ${st.firstLastName} ${st.secondLastName || ''}`.trim();
      const greeting = st.guardianName
        ? `Estimado(a) ${st.guardianName}`
        : 'Estimado padre, madre o encargado(a)';
      const stDets = sessionDetails.filter(d => d.studentId === st.id && sessIds.has(d.sessionId));

      // 1. REGLA: AUSENCIAS / FUGAS / TARDÍAS (ACUMULABLES POR BLOQUE; AL ENVIAR SE REINICIA EL CONTADOR DEL ESTUDIANTE)
      if (alertRules.absences.enabled && asgSessions.length > 0) {
        const alertId = `ABS-${st.id}-${asg.subjectId}`;
        const unexcused = stDets.filter(d => d.attendance === 'UNEXCUSED_ABSENCE').length;
        const escapes = stDets.filter(d => d.attendance === 'LESSON_ESCAPE').length;
        const tardies = stDets.filter(d => d.attendance === 'TARDY').length;

        const base = sentBaselines[alertId];
        const baseU = base?.unexcused || 0;
        const baseE = base?.escapes || 0;
        const baseT = base?.tardies || 0;
        const hasPriorNotice = baseU > 0 || baseE > 0 || baseT > 0;

        const newUnexcused = Math.max(0, unexcused - baseU);
        const newEscapes = Math.max(0, escapes - baseE);
        const newTardies = Math.max(0, tardies - baseT);

        const hitUnexcused = alertRules.absences.minUnexcused > 0 && newUnexcused >= alertRules.absences.minUnexcused;
        const hitEscape = alertRules.absences.alertOnEscape && newEscapes >= 1;
        const hitTardies = alertRules.absences.minTardies > 0 && newTardies >= alertRules.absences.minTardies;

        if (hitUnexcused || hitEscape || hitTardies) {
          const parts: string[] = [];
          if (hasPriorNotice) {
            if (newUnexcused > 0) parts.push(`${newUnexcused} nueva(s) ausencia(s) injustificada(s) (${unexcused} en total)`);
            if (newEscapes > 0) parts.push(`${newEscapes} nueva(s) fuga(s) de lección (${escapes} en total)`);
            if (newTardies > 0) parts.push(`${newTardies} nueva(s) tardía(s) (${tardies} en total)`);
          } else {
            if (unexcused > 0) parts.push(`${unexcused} ausencia(s) injustificada(s)`);
            if (escapes > 0) parts.push(`${escapes} fuga(s) de lección`);
            if (tardies > 0) parts.push(`${tardies} tardía(s)`);
          }

          pushIfActive({
            id: alertId,
            signature: `u:${unexcused}|e:${escapes}|t:${tardies}|bu:${baseU}|be:${baseE}|bt:${baseT}`,
            baselineSnapshot: { unexcused, escapes, tardies },
            student: st,
            group: grp,
            subject: sub,
            teacherName: sourceTeacherName,
            teacherEmail: sourceTeacherEmail,
            category: 'ABSENCE',
            priority: hitEscape || newUnexcused >= alertRules.absences.minUnexcused + 2 ? 'HIGH' : 'MEDIUM',
            title: `Alerta de Asistencia — ${sub?.name || 'Asignatura'}`,
            reasonBadge: hasPriorNotice
              ? `Nuevo ciclo: ${parts.join(' • ')}`
              : `Acumulado: ${parts.join(' • ')}`,
            suggestedMessage: hasPriorNotice
              ? `${greeting}:\n\nLe informamos respetuosamente desde ${institutionName} que, desde nuestro último aviso enviado, el estudiante ${fullName} (Sección ${grp.sectionCode}) registra ${parts.join(', ')} en ${sub?.name || 'la asignatura'}.\n\nAgradecemos su pronta atención y respaldo para favorecer la asistencia regular.\n\nAtentamente,\n${sourceTeacherName}${emailFooter}`
              : `${greeting}:\n\nLe informamos respetuosamente desde ${institutionName} que el estudiante ${fullName} (Sección ${grp.sectionCode}) acumula ${parts.join(', ')} en ${sub?.name || 'la asignatura'}.\n\nAgradecemos su pronta atención y respaldo para favorecer la asistencia regular.\n\nAtentamente,\n${sourceTeacherName}${emailFooter}`
          });
        }
      }

      // 2. REGLA: TRABAJO COTIDIANO BAJO ACUMULABLE POR BLOQUE (AL ENVIAR SE REINICIA EL CONTADOR DEL ESTUDIANTE)
      if (alertRules.lowCotidiano.enabled && asgSessions.length > 0) {
        const alertId = `COT-${st.id}-${asg.subjectId}`;
        const minLowCount = Math.max(1, Number(alertRules.lowCotidiano.minLowCount ?? 1));
        const lowSessions = stDets
          .filter(d => {
            if (d.cotidianoLevel === 0 && d.attendance === 'EXCUSED_ABSENCE') return false;
            return d.cotidianoLevel <= alertRules.lowCotidiano.maxLevel;
          })
          .map(d => {
            const sObj = asgSessions.find(s => s.id === d.sessionId);
            return {
              sessionId: d.sessionId,
              date: sObj ? formatDateDMY(sObj.date) : 'Clase',
              level: d.cotidianoLevel
            };
          });

        const baseCount = sentBaselines[alertId]?.count || 0;
        const newLowCount = Math.max(0, lowSessions.length - baseCount);
        const hasPriorNotice = baseCount > 0;

        if (newLowCount >= minLowCount) {
          const relevantSessions = hasPriorNotice ? lowSessions.slice(baseCount) : lowSessions;
          const hasZero = relevantSessions.some(ls => ls.level === 0);
          const detailStr = relevantSessions
            .slice(0, 5)
            .map(ls => `${ls.date} (N${ls.level})`)
            .join(', ');
          const extra = relevantSessions.length > 5 ? ` y ${relevantSessions.length - 5} más` : '';

          pushIfActive({
            id: alertId,
            signature: `c:${lowSessions.length}|z:${lowSessions.filter(l => l.level === 0).length}|bc:${baseCount}`,
            baselineSnapshot: { count: lowSessions.length },
            student: st,
            group: grp,
            subject: sub,
            teacherName: sourceTeacherName,
            teacherEmail: sourceTeacherEmail,
            category: 'LOW_COTIDIANO',
            priority: hasZero || newLowCount >= minLowCount + 2 ? 'HIGH' : 'MEDIUM',
            title: `Alerta de Trabajo Cotidiano — ${sub?.name || 'Asignatura'}`,
            reasonBadge: hasPriorNotice
              ? `Nuevo ciclo: +${newLowCount} clases con nivel ≤ ${alertRules.lowCotidiano.maxLevel} (${lowSessions.length} total): ${detailStr}${extra}`
              : `Acumuló ${lowSessions.length} clases con nivel ≤ ${alertRules.lowCotidiano.maxLevel}: ${detailStr}${extra}`,
            suggestedMessage: hasPriorNotice
              ? `${greeting}:\n\nDesde ${institutionName} le comunicamos que, desde el último aviso enviado, el estudiante ${fullName} (Sección ${grp.sectionCode}) registra ${newLowCount} nueva(s) clase(s) con desempeño bajo en Trabajo Cotidiano (${lowSessions.length} en total) en ${sub?.name || 'la asignatura'}: ${detailStr}${extra}.\n\nAgradecemos conversar en el hogar sobre la participación y trabajo diario en aula.\n\nAtentamente,\n${sourceTeacherName}${emailFooter}`
              : `${greeting}:\n\nDesde ${institutionName} le comunicamos que el estudiante ${fullName} (Sección ${grp.sectionCode}) acumula ${lowSessions.length} clase(s) con desempeño bajo en Trabajo Cotidiano en ${sub?.name || 'la asignatura'} (${detailStr}${extra}).\n\nAgradecemos conversar en el hogar sobre la participación y trabajo diario en aula.\n\nAtentamente,\n${sourceTeacherName}${emailFooter}`
          });
        }
      }

      // 3. REGLA: TAREAS NO ENTREGADAS (ACUMULABLES POR BLOQUE; AL ENVIAR SE REINICIA EL CONTADOR DEL ESTUDIANTE)
      if (alertRules.missingTasks.enabled && gradedTaskDefs.length > 0) {
        const alertId = `TSK-${st.id}-${asg.subjectId}`;
        const missingTasksList = gradedTaskDefs.filter(td => {
          const tg = asgTaskGrades.find(g => g.studentId === st.id && g.taskId === td.id);
          if (!tg) return true;
          return tg.percentageEarned <= 0 && (tg.pointsEarned === undefined || tg.pointsEarned <= 0);
        });

        const baseCount = sentBaselines[alertId]?.count || 0;
        const newMissingCount = Math.max(0, missingTasksList.length - baseCount);
        const hasPriorNotice = baseCount > 0;

        if (newMissingCount >= alertRules.missingTasks.minMissingCount) {
          const relevantTasks = hasPriorNotice ? missingTasksList.slice(baseCount) : missingTasksList;
          const names = relevantTasks.map(t => t.title || `Tarea ${t.number}`).join(', ');
          pushIfActive({
            id: alertId,
            signature: `m:${missingTasksList.length}|ids:${missingTasksList.map(t => t.id).sort().join(',')}|bc:${baseCount}`,
            baselineSnapshot: { count: missingTasksList.length },
            student: st,
            group: grp,
            subject: sub,
            teacherName: sourceTeacherName,
            teacherEmail: sourceTeacherEmail,
            category: 'MISSING_TASK',
            priority: newMissingCount >= 2 ? 'HIGH' : 'MEDIUM',
            title: `Tareas sin Entregar — ${sub?.name || 'Asignatura'}`,
            reasonBadge: hasPriorNotice
              ? `Nuevo ciclo: +${newMissingCount} sin entregar (${missingTasksList.length} total): ${names}`
              : `Acumuló ${missingTasksList.length} sin entregar: ${names}`,
            suggestedMessage: hasPriorNotice
              ? `${greeting}:\n\nLe informamos desde ${institutionName} que, desde el último aviso enviado, el estudiante ${fullName} (Sección ${grp.sectionCode}) registra ${newMissingCount} nueva(s) tarea(s) sin entregar (${missingTasksList.length} en total) en ${sub?.name || 'la asignatura'}: ${names}.\n\nAgradecemos su apoyo en el hogar para dar seguimiento al cumplimiento de trabajos extraclase.\n\nAtentamente,\n${sourceTeacherName}${emailFooter}`
              : `${greeting}:\n\nLe informamos desde ${institutionName} que el estudiante ${fullName} (Sección ${grp.sectionCode}) acumula ${missingTasksList.length} tarea(s) sin entregar en ${sub?.name || 'la asignatura'}: ${names}.\n\nAgradecemos su apoyo en el hogar para dar seguimiento al cumplimiento de trabajos extraclase.\n\nAtentamente,\n${sourceTeacherName}${emailFooter}`
          });
        }
      }

      // 4. REGLA: EXÁMENES / EVALUACIONES (SOLO BAJAS O TODAS LAS CALIFICADAS)
      if (alertRules.lowExams.enabled && cfg && asgExamGrades.length > 0) {
        const examMode = alertRules.lowExams.mode || 'BELOW_MIN';
        const stExams = asgExamGrades.filter(eg => eg.studentId === st.id);
        const matchedExamDetails: { id: string; title: string; score100: number }[] = [];

        stExams.forEach(eg => {
          const examDef = cfg.examDefinitions.find(ed => ed.id === eg.examId);
          const score100 =
            examDef && examDef.percentage > 0
              ? Number(((eg.percentageEarned / examDef.percentage) * 100).toFixed(1))
              : Number(eg.percentageEarned.toFixed(1));

          if (examMode === 'ALL_GRADED' || score100 < alertRules.lowExams.minScore100) {
            matchedExamDetails.push({
              id: eg.examId,
              title: examDef?.title || `Evaluación ${eg.examNumber}`,
              score100
            });
          }
        });

        if (matchedExamDetails.length > 0) {
          const summary = matchedExamDetails.map(e => `${e.title}: ${e.score100}/100`).join(', ');
          const lowest = Math.min(...matchedExamDetails.map(e => e.score100));
          const isAllMode = examMode === 'ALL_GRADED';

          pushIfActive({
            id: `EXM-${st.id}-${asg.subjectId}`,
            signature: matchedExamDetails.map(e => `${e.id}:${e.score100}`).sort().join('|'),
            student: st,
            group: grp,
            subject: sub,
            teacherName: sourceTeacherName,
            teacherEmail: sourceTeacherEmail,
            category: 'LOW_EXAM',
            priority: lowest < 50 ? 'HIGH' : lowest < alertRules.lowExams.minScore100 ? 'MEDIUM' : 'LOW',
            title: isAllMode
              ? `Resultado de Evaluación — ${sub?.name || 'Asignatura'}`
              : `Alerta de Evaluación Baja — ${sub?.name || 'Asignatura'}`,
            reasonBadge: summary,
            suggestedMessage: isAllMode
              ? `${greeting}:\n\nDesde ${institutionName} le informamos el resultado obtenido por el estudiante ${fullName} (Sección ${grp.sectionCode}) en evaluación de ${sub?.name || 'la asignatura'}: ${summary}.\n\nQuedamos atentos para cualquier consulta.\n\nAtentamente,\n${sourceTeacherName}${emailFooter}`
              : `${greeting}:\n\nDesde ${institutionName} le comunicamos que el estudiante ${fullName} (Sección ${grp.sectionCode}) obtuvo una calificación baja en prueba/evaluación de ${sub?.name || 'la asignatura'} (${summary}).\n\nRecomendamos reforzar los contenidos evaluados y quedamos atentos para cualquier consulta.\n\nAtentamente,\n${sourceTeacherName}${emailFooter}`
          });
        }
      }

      // 5. REGLA: PROMEDIO GENERAL BAJO (PROYECCIÓN DE PERIODO O ANUAL, EXIGIENDO EXAMEN + TAREA SI ESTÁ ACTIVO)
      if (alertRules.lowAverage.enabled && cfg) {
        const requireExamAndTask = alertRules.lowAverage.requireExamAndTask !== false;
        const scope = alertRules.lowAverage.scope || 'BOTH';

        const p1 = computePeriodProjection(
          st,
          cfg,
          'I_PERIODO',
          asgSessions,
          sessionDetails,
          asgTaskGrades,
          asgExamGrades,
          asgProjectGrades,
          asgPortfolioGrades
        );
        const p2 = computePeriodProjection(
          st,
          cfg,
          'II_PERIODO',
          asgSessions,
          sessionDetails,
          asgTaskGrades,
          asgExamGrades,
          asgProjectGrades,
          asgPortfolioGrades
        );

        const p1Ready = p1.evaluatedWeight > 0 && (!requireExamAndTask || (p1.hasExam && p1.hasTask));
        const p2Ready = p2.evaluatedWeight > 0 && (!requireExamAndTask || (p2.hasExam && p2.hasTask));
        const anyReady = p1Ready || p2Ready;

        if (anyReady) {
          const p1Low = p1Ready && p1.projected100 < alertRules.lowAverage.minGrade;
          const p2Low = p2Ready && p2.projected100 < alertRules.lowAverage.minGrade;

          // Proyección anual (ponderada según pesos de periodo configurados)
          const p1Weight = cfg.periods?.find(p => p.periodId === 'I_PERIODO')?.weightPercentage ?? 50;
          const p2Weight = cfg.periods?.find(p => p.periodId === 'II_PERIODO')?.weightPercentage ?? 50;
          const hasBothPeriods = p1Ready && p2Ready;
          const annualProjected = hasBothPeriods
            ? Number((((p1.projected100 * p1Weight) + (p2.projected100 * p2Weight)) / (p1Weight + p2Weight || 100)).toFixed(1))
            : p2Ready
              ? p2.projected100
              : p1.projected100;
          const annualLow = annualProjected < alertRules.lowAverage.minGrade;

          const shouldAlert =
            (scope === 'PERIOD' && (p1Low || p2Low)) ||
            (scope === 'ANNUAL' && annualLow) ||
            (scope === 'BOTH' && (p1Low || p2Low || annualLow));

          if (shouldAlert) {
            const detailParts: string[] = [];
            if (p1Low) detailParts.push(`Proyección I Periodo: ${p1.projected100}/100 (${p1.evaluatedWeight}% evaluado)`);
            if (p2Low) detailParts.push(`Proyección II Periodo: ${p2.projected100}/100 (${p2.evaluatedWeight}% evaluado)`);
            if (hasBothPeriods && annualLow && scope !== 'PERIOD') {
              detailParts.push(`Proyección Anual: ${annualProjected}/100`);
            }
            const summaryText = detailParts.join(' • ') || `Proyección: ${annualProjected}/100`;

            pushIfActive({
              id: `AVG-${st.id}-${asg.subjectId}`,
              signature: `p1:${p1.projected100}/${p1.evaluatedWeight}|p2:${p2.projected100}/${p2.evaluatedWeight}`,
              student: st,
              group: grp,
              subject: sub,
              teacherName: sourceTeacherName,
              teacherEmail: sourceTeacherEmail,
              category: 'LOW_GRADE',
              priority: annualProjected < 55 ? 'HIGH' : 'MEDIUM',
              title: `Riesgo Académico / Promedio Proyectado — ${sub?.name || 'Asignatura'}`,
              reasonBadge: `${summaryText} (umbral < ${alertRules.lowAverage.minGrade})`,
              suggestedMessage: `${greeting}:\n\nDesde ${institutionName} le informamos que, según las evaluaciones y tareas registradas hasta la fecha en ${sub?.name || 'la asignatura'}, el estudiante ${fullName} (Sección ${grp.sectionCode}) proyecta un rendimiento por debajo del mínimo esperado (${summaryText}).\n\nSolicitamos su valioso acompañamiento y quedamos a disposición para coordinar apoyo académico.\n\nAtentamente,\n${sourceTeacherName}${emailFooter}`
            });
          }
        }
      }
    });
  });

  // 6. REGLA: CONDUCTA
  if (alertRules.conduct.enabled) {
    conductIncidents
      .filter(inc => {
        if (inc.notifiedGuardian) return false;
        if (alertRules.conduct.level === 'GRAVE_OR_HIGHER' && inc.faultLevel === 'LEVE') return false;
        return true;
      })
      .forEach(inc => {
        const st = visibleStudents.find(s => s.id === inc.studentId);
        const grp = groups.find(g => g.id === inc.groupId);
        if (!st || !grp) return;
        const fullName = `${st.firstName} ${st.firstLastName} ${st.secondLastName || ''}`.trim();
        const greeting = st.guardianName
          ? `Estimado(a) ${st.guardianName}`
          : 'Estimado padre, madre o encargado(a)';
        const incTeacher = teachers.find(t => t.id === inc.teacherId) || (inc.teacherId === currentUser.id ? currentUser : undefined);
        const incTeacherName = inc.teacherName || incTeacher?.name || currentUser.name;
        const incTeacherEmail = incTeacher?.email || currentUser.email || '';
        const incEmailFooter = incTeacherEmail ? `\nCorreo docente: ${incTeacherEmail}` : '';
        const incSub = inc.subjectId ? subjects.find(s => s.id === inc.subjectId) : undefined;

        pushIfActive({
          id: `COND-${inc.id}`,
          signature: `cond:${inc.id}:${inc.pointsDeducted}`,
          student: st,
          group: grp,
          subject: incSub,
          teacherName: incTeacherName,
          teacherEmail: incTeacherEmail,
          category: 'CONDUCT',
          priority: inc.faultLevel === 'MUY_GRAVE' ? 'HIGH' : 'MEDIUM',
          title: `Boleta de Conducta (${inc.faultLevel.replace('_', ' ')})`,
          reasonBadge: `Falta ${inc.faultLevel.replace('_', ' ')} (-${inc.pointsDeducted} pts) • ${formatDateDMY(inc.date)}`,
          suggestedMessage: `${greeting}:\n\nLe informamos respetuosamente desde ${institutionName} que el estudiante ${fullName} (Sección ${grp.sectionCode}) registró una boleta de conducta (${inc.faultLevel.replace('_', ' ')}, -${inc.pointsDeducted} pts) el ${formatDateDMY(inc.date)}.\n\nDescripción: ${inc.description}\n\nAgradecemos su atención y seguimiento en el hogar.\n\nAtentamente,\n${incTeacherName}${incEmailFooter}`
        });
      });
  }

  return list;
}
