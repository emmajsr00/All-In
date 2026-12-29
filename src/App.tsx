import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db, seedDatabaseIfEmpty } from './db';
import { logAuditEvent, setAuditActorContext } from './lib/auditLogger';
import { setOnCloudRefreshCallback } from './lib/supabaseSync';
import type {
  User,
  Institution,
  Group,
  Subject,
  TeacherAssignment,
  Student,
  EvaluationConfig,
  ScheduleItem,
  LearningIndicator,
  ClassSession,
  SessionStudentDetail,
  TaskGrade,
  ExamGrade,
  ProjectGrade,
  PortfolioGrade,
  ConductIncident,
  ParentAlert
} from './types';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { DirectorView } from './components/DirectorView';
import { GroupWorkspaceView } from './components/GroupWorkspaceView';
import { RubricsConfigModal } from './components/RubricsConfigModal';
import { ScheduleModal } from './components/ScheduleModal';
import { groupDaySchedulesIntoBlocks, findCurrentActiveBlock } from './utils/scheduleGrouping';
import { LoginView } from './components/LoginView';
import { DeveloperView } from './components/DeveloperView';
import { TeacherInstitutionHub } from './components/TeacherInstitutionHub';
import { TeacherSidebar, TeacherTab } from './components/TeacherSidebar';
import { AdminSidebar, DirectorTab, DeveloperTab } from './components/AdminSidebar';
import { ChalkboardLogoutOverlay } from './components/ChalkboardLogoutOverlay';
import { ChalkboardLoginOverlay } from './components/ChalkboardLoginOverlay';
import { appConfirm, notifyToast } from './lib/uiNotify';
import { mergeAlertRules, computeSuggestedParentAlerts } from './utils/alertEngine';

export const App: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('allin_theme') === 'dark';
  });

  // Auth State
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    return localStorage.getItem('allin_auth_user_id');
  });
  const [loginAnimUserName, setLoginAnimUserName] = useState<string | null>(null);
  const [logoutAnimUserName, setLogoutAnimUserName] = useState<string | null>(null);
  const [isDeveloperPanelActive, setIsDeveloperPanelActive] = useState<boolean>(() => {
    const saved = localStorage.getItem('allin_nav_dev_panel');
    return saved !== null ? saved === 'true' : true;
  });
  const [selectedDevInstitutionId, setSelectedDevInstitutionId] = useState<string | null>(() => {
    return localStorage.getItem('allin_nav_dev_inst_id');
  });

  // Teacher Workspace State (Sede elegida al entrar y pestaña activa)
  const [teacherSelectedInstitutionId, setTeacherSelectedInstitutionId] = useState<string | null>(() => {
    return localStorage.getItem('allin_teacher_active_inst_id') || sessionStorage.getItem('allin_teacher_active_inst_id');
  });
  const [teacherActiveTab, setTeacherActiveTab] = useState<TeacherTab>(() => {
    const saved = localStorage.getItem('allin_nav_teacher_tab') as TeacherTab | null;
    return saved && ['overview', 'sections', 'schedule', 'alerts', 'independent'].includes(saved) ? saved : 'overview';
  });
  const [directorActiveTab, setDirectorActiveTab] = useState<DirectorTab>(() => {
    const saved = localStorage.getItem('allin_nav_director_tab') as DirectorTab | null;
    return saved && ['ACADEMIC', 'SUPERVISION', 'STAFF', 'SCHEDULES', 'STUDENTS_REGISTRY', 'ALERTS'].includes(saved) ? saved : 'ACADEMIC';
  });
  const [developerActiveTab, setDeveloperActiveTab] = useState<DeveloperTab>(() => {
    const saved = localStorage.getItem('allin_nav_dev_tab') as DeveloperTab | null;
    return saved && ['INSTITUTIONS', 'USERS', 'MEMBERSHIPS', 'LOGS'].includes(saved) ? saved : 'INSTITUTIONS';
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('allin_sidebar_collapsed') === 'true';
  });
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 900px)').matches;
  });
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [manageInstitutionTrigger, setManageInstitutionTrigger] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 900px)');
    const handleChange = (e: MediaQueryListEvent) => {
      setIsMobileViewport(e.matches);
      if (!e.matches) setIsMobileDrawerOpen(false);
    };
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Core entities
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [allInstitutions, setAllInstitutions] = useState<Institution[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [evaluationConfigs, setEvaluationConfigs] = useState<EvaluationConfig[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);

  // Detailed grading records & Indicators
  const [indicators, setIndicators] = useState<LearningIndicator[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [sessionDetails, setSessionDetails] = useState<SessionStudentDetail[]>([]);
  const [taskGrades, setTaskGrades] = useState<TaskGrade[]>([]);
  const [examGrades, setExamGrades] = useState<ExamGrade[]>([]);
  const [projectGrades, setProjectGrades] = useState<ProjectGrade[]>([]);
  const [portfolioGrades, setPortfolioGrades] = useState<PortfolioGrade[]>([]);
  const [conductIncidents, setConductIncidents] = useState<ConductIncident[]>([]);
  const [parentAlerts, setParentAlerts] = useState<ParentAlert[]>([]);
  const seenAlertSignaturesRef = useRef<Set<string>>(new Set());
  const seenAlertsScopeKeyRef = useRef<string>('');

  // Navigation state: which assignment is currently open (null = dashboard)
  const [selectedAssignment, setSelectedAssignment] = useState<TeacherAssignment | null>(null);
  const [suggestedLessonsCount, setSuggestedLessonsCount] = useState<number | undefined>(undefined);
  const [liveClockTick, setLiveClockTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setLiveClockTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Modal states
  const [rubricsConfigAssignment, setRubricsConfigAssignment] = useState<TeacherAssignment | null>(null);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [alertsInitialGroupId, setAlertsInitialGroupId] = useState<string>('ALL');

  // Initialize DB and load data
  const loadAppData = async () => {
    await seedDatabaseIfEmpty();
    const persistedUserId = localStorage.getItem('allin_auth_user_id');
    setCurrentUserId(persistedUserId);
    const [u, inst, grps, subs, asgs, stds, configs, schs, inds, sess, dtl, tg, eg, pg, port, conds, pAlerts] = await Promise.all([
      db.users.toArray(),
      db.institutions.toArray(),
      db.groups.toArray(),
      db.subjects.toArray(),
      db.assignments.toArray(),
      db.students.toArray(),
      db.evaluationConfigs.toArray(),
      db.schedules.toArray(),
      db.indicators.toArray(),
      db.classSessions.toArray(),
      db.sessionDetails.toArray(),
      db.taskGrades.toArray(),
      db.examGrades.toArray(),
      db.projectGrades.toArray(),
      db.portfolioGrades.toArray(),
      db.conductIncidents.toArray(),
      db.parentAlerts.toArray()
    ]);

    setAllUsers(u);
    setAllInstitutions(inst);
    setGroups(grps);
    setSubjects(subs);
    setAssignments(asgs);
    setStudents(stds);
    setEvaluationConfigs(configs);
    setSchedules(schs);
    setIndicators(inds);
    setSessions(sess);
    setSessionDetails(dtl);
    setTaskGrades(tg);
    setExamGrades(eg);
    setProjectGrades(pg);
    setPortfolioGrades(port);
    setConductIncidents(conds);
    setParentAlerts(pAlerts);

    // Restaurar sección/asignación abierta si el usuario recargó la página
    const savedAsgId = localStorage.getItem('allin_nav_assignment_id');
    if (savedAsgId) {
      const matchedAsg = asgs.find(a => a.id === savedAsgId) || null;
      setSelectedAssignment(prev => prev || matchedAsg);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadAppData();
    setOnCloudRefreshCallback(() => {
      void loadAppData();
    });
    return () => {
      setOnCloudRefreshCallback(null);
    };
  }, []);

  // Theme effect + persistencia
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
    localStorage.setItem('allin_theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  // Persistir estado de navegación para que al recargar (F5) permanezca en la misma vista
  useEffect(() => {
    localStorage.setItem('allin_nav_dev_panel', String(isDeveloperPanelActive));
  }, [isDeveloperPanelActive]);

  useEffect(() => {
    if (selectedDevInstitutionId) {
      localStorage.setItem('allin_nav_dev_inst_id', selectedDevInstitutionId);
    } else {
      localStorage.removeItem('allin_nav_dev_inst_id');
    }
  }, [selectedDevInstitutionId]);

  useEffect(() => {
    if (teacherSelectedInstitutionId) {
      localStorage.setItem('allin_teacher_active_inst_id', teacherSelectedInstitutionId);
      sessionStorage.setItem('allin_teacher_active_inst_id', teacherSelectedInstitutionId);
    }
  }, [teacherSelectedInstitutionId]);

  useEffect(() => {
    localStorage.setItem('allin_nav_teacher_tab', teacherActiveTab);
  }, [teacherActiveTab]);

  useEffect(() => {
    localStorage.setItem('allin_nav_director_tab', directorActiveTab);
  }, [directorActiveTab]);

  useEffect(() => {
    localStorage.setItem('allin_nav_dev_tab', developerActiveTab);
  }, [developerActiveTab]);

  useEffect(() => {
    localStorage.setItem('allin_sidebar_collapsed', String(isSidebarCollapsed));
  }, [isSidebarCollapsed]);

  // Mantener sincronizado el actor activo en la consola de auditoría (incluye recargas F5 y cambio de sede)
  useEffect(() => {
    const activeU = currentUserId ? allUsers.find(u => u.id === currentUserId) || null : null;
    if (!activeU) {
      setAuditActorContext(null);
      return;
    }
    const instId = activeU.role === 'DEVELOPER' || activeU.role === 'SUPERADMIN'
      ? (isDeveloperPanelActive ? '' : (selectedDevInstitutionId || activeU.institutionId))
      : (teacherSelectedInstitutionId || activeU.institutionId);
    const activeInst = instId ? allInstitutions.find(i => i.id === instId) || null : null;
    setAuditActorContext(activeU, activeInst);
  }, [currentUserId, allUsers, allInstitutions, selectedDevInstitutionId, teacherSelectedInstitutionId, isDeveloperPanelActive]);

  const handleSelectAssignment = (asg: TeacherAssignment | null, lessonsCount?: number) => {
    setSelectedAssignment(asg);
    setSuggestedLessonsCount(lessonsCount);
    if (asg) {
      localStorage.setItem('allin_nav_assignment_id', asg.id);
    } else {
      localStorage.removeItem('allin_nav_assignment_id');
    }
  };

  const toggleTheme = () => setIsDarkMode(prev => !prev);

  const handleLogin = (user: User) => {
    const matchedInst = allInstitutions.find(i => i.id === user.institutionId) || null;
    setAuditActorContext(user, matchedInst);
    void logAuditEvent({
      action: 'LOGIN',
      entity: 'Sesión',
      summary: `Inició sesión (${user.role})`,
      actorOverride: {
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        institutionId: matchedInst?.id || user.institutionId || undefined,
        institutionName: matchedInst?.name
      }
    });
    setCurrentUserId(user.id);
    localStorage.setItem('allin_auth_user_id', user.id);
    localStorage.removeItem('allin_teacher_active_inst_id');
    sessionStorage.removeItem('allin_teacher_active_inst_id');
    localStorage.removeItem('allin_nav_assignment_id');
    localStorage.removeItem('allin_nav_dev_inst_id');
    setTeacherSelectedInstitutionId(null);
    setSelectedDevInstitutionId(null);
    setSelectedAssignment(null);
    setTeacherActiveTab('overview');
    setDirectorActiveTab('ACADEMIC');
    setDeveloperActiveTab('INSTITUTIONS');
    if (user.role === 'DEVELOPER') {
      setIsDeveloperPanelActive(true);
    } else {
      setIsDeveloperPanelActive(false);
    }

    // Mostrar animación escolar escribiendo "¡Bienvenido!" + nombre en la pizarra
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setLoginAnimUserName(user.name);
    window.setTimeout(() => {
      setLoginAnimUserName(null);
    }, prefersReduced ? 220 : 2650);
  };

  const handleLogout = async () => {
    if (logoutAnimUserName !== null) return;
    const confirmed = await appConfirm('¿Estás seguro de que deseas cerrar sesión?', {
      title: 'Cerrar Sesión',
      confirmLabel: 'Sí, cerrar sesión',
      cancelLabel: 'Cancelar',
      variant: 'warning'
    });
    if (!confirmed) return;

    const exitingUser = currentUserId ? allUsers.find(u => u.id === currentUserId) || null : null;
    if (exitingUser) {
      void logAuditEvent({
        action: 'LOGOUT',
        entity: 'Sesión',
        summary: `Cerró sesión (${exitingUser.role})`
      });
    }

    // Mostrar animación de "borrando la pizarra" antes de regresar al login
    setIsMobileDrawerOpen(false);
    setLogoutAnimUserName(exitingUser?.name || '');

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.setTimeout(() => {
      setAuditActorContext(null);
      setCurrentUserId(null);
      localStorage.removeItem('allin_auth_user_id');
      localStorage.removeItem('allin_teacher_active_inst_id');
      sessionStorage.removeItem('allin_teacher_active_inst_id');
      localStorage.removeItem('allin_nav_assignment_id');
      localStorage.removeItem('allin_nav_dev_inst_id');
      localStorage.removeItem('allin_nav_dev_panel');
      localStorage.removeItem('allin_nav_teacher_tab');
      localStorage.removeItem('allin_nav_director_tab');
      localStorage.removeItem('allin_nav_dev_tab');
      setTeacherSelectedInstitutionId(null);
      setSelectedDevInstitutionId(null);
      setSelectedAssignment(null);
      setIsDeveloperPanelActive(false);
      setLogoutAnimUserName(null);
    }, prefersReduced ? 220 : 2500);
  };

  // Cálculo en vivo de notificaciones de Alertas a Padres (para badge en menú + aviso flotante al dispararse una acumulación)
  const activeAlertUser = useMemo(
    () => (currentUserId ? allUsers.find(u => u.id === currentUserId) || null : null),
    [currentUserId, allUsers]
  );

  const activeAlertInst = useMemo(() => {
    if (!activeAlertUser) return null;
    if (activeAlertUser.role === 'DEVELOPER' || activeAlertUser.role === 'SUPERADMIN') {
      return allInstitutions.find(i => i.id === (selectedDevInstitutionId || activeAlertUser.institutionId)) || allInstitutions[0] || null;
    }
    const targetId = teacherSelectedInstitutionId || activeAlertUser.institutionId;
    return allInstitutions.find(i => i.id === targetId) || null;
  }, [activeAlertUser, allInstitutions, selectedDevInstitutionId, teacherSelectedInstitutionId]);

  const livePendingAlertsInfo = useMemo(() => {
    if (!activeAlertUser || !activeAlertInst) {
      return { suggested: [] as ReturnType<typeof computeSuggestedParentAlerts>, totalCount: 0 };
    }
    const isTeacherRole = activeAlertUser.role === 'TEACHER';
    const isIndepInst =
      activeAlertInst.type === 'INDEPENDENT' ||
      activeAlertUser.institutionId === 'inst-indep-01' ||
      activeAlertInst.ownerTeacherId === activeAlertUser.id;

    const instGrps = isIndepInst
      ? groups
      : groups.filter(g => g.institutionId === activeAlertInst.id);
    const instGrpIds = new Set(instGrps.map(g => g.id));
    const instSubs = subjects;
    const instAsgs = assignments.filter(a => instGrpIds.has(a.groupId));
    const instTchs = allUsers.filter(
      u => u.institutionId === activeAlertInst.id || u.institutionIds?.includes(activeAlertInst.id)
    );

    const scopedGroups = isTeacherRole
      ? isIndepInst
        ? instGrps.filter(
          g =>
            g.institutionId === activeAlertInst.id ||
            g.guideTeacherId === activeAlertUser.id ||
            instAsgs.some(a => a.teacherId === activeAlertUser.id && a.groupId === g.id)
        )
        : instGrps.filter(
          g => g.guideTeacherId === activeAlertUser.id || instAsgs.some(a => a.teacherId === activeAlertUser.id && a.groupId === g.id)
        )
      : instGrps;

    const scopedGroupIds = new Set(scopedGroups.map(g => g.id));
    const scopedAssignments = isTeacherRole
      ? isIndepInst
        ? instAsgs.filter(a => a.teacherId === activeAlertUser.id)
        : instAsgs.filter(
          a =>
            a.teacherId === activeAlertUser.id ||
            scopedGroups.some(g => g.id === a.groupId && g.guideTeacherId === activeAlertUser.id)
        )
      : instAsgs;

    const rules = mergeAlertRules(activeAlertInst.alertRules, activeAlertInst.email || '');
    const suggested = computeSuggestedParentAlerts({
      institutionName: activeAlertInst.name,
      alertRules: rules,
      currentUser: activeAlertUser,
      teachers: instTchs.length > 0 ? instTchs : [activeAlertUser],
      groups: scopedGroups,
      subjects: instSubs,
      students: students.filter(s => scopedGroupIds.has(s.groupId)),
      assignments: scopedAssignments,
      evaluationConfigs,
      sessions,
      sessionDetails,
      taskGrades,
      examGrades,
      projectGrades,
      portfolioGrades,
      conductIncidents: conductIncidents.filter(c => scopedGroupIds.has(c.groupId)),
      excludeDismissed: true
    });

    const manualPendingCount = parentAlerts.filter(
      a => a.institutionId === activeAlertInst.id && scopedGroupIds.has(a.groupId) && a.status === 'PENDING'
    ).length;

    return {
      suggested,
      totalCount: suggested.length + manualPendingCount
    };
  }, [
    activeAlertUser,
    activeAlertInst,
    groups,
    subjects,
    assignments,
    allUsers,
    students,
    evaluationConfigs,
    sessions,
    sessionDetails,
    taskGrades,
    examGrades,
    projectGrades,
    portfolioGrades,
    conductIncidents,
    parentAlerts
  ]);

  // Notificar con un aviso flotante cada vez que se dispara una NUEVA alerta por acumulación mientras el docente califica
  useEffect(() => {
    if (loading || !activeAlertUser || !activeAlertInst) return;
    const scopeKey = `${activeAlertUser.id}::${activeAlertInst.id}`;
    const currentKeys = new Set(livePendingAlertsInfo.suggested.map(item => `${item.id}::${item.signature}`));

    if (seenAlertsScopeKeyRef.current !== scopeKey) {
      seenAlertsScopeKeyRef.current = scopeKey;
      seenAlertSignaturesRef.current = currentKeys;
      return;
    }

    const newlyTriggered = livePendingAlertsInfo.suggested.filter(
      item => !seenAlertSignaturesRef.current.has(`${item.id}::${item.signature}`)
    );

    seenAlertSignaturesRef.current = currentKeys;

    if (newlyTriggered.length === 1) {
      const a = newlyTriggered[0];
      const stName = `${a.student.firstName} ${a.student.firstLastName}`.trim();
      notifyToast(
        `${stName} (Secc. ${a.group.sectionCode}): ${a.reasonBadge}. Revisala en "Alertas a Padres" para decidir si enviarla.`,
        'warning',
        '🔔 Nueva alerta creada para enviar',
        6500
      );
    } else if (newlyTriggered.length > 1) {
      notifyToast(
        `Se crearon ${newlyTriggered.length} nuevas alertas por reglas acumuladas. Revisalas en "Alertas a Padres" para decidir cuáles enviar.`,
        'warning',
        `🔔 ${newlyTriggered.length} nuevas alertas detectadas`,
        6500
      );
    }
  }, [loading, activeAlertUser, activeAlertInst, livePendingAlertsInfo.suggested]);

  if (loading) {
    return (
      <div style={{
        height: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
        gap: '16px'
      }}>
        <div style={{
          width: '40px',
          height: '40px',
          border: '3px solid #e0e7ff',
          borderTopColor: '#4f46e5',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }}></div>
        <p style={{ fontWeight: 600, color: 'var(--text-muted)' }}>Cargando ALL-IN...</p>
      </div>
    );
  }

  // Active user lookup
  const currentUser = currentUserId ? allUsers.find(u => u.id === currentUserId) || null : null;

  // Si no hay sesión iniciada, mostrar la pantalla de Login obligatoria
  if (!currentUser) {
    return (
      <LoginView
        allUsers={allUsers}
        onLogin={handleLogin}
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
      />
    );
  }

  // Instituciones permitidas estrictamente por rol:
  // - DEVELOPER / SUPERADMIN: ven todas las instituciones
  // - DIRECTOR / ADMIN / TEACHER: solo ven las instituciones explícitamente vinculadas a su usuario
  const userAllowedInstitutions = (() => {
    if (currentUser.role === 'DEVELOPER' || currentUser.role === 'SUPERADMIN') {
      return allInstitutions;
    }
    const allowedIds = new Set<string>();
    if (currentUser.institutionId) allowedIds.add(currentUser.institutionId);
    if (Array.isArray(currentUser.institutionIds)) {
      currentUser.institutionIds.forEach(id => {
        if (id) allowedIds.add(id);
      });
    }
    if (currentUser.role === 'TEACHER') {
      allInstitutions.forEach(inst => {
        if (inst.ownerTeacherId === currentUser.id) allowedIds.add(inst.id);
      });
      assignments.filter(a => a.teacherId === currentUser.id).forEach(a => {
        const grp = groups.find(g => g.id === a.groupId);
        if (grp?.institutionId) allowedIds.add(grp.institutionId);
      });
      groups.filter(g => g.guideTeacherId === currentUser.id).forEach(g => {
        if (g.institutionId) allowedIds.add(g.institutionId);
      });
    }
    return allInstitutions.filter(inst => allowedIds.has(inst.id));
  })();

  const isDirectorOrAdmin = currentUser.role === 'DIRECTOR' || currentUser.role === 'ADMIN';
  const validSelectedInst = teacherSelectedInstitutionId
    ? userAllowedInstitutions.find(i => i.id === teacherSelectedInstitutionId) || null
    : null;

  // Mostrar selector (Hub) si:
  // - Docente aún no elige institución válida (o no tiene ninguna asignada)
  // - Director/Admin tiene 0 instituciones (pantalla informativa sin filtrar datos ajenos)
  // - Director/Admin tiene 2+ instituciones y aún no elige con cuál trabajar hoy
  const shouldShowInstitutionHub =
    (currentUser.role === 'TEACHER' && !validSelectedInst) ||
    (isDirectorOrAdmin && userAllowedInstitutions.length === 0) ||
    (isDirectorOrAdmin && userAllowedInstitutions.length > 1 && !validSelectedInst);

  if (shouldShowInstitutionHub) {
    return (
      <>
        <TeacherInstitutionHub
          currentUser={currentUser}
          allInstitutions={userAllowedInstitutions}
          groups={groups}
          assignments={assignments}
          onSelectInstitution={(instId) => {
            setTeacherSelectedInstitutionId(instId);
            localStorage.setItem('allin_teacher_active_inst_id', instId);
            sessionStorage.setItem('allin_teacher_active_inst_id', instId);
            setSelectedDevInstitutionId(instId);
            handleSelectAssignment(null);
            setTeacherActiveTab('overview');
            setDirectorActiveTab('ACADEMIC');
          }}
          onLogout={handleLogout}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
        />
        {loginAnimUserName !== null && <ChalkboardLoginOverlay userName={loginAnimUserName} />}
        {logoutAnimUserName !== null && <ChalkboardLogoutOverlay userName={logoutAnimUserName} />}
      </>
    );
  }

  // Institución activa estrictamente dentro de userAllowedInstitutions
  const activeInstitutionId = currentUser.role === 'DEVELOPER' || currentUser.role === 'SUPERADMIN'
    ? (selectedDevInstitutionId || currentUser.institutionId)
    : (validSelectedInst?.id || userAllowedInstitutions[0]?.id || '');

  const currentInstitution = userAllowedInstitutions.find(i => i.id === activeInstitutionId)
    || userAllowedInstitutions[0]
    || {
    id: 'inst-default',
    name: 'Institución Educativa',
    code: 'INST-01',
    type: 'COLLEGE' as const,
    createdAt: new Date().toISOString()
  };

  // Filter groups/assignments for current institution
  const institutionGroups = groups.filter(g => g.institutionId === currentInstitution?.id);
  const institutionSubjects = subjects.filter(s => s.institutionId === currentInstitution?.id);
  const institutionAssignments = assignments.filter(a => {
    const grp = groups.find(g => g.id === a.groupId);
    return grp?.institutionId === currentInstitution?.id;
  });

  const institutionTeachers = allUsers.filter(u =>
    (u.institutionId === currentInstitution?.id || (u.institutionIds && u.institutionIds.includes(currentInstitution?.id || ''))) &&
    u.role === 'TEACHER'
  );

  const handleSaveRubricsConfig = async (updatedConfig: EvaluationConfig) => {
    await db.evaluationConfigs.put(updatedConfig);
    setEvaluationConfigs(prev => prev.map(c => c.id === updatedConfig.id ? updatedConfig : c));
  };

  // Active group, subject and teacher if in group workspace
  const activeGroup = selectedAssignment ? groups.find(g => g.id === selectedAssignment.groupId) : null;
  const activeSubject = selectedAssignment ? subjects.find(s => s.id === selectedAssignment.subjectId) : null;
  const assignmentTeacher = selectedAssignment ? allUsers.find(u => u.id === selectedAssignment.teacherId) : null;
  const groupGuideTeacher = activeGroup ? allUsers.find(u => u.id === activeGroup.guideTeacherId) : null;
  const effectiveTeacherName = assignmentTeacher?.name || groupGuideTeacher?.name || currentUser.name;
  const activeConfig = selectedAssignment
    ? evaluationConfigs.find(c => c.assignmentId === selectedAssignment.id) || {
      id: `cfg-${selectedAssignment.id}`,
      assignmentId: selectedAssignment.id,
      periodId: 'I_PERIODO',
      passingGrade: 70,
      periodWeight: 50,
      rubrics: [
        { id: 'r-1', key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 5 },
        { id: 'r-2', key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 25 },
        { id: 'r-3', key: 'tareas', label: 'Tareas', enabled: true, percentage: 10 },
        { id: 'r-4', key: 'evaluaciones', label: 'Evaluaciones / Pruebas', enabled: true, percentage: 45 },
        { id: 'r-5', key: 'proyectos', label: 'Proyectos', enabled: true, percentage: 15 },
        { id: 'r-6', key: 'portafolio', label: 'Portafolio', enabled: false, percentage: 0 }
      ],
      taskDefinitions: [
        { id: 't1', number: 1, title: 'Tarea 1', percentage: 5 },
        { id: 't2', number: 2, title: 'Tarea 2', percentage: 5 }
      ],
      examDefinitions: [
        { id: 'e1', number: 1, title: 'Evaluación I', percentage: 20 },
        { id: 'e2', number: 2, title: 'Evaluación II', percentage: 25 }
      ],
      projectDefinitions: [
        { id: 'p1', number: 1, title: 'Proyecto I', percentage: 15 }
      ]
    }
    : null;

  const isDeveloperViewActive = currentUser.role === 'DEVELOPER' && isDeveloperPanelActive && !selectedAssignment;
  const isDirectorViewActive =
    !selectedAssignment &&
    !isDeveloperViewActive &&
    (currentUser.role === 'DIRECTOR' || currentUser.role === 'ADMIN' || (currentUser.role === 'DEVELOPER' && !isDeveloperPanelActive));
  const instGroupIdsSet = new Set(institutionGroups.map(g => g.id));
  const institutionStudentsCount = students.filter(s => instGroupIdsSet.has(s.groupId)).length;
  const institutionStaffCount = allUsers.filter(
    u =>
      (u.institutionId === currentInstitution?.id || u.institutionIds?.includes(currentInstitution?.id || '')) &&
      u.role !== 'DEVELOPER' &&
      u.role !== 'SUPERADMIN'
  ).length;
  const activeMembershipsCount = allUsers.filter(u => u.membershipStatus === 'ACTIVE' || !u.membershipStatus).length;
  const teacherActiveSectionsCount = institutionGroups.filter(
    g =>
      g.guideTeacherId === currentUser.id ||
      institutionAssignments.some(a => a.teacherId === currentUser.id && a.groupId === g.id)
  ).length;
  const hasAnySidebar = !selectedAssignment && (currentUser.role === 'TEACHER' || isDeveloperViewActive || isDirectorViewActive);

  const renderActiveSidebar = () => {
    if (currentUser.role === 'TEACHER' && !selectedAssignment) {
      return (
        <TeacherSidebar
          currentUser={currentUser}
          currentInstitution={currentInstitution}
          activeTab={teacherActiveTab}
          onSelectTab={(tab) => {
            setAlertsInitialGroupId('ALL');
            setTeacherActiveTab(tab);
            setIsMobileDrawerOpen(false);
            if (tab === 'schedule') {
              setIsScheduleOpen(true);
            }
          }}
          onChangeInstitution={() => {
            setIsMobileDrawerOpen(false);
            setTeacherSelectedInstitutionId(null);
            localStorage.removeItem('allin_teacher_active_inst_id');
            sessionStorage.removeItem('allin_teacher_active_inst_id');
            handleSelectAssignment(null);
          }}
          isCollapsed={isMobileViewport ? false : isSidebarCollapsed}
          onToggleCollapse={() => {
            if (isMobileViewport) {
              setIsMobileDrawerOpen(false);
            } else {
              setIsSidebarCollapsed(prev => !prev);
            }
          }}
          isIndependent={
            currentInstitution.type === 'INDEPENDENT' ||
            currentUser.institutionId === 'inst-indep-01' ||
            currentInstitution.ownerTeacherId === currentUser.id
          }
          sectionsCount={teacherActiveSectionsCount}
          alertsCount={livePendingAlertsInfo.totalCount}
          onLogout={() => {
            setIsMobileDrawerOpen(false);
            handleLogout();
          }}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
        />
      );
    }

    if (isDeveloperViewActive || isDirectorViewActive) {
      return (
        <AdminSidebar
          mode={isDeveloperViewActive ? 'DEVELOPER' : 'DIRECTOR'}
          currentUser={currentUser}
          currentInstitution={currentInstitution}
          allInstitutions={userAllowedInstitutions}
          directorActiveTab={directorActiveTab}
          onSelectDirectorTab={(tab) => {
            setAlertsInitialGroupId('ALL');
            setDirectorActiveTab(tab);
            setIsMobileDrawerOpen(false);
          }}
          groupsCount={institutionGroups.length}
          studentsCount={institutionStudentsCount}
          assignmentsCount={institutionAssignments.length}
          staffCount={institutionStaffCount}
          alertsCount={livePendingAlertsInfo.totalCount}
          unitPlural={currentInstitution?.type === 'UNIVERSITY' ? 'Grupos' : 'Secciones'}
          onOpenManageInstitution={() => {
            setIsMobileDrawerOpen(false);
            setManageInstitutionTrigger(prev => prev + 1);
          }}
          developerActiveTab={developerActiveTab}
          onSelectDeveloperTab={(tab) => {
            setDeveloperActiveTab(tab);
            setIsMobileDrawerOpen(false);
          }}
          usersCount={allUsers.length}
          activeMembershipsCount={activeMembershipsCount}
          onSelectInstitution={(instId) => {
            setSelectedDevInstitutionId(instId);
            setTeacherSelectedInstitutionId(instId);
            localStorage.setItem('allin_teacher_active_inst_id', instId);
            sessionStorage.setItem('allin_teacher_active_inst_id', instId);
            setIsDeveloperPanelActive(false);
            setIsMobileDrawerOpen(false);
            handleSelectAssignment(null);
          }}
          onGoToDeveloperPanel={() => {
            setIsDeveloperPanelActive(true);
            setIsMobileDrawerOpen(false);
            handleSelectAssignment(null);
          }}
          isCollapsed={isMobileViewport ? false : isSidebarCollapsed}
          onToggleCollapse={() => {
            if (isMobileViewport) {
              setIsMobileDrawerOpen(false);
            } else {
              setIsSidebarCollapsed(prev => !prev);
            }
          }}
          onLogout={() => {
            setIsMobileDrawerOpen(false);
            handleLogout();
          }}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
        />
      );
    }
    return null;
  };

  return (
    <div className="app-shell" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'row' }}>
      {/* En escritorio: sidebar fijo lateral. En móvil (<900px): drawer deslizable con fondo difuminado */}
      {hasAnySidebar && !isMobileViewport && renderActiveSidebar()}

      {hasAnySidebar && isMobileViewport && isMobileDrawerOpen && (
        <div
          className="no-print mobile-drawer-backdrop"
          onClick={() => setIsMobileDrawerOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            display: 'flex'
          }}
        >
          <div
            className="mobile-drawer-panel"
            onClick={(e) => e.stopPropagation()}
            style={{ height: '100dvh', maxWidth: '86vw' }}
          >
            {renderActiveSidebar()}
          </div>
        </div>
      )}

      {/* Contenedor Principal — en móvil usa scroll nativo del documento para que iOS Safari no difumine ni tape el menú superior */}
      <div
        className="app-shell-content"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          minHeight: '100dvh',
          height: isMobileViewport ? 'auto' : '100dvh',
          overflowY: isMobileViewport ? 'visible' : 'auto'
        }}
      >
        {/* Top Header */}
        <Header
          currentUser={currentUser}
          currentInstitution={currentInstitution}
          allUsers={allUsers}
          allInstitutions={userAllowedInstitutions}
          onSwitchInstitution={(id) => {
            setSelectedDevInstitutionId(id);
            setTeacherSelectedInstitutionId(id);
            setIsDeveloperPanelActive(false);
            handleSelectAssignment(null);
          }}
          onGoToDeveloperPanel={() => {
            setIsDeveloperPanelActive(true);
            handleSelectAssignment(null);
          }}
          onLogout={handleLogout}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
          onNavigateHome={() => {
            handleSelectAssignment(null);
            setTeacherActiveTab('overview');
            setDirectorActiveTab('ACADEMIC');
            if (currentUser.role === 'DEVELOPER') {
              setIsDeveloperPanelActive(true);
            }
          }}
          isDeveloperPanelActive={isDeveloperPanelActive}
          onUserDataChanged={loadAppData}
          onToggleSidebar={
            hasAnySidebar
              ? () => {
                if (isMobileViewport) {
                  setIsMobileDrawerOpen(prev => !prev);
                } else {
                  setIsSidebarCollapsed(prev => !prev);
                }
              }
              : undefined
          }
          isSidebarCollapsed={isMobileViewport ? !isMobileDrawerOpen : isSidebarCollapsed}
          pendingAlertsCount={livePendingAlertsInfo.totalCount}
        />

        {/* Main Content Area */}
        <main
          className="app-main-area"
          style={{
            flex: 1,
            maxWidth: '100%',
            width: '100%',
            margin: '0 auto',
            padding: isMobileViewport
              ? (selectedAssignment ? '10px 10px 72px' : '14px 12px 72px')
              : (selectedAssignment ? '14px 16px 60px' : '24px 28px 60px')
          }}
        >
          {/* VISTA 1: Panel Desarrollador (Master) */}
          {isDeveloperViewActive ? (
            <DeveloperView
              allInstitutions={allInstitutions}
              allUsers={allUsers}
              groups={groups}
              students={students}
              activeTab={developerActiveTab}
              onChangeTab={setDeveloperActiveTab}
              onSelectInstitution={(instId) => {
                setSelectedDevInstitutionId(instId);
                setIsDeveloperPanelActive(false);
              }}
              onDataChanged={loadAppData}
            />
          ) : selectedAssignment && activeGroup && activeSubject && activeConfig ? (() => {
            // Detectar si según el horario actual del docente le corresponde evaluar otra clase en este preciso momento
            const nowDate = new Date(liveClockTick);
            const curDay = nowDate.getDay();
            const curHHMM = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
            const teacherTodaySlots = schedules.filter(
              s => s.teacherId === currentUser.id && s.dayOfWeek === curDay
            );
            const todayBlocks = groupDaySchedulesIntoBlocks(teacherTodaySlots);
            const activeBlockNow = findCurrentActiveBlock(todayBlocks, curHHMM);

            let liveScheduledClass: {
              assignment: TeacherAssignment;
              group: Group;
              subject: Subject;
              startTime: string;
              endTime: string;
              lessonsCount: number;
              classroom?: string;
            } | null = null;

            if (activeBlockNow) {
              const matchedAsg = assignments.find(
                a =>
                  a.teacherId === currentUser.id &&
                  a.groupId === activeBlockNow.groupId &&
                  a.subjectId === activeBlockNow.subjectId
              );
              const matchedGrp = groups.find(g => g.id === activeBlockNow.groupId);
              const matchedSub = subjects.find(s => s.id === activeBlockNow.subjectId);
              if (matchedAsg && matchedGrp && matchedSub) {
                liveScheduledClass = {
                  assignment: matchedAsg,
                  group: matchedGrp,
                  subject: matchedSub,
                  startTime: activeBlockNow.startTime,
                  endTime: activeBlockNow.endTime,
                  lessonsCount: activeBlockNow.lessonsCount,
                  classroom: activeBlockNow.classroom
                };
              }
            }

            // Si no se pasó explícitamente suggestedLessonsCount, intentar detectar cuántas lecciones tiene esta materia hoy
            const autoTodayBlockForSelected = todayBlocks.find(
              b => b.groupId === selectedAssignment.groupId && b.subjectId === selectedAssignment.subjectId
            );
            const effectiveSuggestedLessons =
              suggestedLessonsCount ?? autoTodayBlockForSelected?.lessonsCount;

            const selectedAssignmentPendingAlertsCount =
              livePendingAlertsInfo.suggested.filter(
                a =>
                  a.group.id === selectedAssignment.groupId &&
                  (a.subject?.id === selectedAssignment.subjectId || (!a.subject && a.category === 'CONDUCT'))
              ).length +
              parentAlerts.filter(
                a =>
                  a.institutionId === currentInstitution.id &&
                  a.groupId === selectedAssignment.groupId &&
                  (a.subjectId === selectedAssignment.subjectId || (!a.subjectId && a.category === 'CONDUCT')) &&
                  a.status === 'PENDING'
              ).length;

            const selectedGroupPendingAlertsCount =
              livePendingAlertsInfo.suggested.filter(a => a.group.id === selectedAssignment.groupId).length +
              parentAlerts.filter(
                a =>
                  a.institutionId === currentInstitution.id &&
                  a.groupId === selectedAssignment.groupId &&
                  a.status === 'PENDING'
              ).length;

            return (
              /* VISTA 2: Calificaciones Grupales / Workspace del Grupo */
              <GroupWorkspaceView
                institutionId={currentInstitution.id}
                institutionName={currentInstitution?.name || 'ALL-IN'}
                institutionLogoUrl={currentInstitution?.logoUrl}
                institutionAlertRules={currentInstitution?.alertRules}
                currentUser={currentUser}
                teachers={institutionTeachers}
                userRole={currentUser.role}
                assignment={selectedAssignment}
                group={activeGroup}
                subject={activeSubject}
                teacherName={effectiveTeacherName}
                students={students.filter(s => s.groupId === selectedAssignment.groupId)}
                config={activeConfig}
                indicators={indicators.filter(i => i.assignmentId === selectedAssignment.id)}
                sessions={sessions.filter(s => s.assignmentId === selectedAssignment.id)}
                sessionDetails={sessionDetails}
                taskGrades={taskGrades.filter(t => t.assignmentId === selectedAssignment.id)}
                examGrades={examGrades.filter(e => e.assignmentId === selectedAssignment.id)}
                projectGrades={projectGrades.filter(p => p.assignmentId === selectedAssignment.id)}
                portfolioGrades={portfolioGrades.filter(p => p.assignmentId === selectedAssignment.id)}
                liveScheduledClass={liveScheduledClass}
                suggestedLessonsCount={effectiveSuggestedLessons}
                assignmentPendingAlertsCount={selectedAssignmentPendingAlertsCount}
                groupPendingAlertsCount={selectedGroupPendingAlertsCount}
                totalInstitutionPendingAlertsCount={livePendingAlertsInfo.totalCount}
                onOpenGroupAlerts={() => {
                  setAlertsInitialGroupId(selectedAssignment.groupId);
                  handleSelectAssignment(null);
                  if (currentUser.role === 'TEACHER') {
                    setTeacherActiveTab('alerts');
                  } else {
                    setIsDeveloperPanelActive(false);
                    setDirectorActiveTab('ALERTS');
                  }
                }}
                onOpenAllAlerts={() => {
                  setAlertsInitialGroupId('ALL');
                  handleSelectAssignment(null);
                  if (currentUser.role === 'TEACHER') {
                    setTeacherActiveTab('alerts');
                  } else {
                    setIsDeveloperPanelActive(false);
                    setDirectorActiveTab('ALERTS');
                  }
                }}
                onSwitchToAssignment={(asg, lecCount) => handleSelectAssignment(asg, lecCount)}
                onBackToDashboard={() => handleSelectAssignment(null)}
                onOpenRubricsConfig={() => setRubricsConfigAssignment(selectedAssignment)}
                onDataChanged={loadAppData}
              />
            );
          })() : isDirectorViewActive ? (
            /* VISTA 3: Supervisión Directiva e Institucional */
            <DirectorView
              currentUser={currentUser}
              institutionId={currentInstitution.id}
              institutionName={currentInstitution.name}
              institutionType={currentInstitution.type}
              groups={institutionGroups}
              subjects={institutionSubjects}
              assignments={institutionAssignments}
              teachers={institutionTeachers}
              allUsers={allUsers}
              students={students}
              evaluationConfigs={evaluationConfigs}
              schedules={schedules}
              sessions={sessions}
              sessionDetails={sessionDetails}
              taskGrades={taskGrades}
              examGrades={examGrades}
              projectGrades={projectGrades}
              portfolioGrades={portfolioGrades}
              activeTab={directorActiveTab}
              initialAlertsGroupId={alertsInitialGroupId}
              onChangeTab={setDirectorActiveTab}
              openManageInstTrigger={manageInstitutionTrigger}
              onOpenGroupGradebook={(asg) => handleSelectAssignment(asg)}
              onDataChanged={loadAppData}
            />
          ) : (
            /* VISTA 4: Panel Docente */
            <Dashboard
              currentUser={currentUser}
              currentInstitution={currentInstitution}
              allInstitutions={allInstitutions}
              teachers={institutionTeachers}
              groups={
                currentInstitution?.type === 'INDEPENDENT' ||
                  currentUser.institutionId === 'inst-indep-01' ||
                  currentInstitution?.ownerTeacherId === currentUser.id
                  ? groups
                  : institutionGroups
              }
              subjects={
                currentInstitution?.type === 'INDEPENDENT' ||
                  currentUser.institutionId === 'inst-indep-01' ||
                  currentInstitution?.ownerTeacherId === currentUser.id
                  ? subjects
                  : institutionSubjects
              }
              assignments={
                currentInstitution?.type === 'INDEPENDENT' ||
                  currentUser.institutionId === 'inst-indep-01' ||
                  currentInstitution?.ownerTeacherId === currentUser.id
                  ? assignments
                  : institutionAssignments
              }
              students={students}
              evaluationConfigs={evaluationConfigs}
              schedules={schedules}
              sessions={sessions}
              sessionDetails={sessionDetails}
              taskGrades={taskGrades}
              examGrades={examGrades}
              projectGrades={projectGrades}
              portfolioGrades={portfolioGrades}
              activeTab={teacherActiveTab}
              initialAlertsGroupId={alertsInitialGroupId}
              onSelectTab={(tab) => {
                setTeacherActiveTab(tab);
                if (tab === 'schedule') {
                  setIsScheduleOpen(true);
                }
              }}
              onSelectAssignment={(asg, lessonsCount) => handleSelectAssignment(asg, lessonsCount)}
              onOpenRubricsConfig={(asg) => setRubricsConfigAssignment(asg)}
              onOpenSchedule={() => setIsScheduleOpen(true)}
              onSwitchInstitution={(id) => {
                setSelectedDevInstitutionId(id);
                setTeacherSelectedInstitutionId(id);
                handleSelectAssignment(null);
              }}
              onDataChanged={loadAppData}
            />
          )}
        </main>
      </div>

      {/* Rubrics Config Modal */}
      {rubricsConfigAssignment && (
        <RubricsConfigModal
          config={
            evaluationConfigs.find(c => c.assignmentId === rubricsConfigAssignment.id) || {
              id: `cfg-${rubricsConfigAssignment.id}`,
              assignmentId: rubricsConfigAssignment.id,
              periodId: 'I_PERIODO',
              passingGrade: 70,
              periodWeight: 50,
              rubrics: [
                { id: 'r-1', key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 5, description: 'Asistencia a lecciones' },
                { id: 'r-2', key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 25, description: 'Desempeño en clase' },
                { id: 'r-3', key: 'tareas', label: 'Tareas', enabled: true, percentage: 10, description: 'Trabajos extraclase' },
                { id: 'r-4', key: 'evaluaciones', label: 'Evaluaciones / Pruebas', enabled: true, percentage: 45, description: 'Exámenes' },
                { id: 'r-5', key: 'proyectos', label: 'Proyectos', enabled: true, percentage: 15, description: 'Proyectos técnicos' },
                { id: 'r-6', key: 'portafolio', label: 'Portafolio de Evidencias', enabled: false, percentage: 0, description: 'Opcional según materia' }
              ],
              taskDefinitions: [
                { id: 't1', number: 1, title: 'Tarea 1', percentage: 5 },
                { id: 't2', number: 2, title: 'Tarea 2', percentage: 5 }
              ],
              examDefinitions: [
                { id: 'e1', number: 1, title: 'Evaluación I', percentage: 20 },
                { id: 'e2', number: 2, title: 'Evaluación II', percentage: 25 }
              ],
              projectDefinitions: [
                { id: 'p1', number: 1, title: 'Proyecto I', percentage: 15 }
              ]
            }
          }
          sectionCode={groups.find(g => g.id === rubricsConfigAssignment.groupId)?.sectionCode || '12-1'}
          subjectName={subjects.find(s => s.id === rubricsConfigAssignment.subjectId)?.name || 'Asignatura'}
          onClose={() => setRubricsConfigAssignment(null)}
          onSave={handleSaveRubricsConfig}
        />
      )}

      {/* Weekly Schedule Modal */}
      {isScheduleOpen && (
        <ScheduleModal
          institution={currentInstitution}
          isIndependent={
            currentInstitution.type === 'INDEPENDENT' ||
            currentInstitution.ownerTeacherId === currentUser.id
          }
          schedules={schedules}
          groups={institutionGroups}
          subjects={institutionSubjects}
          assignments={institutionAssignments.filter(a => a.teacherId === currentUser.id)}
          teacherId={currentUser.id}
          onClose={() => setIsScheduleOpen(false)}
          onStartEvaluatingClass={(asgId, lessonsCount) => {
            const found = assignments.find(a => a.id === asgId);
            if (found) handleSelectAssignment(found, lessonsCount);
          }}
          onRefreshSchedules={async () => {
            const schs = await db.schedules.toArray();
            setSchedules(schs);
          }}
          onDataChanged={loadAppData}
        />
      )}

      {/* Animaciones escolares de pizarra al iniciar y cerrar sesión */}
      {loginAnimUserName !== null && <ChalkboardLoginOverlay userName={loginAnimUserName} />}
      {logoutAnimUserName !== null && <ChalkboardLogoutOverlay userName={logoutAnimUserName} />}
    </div>
  );
};
