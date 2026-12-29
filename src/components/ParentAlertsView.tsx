import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BellRing,
  Plus,
  Search,
  Send,
  Mail,
  MessageCircle,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Award,
  ShieldAlert,
  UserX,
  TrendingDown,
  Copy,
  Printer,
  Trash2,
  X,
  Check,
  Sparkles,
  Phone,
  Users,
  Settings,
  Target,
  CheckSquare,
  FileText,
  SlidersHorizontal,
  Eye
} from 'lucide-react';
import type {
  User,
  Group,
  Subject,
  Student,
  TeacherAssignment,
  EvaluationConfig,
  ClassSession,
  SessionStudentDetail,
  TaskGrade,
  ExamGrade,
  ProjectGrade,
  PortfolioGrade,
  ConductIncident,
  ParentAlert,
  ParentAlertCategory,
  ParentAlertPriority,
  ParentAlertStatus,
  ParentAlertAutoRules
} from '../types';
import { db } from '../db';
import { appConfirm, notifyToast } from '../lib/uiNotify';
import { sendAlertEmailViaServer } from '../lib/emailService';
import {
  DEFAULT_ALERT_RULES,
  mergeAlertRules,
  countActiveAlertRules,
  computeSuggestedParentAlerts,
  type SuggestedAlertItem,
  type AlertBaselineSnapshot
} from '../utils/alertEngine';
import { printElement } from '../utils/pdfExport';
import { DEMO_LOGO_BASE64 } from '../assets/demoLogo';
import { AlertDeliveryPreviewModal, type AlertPreviewPayload } from './AlertDeliveryPreviewModal';

export { DEFAULT_ALERT_RULES };

interface ParentAlertsViewProps {
  institutionId: string;
  institutionName: string;
  institutionLogoUrl?: string;
  currentUser: User;
  teachers?: User[];
  groups: Group[];
  subjects: Subject[];
  students: Student[];
  assignments: TeacherAssignment[];
  evaluationConfigs: EvaluationConfig[];
  sessions?: ClassSession[];
  sessionDetails?: SessionStudentDetail[];
  taskGrades?: TaskGrade[];
  examGrades?: ExamGrade[];
  projectGrades?: ProjectGrade[];
  portfolioGrades?: PortfolioGrade[];
  initialGroupFilterId?: string;
  scopedSubjectId?: string;
  externalAlertRules?: ParentAlertAutoRules;
  otherAlertsCount?: number;
  onViewAllAlerts?: () => void;
  onDataChanged?: () => void;
}

const CATEGORY_META: Record<
  ParentAlertCategory,
  { label: string; color: string; bg: string; icon: React.ReactNode }
> = {
  ABSENCE: {
    label: 'Ausencias / Fugas',
    color: '#d97706',
    bg: 'rgba(245, 158, 11, 0.14)',
    icon: <UserX size={14} />
  },
  LOW_COTIDIANO: {
    label: 'Cotidiano Bajo',
    color: '#0891b2',
    bg: 'rgba(8, 145, 178, 0.14)',
    icon: <Target size={14} />
  },
  MISSING_TASK: {
    label: 'Tareas sin Entregar',
    color: '#ea580c',
    bg: 'rgba(234, 88, 12, 0.14)',
    icon: <CheckSquare size={14} />
  },
  LOW_EXAM: {
    label: 'Examen Bajo',
    color: '#e11d48',
    bg: 'rgba(225, 29, 72, 0.14)',
    icon: <FileText size={14} />
  },
  LOW_GRADE: {
    label: 'Promedio Bajo',
    color: '#dc2626',
    bg: 'rgba(239, 68, 68, 0.14)',
    icon: <TrendingDown size={14} />
  },
  CONDUCT: {
    label: 'Conducta',
    color: '#9333ea',
    bg: 'rgba(147, 51, 234, 0.14)',
    icon: <ShieldAlert size={14} />
  },
  CONGRATULATION: {
    label: 'Felicitación',
    color: '#059669',
    bg: 'rgba(16, 185, 129, 0.14)',
    icon: <Award size={14} />
  },
  GENERAL: {
    label: 'Aviso / Citación',
    color: '#2563eb',
    bg: 'rgba(37, 99, 235, 0.14)',
    icon: <BellRing size={14} />
  }
};

const PRIORITY_META: Record<ParentAlertPriority, { label: string; color: string; bg: string }> = {
  HIGH: { label: 'Alta', color: '#dc2626', bg: 'rgba(239, 68, 68, 0.14)' },
  MEDIUM: { label: 'Media', color: '#d97706', bg: 'rgba(245, 158, 11, 0.14)' },
  LOW: { label: 'Baja', color: '#0284c7', bg: 'rgba(2, 132, 199, 0.14)' }
};

const STATUS_META: Record<ParentAlertStatus, { label: string; color: string; bg: string }> = {
  PENDING: { label: 'Pendiente', color: '#d97706', bg: 'rgba(245, 158, 11, 0.14)' },
  SENT: { label: 'Enviada', color: '#2563eb', bg: 'rgba(37, 99, 235, 0.14)' },
  ACKNOWLEDGED: { label: 'Confirmada', color: '#059669', bg: 'rgba(16, 185, 129, 0.14)' }
};

const cleanPhoneForWhatsApp = (raw?: string, countryCode = '506'): string => {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const cleanCode = (countryCode || '506').replace(/\D/g, '') || '506';
  if (digits.length === 8) return `${cleanCode}${digits}`;
  return digits;
};

export const ParentAlertsView: React.FC<ParentAlertsViewProps> = ({
  institutionId,
  institutionName,
  institutionLogoUrl,
  currentUser,
  teachers = [],
  groups,
  subjects,
  students,
  assignments,
  evaluationConfigs,
  sessions = [],
  sessionDetails = [],
  taskGrades = [],
  examGrades = [],
  projectGrades = [],
  portfolioGrades = [],
  initialGroupFilterId,
  scopedSubjectId,
  externalAlertRules,
  otherAlertsCount = 0,
  onViewAllAlerts,
  onDataChanged
}) => {
  const [alerts, setAlerts] = useState<ParentAlert[]>([]);
  const [conductIncidents, setConductIncidents] = useState<ConductIncident[]>([]);
  const [alertRules, setAlertRules] = useState<ParentAlertAutoRules>(() =>
    externalAlertRules ? mergeAlertRules(externalAlertRules, '') : DEFAULT_ALERT_RULES
  );
  const [institutionEmail, setInstitutionEmail] = useState<string>('');
  const [rulesSavedNotice, setRulesSavedNotice] = useState(false);

  const [activeSubTab, setActiveSubTab] = useState<'SUGGESTED' | 'HISTORY' | 'RULES'>('SUGGESTED');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<ParentAlertCategory | 'ALL'>('ALL');
  const [filterStatus, setFilterStatus] = useState<ParentAlertStatus | 'ALL'>('ALL');
  const [filterGroupId, setFilterGroupId] = useState<string>(initialGroupFilterId || 'ALL');

  useEffect(() => {
    if (initialGroupFilterId) {
      setFilterGroupId(initialGroupFilterId);
    }
  }, [initialGroupFilterId]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal Crear / Enviar Alerta
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formGroupId, setFormGroupId] = useState<string>(groups[0]?.id || '');
  const [formStudentId, setFormStudentId] = useState<string>('');
  const [formSubjectId, setFormSubjectId] = useState<string>('');
  const [formCategory, setFormCategory] = useState<ParentAlertCategory>('GENERAL');
  const [formPriority, setFormPriority] = useState<ParentAlertPriority>('MEDIUM');
  const [formTitle, setFormTitle] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [formSenderEmail, setFormSenderEmail] = useState<string>(currentUser.email || '');
  const [formSenderName, setFormSenderName] = useState<string>(currentUser.name || '');
  const [formIsManualMode, setFormIsManualMode] = useState<boolean>(true);
  const [formHasCustomText, setFormHasCustomText] = useState<boolean>(false);
  const [formSourceSuggested, setFormSourceSuggested] = useState<{
    id: string;
    signature: string;
    baselineSnapshot?: AlertBaselineSnapshot;
  } | null>(null);

  // Boleta imprimible
  const [printingAlert, setPrintingAlert] = useState<ParentAlert | null>(null);
  const printNoticeRef = useRef<HTMLDivElement>(null);

  // Vista Previa realista (Cómo llega por Correo / WhatsApp)
  const [previewPayload, setPreviewPayload] = useState<{
    data: AlertPreviewPayload;
    onSendEmail?: () => void | Promise<void>;
    onSendWhatsApp?: () => void | Promise<void>;
  } | null>(null);

  const visibleGroupIds = useMemo(() => new Set(groups.map(g => g.id)), [groups]);
  const visibleStudents = useMemo(
    () => students.filter(s => visibleGroupIds.has(s.groupId)),
    [students, visibleGroupIds]
  );

  const loadData = async () => {
    try {
      const [allAlerts, allConduct, inst] = await Promise.all([
        db.parentAlerts.where('institutionId').equals(institutionId).toArray(),
        db.conductIncidents.toArray(),
        db.institutions.get(institutionId)
      ]);
      const scopedAlerts = allAlerts
        .filter(a => {
          if (!visibleGroupIds.has(a.groupId)) return false;
          if (scopedSubjectId) {
            if (a.subjectId && a.subjectId !== scopedSubjectId) return false;
            if (!a.subjectId && a.category !== 'CONDUCT') return false;
          }
          return true;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setAlerts(scopedAlerts);
      setConductIncidents(
        allConduct.filter(c => {
          if (!visibleGroupIds.has(c.groupId)) return false;
          if (scopedSubjectId && c.subjectId && c.subjectId !== scopedSubjectId) return false;
          return true;
        })
      );
      const instMail = inst?.email?.trim() || '';
      setInstitutionEmail(instMail);
      setAlertRules(mergeAlertRules(inst?.alertRules, instMail));
    } catch (err) {
      console.error('Error cargando alertas y reglas:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, [institutionId, groups.length, scopedSubjectId]);

  useEffect(() => {
    if (externalAlertRules) {
      setAlertRules(mergeAlertRules(externalAlertRules, institutionEmail));
    }
  }, [externalAlertRules, institutionEmail]);

  useEffect(() => {
    if (printingAlert && printNoticeRef.current) {
      const timer = setTimeout(() => {
        if (printNoticeRef.current) {
          printElement(printNoticeRef.current, {
            orientation: 'portrait',
            title: `Aviso_Hogar_${printingAlert.title.replace(/\s+/g, '_')}`
          });
        }
        setPrintingAlert(null);
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [printingAlert]);

  const effectiveAdminCcEmail = (alertRules.channels?.ccEmail?.trim() || institutionEmail || '').trim();

  // Resolver Profesor Guía de una sección y construir lista combinada de CC (Admin + Docente Guía)
  const getGuideTeacherForGroup = (groupId?: string): User | undefined => {
    if (!groupId) return undefined;
    const grp = groups.find(g => g.id === groupId);
    if (!grp?.guideTeacherId) return undefined;
    if (grp.guideTeacherId === currentUser.id) return currentUser;
    return teachers.find(t => t.id === grp.guideTeacherId);
  };

  const getCombinedCcForGroup = (groupId?: string, extraCcRaw?: string) => {
    const guideTeacher = getGuideTeacherForGroup(groupId);
    const guideCc = (guideTeacher?.email || '').trim();
    const rawItems: string[] = [];
    if (extraCcRaw) {
      extraCcRaw.split(',').forEach(part => {
        const clean = part.trim();
        if (clean) rawItems.push(clean);
      });
    }
    if (effectiveAdminCcEmail) rawItems.push(effectiveAdminCcEmail);
    if (guideCc) rawItems.push(guideCc);

    const seen = new Set<string>();
    const ccList: string[] = [];
    for (const addr of rawItems) {
      const lower = addr.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        ccList.push(addr);
      }
    }
    return {
      adminCc: effectiveAdminCcEmail,
      guideTeacher,
      guideCc,
      ccList,
      ccJoined: ccList.join(', ')
    };
  };

  const handleSaveRules = async (rulesToSave: ParentAlertAutoRules) => {
    setAlertRules(rulesToSave);
    await db.institutions.update(institutionId, { alertRules: rulesToSave });
    if (onDataChanged) onDataChanged();
    setRulesSavedNotice(true);
    setTimeout(() => setRulesSavedNotice(false), 2200);
  };

  // Descartar o marcar como enviada una alerta detectada:
  // - Al ENVIAR (resetBaseline presente): reinicia el contador de ese estudiante para que no vuelva a alertar
  //   hasta acumular un nuevo bloque completo según el rango configurado (ej. otras 3 ausencias: 3 -> 6 -> 9).
  // - Al DESCARTAR sin enviar (🗑️): solo oculta esa firma puntual; si mañana acumula 1 falta más, vuelve a avisar.
  const markSuggestedSignalHandled = async (
    alertId: string,
    signature: string,
    options: { showNotice?: boolean; resetBaseline?: AlertBaselineSnapshot } = {}
  ) => {
    const freshInst = await db.institutions.get(institutionId);
    const baseRules = freshInst?.alertRules
      ? mergeAlertRules(freshInst.alertRules, freshInst.email || institutionEmail)
      : alertRules;

    const nextSentBaselines = { ...(baseRules.sentBaselines || {}) };
    const nextDismissed = { ...(baseRules.dismissedSignals || {}) };

    if (options.resetBaseline) {
      nextSentBaselines[alertId] = {
        ...options.resetBaseline,
        sentAt: new Date().toISOString()
      };
      delete nextDismissed[alertId];
    } else {
      nextDismissed[alertId] = signature;
    }

    const updatedRules: ParentAlertAutoRules = {
      ...baseRules,
      dismissedSignals: nextDismissed,
      sentBaselines: nextSentBaselines
    };
    setAlertRules(updatedRules);
    await db.institutions.update(institutionId, { alertRules: updatedRules });
    if (onDataChanged) onDataChanged();
    if (options.showNotice) {
      notifyToast(
        'Alerta descartada. Como no fue enviada, si el estudiante vuelve a registrar otra ausencia o cambio, volverá a avisarte.',
        'info',
        'Alerta eliminada'
      );
    }
  };

  // Si un docente envía una alerta guardada como "Pendiente" (o manual) desde el historial,
  // también reiniciamos el contador de ese estudiante para esa materia/categoría.
  const resetStudentBaselineFromAlert = async (alertItem: ParentAlert) => {
    if (!alertItem.subjectId) return;
    if (
      alertItem.category !== 'ABSENCE' &&
      alertItem.category !== 'LOW_COTIDIANO' &&
      alertItem.category !== 'MISSING_TASK'
    ) {
      return;
    }
    const matchedAsgs = assignments.filter(
      a => a.groupId === alertItem.groupId && a.subjectId === alertItem.subjectId
    );
    if (matchedAsgs.length === 0) return;
    const asg = matchedAsgs[0];
    const asgSessions = sessions.filter(s => s.assignmentId === asg.id);
    const sessIds = new Set(asgSessions.map(s => s.id));
    const stDets = sessionDetails.filter(
      d => d.studentId === alertItem.studentId && sessIds.has(d.sessionId)
    );

    let alertId = '';
    let snapshot: AlertBaselineSnapshot | undefined;

    if (alertItem.category === 'ABSENCE') {
      alertId = `ABS-${alertItem.studentId}-${alertItem.subjectId}`;
      snapshot = {
        unexcused: stDets.filter(d => d.attendance === 'UNEXCUSED_ABSENCE').length,
        escapes: stDets.filter(d => d.attendance === 'LESSON_ESCAPE').length,
        tardies: stDets.filter(d => d.attendance === 'TARDY').length
      };
    } else if (alertItem.category === 'LOW_COTIDIANO') {
      alertId = `COT-${alertItem.studentId}-${alertItem.subjectId}`;
      const lowCount = stDets.filter(d => {
        if (d.cotidianoLevel === 0 && d.attendance === 'EXCUSED_ABSENCE') return false;
        return d.cotidianoLevel <= alertRules.lowCotidiano.maxLevel;
      }).length;
      snapshot = { count: lowCount };
    } else if (alertItem.category === 'MISSING_TASK') {
      alertId = `TSK-${alertItem.studentId}-${alertItem.subjectId}`;
      const cfg = evaluationConfigs.find(c => c.assignmentId === asg.id);
      const asgTaskGrades = taskGrades.filter(t => t.assignmentId === asg.id);
      const gradedTaskDefs = (cfg?.taskDefinitions || []).filter(td =>
        asgTaskGrades.some(tg => tg.taskId === td.id)
      );
      const missingCount = gradedTaskDefs.filter(td => {
        const tg = asgTaskGrades.find(g => g.studentId === alertItem.studentId && g.taskId === td.id);
        if (!tg) return true;
        return tg.percentageEarned <= 0 && (tg.pointsEarned === undefined || tg.pointsEarned <= 0);
      }).length;
      snapshot = { count: missingCount };
    }

    if (alertId && snapshot) {
      await markSuggestedSignalHandled(alertId, '', { resetBaseline: snapshot });
    }
  };

  const activeRulesCount = useMemo(() => countActiveAlertRules(alertRules), [alertRules]);

  // ---------------------------------------------------------------------------
  // MOTOR DE ALERTAS AUTOMÁTICAS COMPARTIDO (ACUMULABLES + PROYECCIÓN + RE-DISPARO)
  // ---------------------------------------------------------------------------
  const suggestedAlerts = useMemo<SuggestedAlertItem[]>(
    () =>
      computeSuggestedParentAlerts({
        institutionName,
        alertRules,
        currentUser,
        teachers,
        groups,
        subjects,
        students: visibleStudents,
        assignments,
        evaluationConfigs,
        sessions,
        sessionDetails,
        taskGrades,
        examGrades,
        projectGrades,
        portfolioGrades,
        conductIncidents,
        excludeDismissed: true
      }),
    [
      institutionName,
      alertRules,
      currentUser,
      teachers,
      groups,
      subjects,
      visibleStudents,
      assignments,
      evaluationConfigs,
      sessions,
      sessionDetails,
      taskGrades,
      examGrades,
      projectGrades,
      portfolioGrades,
      conductIncidents
    ]
  );

  const getStudentFullName = (st?: Student) =>
    st ? `${st.firstName} ${st.firstLastName} ${st.secondLastName || ''}`.trim() : 'el estudiante';

  const getGuardianGreeting = (st?: Student) =>
    st?.guardianName ? `Estimado(a) ${st.guardianName}` : 'Estimado padre, madre o encargado(a)';

  // Plantillas rápidas al crear alerta manual (con atribución clara si el Docente Guía alerta sobre la materia de otro profesor)
  const buildTemplateMessage = (
    cat: ParentAlertCategory,
    st?: Student,
    grp?: Group,
    sub?: Subject,
    senderName?: string,
    senderEmail?: string,
    guideContext?: { isGuideCreatingForOther: boolean; guideName: string; subjectTeacherName: string }
  ) => {
    const fullName = getStudentFullName(st);
    const greeting = getGuardianGreeting(st);
    const secLabel = grp ? `Sección ${grp.sectionCode}` : '';
    const subLabel = sub ? ` en ${sub.name}` : '';
    const signName = senderName || currentUser.name;
    const signEmailLine = senderEmail ? `\nCorreo docente: ${senderEmail}` : '';
    const guideAttributionIntro =
      guideContext?.isGuideCreatingForOther && sub
        ? `${guideContext.guideName} (Docente Guía de ${secLabel}) ha creado esta alerta correspondiente a la materia ${sub.name} (a cargo de ${guideContext.subjectTeacherName}). `
        : '';
    const signature = guideContext?.isGuideCreatingForOther && sub
      ? `Atentamente,\n${guideContext.guideName} (Docente Guía)\nMateria: ${sub.name} — Docente a cargo: ${guideContext.subjectTeacherName}${signEmailLine}`
      : `Atentamente,\n${signName}${signEmailLine}`;

    switch (cat) {
      case 'ABSENCE':
        return {
          title: `Aviso de Ausencias / Tardías${sub ? ` — ${sub.name}` : ''}`,
          message: `${greeting}:\n\n${guideAttributionIntro}Le informamos desde ${institutionName} que ${fullName} (${secLabel}) presenta ausencias o tardías recientes${subLabel}. Agradecemos su comunicación y respaldo para mantener una asistencia regular.\n\n${signature}`
        };
      case 'LOW_COTIDIANO':
        return {
          title: `Aviso de Trabajo Cotidiano${sub ? ` — ${sub.name}` : ''}`,
          message: `${greeting}:\n\n${guideAttributionIntro}Le informamos desde ${institutionName} que ${fullName} (${secLabel}) obtuvo un desempeño bajo en el trabajo cotidiano en clase${subLabel}. Agradecemos conversar en el hogar para reforzar el trabajo diario.\n\n${signature}`
        };
      case 'MISSING_TASK':
        return {
          title: `Aviso de Tareas sin Entregar${sub ? ` — ${sub.name}` : ''}`,
          message: `${greeting}:\n\n${guideAttributionIntro}Le comunicamos desde ${institutionName} que ${fullName} (${secLabel}) no entregó una tarea asignada${subLabel}. Agradecemos su apoyo para verificar el cumplimiento de trabajos extraclase.\n\n${signature}`
        };
      case 'LOW_EXAM':
        return {
          title: `Aviso de Evaluación / Examen Bajo${sub ? ` — ${sub.name}` : ''}`,
          message: `${greeting}:\n\n${guideAttributionIntro}Desde ${institutionName} le comunicamos que ${fullName} (${secLabel}) obtuvo una calificación baja en una evaluación${subLabel}. Quedamos atentos para coordinar apoyo académico.\n\n${signature}`
        };
      case 'LOW_GRADE':
        return {
          title: `Seguimiento de Promedio Académico${sub ? ` — ${sub.name}` : ''}`,
          message: `${greeting}:\n\n${guideAttributionIntro}Desde ${institutionName} le comunicamos que ${fullName} (${secLabel}) requiere refuerzo académico${subLabel}. Quedamos a su disposición para coordinar un plan de mejora.\n\n${signature}`
        };
      case 'CONDUCT':
        return {
          title: 'Notificación de Conducta / Convivencia',
          message: `${greeting}:\n\n${guideAttributionIntro}Le informamos respetuosamente desde ${institutionName} sobre una situación de convivencia escolar relacionada con ${fullName} (${secLabel}). Agradecemos ponerse en contacto con la institución.\n\n${signature}`
        };
      case 'CONGRATULATION':
        return {
          title: `Felicitación por Excelente Desempeño${sub ? ` — ${sub.name}` : ''}`,
          message: `${greeting}:\n\n${guideAttributionIntro}Nos complace felicitar a ${fullName} (${secLabel}) por su excelente esfuerzo, responsabilidad y desempeño destacado${subLabel} en ${institutionName}. ¡Sigan adelante!\n\n${signature}`
        };
      default:
        return {
          title: `Citación / Comunicado Oficial al Hogar${sub ? ` — ${sub.name}` : ''}`,
          message: `${greeting}:\n\n${guideAttributionIntro}Por medio de la presente, desde ${institutionName} solicitamos amablemente su atención con respecto a ${fullName} (${secLabel})${subLabel}. Por favor confirmar recibido.\n\n${signature}`
        };
    }
  };

  const resolveSenderForGroupSubject = (
    gid: string,
    sid: string
  ): {
    name: string;
    email: string;
    isGuideCreatingForOther: boolean;
    subjectTeacherName?: string;
    subjectTeacherEmail?: string;
  } => {
    const grp = groups.find(g => g.id === gid);
    const isCurrentUserGuide = Boolean(grp?.guideTeacherId && grp.guideTeacherId === currentUser.id);
    if (gid && sid) {
      const matchedAsg = assignments.find(a => a.groupId === gid && a.subjectId === sid);
      if (matchedAsg) {
        const tch =
          teachers.find(t => t.id === matchedAsg.teacherId) ||
          (matchedAsg.teacherId === currentUser.id ? currentUser : undefined);
        if (tch) {
          if (isCurrentUserGuide && tch.id !== currentUser.id) {
            return {
              name: `${currentUser.name} (Docente Guía • Materia de ${tch.name})`,
              email: currentUser.email || tch.email || '',
              isGuideCreatingForOther: true,
              subjectTeacherName: tch.name,
              subjectTeacherEmail: tch.email || ''
            };
          }
          return {
            name: tch.name,
            email: tch.email || '',
            isGuideCreatingForOther: false,
            subjectTeacherName: tch.name,
            subjectTeacherEmail: tch.email || ''
          };
        }
      }
    }
    return { name: currentUser.name, email: currentUser.email || '', isGuideCreatingForOther: false };
  };

  const syncManualAlertText = (params: {
    nextGroupId: string;
    nextStudentId: string;
    nextSubjectId: string;
    nextCategory: ParentAlertCategory;
    forceTemplate?: boolean;
  }) => {
    const prevSt = visibleStudents.find(s => s.id === formStudentId);
    const prevGrp = groups.find(g => g.id === formGroupId);
    const nextSt = visibleStudents.find(s => s.id === params.nextStudentId);
    const nextGrp = groups.find(g => g.id === params.nextGroupId);
    const nextSub = subjects.find(s => s.id === params.nextSubjectId);
    const resolved = resolveSenderForGroupSubject(params.nextGroupId, params.nextSubjectId);

    setFormSenderName(resolved.name);
    setFormSenderEmail(resolved.email);

    // En modo automático solo se regenera si se fuerza explícitamente (ej. cambio de categoría)
    if (!formIsManualMode && !params.forceTemplate) {
      return;
    }

    if (params.forceTemplate || !formHasCustomText) {
      const tpl = buildTemplateMessage(
        params.nextCategory,
        nextSt,
        nextGrp,
        nextSub,
        resolved.name,
        resolved.email,
        resolved.isGuideCreatingForOther && resolved.subjectTeacherName
          ? {
              isGuideCreatingForOther: true,
              guideName: currentUser.name,
              subjectTeacherName: resolved.subjectTeacherName
            }
          : undefined
      );
      setFormTitle(tpl.title);
      setFormMessage(tpl.message);
      setFormHasCustomText(false);
      return;
    }

    // Si el usuario ya personalizó el texto manualmente y cambia de estudiante/sección,
    // actualizamos únicamente el nombre del estudiante, saludo del encargado y sección sin borrar su redacción.
    let updatedMsg = formMessage;
    let updatedTitle = formTitle;

    const prevName = getStudentFullName(prevSt);
    const nextName = getStudentFullName(nextSt);
    if (prevName && nextName && prevName !== nextName) {
      updatedMsg = updatedMsg.split(prevName).join(nextName);
      updatedTitle = updatedTitle.split(prevName).join(nextName);
    }

    const prevGreeting = getGuardianGreeting(prevSt);
    const nextGreeting = getGuardianGreeting(nextSt);
    if (prevGreeting && nextGreeting && prevGreeting !== nextGreeting) {
      updatedMsg = updatedMsg.split(prevGreeting).join(nextGreeting);
    }

    if (prevGrp && nextGrp && prevGrp.sectionCode !== nextGrp.sectionCode) {
      updatedMsg = updatedMsg.split(`Sección ${prevGrp.sectionCode}`).join(`Sección ${nextGrp.sectionCode}`);
      updatedTitle = updatedTitle.split(`Sección ${prevGrp.sectionCode}`).join(`Sección ${nextGrp.sectionCode}`);
    }

    setFormTitle(updatedTitle);
    setFormMessage(updatedMsg);
  };

  const openNewAlertModal = (prefill?: SuggestedAlertItem) => {
    if (prefill) {
      setFormIsManualMode(false);
      setFormHasCustomText(true);
      setFormSourceSuggested({
        id: prefill.id,
        signature: prefill.signature,
        baselineSnapshot: prefill.baselineSnapshot
      });
      setFormGroupId(prefill.group.id);
      setFormStudentId(prefill.student.id);
      setFormSubjectId(prefill.subject?.id || '');
      setFormCategory(prefill.category);
      setFormPriority(prefill.priority);
      setFormTitle(prefill.title);
      setFormMessage(prefill.suggestedMessage);
      setFormSenderName(prefill.teacherName || currentUser.name);
      setFormSenderEmail(prefill.teacherEmail || currentUser.email || '');
    } else {
      setFormIsManualMode(true);
      setFormHasCustomText(false);
      setFormSourceSuggested(null);
      const defaultGrp = groups[0];
      const defaultSt = visibleStudents.find(s => s.groupId === defaultGrp?.id) || visibleStudents[0];
      const defaultSub = scopedSubjectId ? subjects.find(s => s.id === scopedSubjectId) : undefined;
      setFormGroupId(defaultGrp?.id || '');
      setFormStudentId(defaultSt?.id || '');
      setFormSubjectId(scopedSubjectId || '');
      setFormCategory('GENERAL');
      setFormPriority('MEDIUM');
      setFormSenderName(currentUser.name);
      setFormSenderEmail(currentUser.email || '');
      const tpl = buildTemplateMessage('GENERAL', defaultSt, defaultGrp, defaultSub, currentUser.name, currentUser.email || '');
      setFormTitle(tpl.title);
      setFormMessage(tpl.message);
    }
    setIsModalOpen(true);
  };

  const modalGroupStudents = useMemo(
    () => visibleStudents.filter(s => s.groupId === formGroupId),
    [visibleStudents, formGroupId]
  );
  const selectedFormStudent = visibleStudents.find(s => s.id === formStudentId);
  const selectedFormGroup = groups.find(g => g.id === formGroupId);
  const selectedFormSubject = subjects.find(s => s.id === formSubjectId);
  const selectedFormCc = getCombinedCcForGroup(formGroupId);
  const selectedFormResolvedSender = resolveSenderForGroupSubject(formGroupId, formSubjectId);
  const modalSubjectOptions = useMemo(() => {
    const groupAsgs = assignments.filter(a => a.groupId === formGroupId);
    if (groupAsgs.length === 0) {
      return subjects.map(s => ({ id: s.id, label: s.name }));
    }
    const seen = new Set<string>();
    const opts: { id: string; label: string }[] = [];
    groupAsgs.forEach(asg => {
      if (seen.has(asg.subjectId)) return;
      seen.add(asg.subjectId);
      const sub = subjects.find(s => s.id === asg.subjectId);
      if (!sub) return;
      const tch = teachers.find(t => t.id === asg.teacherId) || (asg.teacherId === currentUser.id ? currentUser : undefined);
      const suffix =
        asg.teacherId === currentUser.id
          ? ' (Tu materia)'
          : tch
            ? ` — ${tch.name}`
            : '';
      opts.push({ id: sub.id, label: `${sub.name}${suffix}` });
    });
    return opts;
  }, [assignments, formGroupId, subjects, teachers, currentUser]);

  const handleSaveAlert = async (sendMode: 'PENDING' | 'WHATSAPP' | 'EMAIL') => {
    if (!formStudentId || !formGroupId || !formTitle.trim() || !formMessage.trim()) {
      alert('Completa la sección, el estudiante, el asunto y el mensaje.');
      return;
    }

    const st = visibleStudents.find(s => s.id === formStudentId);
    const { ccJoined } = getCombinedCcForGroup(formGroupId);
    const nowIso = new Date().toISOString();
    const newAlert: ParentAlert = {
      id: `palert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      institutionId,
      studentId: formStudentId,
      groupId: formGroupId,
      subjectId: formSubjectId || undefined,
      createdByUserId: currentUser.id,
      createdByName: formSenderName || currentUser.name,
      senderEmail: formSenderEmail.trim() || currentUser.email || undefined,
      ccEmail: ccJoined || undefined,
      category: formCategory,
      priority: formPriority,
      status: sendMode === 'WHATSAPP' ? 'SENT' : 'PENDING',
      title: formTitle.trim(),
      message: formMessage.trim(),
      guardianName: st?.guardianName,
      guardianContact: st?.parentContact,
      guardianEmail: st?.guardianEmail,
      sentVia: sendMode === 'WHATSAPP' ? 'WHATSAPP' : undefined,
      createdAt: nowIso,
      sentAt: sendMode === 'WHATSAPP' ? nowIso : undefined
    };

    await db.parentAlerts.add(newAlert);
    const sourceInfo = formSourceSuggested;
    setFormSourceSuggested(null);
    setIsModalOpen(false);
    setActiveSubTab('HISTORY');

    if (sendMode === 'WHATSAPP') {
      if (sourceInfo) {
        await markSuggestedSignalHandled(sourceInfo.id, sourceInfo.signature, {
          resetBaseline: sourceInfo.baselineSnapshot
        });
      } else {
        await resetStudentBaselineFromAlert(newAlert);
      }
      await loadData();
      if (onDataChanged) onDataChanged();
      await triggerWhatsApp(newAlert);
    } else if (sendMode === 'EMAIL') {
      const sentOk = await triggerEmail(newAlert);
      if (sentOk) {
        if (sourceInfo) {
          await markSuggestedSignalHandled(sourceInfo.id, sourceInfo.signature, {
            resetBaseline: sourceInfo.baselineSnapshot
          });
        } else {
          await resetStudentBaselineFromAlert(newAlert);
        }
      }
      await loadData();
      if (onDataChanged) onDataChanged();
    } else {
      // Guardado como borrador/pendiente sin enviar todavía: oculta la tarjeta duplicada sin reiniciar bloque
      if (sourceInfo) {
        await markSuggestedSignalHandled(sourceInfo.id, sourceInfo.signature);
      }
      await loadData();
      if (onDataChanged) onDataChanged();
    }
  };

  const triggerWhatsApp = async (alertItem: ParentAlert) => {
    const phone = cleanPhoneForWhatsApp(alertItem.guardianContact, alertRules.channels?.countryCode || '506');
    const text = encodeURIComponent(`*${alertItem.title}*\n\n${alertItem.message}`);
    const url = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');

    if (alertItem.status === 'PENDING') {
      await db.parentAlerts.update(alertItem.id, {
        status: 'SENT',
        sentVia: 'WHATSAPP',
        sentAt: new Date().toISOString()
      });
      await resetStudentBaselineFromAlert(alertItem);
      await loadData();
      if (onDataChanged) onDataChanged();
    }
  };

  const triggerEmail = async (alertItem: ParentAlert): Promise<boolean> => {
    const to = (alertItem.guardianEmail || '').trim();
    const { adminCc, ccList: baseCcList } = getCombinedCcForGroup(alertItem.groupId, alertItem.ccEmail);

    if (!to) {
      notifyToast('Este estudiante no tiene correo del padre o encargado registrado en el padrón.', 'warning', 'Falta correo del encargado');
      return false;
    }

    if (!adminCc) {
      const goConfig = await appConfirm(
        'Aún no has configurado el correo administrativo o institucional que irá siempre en copia (CC).\n\n¿Deseás configurarlo ahora en "Canales de Envío"?',
        { title: 'Correo en copia (CC) pendiente', confirmLabel: 'Ir a configurar', cancelLabel: 'Enviar sin CC', variant: 'warning' }
      );
      if (goConfig) {
        setActiveSubTab('RULES');
        return false;
      }
    }

    const ccList: string[] = [...baseCcList];
    // Si el envío se dispara desde otro usuario distinto al docente de la materia (ej. Dirección o Guía), copiamos al docente de la materia si tiene correo
    if (
      alertItem.senderEmail?.trim() &&
      alertItem.senderEmail.trim().toLowerCase() !== (currentUser.email || '').trim().toLowerCase() &&
      !ccList.some(e => e.toLowerCase() === alertItem.senderEmail!.trim().toLowerCase())
    ) {
      ccList.push(alertItem.senderEmail.trim());
    }
    if (alertItem.groupId && alertItem.subjectId) {
      const matchedAsg = assignments.find(a => a.groupId === alertItem.groupId && a.subjectId === alertItem.subjectId);
      const subjTch = matchedAsg ? teachers.find(t => t.id === matchedAsg.teacherId) : undefined;
      const subjTchEmail = (subjTch?.email || '').trim();
      if (subjTchEmail && !ccList.some(e => e.toLowerCase() === subjTchEmail.toLowerCase())) {
        ccList.push(subjTchEmail);
      }
    }

    const st = visibleStudents.find(s => s.id === alertItem.studentId);
    const grp = groups.find(g => g.id === alertItem.groupId);
    const sub = alertItem.subjectId ? subjects.find(s => s.id === alertItem.subjectId) : undefined;
    const catMeta = CATEGORY_META[alertItem.category] || CATEGORY_META.GENERAL;

    notifyToast(`Enviando correo a ${to}...`, 'info', 'Enviando alerta', 2500);

    const serverRes = await sendAlertEmailViaServer({
      to,
      cc: ccList,
      replyTo: alertItem.senderEmail || currentUser.email || undefined,
      subject: `[${institutionName}] ${alertItem.title}`,
      institutionName,
      studentName: st ? `${st.firstLastName} ${st.secondLastName} ${st.firstName}`.trim() : 'Estudiante',
      sectionCode: grp?.sectionCode || '—',
      subjectName: sub?.name,
      teacherName: alertItem.createdByName || currentUser.name,
      categoryLabel: catMeta.label,
      title: alertItem.title,
      message: alertItem.message
    });

    if (serverRes.ok) {
      const savedCc = ccList.join(', ');
      await db.parentAlerts.update(alertItem.id, {
        status: 'SENT',
        sentVia: 'EMAIL',
        ccEmail: savedCc || alertItem.ccEmail,
        sentAt: new Date().toISOString()
      });
      await resetStudentBaselineFromAlert(alertItem);
      await loadData();
      if (onDataChanged) onDataChanged();
      notifyToast(
        `Correo enviado a ${to}${savedCc ? ` (con copia CC a ${savedCc})` : ''}.`,
        'success',
        'Correo enviado'
      );
      return true;
    }

    if (!serverRes.configured) {
      const openGmail = await appConfirm(
        `${serverRes.error || 'El envío automático por servidor aún no tiene credenciales configuradas en Vercel.'}\n\n¿Querés abrir Gmail Web con el correo ya redactado para enviarlo ahora mismo?`,
        { title: 'Envío automático pendiente de clave', confirmLabel: 'Abrir Gmail Web', cancelLabel: 'Cerrar', variant: 'warning' }
      );
      if (openGmail) {
        const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}${ccList.length > 0 ? `&cc=${encodeURIComponent(ccList.join(','))}` : ''}&su=${encodeURIComponent(`[${institutionName}] ${alertItem.title}`)}&body=${encodeURIComponent(alertItem.message)}`;
        window.open(gmailUrl, '_blank', 'noopener,noreferrer');
      }
      return false;
    }

    notifyToast(serverRes.error || 'No se pudo enviar el correo desde el servidor.', 'error', 'Error al enviar correo');
    return false;
  };

  const handleQuickSendSuggested = async (item: SuggestedAlertItem, channel: 'WHATSAPP' | 'EMAIL') => {
    const nowIso = new Date().toISOString();
    const { ccJoined } = getCombinedCcForGroup(item.group.id);
    const newAlert: ParentAlert = {
      id: `palert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      institutionId,
      studentId: item.student.id,
      groupId: item.group.id,
      subjectId: item.subject?.id,
      createdByUserId: currentUser.id,
      createdByName: item.teacherName || currentUser.name,
      senderEmail: item.teacherEmail || currentUser.email || undefined,
      ccEmail: ccJoined || undefined,
      category: item.category,
      priority: item.priority,
      status: channel === 'WHATSAPP' ? 'SENT' : 'PENDING',
      title: item.title,
      message: item.suggestedMessage,
      guardianName: item.student.guardianName,
      guardianContact: item.student.parentContact,
      guardianEmail: item.student.guardianEmail,
      sentVia: channel === 'WHATSAPP' ? 'WHATSAPP' : undefined,
      createdAt: nowIso,
      sentAt: channel === 'WHATSAPP' ? nowIso : undefined
    };
    await db.parentAlerts.add(newAlert);

    if (channel === 'WHATSAPP') {
      await markSuggestedSignalHandled(item.id, item.signature, {
        resetBaseline: item.baselineSnapshot
      });
      await loadData();
      await triggerWhatsApp(newAlert);
    } else {
      const sentOk = await triggerEmail(newAlert);
      if (sentOk) {
        await markSuggestedSignalHandled(item.id, item.signature, {
          resetBaseline: item.baselineSnapshot
        });
        await loadData();
      } else {
        // Si falló o se canceló el envío de correo, no dejamos un borrador huérfano ni reiniciamos el contador
        await db.parentAlerts.delete(newAlert.id);
        await loadData();
      }
    }
  };

  const handleMarkAcknowledged = async (alertItem: ParentAlert) => {
    await db.parentAlerts.update(alertItem.id, {
      status: 'ACKNOWLEDGED',
      acknowledgedAt: new Date().toISOString()
    });
    await loadData();
    if (onDataChanged) onDataChanged();
  };

  const handleDeleteAlert = async (id: string) => {
    if (!(await appConfirm('¿Eliminar esta alerta del historial?', { title: 'Eliminar alerta', confirmLabel: 'Eliminar', variant: 'danger' }))) return;
    await db.parentAlerts.delete(id);
    await loadData();
    if (onDataChanged) onDataChanged();
  };

  const handleCopyAlert = (alertItem: ParentAlert) => {
    navigator.clipboard?.writeText(`${alertItem.title}\n\n${alertItem.message}`);
    setCopiedId(alertItem.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const filteredSuggested = suggestedAlerts.filter(item => {
    if (filterGroupId !== 'ALL' && item.group.id !== filterGroupId) return false;
    if (filterCategory !== 'ALL' && item.category !== filterCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const name = `${item.student.firstName} ${item.student.firstLastName} ${item.student.secondLastName || ''}`.toLowerCase();
      return (
        name.includes(q) ||
        item.group.sectionCode.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.reasonBadge.toLowerCase().includes(q) ||
        (item.student.guardianName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredHistory = alerts.filter(al => {
    if (filterGroupId !== 'ALL' && al.groupId !== filterGroupId) return false;
    if (filterCategory !== 'ALL' && al.category !== filterCategory) return false;
    if (filterStatus !== 'ALL' && al.status !== filterStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const st = visibleStudents.find(s => s.id === al.studentId);
      const stName = st ? `${st.firstName} ${st.firstLastName} ${st.secondLastName || ''}`.toLowerCase() : '';
      return (
        stName.includes(q) ||
        al.title.toLowerCase().includes(q) ||
        al.message.toLowerCase().includes(q) ||
        (al.guardianName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingCount = alerts.filter(a => a.status === 'PENDING').length;
  const sentCount = alerts.filter(a => a.status === 'SENT').length;
  const ackCount = alerts.filter(a => a.status === 'ACKNOWLEDGED').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Cabecera Principal */}
      <div
        className="glass-panel"
        style={{
          padding: '22px 26px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          border: '1px solid var(--border-subtle)',
          background: 'var(--bg-card)',
          borderRadius: '18px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '46px',
            height: '46px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #ef4444 0%, #f59e0b 100%)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 6px 16px rgba(239, 68, 68, 0.3)',
            flexShrink: 0
          }}>
            <BellRing size={22} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900 }}>
              {scopedSubjectId && groups[0] && subjects[0]
                ? `Alertas — Secc. ${groups[0].sectionCode} • ${subjects[0].name}`
                : 'Alertas y Comunicados a Padres / Encargados'}
            </h2>
            <p style={{ margin: '3px 0 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              {scopedSubjectId && groups[0] && subjects[0]
                ? `Mostrando exclusivamente las alertas de la Sección ${groups[0].sectionCode} en ${subjects[0].name}.`
                : 'Crea alertas manuales cuando gustes y activa solo las reglas automáticas que necesites (ausencias, cotidiano 0/1, tareas sin entregar, exámenes bajos).'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveSubTab('RULES')}
            className="btn btn-secondary"
            style={{
              fontWeight: 700,
              padding: '10px 16px',
              borderRadius: '12px',
              borderColor: activeRulesCount > 0 ? 'rgba(79, 70, 229, 0.4)' : 'var(--border-subtle)',
              color: activeRulesCount > 0 ? '#4f46e5' : 'var(--text-main)'
            }}
          >
            <Settings size={16} />
            <span>Configurar Automáticas ({activeRulesCount}/6)</span>
          </button>

          <button
            type="button"
            onClick={() => openNewAlertModal()}
            className="btn btn-primary"
            style={{
              background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
              border: 'none',
              fontWeight: 800,
              padding: '10px 18px',
              borderRadius: '12px',
              boxShadow: '0 4px 12px rgba(239, 68, 68, 0.3)'
            }}
          >
            <Plus size={17} />
            <span>Nueva Alerta Manual</span>
          </button>
        </div>
      </div>

      {/* KPIs de Resumen */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
        <div
          onClick={() => setActiveSubTab(activeRulesCount > 0 ? 'SUGGESTED' : 'RULES')}
          className="glass-panel hover-lift"
          style={{ padding: '16px 20px', borderRadius: '14px', cursor: 'pointer', border: '1px solid rgba(245, 158, 11, 0.3)' }}
        >
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#d97706', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle size={15} /> Alertas Automáticas ({activeRulesCount} reglas)
          </div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px' }}>
            {activeRulesCount === 0 ? 'Inactivo' : suggestedAlerts.length}
          </div>
        </div>

        <div
          onClick={() => { setActiveSubTab('HISTORY'); setFilterStatus('PENDING'); }}
          className="glass-panel hover-lift"
          style={{ padding: '16px 20px', borderRadius: '14px', cursor: 'pointer', border: '1px solid var(--border-subtle)' }}
        >
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Clock size={15} /> Pendientes de Enviar
          </div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px' }}>{pendingCount}</div>
        </div>

        <div
          onClick={() => { setActiveSubTab('HISTORY'); setFilterStatus('SENT'); }}
          className="glass-panel hover-lift"
          style={{ padding: '16px 20px', borderRadius: '14px', cursor: 'pointer', border: '1px solid var(--border-subtle)' }}
        >
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#2563eb', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Send size={15} /> Enviadas al Hogar
          </div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px' }}>{sentCount}</div>
        </div>

        <div
          onClick={() => { setActiveSubTab('HISTORY'); setFilterStatus('ACKNOWLEDGED'); }}
          className="glass-panel hover-lift"
          style={{ padding: '16px 20px', borderRadius: '14px', cursor: 'pointer', border: '1px solid var(--border-subtle)' }}
        >
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#059669', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle2 size={15} /> Confirmadas / Atendidas
          </div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px' }}>{ackCount}</div>
        </div>
      </div>

      {/* Selector de Sub-pestañas + Filtros */}
      <div
        className="glass-panel"
        style={{
          padding: '16px 20px',
          borderRadius: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{
            display: 'flex',
            background: 'var(--bg-main)',
            padding: '4px',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle)',
            gap: '4px',
            flexWrap: 'wrap'
          }}>
            <button
              type="button"
              onClick={() => setActiveSubTab('SUGGESTED')}
              className={`btn btn-sm ${activeSubTab === 'SUGGESTED' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ fontWeight: 700, padding: '7px 14px' }}
            >
              <Sparkles size={14} />
              <span>Alertas Automáticas ({suggestedAlerts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('HISTORY')}
              className={`btn btn-sm ${activeSubTab === 'HISTORY' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ fontWeight: 700, padding: '7px 14px' }}
            >
              <BellRing size={14} />
              <span>Manuales e Historial ({alerts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('RULES')}
              className={`btn btn-sm ${activeSubTab === 'RULES' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ fontWeight: 700, padding: '7px 14px' }}
            >
              <SlidersHorizontal size={14} />
              <span>Configurar Reglas ({activeRulesCount})</span>
            </button>
          </div>

          {activeSubTab !== 'RULES' && (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', minWidth: '240px' }}>
                <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Buscar estudiante, encargado o sección..."
                  className="input-field"
                  style={{ width: '100%', paddingLeft: '36px', paddingRight: '12px', fontSize: '0.86rem' }}
                />
              </div>

              <select
                value={filterGroupId}
                onChange={e => setFilterGroupId(e.target.value)}
                className="input-field"
                style={{ padding: '8px 12px', fontSize: '0.85rem', fontWeight: 700 }}
              >
                <option value="ALL">Todas las Secciones ({groups.length})</option>
                {groups.map(g => (
                  <option key={g.id} value={g.id}>
                    Sección {g.sectionCode}
                  </option>
                ))}
              </select>

              <select
                value={filterCategory}
                onChange={e => setFilterCategory(e.target.value as any)}
                className="input-field"
                style={{ padding: '8px 12px', fontSize: '0.85rem', fontWeight: 700 }}
              >
                <option value="ALL">Todas las Categorías</option>
                <option value="ABSENCE">Ausencias / Fugas</option>
                <option value="LOW_COTIDIANO">Cotidiano Bajo (0 o 1)</option>
                <option value="MISSING_TASK">Tareas sin Entregar</option>
                <option value="LOW_EXAM">Exámenes Bajos</option>
                <option value="LOW_GRADE">Promedio Bajo</option>
                <option value="CONDUCT">Conducta</option>
                <option value="CONGRATULATION">Felicitación</option>
                <option value="GENERAL">Aviso / Citación</option>
              </select>

              {activeSubTab === 'HISTORY' && (
                <select
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value as any)}
                  className="input-field"
                  style={{ padding: '8px 12px', fontSize: '0.85rem', fontWeight: 700 }}
                >
                  <option value="ALL">Todos los Estados</option>
                  <option value="PENDING">Pendientes</option>
                  <option value="SENT">Enviadas</option>
                  <option value="ACKNOWLEDGED">Confirmadas</option>
                </select>
              )}
            </div>
          )}

          {/* Barra rápida por Sección con contador individual de alertas (evita desorden con muchos grupos) */}
          {activeSubTab !== 'RULES' && groups.length > 1 && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              overflowX: 'auto',
              paddingBottom: '2px',
              WebkitOverflowScrolling: 'touch'
            }}>
              {(() => {
                const totalForTab = activeSubTab === 'SUGGESTED' ? suggestedAlerts.length : alerts.length;
                const sortedGroups = [...groups].sort((a, b) => {
                  const aG = a.guideTeacherId === currentUser.id ? 0 : 1;
                  const bG = b.guideTeacherId === currentUser.id ? 0 : 1;
                  if (aG !== bG) return aG - bG;
                  return a.sectionCode.localeCompare(b.sectionCode, 'es', { numeric: true });
                });
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => setFilterGroupId('ALL')}
                      style={{
                        flexShrink: 0,
                        padding: '6px 12px',
                        borderRadius: '999px',
                        border: filterGroupId === 'ALL' ? '1.5px solid #4f46e5' : '1px solid var(--border-subtle)',
                        background: filterGroupId === 'ALL' ? '#4f46e5' : 'var(--bg-surface)',
                        color: filterGroupId === 'ALL' ? '#ffffff' : 'var(--text-main)',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      Todas ({totalForTab})
                    </button>
                    {sortedGroups.map(g => {
                      const cnt = activeSubTab === 'SUGGESTED'
                        ? suggestedAlerts.filter(s => s.group.id === g.id).length
                        : alerts.filter(a => a.groupId === g.id).length;
                      const isActive = filterGroupId === g.id;
                      const isGuide = g.guideTeacherId === currentUser.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setFilterGroupId(g.id)}
                          style={{
                            flexShrink: 0,
                            padding: '6px 12px',
                            borderRadius: '999px',
                            border: isActive
                              ? '1.5px solid #4f46e5'
                              : cnt > 0
                                ? '1px solid rgba(239, 68, 68, 0.35)'
                                : '1px solid var(--border-subtle)',
                            background: isActive ? '#4f46e5' : cnt > 0 ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-surface)',
                            color: isActive ? '#ffffff' : 'var(--text-main)',
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <span>{isGuide ? '⭐ ' : ''}Secc. {g.sectionCode}</span>
                          <span style={{
                            padding: '1px 6px',
                            borderRadius: '999px',
                            fontSize: '0.68rem',
                            fontWeight: 900,
                            background: isActive
                              ? 'rgba(255,255,255,0.22)'
                              : cnt > 0
                                ? '#ef4444'
                                : 'var(--bg-card-solid)',
                            color: isActive || cnt > 0 ? '#ffffff' : 'var(--text-muted)'
                          }}>
                            {cnt}
                          </span>
                        </button>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          SUB-PESTAÑA 3: CONFIGURADOR DE REGLAS AUTOMÁTICAS (SOLO SI SE ACTIVAN)
         ===================================================================== */}
      {activeSubTab === 'RULES' && (
        <div className="glass-panel" style={{ padding: '24px', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '14px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <SlidersHorizontal size={18} color="#4f46e5" />
                Configuración de Alertas Automáticas
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Solo se generarán alertas automáticas para las reglas que actives aquí. Las demás permanecerán apagadas.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              {rulesSavedNotice && (
                <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.16)', color: '#059669', fontWeight: 800, padding: '6px 12px' }}>
                  <Check size={14} /> Configuración guardada
                </span>
              )}
              <button
                type="button"
                onClick={() => handleSaveRules(DEFAULT_ALERT_RULES)}
                className="btn btn-ghost btn-sm"
                style={{ color: '#ef4444', fontWeight: 700 }}
              >
                Desactivar todas
              </button>
              <button
                type="button"
                onClick={() => handleSaveRules(alertRules)}
                className="btn btn-primary btn-sm"
                style={{ fontWeight: 800, padding: '8px 16px' }}
              >
                <Check size={15} /> Guardar Configuración
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '14px' }}>
            {/* 1. Ausencias, Fugas y Tardías */}
            <div style={{
              padding: '18px',
              borderRadius: '14px',
              background: alertRules.absences.enabled ? 'rgba(245, 158, 11, 0.06)' : 'var(--bg-surface)',
              border: `1.5px solid ${alertRules.absences.enabled ? '#f59e0b' : 'var(--border-subtle)'}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                  <UserX size={18} color="#d97706" />
                  <span>Ausencias, Fugas y Tardías</span>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>
                  <input
                    type="checkbox"
                    checked={alertRules.absences.enabled}
                    onChange={e => setAlertRules(prev => ({ ...prev, absences: { ...prev.absences, enabled: e.target.checked } }))}
                    style={{ width: '18px', height: '18px', accentColor: '#4f46e5' }}
                  />
                  <span>{alertRules.absences.enabled ? 'Activa' : 'Apagada'}</span>
                </label>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', opacity: alertRules.absences.enabled ? 1 : 0.55 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.83rem' }}>
                  <span>Alertar al acumular ausencias injustificadas ≥</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    disabled={!alertRules.absences.enabled}
                    value={alertRules.absences.minUnexcused}
                    onChange={e => setAlertRules(prev => ({ ...prev, absences: { ...prev.absences, minUnexcused: Math.max(1, Number(e.target.value) || 1) } }))}
                    className="input-field"
                    style={{ width: '74px', padding: '5px 8px', textAlign: 'center', fontWeight: 700 }}
                  />
                </div>
                <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                  Acumulables entre clases. Al enviar la alerta, el contador de ese estudiante se reinicia para avisar hasta el siguiente bloque (ej. 3, luego 6, 9…).
                </span>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.83rem' }}>
                  <span>Alertar a partir de tardías (0 = no alertar):</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    disabled={!alertRules.absences.enabled}
                    value={alertRules.absences.minTardies}
                    onChange={e => setAlertRules(prev => ({ ...prev, absences: { ...prev.absences, minTardies: Math.max(0, Number(e.target.value) || 0) } }))}
                    className="input-field"
                    style={{ width: '74px', padding: '5px 8px', textAlign: 'center', fontWeight: 700 }}
                  />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    disabled={!alertRules.absences.enabled}
                    checked={alertRules.absences.alertOnEscape}
                    onChange={e => setAlertRules(prev => ({ ...prev, absences: { ...prev.absences, alertOnEscape: e.target.checked } }))}
                    style={{ accentColor: '#4f46e5' }}
                  />
                  <span>Alertar inmediatamente ante fuga / escape de lección</span>
                </label>
              </div>
            </div>

            {/* 2. Trabajo Cotidiano Bajo (1 o 0) */}
            <div style={{
              padding: '18px',
              borderRadius: '14px',
              background: alertRules.lowCotidiano.enabled ? 'rgba(8, 145, 178, 0.06)' : 'var(--bg-surface)',
              border: `1.5px solid ${alertRules.lowCotidiano.enabled ? '#0891b2' : 'var(--border-subtle)'}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                  <Target size={18} color="#0891b2" />
                  <span>Cotidiano Bajo en Clase</span>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>
                  <input
                    type="checkbox"
                    checked={alertRules.lowCotidiano.enabled}
                    onChange={e => setAlertRules(prev => ({ ...prev, lowCotidiano: { ...prev.lowCotidiano, enabled: e.target.checked } }))}
                    style={{ width: '18px', height: '18px', accentColor: '#4f46e5' }}
                  />
                  <span>{alertRules.lowCotidiano.enabled ? 'Activa' : 'Apagada'}</span>
                </label>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', opacity: alertRules.lowCotidiano.enabled ? 1 : 0.55 }}>
                <label style={{ fontSize: '0.83rem' }}>Contar clases donde obtiene:</label>
                <select
                  disabled={!alertRules.lowCotidiano.enabled}
                  value={alertRules.lowCotidiano.maxLevel}
                  onChange={e => setAlertRules(prev => ({ ...prev, lowCotidiano: { ...prev.lowCotidiano, maxLevel: Number(e.target.value) as 0 | 1 } }))}
                  className="input-field"
                  style={{ width: '100%', padding: '7px 10px', fontSize: '0.84rem', fontWeight: 700 }}
                >
                  <option value={1}>Nivel 1 (Inicial) o 0 (No trabajó)</option>
                  <option value={0}>Solo Nivel 0 (No realizó / 0 puntos)</option>
                </select>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.83rem' }}>
                  <span>Alertar al acumular cuántas clases bajas:</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    disabled={!alertRules.lowCotidiano.enabled}
                    value={alertRules.lowCotidiano.minLowCount ?? 3}
                    onChange={e => setAlertRules(prev => ({ ...prev, lowCotidiano: { ...prev.lowCotidiano, minLowCount: Math.max(1, Number(e.target.value) || 1) } }))}
                    className="input-field"
                    style={{ width: '74px', padding: '5px 8px', textAlign: 'center', fontWeight: 700 }}
                  />
                </div>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Acumulable por bloques (al enviar se reinicia el contador de ese estudiante). Omite los 0 por ausencias justificadas.
                </span>
              </div>
            </div>

            {/* 3. Tareas No Entregadas */}
            <div style={{
              padding: '18px',
              borderRadius: '14px',
              background: alertRules.missingTasks.enabled ? 'rgba(234, 88, 12, 0.06)' : 'var(--bg-surface)',
              border: `1.5px solid ${alertRules.missingTasks.enabled ? '#ea580c' : 'var(--border-subtle)'}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                  <CheckSquare size={18} color="#ea580c" />
                  <span>Tareas No Entregadas</span>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>
                  <input
                    type="checkbox"
                    checked={alertRules.missingTasks.enabled}
                    onChange={e => setAlertRules(prev => ({ ...prev, missingTasks: { ...prev.missingTasks, enabled: e.target.checked } }))}
                    style={{ width: '18px', height: '18px', accentColor: '#4f46e5' }}
                  />
                  <span>{alertRules.missingTasks.enabled ? 'Activa' : 'Apagada'}</span>
                </label>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', opacity: alertRules.missingTasks.enabled ? 1 : 0.55 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.83rem' }}>
                  <span>Alertar al tener tareas sin entregar (nota 0) ≥</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    disabled={!alertRules.missingTasks.enabled}
                    value={alertRules.missingTasks.minMissingCount}
                    onChange={e => setAlertRules(prev => ({ ...prev, missingTasks: { ...prev.missingTasks, minMissingCount: Math.max(1, Number(e.target.value) || 1) } }))}
                    className="input-field"
                    style={{ width: '74px', padding: '5px 8px', textAlign: 'center', fontWeight: 700 }}
                  />
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Solo evalúa tareas que ya tengan notas registradas en el grupo.
                </span>
              </div>
            </div>

            {/* 4. Exámenes / Evaluaciones Muy Bajas */}
            <div style={{
              padding: '18px',
              borderRadius: '14px',
              background: alertRules.lowExams.enabled ? 'rgba(225, 29, 72, 0.06)' : 'var(--bg-surface)',
              border: `1.5px solid ${alertRules.lowExams.enabled ? '#e11d48' : 'var(--border-subtle)'}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                  <FileText size={18} color="#e11d48" />
                  <span>Exámenes / Evaluaciones Bajas</span>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>
                  <input
                    type="checkbox"
                    checked={alertRules.lowExams.enabled}
                    onChange={e => setAlertRules(prev => ({ ...prev, lowExams: { ...prev.lowExams, enabled: e.target.checked } }))}
                    style={{ width: '18px', height: '18px', accentColor: '#4f46e5' }}
                  />
                  <span>{alertRules.lowExams.enabled ? 'Activa' : 'Apagada'}</span>
                </label>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', opacity: alertRules.lowExams.enabled ? 1 : 0.55 }}>
                <label style={{ fontSize: '0.82rem' }}>¿Qué notas de examen alertar?</label>
                <select
                  disabled={!alertRules.lowExams.enabled}
                  value={alertRules.lowExams.mode || 'BELOW_MIN'}
                  onChange={e => setAlertRules(prev => ({ ...prev, lowExams: { ...prev.lowExams, mode: e.target.value as 'BELOW_MIN' | 'ALL_GRADED' } }))}
                  className="input-field"
                  style={{ width: '100%', padding: '7px 10px', fontSize: '0.83rem', fontWeight: 700 }}
                >
                  <option value="BELOW_MIN">Solo exámenes menores al mínimo</option>
                  <option value="ALL_GRADED">Todos los exámenes calificados</option>
                </select>
                {(alertRules.lowExams.mode || 'BELOW_MIN') === 'BELOW_MIN' && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.83rem' }}>
                    <span>Alertar si saca nota menor a (0-100):</span>
                    <input
                      type="number"
                      min={10}
                      max={95}
                      disabled={!alertRules.lowExams.enabled}
                      value={alertRules.lowExams.minScore100}
                      onChange={e => setAlertRules(prev => ({ ...prev, lowExams: { ...prev.lowExams, minScore100: Math.max(10, Math.min(95, Number(e.target.value) || 60)) } }))}
                      className="input-field"
                      style={{ width: '74px', padding: '5px 8px', textAlign: 'center', fontWeight: 700 }}
                    />
                  </div>
                )}
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Podés alertar solo notas bajas (ej. &lt; 65 o &lt; 70) o avisar cada examen calificado.
                </span>
              </div>
            </div>

            {/* 5. Promedio Acumulado Bajo */}
            <div style={{
              padding: '18px',
              borderRadius: '14px',
              background: alertRules.lowAverage.enabled ? 'rgba(220, 38, 38, 0.06)' : 'var(--bg-surface)',
              border: `1.5px solid ${alertRules.lowAverage.enabled ? '#dc2626' : 'var(--border-subtle)'}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                  <TrendingDown size={18} color="#dc2626" />
                  <span>Promedio General Bajo</span>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>
                  <input
                    type="checkbox"
                    checked={alertRules.lowAverage.enabled}
                    onChange={e => setAlertRules(prev => ({ ...prev, lowAverage: { ...prev.lowAverage, enabled: e.target.checked } }))}
                    style={{ width: '18px', height: '18px', accentColor: '#4f46e5' }}
                  />
                  <span>{alertRules.lowAverage.enabled ? 'Activa' : 'Apagada'}</span>
                </label>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', opacity: alertRules.lowAverage.enabled ? 1 : 0.55 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.83rem' }}>
                  <span>Alertar si la proyección es menor a:</span>
                  <input
                    type="number"
                    min={10}
                    max={95}
                    disabled={!alertRules.lowAverage.enabled}
                    value={alertRules.lowAverage.minGrade}
                    onChange={e => setAlertRules(prev => ({ ...prev, lowAverage: { ...prev.lowAverage, minGrade: Math.max(10, Math.min(95, Number(e.target.value) || 70)) } }))}
                    className="input-field"
                    style={{ width: '74px', padding: '5px 8px', textAlign: 'center', fontWeight: 700 }}
                  />
                </div>
                <select
                  disabled={!alertRules.lowAverage.enabled}
                  value={alertRules.lowAverage.scope || 'BOTH'}
                  onChange={e => setAlertRules(prev => ({ ...prev, lowAverage: { ...prev.lowAverage, scope: e.target.value as 'PERIOD' | 'ANNUAL' | 'BOTH' } }))}
                  className="input-field"
                  style={{ width: '100%', padding: '7px 10px', fontSize: '0.82rem', fontWeight: 700 }}
                >
                  <option value="BOTH">Proyección de Periodo y Anual</option>
                  <option value="PERIOD">Solo proyección del Periodo</option>
                  <option value="ANNUAL">Solo proyección Anual</option>
                </select>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    disabled={!alertRules.lowAverage.enabled}
                    checked={alertRules.lowAverage.requireExamAndTask !== false}
                    onChange={e => setAlertRules(prev => ({ ...prev, lowAverage: { ...prev.lowAverage, requireExamAndTask: e.target.checked } }))}
                    style={{ accentColor: '#4f46e5' }}
                  />
                  <span>Solo activar cuando ya haya al menos 1 examen y 1 tarea evaluada</span>
                </label>
              </div>
            </div>

            {/* 6. Incidentes de Conducta */}
            <div style={{
              padding: '18px',
              borderRadius: '14px',
              background: alertRules.conduct.enabled ? 'rgba(147, 51, 234, 0.06)' : 'var(--bg-surface)',
              border: `1.5px solid ${alertRules.conduct.enabled ? '#9333ea' : 'var(--border-subtle)'}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                  <ShieldAlert size={18} color="#9333ea" />
                  <span>Boletas de Conducta</span>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>
                  <input
                    type="checkbox"
                    checked={alertRules.conduct.enabled}
                    onChange={e => setAlertRules(prev => ({ ...prev, conduct: { ...prev.conduct, enabled: e.target.checked } }))}
                    style={{ width: '18px', height: '18px', accentColor: '#4f46e5' }}
                  />
                  <span>{alertRules.conduct.enabled ? 'Activa' : 'Apagada'}</span>
                </label>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', opacity: alertRules.conduct.enabled ? 1 : 0.55 }}>
                <label style={{ fontSize: '0.83rem' }}>Nivel de faltas a notificar:</label>
                <select
                  disabled={!alertRules.conduct.enabled}
                  value={alertRules.conduct.level}
                  onChange={e => setAlertRules(prev => ({ ...prev, conduct: { ...prev.conduct, level: e.target.value as 'ALL' | 'GRAVE_OR_HIGHER' } }))}
                  className="input-field"
                  style={{ width: '100%', padding: '7px 10px', fontSize: '0.84rem', fontWeight: 700 }}
                >
                  <option value="ALL">Todas las faltas (Leves, Graves y Muy Graves)</option>
                  <option value="GRAVE_OR_HIGHER">Solo Faltas Graves y Muy Graves</option>
                </select>
              </div>
            </div>
          </div>

          {/* CANALES DE ENVÍO: WHATSAPP Y CORREO ELECTRÓNICO */}
          <div style={{
            marginTop: '6px',
            paddingTop: '18px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 900, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Send size={16} color="#10b981" />
                Canales de Envío a Encargados (WhatsApp y Correo)
              </h4>
              <p style={{ margin: '3px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Elegí por cuáles canales querés enviar las alertas. Luego, al conectar la nube (Supabase / API de envíos), estos canales quedarán listos para envío automático en segundo plano.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '14px' }}>
              {/* Canal WhatsApp */}
              <div style={{
                padding: '16px 18px',
                borderRadius: '14px',
                background: alertRules.channels?.whatsappEnabled !== false ? 'rgba(22, 163, 74, 0.06)' : 'var(--bg-surface)',
                border: `1.5px solid ${alertRules.channels?.whatsappEnabled !== false ? '#16a34a' : 'var(--border-subtle)'}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: '#15803d' }}>
                    <MessageCircle size={18} />
                    <span>Alertar por WhatsApp</span>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>
                    <input
                      type="checkbox"
                      checked={alertRules.channels?.whatsappEnabled !== false}
                      onChange={e =>
                        setAlertRules(prev => ({
                          ...prev,
                          channels: {
                            whatsappEnabled: e.target.checked,
                            emailEnabled: prev.channels?.emailEnabled !== false,
                            countryCode: prev.channels?.countryCode || '506',
                            ccEmail: prev.channels?.ccEmail || ''
                          }
                        }))
                      }
                      style={{ width: '18px', height: '18px', accentColor: '#16a34a' }}
                    />
                    <span>{alertRules.channels?.whatsappEnabled !== false ? 'Activo' : 'Apagado'}</span>
                  </label>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', fontSize: '0.82rem', opacity: alertRules.channels?.whatsappEnabled !== false ? 1 : 0.5 }}>
                  <span>Código de país por defecto:</span>
                  <input
                    type="text"
                    disabled={alertRules.channels?.whatsappEnabled === false}
                    value={alertRules.channels?.countryCode || '506'}
                    onChange={e =>
                      setAlertRules(prev => ({
                        ...prev,
                        channels: {
                          whatsappEnabled: prev.channels?.whatsappEnabled !== false,
                          emailEnabled: prev.channels?.emailEnabled !== false,
                          countryCode: e.target.value.replace(/\D/g, '').slice(0, 4),
                          ccEmail: prev.channels?.ccEmail || ''
                        }
                      }))
                    }
                    className="input-field"
                    style={{ width: '82px', padding: '5px 8px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}
                    placeholder="506"
                  />
                </div>
              </div>

              {/* Canal Correo Electrónico */}
              <div style={{
                padding: '16px 18px',
                borderRadius: '14px',
                background: alertRules.channels?.emailEnabled !== false ? 'rgba(37, 99, 235, 0.06)' : 'var(--bg-surface)',
                border: `1.5px solid ${alertRules.channels?.emailEnabled !== false ? '#2563eb' : 'var(--border-subtle)'}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: '#2563eb' }}>
                    <Mail size={18} />
                    <span>Alertar por Correo Electrónico</span>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>
                    <input
                      type="checkbox"
                      checked={alertRules.channels?.emailEnabled !== false}
                      onChange={e =>
                        setAlertRules(prev => ({
                          ...prev,
                          channels: {
                            whatsappEnabled: prev.channels?.whatsappEnabled !== false,
                            emailEnabled: e.target.checked,
                            countryCode: prev.channels?.countryCode || '506',
                            ccEmail: prev.channels?.ccEmail || ''
                          }
                        }))
                      }
                      style={{ width: '18px', height: '18px', accentColor: '#2563eb' }}
                    />
                    <span>{alertRules.channels?.emailEnabled !== false ? 'Activo' : 'Apagado'}</span>
                  </label>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.82rem', opacity: alertRules.channels?.emailEnabled !== false ? 1 : 0.5 }}>
                  <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                    Correo administrativo / institucional en copia obligatoria (CC) *:
                  </span>
                  <input
                    type="email"
                    disabled={alertRules.channels?.emailEnabled === false}
                    value={alertRules.channels?.ccEmail || ''}
                    onChange={e =>
                      setAlertRules(prev => ({
                        ...prev,
                        channels: {
                          whatsappEnabled: prev.channels?.whatsappEnabled !== false,
                          emailEnabled: prev.channels?.emailEnabled !== false,
                          countryCode: prev.channels?.countryCode || '506',
                          ccEmail: e.target.value
                        }
                      }))
                    }
                    className="input-field"
                    style={{ width: '100%', padding: '7px 10px', fontSize: '0.84rem' }}
                    placeholder="direccion@colegio.ed.cr o administracion@colegio.ed.cr"
                  />
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                    • <strong>De:</strong> correo del docente de la materia donde ocurrió la alerta.<br />
                    • <strong>Para:</strong> correo del padre o encargado legal.<br />
                    • <strong>Siempre con copia (CC):</strong> este correo administrativo / institucional.
                  </div>
                  {alertRules.channels?.emailEnabled !== false && !effectiveAdminCcEmail && (
                    <div style={{ fontSize: '0.75rem', color: '#d97706', fontWeight: 700 }}>
                      ⚠️ Configurá este correo para que toda alerta lleve copia administrativa automática.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-PESTAÑA 1: ALERTAS AUTOMÁTICAS (SOLO REGLAS ACTIVADAS)
         ===================================================================== */}
      {activeSubTab === 'SUGGESTED' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {activeRulesCount === 0 ? (
            <div className="glass-panel" style={{ padding: '48px 28px', textAlign: 'center', borderRadius: '16px', border: '2px dashed var(--border-subtle)' }}>
              <SlidersHorizontal size={40} color="#4f46e5" style={{ marginBottom: '12px' }} />
              <h3 style={{ margin: '0 0 8px 0', fontSize: '1.15rem', fontWeight: 900 }}>
                Alertas automáticas sin configurar
              </h3>
              <p style={{ margin: '0 auto 18px auto', maxWidth: '560px', fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                Actualmente no hay reglas automáticas activadas. Podés elegir exactamente qué querés que el sistema vigile (ausencias, cotidianos 0 o 1, tareas sin entregar, exámenes bajos o conducta), o crear alertas manuales cuando las necesités.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('RULES')}
                  className="btn btn-primary"
                  style={{ fontWeight: 800 }}
                >
                  <Settings size={16} />
                  <span>Configurar Alertas Automáticas</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewAlertModal()}
                  className="btn btn-secondary"
                  style={{ fontWeight: 700 }}
                >
                  <Plus size={16} />
                  <span>Crear Alerta Manual</span>
                </button>
              </div>
            </div>
          ) : filteredSuggested.length === 0 ? (
            <div className="glass-panel" style={{ padding: '44px 24px', textAlign: 'center', borderRadius: '16px' }}>
              <CheckCircle2 size={38} color="#10b981" style={{ marginBottom: '10px' }} />
              <h3 style={{ margin: '0 0 6px 0', fontSize: '1.08rem', fontWeight: 800 }}>
                ¡Sin alertas en {scopedSubjectId && groups[0] && subjects[0] ? `Secc. ${groups[0].sectionCode} • ${subjects[0].name}` : `las ${activeRulesCount} regla(s) configuradas`}!
              </h3>
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                Ningún estudiante de esta clase cumple actualmente con los umbrales de alerta activos.
              </p>
              {scopedSubjectId && otherAlertsCount > 0 && onViewAllAlerts && (
                <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#d97706' }}>
                    Tienes {otherAlertsCount} {otherAlertsCount === 1 ? 'alerta pendiente' : 'alertas pendientes'} en otras secciones o materias.
                  </span>
                  <button
                    type="button"
                    onClick={onViewAllAlerts}
                    className="btn btn-secondary btn-sm"
                    style={{ fontWeight: 700 }}
                  >
                    Ver todas las alertas ({otherAlertsCount})
                  </button>
                </div>
              )}
            </div>
          ) : (
            (() => {
              // Agrupar visualmente por sección para mantener todo ordenado aunque el docente tenga muchos grupos
              const groupedBySection = new Map<string, { group: Group; items: SuggestedAlertItem[] }>();
              filteredSuggested.forEach(item => {
                const entry = groupedBySection.get(item.group.id) || { group: item.group, items: [] };
                entry.items.push(item);
                groupedBySection.set(item.group.id, entry);
              });
              const sectionBuckets = Array.from(groupedBySection.values()).sort((a, b) => {
                const aG = a.group.guideTeacherId === currentUser.id ? 0 : 1;
                const bG = b.group.guideTeacherId === currentUser.id ? 0 : 1;
                if (aG !== bG) return aG - bG;
                return a.group.sectionCode.localeCompare(b.group.sectionCode, 'es', { numeric: true });
              });

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {sectionBuckets.map(bucket => (
                    <div key={bucket.group.id} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 14px',
                        borderRadius: '10px',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        gap: '8px',
                        flexWrap: 'wrap'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 900, fontSize: '0.9rem' }}>
                          <span className="badge" style={{ background: '#4f46e5', color: '#ffffff' }}>
                            Sección {bucket.group.sectionCode}
                          </span>
                          {bucket.group.guideTeacherId === currentUser.id && (
                            <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.16)', color: '#b45309' }}>
                              ⭐ Tu Sección Guía
                            </span>
                          )}
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                            {bucket.items.length} {bucket.items.length === 1 ? 'alerta pendiente' : 'alertas pendientes'}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', gap: '14px' }}>
                        {bucket.items.map(item => {
                          const cat = CATEGORY_META[item.category];
                          const pri = PRIORITY_META[item.priority];
                          return (
                            <div
                              key={item.id}
                              className="glass-panel hover-lift"
                              style={{
                                padding: '18px 20px',
                                borderRadius: '14px',
                                border: '1px solid var(--border-subtle)',
                                borderLeft: `4px solid ${cat.color}`,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '12px'
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <span className="badge" style={{ background: cat.bg, color: cat.color, fontWeight: 800 }}>
                                    {cat.icon} {cat.label}
                                  </span>
                                  <span className="badge" style={{ background: pri.bg, color: pri.color, fontWeight: 700 }}>
                                    Prioridad {pri.label}
                                  </span>
                                </div>
                                <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 800 }}>
                                  Secc. {item.group.sectionCode}
                                </span>
                              </div>

                              <div>
                                <div style={{ fontWeight: 900, fontSize: '1rem', color: 'var(--text-main)' }}>
                                  {item.student.firstLastName} {item.student.secondLastName} {item.student.firstName}
                                </div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: cat.color, marginTop: '3px', lineHeight: 1.35 }}>
                                  {item.reasonBadge}{item.subject ? ` • ${item.subject.name}` : ''}
                                </div>
                              </div>

                              {/* Datos del Encargado */}
                              <div style={{
                                background: 'var(--bg-surface)',
                                padding: '10px 12px',
                                borderRadius: '10px',
                                fontSize: '0.78rem',
                                color: 'var(--text-muted)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '4px'
                              }}>
                                <div>
                                  <strong style={{ color: 'var(--text-main)' }}>Encargado:</strong>{' '}
                                  {item.student.guardianName || 'Sin registrar'}
                                  {item.student.guardianRelation ? ` (${item.student.guardianRelation})` : ''}
                                </div>
                                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                  <span>📞 {item.student.parentContact || 'Sin teléfono'}</span>
                                  <span>✉️ {item.student.guardianEmail || 'Sin correo'}</span>
                                </div>
                                {item.teacherEmail && (
                                  <div style={{ fontSize: '0.73rem', color: '#4f46e5', fontWeight: 700, marginTop: '2px' }}>
                                    📤 De (Docente): {item.teacherEmail}
                                  </div>
                                )}
                                {effectiveAdminCcEmail && (
                                  <div style={{ fontSize: '0.73rem', color: '#0369a1', fontWeight: 700 }}>
                                    📋 Copia CC (Admin/Inst.): {effectiveAdminCcEmail}
                                  </div>
                                )}
                                {(() => {
                                  const guideInfo = getCombinedCcForGroup(item.group.id);
                                  return guideInfo.guideCc ? (
                                    <div style={{ fontSize: '0.73rem', color: '#b45309', fontWeight: 700 }}>
                                      ⭐ Copia CC (Docente Guía • {guideInfo.guideTeacher?.name}): {guideInfo.guideCc}
                                    </div>
                                  ) : null;
                                })()}
                              </div>

                              <div style={{ marginTop: 'auto', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                {alertRules.channels?.whatsappEnabled !== false && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickSendSuggested(item, 'WHATSAPP')}
                                    className="btn btn-sm"
                                    style={{
                                      flex: 1,
                                      background: 'linear-gradient(135deg, #16a34a, #15803d)',
                                      color: '#ffffff',
                                      border: 'none',
                                      fontWeight: 800,
                                      justifyContent: 'center'
                                    }}
                                    title="Guardar y enviar directo por WhatsApp"
                                  >
                                    <MessageCircle size={14} />
                                    <span>WhatsApp</span>
                                  </button>
                                )}
                                {alertRules.channels?.emailEnabled !== false && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickSendSuggested(item, 'EMAIL')}
                                    className="btn btn-sm btn-primary"
                                    style={{ flex: 1, fontWeight: 800, justifyContent: 'center' }}
                                    title="Guardar y enviar directo por Correo Electrónico"
                                  >
                                    <Mail size={14} />
                                    <span>Correo</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const guideInfo = getCombinedCcForGroup(item.group.id);
                                    setPreviewPayload({
                                      data: {
                                        institutionName,
                                        institutionLogoUrl,
                                        studentName: `${item.student.firstLastName} ${item.student.secondLastName} ${item.student.firstName}`.trim(),
                                        sectionCode: item.group.sectionCode,
                                        subjectName: item.subject?.name,
                                        teacherName: item.teacherName || currentUser.name,
                                        senderEmail: item.teacherEmail || currentUser.email,
                                        guardianName: item.student.guardianName,
                                        guardianContact: item.student.parentContact,
                                        guardianEmail: item.student.guardianEmail,
                                        ccEmail: guideInfo.ccJoined || effectiveAdminCcEmail,
                                        guideTeacherName: guideInfo.guideTeacher?.name,
                                        guideTeacherEmail: guideInfo.guideCc || undefined,
                                        category: item.category,
                                        priority: item.priority,
                                        title: item.title,
                                        message: item.suggestedMessage,
                                        countryCode: alertRules.channels?.countryCode || '506'
                                      },
                                      onSendEmail: async () => { await handleQuickSendSuggested(item, 'EMAIL'); },
                                      onSendWhatsApp: async () => { await handleQuickSendSuggested(item, 'WHATSAPP'); }
                                    });
                                  }}
                                  className="btn btn-secondary btn-sm"
                                  style={{ fontWeight: 700, justifyContent: 'center', color: '#4f46e5', borderColor: 'rgba(79, 70, 229, 0.3)' }}
                                  title="Ver exactamente cómo le llega este aviso al padre por Correo y WhatsApp"
                                >
                                  <Eye size={14} />
                                  <span>Ver cómo llega</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openNewAlertModal(item)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ fontWeight: 700, justifyContent: 'center' }}
                                  title="Revisar y personalizar el mensaje antes de enviar"
                                >
                                  <Send size={14} />
                                  <span>Editar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void markSuggestedSignalHandled(item.id, item.signature, { showNotice: true })}
                                  className="btn btn-ghost btn-sm"
                                  style={{ color: '#ef4444', padding: '6px 8px' }}
                                  title="Eliminar esta alerta (si vuelve a registrar otra ausencia o cambio mañana, volverá a generarse)"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* =====================================================================
          SUB-PESTAÑA 2: HISTORIAL Y ALERTAS MANUALES
         ===================================================================== */}
      {activeSubTab === 'HISTORY' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {filteredHistory.length === 0 ? (
            <div className="glass-panel" style={{ padding: '44px 24px', textAlign: 'center', borderRadius: '16px' }}>
              <BellRing size={36} color="var(--text-muted)" style={{ marginBottom: '10px', opacity: 0.6 }} />
              <h3 style={{ margin: '0 0 6px 0', fontSize: '1.05rem', fontWeight: 800 }}>
                Aún no hay alertas registradas
              </h3>
              <p style={{ margin: '0 0 14px 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                Creá tu primera alerta manual o activá las reglas automáticas que necesités.
              </p>
              <button type="button" onClick={() => openNewAlertModal()} className="btn btn-primary btn-sm">
                <Plus size={15} /> Crear Primera Alerta Manual
              </button>
            </div>
          ) : (
            filteredHistory.map(al => {
              const st = visibleStudents.find(s => s.id === al.studentId);
              const grp = groups.find(g => g.id === al.groupId);
              const sub = al.subjectId ? subjects.find(s => s.id === al.subjectId) : undefined;
              const cat = CATEGORY_META[al.category] || CATEGORY_META.GENERAL;
              const stMeta = STATUS_META[al.status];
              const pri = PRIORITY_META[al.priority];

              return (
                <div
                  key={al.id}
                  className="glass-panel"
                  style={{
                    padding: '18px 22px',
                    borderRadius: '14px',
                    border: '1px solid var(--border-subtle)',
                    borderLeft: `4px solid ${cat.color}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span className="badge" style={{ background: cat.bg, color: cat.color, fontWeight: 800 }}>
                          {cat.icon} {cat.label}
                        </span>
                        <span className="badge" style={{ background: stMeta.bg, color: stMeta.color, fontWeight: 800 }}>
                          {stMeta.label}{al.sentVia ? ` (${al.sentVia})` : ''}
                        </span>
                        <span className="badge" style={{ background: pri.bg, color: pri.color, fontWeight: 700 }}>
                          Prioridad {pri.label}
                        </span>
                        {grp && (
                          <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 800 }}>
                            Secc. {grp.sectionCode}
                          </span>
                        )}
                        {grp?.guideTeacherId === currentUser.id && (
                          <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.16)', color: '#b45309', border: '1px solid rgba(245, 158, 11, 0.35)', fontWeight: 800 }}>
                            ⭐ Tu Sección Guía
                          </span>
                        )}
                      </div>
                      <h3 style={{ margin: '8px 0 2px 0', fontSize: '1.02rem', fontWeight: 800 }}>
                        {al.title}
                      </h3>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        <strong>Estudiante:</strong>{' '}
                        {st ? `${st.firstLastName} ${st.secondLastName} ${st.firstName}` : 'Estudiante'}
                        {sub ? ` • ${sub.name}` : ''} • Docente: {al.createdByName}
                        {al.senderEmail ? ` (${al.senderEmail})` : ''}
                        {al.ccEmail ? ` • CC: ${al.ccEmail}` : ''} • {new Date(al.createdAt).toLocaleDateString('es-CR')}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          const guideInfo = getCombinedCcForGroup(al.groupId, al.ccEmail);
                          setPreviewPayload({
                            data: {
                              institutionName,
                              institutionLogoUrl,
                              studentName: st ? `${st.firstLastName} ${st.secondLastName} ${st.firstName}`.trim() : 'Estudiante',
                              sectionCode: grp?.sectionCode || '—',
                              subjectName: sub?.name,
                              teacherName: al.createdByName,
                              senderEmail: al.senderEmail,
                              guardianName: al.guardianName || st?.guardianName,
                              guardianContact: al.guardianContact || st?.parentContact,
                              guardianEmail: al.guardianEmail || st?.guardianEmail,
                              ccEmail: guideInfo.ccJoined || al.ccEmail || effectiveAdminCcEmail,
                              guideTeacherName: guideInfo.guideTeacher?.name,
                              guideTeacherEmail: guideInfo.guideCc || undefined,
                              category: al.category,
                              priority: al.priority,
                              title: al.title,
                              message: al.message,
                              createdAt: al.createdAt,
                              countryCode: alertRules.channels?.countryCode || '506'
                            },
                            onSendEmail: async () => { await triggerEmail(al); },
                            onSendWhatsApp: async () => { await triggerWhatsApp(al); }
                          });
                        }}
                        className="btn btn-sm btn-secondary"
                        style={{ fontWeight: 700, color: '#4f46e5', borderColor: 'rgba(79, 70, 229, 0.3)' }}
                        title="Ver exactamente cómo le llega esta alerta al padre por Correo y WhatsApp"
                      >
                        <Eye size={14} />
                        <span>Ver cómo llega</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => triggerWhatsApp(al)}
                        className="btn btn-sm"
                        style={{
                          background: 'rgba(22, 163, 74, 0.14)',
                          color: '#15803d',
                          border: '1px solid rgba(22, 163, 74, 0.3)',
                          fontWeight: 800
                        }}
                        title="Abrir WhatsApp con el mensaje listo para enviar"
                      >
                        <MessageCircle size={14} />
                        <span>WhatsApp</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => triggerEmail(al)}
                        className="btn btn-sm btn-secondary"
                        style={{ fontWeight: 700 }}
                        title="Abrir correo electrónico con asunto y mensaje listos"
                      >
                        <Mail size={14} color="#2563eb" />
                        <span>Correo</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyAlert(al)}
                        className="btn btn-sm btn-secondary"
                        title="Copiar texto de la alerta"
                      >
                        {copiedId === al.id ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                        <span>{copiedId === al.id ? 'Copiado' : 'Copiar'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPrintingAlert(al)}
                        className="btn btn-sm btn-secondary"
                        title="Imprimir boleta oficial para firma del encargado"
                      >
                        <Printer size={14} />
                        <span>Boleta</span>
                      </button>

                      {al.status !== 'ACKNOWLEDGED' && (
                        <button
                          type="button"
                          onClick={() => handleMarkAcknowledged(al)}
                          className="btn btn-sm btn-primary"
                          style={{ background: 'linear-gradient(135deg, #10b981, #059669)', border: 'none', fontWeight: 700 }}
                          title="Marcar como vista / confirmada por el encargado"
                        >
                          <CheckCircle2 size={14} />
                          <span>Confirmada</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteAlert(al.id)}
                        className="btn btn-ghost btn-sm"
                        style={{ color: '#ef4444' }}
                        title="Eliminar alerta"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Mensaje */}
                  <div style={{
                    background: 'var(--bg-surface)',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    fontSize: '0.84rem',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.5,
                    color: 'var(--text-main)'
                  }}>
                    {al.message}
                  </div>

                  {/* Datos de contacto del encargado */}
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                    <span><Users size={13} style={{ verticalAlign: 'middle' }} /> <strong>Encargado:</strong> {al.guardianName || st?.guardianName || 'Sin registrar'}</span>
                    <span><Phone size={13} style={{ verticalAlign: 'middle' }} /> {al.guardianContact || st?.parentContact || 'Sin teléfono'}</span>
                    <span><Mail size={13} style={{ verticalAlign: 'middle' }} /> {al.guardianEmail || st?.guardianEmail || 'Sin correo'}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* MODAL: CREAR / ENVIAR NUEVA ALERTA */}
      {isModalOpen && (
        <div
          className="modal-overlay"
          onClick={() => setIsModalOpen(false)}
          style={{ zIndex: 1300 }}
        >
          <div
            className="modal-content"
            style={{ maxWidth: '640px', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <BellRing size={20} color="#ef4444" />
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>
                  Nueva Alerta / Comunicado al Encargado
                </h3>
              </div>
              <button type="button" onClick={() => setIsModalOpen(false)} className="btn btn-ghost btn-sm">
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Sección *
                  </label>
                  <select
                    value={formGroupId}
                    onChange={e => {
                      const gid = e.target.value;
                      setFormGroupId(gid);
                      const firstSt = visibleStudents.find(s => s.groupId === gid);
                      const nextSid = firstSt?.id || '';
                      setFormStudentId(nextSid);
                      syncManualAlertText({
                        nextGroupId: gid,
                        nextStudentId: nextSid,
                        nextSubjectId: formSubjectId,
                        nextCategory: formCategory
                      });
                    }}
                    className="input-field"
                    style={{ width: '100%' }}
                  >
                    {groups.map(g => (
                      <option key={g.id} value={g.id}>
                        Sección {g.sectionCode}{g.guideTeacherId === currentUser.id ? ' ⭐ (Tu Sección Guía)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Estudiante *
                  </label>
                  <select
                    value={formStudentId}
                    onChange={e => {
                      const nextSid = e.target.value;
                      setFormStudentId(nextSid);
                      syncManualAlertText({
                        nextGroupId: formGroupId,
                        nextStudentId: nextSid,
                        nextSubjectId: formSubjectId,
                        nextCategory: formCategory
                      });
                    }}
                    className="input-field"
                    style={{ width: '100%' }}
                  >
                    <option value="">-- Seleccionar estudiante --</option>
                    {modalGroupStudents.map(st => (
                      <option key={st.id} value={st.id}>
                        {st.firstLastName} {st.secondLastName} {st.firstName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedFormStudent && (
                <div style={{
                  background: 'rgba(79, 70, 229, 0.08)',
                  border: '1px solid rgba(79, 70, 229, 0.25)',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  fontSize: '0.8rem'
                }}>
                  <div style={{ fontWeight: 800, color: '#4f46e5', marginBottom: '4px' }}>
                    Contacto del Encargado Legal:
                  </div>
                  <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', color: 'var(--text-main)' }}>
                    <span><strong>Nombre:</strong> {selectedFormStudent.guardianName || 'Sin registrar'} {selectedFormStudent.guardianRelation ? `(${selectedFormStudent.guardianRelation})` : ''}</span>
                    <span><strong>Tel:</strong> {selectedFormStudent.parentContact || 'Sin registrar'}</span>
                    <span><strong>Correo:</strong> {selectedFormStudent.guardianEmail || 'Sin registrar'}</span>
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Categoría *
                  </label>
                  <select
                    value={formCategory}
                    onChange={e => {
                      const nextCat = e.target.value as ParentAlertCategory;
                      setFormCategory(nextCat);
                      syncManualAlertText({
                        nextGroupId: formGroupId,
                        nextStudentId: formStudentId,
                        nextSubjectId: formSubjectId,
                        nextCategory: nextCat,
                        forceTemplate: true
                      });
                    }}
                    className="input-field"
                    style={{ width: '100%' }}
                  >
                    <option value="ABSENCE">Ausencias / Fugas</option>
                    <option value="LOW_COTIDIANO">Cotidiano Bajo (0 o 1)</option>
                    <option value="MISSING_TASK">Tareas sin Entregar</option>
                    <option value="LOW_EXAM">Examen Bajo</option>
                    <option value="LOW_GRADE">Promedio Bajo</option>
                    <option value="CONDUCT">Conducta</option>
                    <option value="CONGRATULATION">Felicitación</option>
                    <option value="GENERAL">Aviso / Citación</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Prioridad
                  </label>
                  <select
                    value={formPriority}
                    onChange={e => setFormPriority(e.target.value as ParentAlertPriority)}
                    className="input-field"
                    style={{ width: '100%' }}
                  >
                    <option value="HIGH">🔴 Alta</option>
                    <option value="MEDIUM">🟡 Media</option>
                    <option value="LOW">🔵 Baja</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Materia (Opcional)
                  </label>
                  <select
                    value={formSubjectId}
                    onChange={e => {
                      const sid = e.target.value;
                      setFormSubjectId(sid);
                      syncManualAlertText({
                        nextGroupId: formGroupId,
                        nextStudentId: formStudentId,
                        nextSubjectId: sid,
                        nextCategory: formCategory
                      });
                    }}
                    className="input-field"
                    style={{ width: '100%' }}
                  >
                    <option value="">General / Todas</option>
                    {modalSubjectOptions.map(s => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedFormResolvedSender.isGuideCreatingForOther && selectedFormSubject && (
                <div style={{
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  fontSize: '0.78rem',
                  color: '#b45309',
                  fontWeight: 700
                }}>
                  ⭐ Como Docente Guía de la Sección {selectedFormGroup?.sectionCode}, estás redactando una alerta de la materia <strong>{selectedFormSubject.name}</strong> (a cargo de <strong>{selectedFormResolvedSender.subjectTeacherName}</strong>). Podés editar libremente el texto abajo.
                </div>
              )}

              <div style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '10px',
                padding: '10px 12px',
                fontSize: '0.78rem',
                color: 'var(--text-muted)',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px'
              }}>
                <div>
                  <strong style={{ color: 'var(--text-main)' }}>📤 De (Docente):</strong>{' '}
                  <span style={{ color: '#4f46e5', fontWeight: 700 }}>{formSenderEmail || 'Sin correo configurado'}</span>{' '}
                  <span>({formSenderName})</span>
                </div>
                <div>
                  <strong style={{ color: 'var(--text-main)' }}>📥 Para (Padre / Encargado):</strong>{' '}
                  <span style={{ color: selectedFormStudent?.guardianEmail ? '#059669' : '#d97706', fontWeight: 700 }}>
                    {selectedFormStudent?.guardianEmail || 'Sin correo de encargado registrado'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span>
                    <strong style={{ color: 'var(--text-main)' }}>📋 Copia obligatoria (CC Admin / Inst.):</strong>{' '}
                    <span style={{ color: effectiveAdminCcEmail ? '#0369a1' : '#d97706', fontWeight: 700 }}>
                      {effectiveAdminCcEmail || 'Sin configurar'}
                    </span>
                  </span>
                  {!effectiveAdminCcEmail && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        setActiveSubTab('RULES');
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#2563eb',
                        fontWeight: 700,
                        fontSize: '0.74rem',
                        cursor: 'pointer',
                        padding: 0
                      }}
                    >
                      Configurar ahora →
                    </button>
                  )}
                </div>
                <div>
                  <strong style={{ color: 'var(--text-main)' }}>⭐ Copia automática (CC Docente Guía):</strong>{' '}
                  <span style={{ color: selectedFormCc.guideCc ? '#b45309' : 'var(--text-muted)', fontWeight: 700 }}>
                    {selectedFormCc.guideCc
                      ? `${selectedFormCc.guideCc} (${selectedFormCc.guideTeacher?.name})`
                      : selectedFormCc.guideTeacher
                        ? `${selectedFormCc.guideTeacher.name} (sin correo registrado)`
                        : 'Esta sección no tiene Docente Guía asignado'}
                  </span>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Asunto / Título *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={e => setFormTitle(e.target.value)}
                  className="input-field"
                  style={{ width: '100%' }}
                  placeholder="Ej. Aviso de ausencias reiteradas"
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, margin: 0 }}>
                    Mensaje para el Encargado *
                  </label>
                  {formIsManualMode && formHasCustomText && (
                    <button
                      type="button"
                      onClick={() =>
                        syncManualAlertText({
                          nextGroupId: formGroupId,
                          nextStudentId: formStudentId,
                          nextSubjectId: formSubjectId,
                          nextCategory: formCategory,
                          forceTemplate: true
                        })
                      }
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#4f46e5',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: 0
                      }}
                    >
                      ↺ Restablecer plantilla
                    </button>
                  )}
                </div>
                <textarea
                  rows={6}
                  value={formMessage}
                  onChange={e => {
                    setFormMessage(e.target.value);
                    setFormHasCustomText(true);
                  }}
                  className="input-field"
                  style={{ width: '100%', resize: 'vertical', lineHeight: 1.5, fontFamily: 'inherit' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() =>
                    setPreviewPayload({
                      data: {
                        institutionName,
                        institutionLogoUrl,
                        studentName: selectedFormStudent
                          ? `${selectedFormStudent.firstLastName} ${selectedFormStudent.secondLastName} ${selectedFormStudent.firstName}`.trim()
                          : 'Estudiante',
                        sectionCode: selectedFormGroup?.sectionCode || '—',
                        subjectName: selectedFormSubject?.name,
                        teacherName: formSenderName || currentUser.name,
                        senderEmail: formSenderEmail || currentUser.email,
                        guardianName: selectedFormStudent?.guardianName,
                        guardianContact: selectedFormStudent?.parentContact,
                        guardianEmail: selectedFormStudent?.guardianEmail,
                        ccEmail: selectedFormCc.ccJoined || effectiveAdminCcEmail,
                        guideTeacherName: selectedFormCc.guideTeacher?.name,
                        guideTeacherEmail: selectedFormCc.guideCc || undefined,
                        category: formCategory,
                        priority: formPriority,
                        title: formTitle || 'Comunicado Oficial',
                        message: formMessage || '',
                        countryCode: alertRules.channels?.countryCode || '506'
                      },
                      onSendEmail: async () => { await handleSaveAlert('EMAIL'); },
                      onSendWhatsApp: async () => { await handleSaveAlert('WHATSAPP'); }
                    })
                  }
                  className="btn btn-secondary btn-sm"
                  style={{ fontWeight: 800, color: '#4f46e5', borderColor: 'rgba(79, 70, 229, 0.35)' }}
                >
                  <Eye size={14} /> Ver cómo llega
                </button>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => setIsModalOpen(false)} className="btn btn-secondary btn-sm">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAlert('PENDING')}
                    className="btn btn-secondary btn-sm"
                    style={{ fontWeight: 700 }}
                  >
                    Guardar Pendiente
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAlert('EMAIL')}
                    className="btn btn-primary btn-sm"
                    style={{ fontWeight: 700 }}
                  >
                    <Mail size={14} /> Guardar y Correo
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAlert('WHATSAPP')}
                    className="btn btn-primary btn-sm"
                    style={{ background: 'linear-gradient(135deg, #16a34a, #15803d)', border: 'none', fontWeight: 800 }}
                  >
                    <MessageCircle size={14} /> Guardar y WhatsApp
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE VISTA PREVIA REALISTA: ASÍ LE LLEGA AL PADRE (CORREO / WHATSAPP) */}
      {previewPayload && (
        <AlertDeliveryPreviewModal
          preview={previewPayload.data}
          onClose={() => setPreviewPayload(null)}
          onSendEmail={previewPayload.onSendEmail}
          onSendWhatsApp={previewPayload.onSendWhatsApp}
        />
      )}

      {/* CONTENEDOR OCULTO PARA IMPRIMIR BOLETA OFICIAL AL HOGAR */}
      {printingAlert && (() => {
        const st = visibleStudents.find(s => s.id === printingAlert.studentId);
        const grp = groups.find(g => g.id === printingAlert.groupId);
        const sub = printingAlert.subjectId ? subjects.find(s => s.id === printingAlert.subjectId) : undefined;
        return (
          <div style={{ position: 'fixed', left: '-10000px', top: 0 }}>
            <div
              ref={printNoticeRef}
              className="pdf-page"
              style={{
                width: '720px',
                background: '#ffffff',
                color: '#0f172a',
                padding: '28px 34px',
                fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #0f172a', paddingBottom: '12px', marginBottom: '18px' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>
                    REPÚBLICA DE COSTA RICA • MINISTERIO DE EDUCACIÓN PÚBLICA
                  </div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 900 }}>{institutionName.toUpperCase()}</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#1d4ed8' }}>
                    BOLETA OFICIAL DE COMUNICADO / ALERTA AL HOGAR
                  </div>
                </div>
                <img
                  src={institutionLogoUrl || DEMO_LOGO_BASE64}
                  alt="Logo"
                  style={{ width: '64px', height: '64px', objectFit: 'contain' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '12px 16px', fontSize: '0.84rem', marginBottom: '18px' }}>
                <div><strong>Estudiante:</strong> {st ? `${st.firstLastName} ${st.secondLastName} ${st.firstName}` : '—'}</div>
                <div><strong>Sección:</strong> {grp?.sectionCode || '—'}</div>
                <div><strong>Encargado Legal:</strong> {printingAlert.guardianName || st?.guardianName || '—'}</div>
                <div><strong>Fecha:</strong> {new Date(printingAlert.createdAt).toLocaleDateString('es-CR')}</div>
                {sub && <div><strong>Asignatura:</strong> {sub.name}</div>}
                <div><strong>Emitido por:</strong> {printingAlert.createdByName}{printingAlert.senderEmail ? ` (${printingAlert.senderEmail})` : ''}</div>
                {(printingAlert.ccEmail || effectiveAdminCcEmail) && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <strong>Copia institucional (CC):</strong> {printingAlert.ccEmail || effectiveAdminCcEmail}
                  </div>
                )}
              </div>

              <h3 style={{ fontSize: '1.05rem', fontWeight: 900, margin: '0 0 10px 0' }}>{printingAlert.title}</h3>
              <div style={{
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '16px',
                fontSize: '0.9rem',
                lineHeight: 1.6,
                whiteSpace: 'pre-wrap',
                minHeight: '150px',
                marginBottom: '28px'
              }}>
                {printingAlert.message}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '36px', textAlign: 'center', fontSize: '0.8rem', marginTop: '36px' }}>
                <div>
                  <div style={{ borderBottom: '1px solid #0f172a', height: '34px', marginBottom: '6px' }} />
                  <strong>{printingAlert.createdByName}</strong>
                  <div style={{ color: '#475569' }}>Firma Docente / Dirección</div>
                </div>
                <div>
                  <div style={{ borderBottom: '1px solid #0f172a', height: '34px', marginBottom: '6px' }} />
                  <strong>{printingAlert.guardianName || 'Padre / Encargado Legal'}</strong>
                  <div style={{ color: '#475569' }}>Firma de Recibido y Cédula</div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
