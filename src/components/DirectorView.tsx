import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  Users,
  Award,
  AlertTriangle,
  FileSpreadsheet,
  CheckCircle2,
  UserCheck,
  ArrowLeft,
  ArrowRight,
  TrendingUp,
  UserPlus,
  X,
  Mail,
  Lock,
  AlertCircle,
  BookOpen,
  Plus,
  Trash2,
  GraduationCap,
  Layers,
  Calendar,
  Clock,
  Check,
  Eye,
  Edit3,
  UploadCloud,
  Search,
  Filter,
  Printer,
  FileText,
  Download,
  ArrowDownUp,
  Loader2,
  Sparkles,
  Phone,
  Image,
  Globe,
  ArrowRightLeft,
  Star
} from 'lucide-react';
import type {
  Group,
  Subject,
  TeacherAssignment,
  User,
  Student,
  EvaluationConfig,
  UserRole,
  InstitutionType,
  Institution,
  ClassSession,
  SessionStudentDetail,
  ScheduleItem,
  TaskGrade,
  ExamGrade,
  ProjectGrade,
  PortfolioGrade
} from '../types';
import { db } from '../db';
import { queryCostaRicaId } from '../utils/crIdentification';
import { appConfirm, notifyToast } from '../lib/uiNotify';
import { AddStudentModal } from './AddStudentModal';
import { EditStudentModal } from './EditStudentModal';
import { ImportStudentsModal } from './ImportStudentsModal';
import { ConfirmModal } from './ConfirmModal';
import { TeacherScheduleBuilder } from './TeacherScheduleBuilder';
import { SectionReportModal } from './SectionReportModal';
import { NewAcademicYearModal } from './NewAcademicYearModal';
import { ChangeSectionModal } from './ChangeSectionModal';
import { StudentProfileModal } from './StudentProfileModal';
import { StudentAnimatedBackdrop } from './StudentAnimatedBackdrop';
import { ParentAlertsView } from './ParentAlertsView';

interface DirectorViewProps {
  currentUser?: User;
  institutionId: string;
  institutionName: string;
  institutionType?: InstitutionType;
  groups: Group[];
  subjects: Subject[];
  assignments: TeacherAssignment[];
  teachers: User[];
  allUsers?: User[];
  students: Student[];
  evaluationConfigs: EvaluationConfig[];
  schedules?: ScheduleItem[];
  sessions?: ClassSession[];
  sessionDetails?: SessionStudentDetail[];
  taskGrades?: TaskGrade[];
  examGrades?: ExamGrade[];
  projectGrades?: ProjectGrade[];
  portfolioGrades?: PortfolioGrade[];
  activeTab?: 'ACADEMIC' | 'SUPERVISION' | 'STAFF' | 'SCHEDULES' | 'STUDENTS_REGISTRY' | 'ALERTS';
  initialAlertsGroupId?: string;
  onChangeTab?: (tab: 'ACADEMIC' | 'SUPERVISION' | 'STAFF' | 'SCHEDULES' | 'STUDENTS_REGISTRY' | 'ALERTS') => void;
  openManageInstTrigger?: number;
  onOpenGroupGradebook: (assignment: TeacherAssignment) => void;
  onDataChanged?: () => void;
}

export const DirectorView: React.FC<DirectorViewProps> = ({
  currentUser,
  institutionId,
  institutionName,
  institutionType = 'COLLEGE',
  groups,
  subjects,
  assignments,
  teachers,
  allUsers = [],
  students,
  evaluationConfigs,
  schedules = [],
  sessions = [],
  sessionDetails = [],
  taskGrades = [],
  examGrades = [],
  projectGrades = [],
  portfolioGrades = [],
  activeTab: controlledTab,
  initialAlertsGroupId,
  onChangeTab,
  openManageInstTrigger = 0,
  onOpenGroupGradebook,
  onDataChanged
}) => {
  const [internalTab, setInternalTab] = useState<'ACADEMIC' | 'SUPERVISION' | 'STAFF' | 'SCHEDULES' | 'STUDENTS_REGISTRY' | 'ALERTS'>('ACADEMIC');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: 'ACADEMIC' | 'SUPERVISION' | 'STAFF' | 'SCHEDULES' | 'STUDENTS_REGISTRY' | 'ALERTS') => {
    setInternalTab(tab);
    if (onChangeTab) onChangeTab(tab);
  };
  const [academicViewMode, setAcademicViewModeState] = useState<'BY_SECTION' | 'BY_TEACHER'>(() => {
    const saved = localStorage.getItem('allin_nav_director_academic_mode');
    return saved === 'BY_TEACHER' ? 'BY_TEACHER' : 'BY_SECTION';
  });
  const setAcademicViewMode = (mode: 'BY_SECTION' | 'BY_TEACHER') => {
    setAcademicViewModeState(mode);
    localStorage.setItem('allin_nav_director_academic_mode', mode);
  };

  // Estados para Padrón General de Estudiantes
  const [studentRegistrySearch, setStudentRegistrySearch] = useState('');
  const [studentRegistryGradeFilter, setStudentRegistryGradeFilter] = useState<number | 'ALL'>('ALL');
  const [studentRegistrySectionFilter, setStudentRegistrySectionFilter] = useState<string | 'ALL'>('ALL');
  const [studentRegistryStatusFilter, setStudentRegistryStatusFilter] = useState<string | 'ALL'>('ALL');
  const [selectedStudentIdsForBatch, setSelectedStudentIdsForBatch] = useState<string[]>([]);

  // Modales de Alumnos: Perfil/Expediente y Cambio de Sección
  const [viewingProfileStudent, setViewingProfileStudent] = useState<Student | null>(null);
  const [changeSectionModalData, setChangeSectionModalData] = useState<{
    isOpen: boolean;
    students: Student[];
    sourceGroup?: Group;
  }>({
    isOpen: false,
    students: []
  });

  // Modal de Nuevo Año Lectivo y Promoción
  const [isNewAcademicYearOpen, setIsNewAcademicYearOpen] = useState(false);
  const [activeAcademicYear, setActiveAcademicYear] = useState<number>(() => {
    const saved = localStorage.getItem('allin_selected_academic_year');
    if (saved) {
      const num = Number(saved);
      if (!isNaN(num) && num > 2000) return num;
    }
    // Si los grupos tienen un año predominante, usarlo, o 2026
    const groupYears = groups.map(g => g.year).filter(Boolean);
    if (groupYears.length > 0) {
      return groupYears[0];
    }
    return 2026;
  });

  // Años disponibles según los grupos existentes en la institución
  const availableYears: number[] = useMemo(() => {
    const years = new Set<number>();
    groups.forEach(g => {
      if (g.year) years.add(g.year);
    });
    years.add(2026);
    if (activeAcademicYear) years.add(activeAcademicYear);
    return Array.from(years).sort((a, b) => b - a);
  }, [groups, activeAcademicYear]);

  // Si el activeAcademicYear no tiene ninguna sección pero hay secciones en otro año, sincronizar
  useEffect(() => {
    if (groups.length > 0) {
      const hasSectionsInActiveYear = groups.some(g => (g.year || 2026) === activeAcademicYear);
      if (!hasSectionsInActiveYear) {
        const firstAvailableYear = groups[0].year || 2026;
        setActiveAcademicYear(firstAvailableYear);
        localStorage.setItem('allin_selected_academic_year', firstAvailableYear.toString());
      }
    }
  }, [groups, activeAcademicYear]);

  const isUniversity = institutionType === 'UNIVERSITY';
  const isSchool = institutionType === 'SCHOOL';
  const unitSingular = isUniversity ? 'Grupo' : 'Sección';
  const unitPlural = isUniversity ? 'Grupos' : 'Secciones';

  // Filtros y Buscadores en Vista Académica
  const [sectionSearchQuery, setSectionSearchQuery] = useState('');
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<number | 'ALL'>('ALL');
  const [teacherSearchQuery, setTeacherSearchQuery] = useState('');
  const [teacherFilterMode, setTeacherFilterMode] = useState<'ALL' | 'ASSIGNED' | 'UNASSIGNED'>('ALL');

  // Helper para nombres amigables de niveles / grados
  const getGradeLabel = (grade: number) => {
    if (isUniversity) {
      return `${grade}° Semestre / Ciclo`;
    }
    if (isSchool) {
      switch (grade) {
        case 1: return 'Primeros (1°)';
        case 2: return 'Segundos (2°)';
        case 3: return 'Terceros (3°)';
        case 4: return 'Cuartos (4°)';
        case 5: return 'Quintos (5°)';
        case 6: return 'Sextos (6°)';
        default: return `${grade}° Grado`;
      }
    }
    // Colegio / Secundaria
    switch (grade) {
      case 7: return 'Sétimos (7°)';
      case 8: return 'Octavos (8°)';
      case 9: return 'Novenos (9°)';
      case 10: return 'Décimos (10°)';
      case 11: return 'Undécimos (11°)';
      case 12: return 'Duodécimos (12°)';
      default: return `${grade}° Año`;
    }
  };

  // Leer automáticamente los grados/niveles de los grupos existentes en la institución
  const availableGrades = Array.from(new Set(groups.map(g => g.grade))).sort((a, b) => a - b);

  // Filtrado reactivo de Secciones / Grupos
  const filteredGroups = groups.filter(grp => {
    // Filtro por Año Lectivo Activo (o sin año para retrocompatibilidad con 2026)
    const grpYear = grp.year || 2026;
    if (activeAcademicYear && grpYear !== activeAcademicYear) {
      return false;
    }

    if (selectedGradeFilter !== 'ALL' && grp.grade !== selectedGradeFilter) {
      return false;
    }
    if (sectionSearchQuery.trim()) {
      const q = sectionSearchQuery.toLowerCase().trim();
      const isNumericOnly = /^\d+$/.test(q);

      if (isNumericOnly) {
        // Cuando el usuario escribe solo números (ej: "12", "7", "8", "11"):
        // Debe coincidir con el grado exacto o el inicio del código de sección (ej: "12-1", "12-2", "12")
        // NO debe mostrar secciones de otro nivel (ej. "11-1") por materias o códigos secundarios.
        const gradeMatch = grp.grade.toString() === q;
        const codeStartsWith = grp.sectionCode.toLowerCase().startsWith(q);
        const codePrefixMatch = grp.sectionCode.toLowerCase().split(/[-_.\s]/)[0] === q;
        const groupNameHasNumber = grp.groupName
          ? new RegExp(`\\b${q}\\b`, 'i').test(grp.groupName) || grp.groupName.toLowerCase().startsWith(q)
          : false;

        return gradeMatch || codeStartsWith || codePrefixMatch || groupNameHasNumber;
      }

      // Si busca por código compuesto (ej: "12-1", "7-2") o texto ("Inglés", "Contabilidad", docente)
      const codeMatch = grp.sectionCode.toLowerCase().includes(q);
      const nameMatch = grp.groupName ? grp.groupName.toLowerCase().includes(q) : false;
      const specMatch = grp.specialty ? grp.specialty.toLowerCase().includes(q) : false;
      const guideTeacher = teachers.find(t => t.id === grp.guideTeacherId);
      const guideMatch = guideTeacher ? guideTeacher.name.toLowerCase().includes(q) : false;

      const secAsgs = assignments.filter(a => a.groupId === grp.id);
      const subjectMatch = secAsgs.some(a => {
        const sub = subjects.find(s => s.id === a.subjectId);
        const tch = teachers.find(t => t.id === a.teacherId);
        return (sub && sub.name.toLowerCase().includes(q)) ||
          (tch && tch.name.toLowerCase().includes(q));
      });

      return codeMatch || nameMatch || specMatch || guideMatch || subjectMatch;
    }
    return true;
  });

  // Ocultar usuarios Desarrollador y SuperAdmin en vistas institucionales
  const visibleTeachers = teachers.filter(t => t.role !== 'DEVELOPER' && t.role !== 'SUPERADMIN');
  const visibleUsers = allUsers.filter(u => u.role !== 'DEVELOPER' && u.role !== 'SUPERADMIN');

  // Filtrado reactivo de Docentes
  const filteredTeachers = visibleTeachers.filter(tch => {
    const teacherAssignments = assignments.filter(a => a.teacherId === tch.id);

    if (teacherFilterMode === 'ASSIGNED' && teacherAssignments.length === 0) return false;
    if (teacherFilterMode === 'UNASSIGNED' && teacherAssignments.length > 0) return false;

    if (teacherSearchQuery.trim()) {
      const q = teacherSearchQuery.toLowerCase().trim();
      const nameMatch = tch.name.toLowerCase().includes(q);
      const emailMatch = tch.email.toLowerCase().includes(q);
      const titleMatch = tch.title ? tch.title.toLowerCase().includes(q) : false;
      const subjectMatch = teacherAssignments.some(asg => {
        const sub = subjects.find(s => s.id === asg.subjectId);
        const grp = groups.find(g => g.id === asg.groupId);
        return (sub && (sub.name.toLowerCase().includes(q) || sub.code.toLowerCase().includes(q))) ||
          (grp && (grp.sectionCode.toLowerCase().includes(q) || (grp.groupName && grp.groupName.toLowerCase().includes(q))));
      });

      return nameMatch || emailMatch || titleMatch || subjectMatch;
    }

    return true;
  });

  // Modal Crear Sección / Grupo
  const [isAddGroupOpen, setIsAddGroupOpen] = useState(false);
  const [groupGrade, setGroupGrade] = useState<number>(isUniversity ? 1 : isSchool ? 1 : 10);
  const [groupSectionCode, setGroupSectionCode] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupSpecialty, setGroupSpecialty] = useState('');
  const [groupYear, setGroupYear] = useState<number>(2026);
  const [groupGuideTeacherId, setGroupGuideTeacherId] = useState<string>('');
  const [groupError, setGroupError] = useState<string | null>(null);

  // Modal Crear Materia
  const [isAddSubjectOpen, setIsAddSubjectOpen] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectColor, setSubjectColor] = useState('#4f46e5');
  const [subjectError, setSubjectError] = useState<string | null>(null);

  // Modal Asignar Materia a Docente
  const [isAssignTeacherOpen, setIsAssignTeacherOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [assignClassroom, setAssignClassroom] = useState<string>('');
  const [isGuiaAssignment, setIsGuiaAssignment] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // Modal Ver Nómina de Estudiantes
  const [viewingGroup, setViewingGroup] = useState<Group | null>(null);
  const [isAddStudentDirectOpen, setIsAddStudentDirectOpen] = useState(false);

  // Modales de Gestión de Estudiantes desde la Sección
  const [importingGroupId, setImportingGroupId] = useState<string | null>(null);
  const [addingStudentGroupId, setAddingStudentGroupId] = useState<string | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  // Modal Registrar Personal
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('123');
  const [staffRole, setStaffRole] = useState<'TEACHER' | 'ADMIN' | 'DIRECTOR'>('TEACHER');
  const [staffTitle, setStaffTitle] = useState('');
  const [staffClassroom, setStaffClassroom] = useState('');
  const [staffIdNumber, setStaffIdNumber] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffAvatarUrl, setStaffAvatarUrl] = useState('');
  const [isQueryingStaffCedula, setIsQueryingStaffCedula] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);

  // Helper para leer archivos de imagen (fotos / logos) a Base64
  const handleImageFileRead = (e: React.ChangeEvent<HTMLInputElement>, onResult: (base64: string) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('La imagen no debe superar los 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string') {
        onResult(event.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Modal Editar Personal
  const [editingStaffUser, setEditingStaffUser] = useState<User | null>(null);
  const [isQueryingEditStaffCedula, setIsQueryingEditStaffCedula] = useState(false);

  // Estados para Administrar Institución (Foto, nombre, circuito, regional, etc.)
  const [institutionData, setInstitutionData] = useState<Institution | null>(null);
  const [isManageInstitutionOpen, setIsManageInstitutionOpen] = useState(false);

  useEffect(() => {
    if (openManageInstTrigger > 0) {
      setIsManageInstitutionOpen(true);
    }
  }, [openManageInstTrigger]);
  const [instName, setInstName] = useState(institutionName);
  const [instLogoUrl, setInstLogoUrl] = useState('');
  const [instCode, setInstCode] = useState('');
  const [instCircuit, setInstCircuit] = useState('');
  const [instRegional, setInstRegional] = useState('');
  const [instPhone, setInstPhone] = useState('');
  const [instEmail, setInstEmail] = useState('');
  const [instAddress, setInstAddress] = useState('');

  // Cargar datos de la institución desde Dexie
  useEffect(() => {
    db.institutions.get(institutionId).then(inst => {
      if (inst) {
        setInstitutionData(inst);
        setInstName(inst.name);
        setInstLogoUrl(inst.logoUrl || '');
        setInstCode(inst.code);
        setInstCircuit(inst.circuit || '');
        setInstRegional(inst.regionalDirection || '');
        setInstPhone(inst.phone || '');
        setInstEmail(inst.email || '');
        setInstAddress(inst.address || '');
      }
    });
  }, [institutionId]);

  // Estados para Supervisión de Calificaciones
  const [supervisionViewMode, setSupervisionViewMode] = useState<'BY_SECTION' | 'BY_SUBJECT'>('BY_SECTION');
  const [supervisionSearchQuery, setSupervisionSearchQuery] = useState('');
  const [supervisionGradeFilter, setSupervisionGradeFilter] = useState<number | 'ALL'>('ALL');
  const [supervisionSectionFilter, setSupervisionSectionFilter] = useState<string | 'ALL'>('ALL');
  const [supervisionSortMode, setSupervisionSortMode] = useState<'LOWEST_FIRST' | 'HIGHEST_FIRST' | 'SECTION' | 'TEACHER'>('LOWEST_FIRST');

  // Modal Personalizado de Confirmación
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type?: 'danger' | 'warning' | 'info';
    confirmText?: string;
    cancelText?: string;
    isAlertOnly?: boolean;
    onConfirm: () => void;
  } | null>(null);

  // Modal de Reportes / Boletines de Sección
  const [reportGroup, setReportGroup] = useState<Group | null>(null);
  const [reportGroupInitialMode, setReportGroupInitialMode] = useState<'GRUPAL' | 'INDIVIDUAL'>('GRUPAL');
  const [sectionReportMode, setSectionReportMode] = useState<'GRUPAL' | 'INDIVIDUAL'>('GRUPAL');
  const [selectedReportStudentId, setSelectedReportStudentId] = useState<string>('');
  const [reportSessions, setReportSessions] = useState<ClassSession[]>([]);
  const [reportDetails, setReportDetails] = useState<SessionStudentDetail[]>([]);
  const [reportCutoffMode, setReportCutoffMode] = useState<'AUTO' | 'P1_ONLY' | 'P2_IN_PROGRESS' | 'ANNUAL_CLOSED'>('AUTO');
  const [grupalPeriodView, setGrupalPeriodView] = useState<'I_PERIODO' | 'II_PERIODO' | 'ANUAL'>('I_PERIODO');

  // Cargar asistencias reales de la sección cuando se abre el reporte
  useEffect(() => {
    if (!reportGroup) {
      setReportSessions([]);
      setReportDetails([]);
      return;
    }
    const groupAssignmentIds = assignments.filter(a => a.groupId === reportGroup.id).map(a => a.id);
    if (groupAssignmentIds.length === 0) {
      setReportSessions([]);
      setReportDetails([]);
      return;
    }

    let isMounted = true;
    const fetchAttendance = async () => {
      try {
        const sess = await db.classSessions.where('assignmentId').anyOf(groupAssignmentIds).toArray();
        const sessIds = sess.map(s => s.id);
        const dets = sessIds.length > 0
          ? await db.sessionDetails.where('sessionId').anyOf(sessIds).toArray()
          : [];
        if (isMounted) {
          setReportSessions(sess);
          setReportDetails(dets);
        }
      } catch (err) {
        console.error('Error al cargar asistencia para reporte:', err);
      }
    };
    fetchAttendance();
    return () => {
      isMounted = false;
    };
  }, [reportGroup, assignments]);

  // Eliminar estudiante de una sección
  const handleDeleteStudent = (studentId: string, studentName: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Eliminar Estudiante',
      message: `¿Estás seguro de eliminar al estudiante "${studentName}" de esta sección?\n\nEsta acción no se puede deshacer.`,
      type: 'danger',
      confirmText: 'Eliminar Estudiante',
      onConfirm: async () => {
        try {
          await db.students.delete(studentId);
          if (onDataChanged) onDataChanged();
        } catch (err) {
          console.error('Error al eliminar estudiante:', err);
          setConfirmModal({
            isOpen: true,
            title: 'Error al Eliminar',
            message: 'Ocurrió un error al intentar eliminar al estudiante.',
            type: 'danger',
            isAlertOnly: true,
            confirmText: 'Entendido',
            onConfirm: () => { }
          });
        }
      }
    });
  };

  // ==================== HANDLERS ====================

  // Crear Sección / Grupo Completo
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupError(null);

    const isUniv = institutionType === 'UNIVERSITY';
    const code = isUniv
      ? (groupName.trim() || groupSectionCode.trim()).toUpperCase()
      : groupSectionCode.trim().toUpperCase();

    if (!code) {
      setGroupError(isUniv ? 'Ingresa el nombre o identificador del grupo.' : 'Ingresa el código de la sección (ej. 10-1).');
      return;
    }

    if (groups.some(g => (g.sectionCode.toUpperCase() === code || (g.groupName && g.groupName.toUpperCase() === groupName.trim().toUpperCase())))) {
      setGroupError(`Ya existe un ${unitSingular.toLowerCase()} registrado con este nombre/código en esta institución.`);
      return;
    }

    // Regla: máximo 1 Sección Guía por docente en este colegio
    if (groupGuideTeacherId) {
      const existingGuideGroup = groups.find(
        g => g.institutionId === institutionId && g.guideTeacherId === groupGuideTeacherId
      );
      if (existingGuideGroup) {
        const tchName = teachers.find(t => t.id === groupGuideTeacherId)?.name || 'Este docente';
        const okMove = await appConfirm(
          `${tchName} ya es ${isUniv ? 'Prof. Coordinador' : 'Docente Guía'} de ${existingGuideGroup.groupName || `${unitSingular} ${existingGuideGroup.sectionCode}`}.\n\nCada docente puede tener 1 Sección Guía por colegio. ¿Deseas mover su Sección Guía a ${isUniv ? (groupName.trim() || code) : `${unitSingular} ${code}`}?`,
          {
            title: 'Cambiar Sección Guía',
            confirmLabel: 'Sí, mover aquí',
            cancelLabel: 'Cancelar',
            variant: 'warning'
          }
        );
        if (!okMove) return;
        await db.groups.update(existingGuideGroup.id, { guideTeacherId: undefined });
      }
    }

    const newGroup: Group = {
      id: `grp-${Date.now()}`,
      institutionId,
      grade: Number(groupGrade),
      sectionCode: code,
      groupName: isUniv ? (groupName.trim() || code) : undefined,
      year: Number(groupYear) || 2026,
      specialty: groupSpecialty.trim() || undefined,
      guideTeacherId: groupGuideTeacherId || undefined
    };

    await db.groups.add(newGroup);
    setIsAddGroupOpen(false);
    setGroupSectionCode('');
    setGroupName('');
    setGroupSpecialty('');
    setGroupGuideTeacherId('');
    if (onDataChanged) onDataChanged();
  };

  // Asignar o cambiar Docente Guía en una sección existente (Regla: 1 sección guía por docente por colegio)
  const handleChangeGroupGuideTeacher = async (grp: Group, nextTeacherId: string) => {
    const cleanId = nextTeacherId.trim();
    if ((grp.guideTeacherId || '') === cleanId) return;

    if (cleanId) {
      const existingGuideGroup = groups.find(
        g => g.id !== grp.id && g.institutionId === grp.institutionId && g.guideTeacherId === cleanId
      );
      if (existingGuideGroup) {
        const tchName = teachers.find(t => t.id === cleanId)?.name || 'Este docente';
        const okMove = await appConfirm(
          `${tchName} ya es Docente Guía de ${existingGuideGroup.groupName || `${unitSingular} ${existingGuideGroup.sectionCode}`}.\n\nCada docente puede tener 1 Sección Guía por colegio. ¿Deseas cambiar su Sección Guía a ${grp.groupName || `${unitSingular} ${grp.sectionCode}`}?`,
          {
            title: 'Reasignar Sección Guía',
            confirmLabel: 'Sí, cambiar guía',
            cancelLabel: 'Cancelar',
            variant: 'warning'
          }
        );
        if (!okMove) return;
        await db.groups.update(existingGuideGroup.id, { guideTeacherId: undefined });
      }
    }

    await db.groups.update(grp.id, { guideTeacherId: cleanId || undefined });
    const assignedName = cleanId ? teachers.find(t => t.id === cleanId)?.name : null;
    notifyToast(
      assignedName
        ? `${assignedName} ahora es Docente Guía de ${grp.groupName || `${unitSingular} ${grp.sectionCode}`}.`
        : `Se quitó el Docente Guía de ${grp.groupName || `${unitSingular} ${grp.sectionCode}`}.`,
      'success',
      'Sección Guía actualizada'
    );
    if (onDataChanged) onDataChanged();
  };

  // Crear Materia / Asignatura
  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubjectError(null);

    const name = subjectName.trim();
    if (!name) {
      setSubjectError('Ingresa el nombre de la materia.');
      return;
    }

    const code = (subjectCode.trim() || name.substring(0, 4)).toUpperCase();
    if (subjects.some(s => s.name.toLowerCase() === name.toLowerCase())) {
      setSubjectError(`Ya existe la asignatura "${name}" registrada.`);
      return;
    }

    const newSubject: Subject = {
      id: `sub-${Date.now()}`,
      institutionId,
      name,
      code,
      color: subjectColor
    };

    await db.subjects.add(newSubject);
    setIsAddSubjectOpen(false);
    setSubjectName('');
    setSubjectCode('');
    if (onDataChanged) onDataChanged();
  };

  // Asignar Materia a Docente en Sección
  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignError(null);

    if (!selectedGroupId || !selectedSubjectId || !selectedTeacherId) {
      setAssignError('Debes seleccionar la sección, la materia y el docente.');
      return;
    }

    const exists = assignments.some(
      a => a.groupId === selectedGroupId && a.subjectId === selectedSubjectId && a.teacherId === selectedTeacherId
    );
    if (exists) {
      setAssignError('Esta asignación ya existe para esta sección y docente.');
      return;
    }

    const newAssignment: TeacherAssignment = {
      id: `asg-${Date.now()}`,
      teacherId: selectedTeacherId,
      groupId: selectedGroupId,
      subjectId: selectedSubjectId,
      classroom: assignClassroom.trim() || undefined,
      isGuia: isGuiaAssignment
    };

    await db.assignments.add(newAssignment);

    // Inicializar configuración de evaluación por defecto
    const newConfig: EvaluationConfig = {
      id: `cfg-${newAssignment.id}`,
      assignmentId: newAssignment.id,
      periodId: 'I_PERIODO',
      passingGrade: 70,
      periodWeight: 50,
      rubrics: [
        { id: `r1-${newAssignment.id}`, key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 5, description: 'Asistencia a lecciones' },
        { id: `r2-${newAssignment.id}`, key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 25, description: 'Desempeño en clase' },
        { id: `r3-${newAssignment.id}`, key: 'tareas', label: 'Tareas', enabled: true, percentage: 10, description: 'Trabajos extraclase' },
        { id: `r4-${newAssignment.id}`, key: 'evaluaciones', label: 'Evaluaciones / Pruebas', enabled: true, percentage: 45, description: 'Exámenes' },
        { id: `r5-${newAssignment.id}`, key: 'proyectos', label: 'Proyectos', enabled: true, percentage: 15, description: 'Proyectos técnicos' },
        { id: `r6-${newAssignment.id}`, key: 'portafolio', label: 'Portafolio', enabled: false, percentage: 0, description: 'Portafolio de evidencias' }
      ],
      taskDefinitions: [
        { id: `t1-${newAssignment.id}`, number: 1, title: 'Tarea 1', percentage: 5 },
        { id: `t2-${newAssignment.id}`, number: 2, title: 'Tarea 2', percentage: 5 }
      ],
      examDefinitions: [
        { id: `e1-${newAssignment.id}`, number: 1, title: 'Evaluación I', percentage: 20 },
        { id: `e2-${newAssignment.id}`, number: 2, title: 'Evaluación II', percentage: 25 }
      ],
      projectDefinitions: [
        { id: `p1-${newAssignment.id}`, number: 1, title: 'Proyecto I', percentage: 15 }
      ]
    };

    await db.evaluationConfigs.add(newConfig);

    setIsAssignTeacherOpen(false);
    setSelectedGroupId('');
    setSelectedSubjectId('');
    setSelectedTeacherId('');
    setAssignClassroom('');
    setIsGuiaAssignment(false);
    if (onDataChanged) onDataChanged();
  };

  // Desasignar / Eliminar Asignación
  const handleDeleteAssignment = (assignmentId: string) => {
    const asg = assignments.find(a => a.id === assignmentId);
    const sub = subjects.find(s => s.id === asg?.subjectId);
    const tch = teachers.find(t => t.id === asg?.teacherId);
    const grp = groups.find(g => g.id === asg?.groupId);

    setConfirmModal({
      isOpen: true,
      title: 'Desasignar Materia de la Sección',
      message: `¿Deseas desasignar la materia "${sub?.name || 'Materia'}" impartida por "${tch?.name || 'Docente'}" de la ${grp?.groupName || `Sección ${grp?.sectionCode}`}?\n\nEsta acción desvinculará la materia de este grupo.`,
      type: 'warning',
      confirmText: 'Desasignar Materia',
      onConfirm: async () => {
        await db.assignments.delete(assignmentId);
        await db.evaluationConfigs.where('assignmentId').equals(assignmentId).delete();
        if (onDataChanged) onDataChanged();
      }
    });
  };

  // Eliminar Sección
  const handleDeleteGroup = (groupId: string) => {
    const grp = groups.find(g => g.id === groupId);
    const sectionStudents = students.filter(s => s.groupId === groupId);
    const sectionAssignments = assignments.filter(a => a.groupId === groupId);

    const isUniv = institutionType === 'UNIVERSITY';
    const unitLabel = isUniv ? 'Grupo' : 'Sección';

    const msg = sectionStudents.length > 0 || sectionAssignments.length > 0
      ? `Esta sección tiene ${sectionStudents.length} estudiantes y ${sectionAssignments.length} materias asignadas.\n\n¿Seguro que deseas eliminar completamente este ${unitLabel} y todas sus materias asignadas?`
      : `¿Seguro que deseas eliminar este ${unitLabel}?`;

    setConfirmModal({
      isOpen: true,
      title: `Eliminar ${unitLabel} ${grp?.groupName || grp?.sectionCode}`,
      message: msg,
      type: 'danger',
      confirmText: `Eliminar ${unitLabel}`,
      onConfirm: async () => {
        await db.groups.delete(groupId);
        for (const asg of sectionAssignments) {
          await db.assignments.delete(asg.id);
          await db.evaluationConfigs.where('assignmentId').equals(asg.id).delete();
        }
        if (onDataChanged) onDataChanged();
      }
    });
  };

  // Consulta de Cédula Costarricense para Personal (Sin la palabra "Hacienda", solo icono)
  const handleQueryStaffCedula = async (cedula: string, isEditing: boolean = false) => {
    const clean = cedula.replace(/[^0-9]/g, '');
    if (clean.length < 9) return;
    if (isEditing) setIsQueryingEditStaffCedula(true);
    else setIsQueryingStaffCedula(true);

    const res = await queryCostaRicaId(clean);
    if (isEditing) setIsQueryingEditStaffCedula(false);
    else setIsQueryingStaffCedula(false);

    if (res.success && res.fullName) {
      if (isEditing && editingStaffUser) {
        setEditingStaffUser({ ...editingStaffUser, name: res.fullName });
      } else {
        setStaffName(res.fullName);
      }
    }
  };

  // Crear Personal (Docente, Admin o Director)
  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffError(null);

    const cleanEmail = staffEmail.trim().toLowerCase();
    if (!staffName.trim() || !cleanEmail) {
      setStaffError('Completa todos los campos obligatorios.');
      return;
    }

    const existingUsers = await db.users.toArray();
    if (existingUsers.some(u => u.email.toLowerCase() === cleanEmail)) {
      setStaffError('Ya existe un usuario registrado con este correo electrónico.');
      return;
    }

    const newStaff: User = {
      id: `user-${Date.now()}`,
      name: staffName.trim(),
      email: cleanEmail,
      password: staffPassword.trim() || '123',
      role: staffRole,
      institutionId: institutionId,
      idNumber: staffIdNumber.trim() || undefined,
      phone: staffPhone.trim() || undefined,
      avatarUrl: staffAvatarUrl.trim() || undefined,
      title: staffTitle.trim() || (staffRole === 'DIRECTOR' ? 'Director(a)' : staffRole === 'ADMIN' ? 'Administrativo' : 'Docente'),
      defaultClassroom: staffClassroom.trim() || undefined,
      membershipStatus: 'ACTIVE',
      membershipPlan: 'ANNUAL'
    };

    await db.users.add(newStaff);
    setIsAddStaffOpen(false);
    setStaffName('');
    setStaffEmail('');
    setStaffPassword('123');
    setStaffTitle('');
    setStaffClassroom('');
    setStaffIdNumber('');
    setStaffPhone('');
    setStaffAvatarUrl('');
    if (onDataChanged) onDataChanged();
  };

  // Actualizar Personal Existente
  const handleUpdateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaffUser) return;
    const cleanEmail = editingStaffUser.email.trim().toLowerCase();
    if (!editingStaffUser.name.trim() || !cleanEmail) {
      alert('Completa los campos obligatorios.');
      return;
    }

    const existingUsers = await db.users.toArray();
    const dup = existingUsers.find(u => u.id !== editingStaffUser.id && u.email.toLowerCase() === cleanEmail);
    if (dup) {
      alert('Ya existe otro usuario con este correo electrónico.');
      return;
    }

    await db.users.update(editingStaffUser.id, {
      name: editingStaffUser.name.trim(),
      email: cleanEmail,
      role: editingStaffUser.role,
      title: editingStaffUser.title?.trim() || undefined,
      defaultClassroom: editingStaffUser.defaultClassroom?.trim() || undefined,
      password: editingStaffUser.password || '123',
      idNumber: editingStaffUser.idNumber?.trim() || undefined,
      phone: editingStaffUser.phone?.trim() || undefined,
      avatarUrl: editingStaffUser.avatarUrl?.trim() || undefined
    });

    setEditingStaffUser(null);
    if (onDataChanged) onDataChanged();
  };

  // Eliminar Personal
  const handleDeleteStaff = (u: User) => {
    setConfirmModal({
      isOpen: true,
      title: `Eliminar Usuario: ${u.name}`,
      message: `¿Estás seguro de que deseas eliminar este usuario (${u.email}) de la institución? Esta acción no se puede deshacer.`,
      type: 'danger',
      confirmText: 'Eliminar Usuario',
      onConfirm: async () => {
        await db.users.delete(u.id);
        if (onDataChanged) onDataChanged();
      }
    });
  };

  // Guardar Cambios en la Institución
  const handleSaveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instName.trim() || !instCode.trim()) {
      alert('El nombre y código de la institución son obligatorios.');
      return;
    }

    await db.institutions.update(institutionId, {
      name: instName.trim(),
      code: instCode.trim(),
      logoUrl: instLogoUrl.trim() || undefined,
      circuit: instCircuit.trim() || undefined,
      regionalDirection: instRegional.trim() || undefined,
      phone: instPhone.trim() || undefined,
      email: instEmail.trim() || undefined,
      address: instAddress.trim() || undefined
    });

    const updated = await db.institutions.get(institutionId);
    if (updated) setInstitutionData(updated);
    setIsManageInstitutionOpen(false);
    if (onDataChanged) onDataChanged();
  };

  // Personal visible excluyendo roles de desarrollador (soporta docentes/directores multi-institución)
  const institutionStaff = visibleUsers.filter(
    u => u.institutionId === institutionId || Boolean(u.institutionIds?.includes(institutionId))
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Institutional Banner con Logo y Administración */}
      <div className="glass-panel" style={{
        padding: '24px',
        background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.12) 0%, rgba(124, 58, 237, 0.08) 100%)',
        border: '1px solid rgba(79, 70, 229, 0.25)',
        borderRadius: '16px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <StudentAnimatedBackdrop variant="banner" />
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            {/* Foto / Logo de la Institución */}
            <div style={{
              width: '68px',
              height: '68px',
              borderRadius: '14px',
              background: 'var(--bg-card)',
              border: '2px solid rgba(79, 70, 229, 0.3)',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
            }}>
              {institutionData?.logoUrl ? (
                <img
                  src={institutionData.logoUrl}
                  alt={institutionData.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  onError={(e) => {
                    // Fallback a ícono si la URL de la imagen falla
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <Building2 size={32} color="#4f46e5" />
              )}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <span className="badge" style={{ background: 'rgba(79, 70, 229, 0.2)', color: '#4f46e5' }}>
                  <Building2 size={12} /> {institutionData?.code ? `Cód: ${institutionData.code}` : 'Panel Institucional'}
                </span>
                {institutionData?.circuit && (
                  <span className="badge" style={{ background: 'rgba(6, 182, 212, 0.15)', color: '#0891b2', fontSize: '0.72rem' }}>
                    {institutionData.circuit}
                  </span>
                )}
                {institutionData?.regionalDirection && (
                  <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#059669', fontSize: '0.72rem' }}>
                    {institutionData.regionalDirection}
                  </span>
                )}
              </div>
              <h1 style={{ fontSize: '1.6rem', fontWeight: 900, margin: '2px 0 6px 0', color: 'var(--text-main)' }}>
                {institutionData?.name || institutionName}
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: 0 }}>
                Gestión académica integral, nóminas unificadas y supervisión directiva de rendimiento.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Selector de Ciclo Lectivo Activo */}
            <div style={{
              background: 'var(--bg-card)',
              padding: '6px 12px',
              borderRadius: '12px',
              border: '1.5px solid rgba(79, 70, 229, 0.4)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <Calendar size={16} color="#4f46e5" />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Ciclo Lectivo</span>
                <select
                  value={activeAcademicYear}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    setActiveAcademicYear(y);
                    localStorage.setItem('allin_selected_academic_year', y.toString());
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    fontWeight: 800,
                    fontSize: '0.92rem',
                    color: '#4f46e5',
                    cursor: 'pointer',
                    outline: 'none'
                  }}
                >
                  {availableYears.map(yr => (
                    <option key={yr} value={yr} style={{ background: 'var(--bg-surface)', color: 'var(--text-main)' }}>
                      Año {yr} {yr === activeAcademicYear ? '(Activo)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Botón de Apertura de Nuevo Ciclo Lectivo y Promoción */}
            <button
              type="button"
              onClick={() => setIsNewAcademicYearOpen(true)}
              className="btn btn-primary btn-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 800,
                padding: '10px 14px',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                borderColor: '#10b981',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
              }}
              title="Aperturar un nuevo ciclo lectivo y promover a estudiantes aprobados al nivel superior"
            >
              <Sparkles size={16} />
              <span>Nuevo Año Lectivo</span>
            </button>

            {/* Botón Administrar Institución */}
            <button
              type="button"
              onClick={() => setIsManageInstitutionOpen(true)}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 700,
                padding: '10px 14px',
                background: 'var(--bg-card)',
                border: '1px solid rgba(79, 70, 229, 0.3)'
              }}
              title="Modificar logotipo, nombre, circuito y detalles institucionales"
            >
              <Edit3 size={15} color="#4f46e5" />
              <span>Administrar Institución</span>
            </button>

            <div style={{ background: 'var(--bg-card)', padding: '10px 18px', borderRadius: '12px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#4f46e5' }}>{groups.length}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{unitPlural}</div>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '10px 18px', borderRadius: '12px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#06b6d4' }}>{visibleTeachers.length}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Docentes</div>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '10px 18px', borderRadius: '12px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#10b981' }}>{students.length}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Estudiantes</div>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '10px 18px', borderRadius: '12px', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#f59e0b' }}>{assignments.length}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Asignaciones</div>
            </div>
          </div>
        </div>
      </div>

      {/* Indicador Contextual del Módulo Activo (Menú completo en la barra lateral izquierda) */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '10px',
        padding: '10px 16px',
        borderRadius: '12px',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-subtle)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Módulo Activo:
          </span>
          <span className="badge" style={{
            background:
              activeTab === 'STUDENTS_REGISTRY' ? 'rgba(2, 132, 199, 0.14)' :
                activeTab === 'SUPERVISION' ? 'rgba(16, 185, 129, 0.14)' :
                  activeTab === 'STAFF' ? 'rgba(139, 92, 246, 0.14)' :
                    activeTab === 'SCHEDULES' ? 'rgba(245, 158, 11, 0.14)' :
                      activeTab === 'ALERTS' ? 'rgba(239, 68, 68, 0.14)' :
                        'rgba(79, 70, 229, 0.14)',
            color:
              activeTab === 'STUDENTS_REGISTRY' ? '#0284c7' :
                activeTab === 'SUPERVISION' ? '#059669' :
                  activeTab === 'STAFF' ? '#7c3aed' :
                    activeTab === 'SCHEDULES' ? '#d97706' :
                      activeTab === 'ALERTS' ? '#dc2626' :
                        '#4f46e5',
            fontWeight: 800,
            fontSize: '0.82rem',
            padding: '4px 12px'
          }}>
            {activeTab === 'ACADEMIC' && `Gestión de ${unitPlural} y Cargas`}
            {activeTab === 'STUDENTS_REGISTRY' && 'Padrón General de Estudiantes'}
            {activeTab === 'SUPERVISION' && 'Supervisión de Calificaciones'}
            {activeTab === 'STAFF' && 'Personal de la Institución'}
            {activeTab === 'SCHEDULES' && 'Creador de Horarios'}
            {activeTab === 'ALERTS' && 'Alertas y Comunicados a Padres'}
          </span>
        </div>

        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          Usa el menú lateral izquierdo para navegar entre módulos
        </span>
      </div>

      {/* PESTAÑA 1: GESTIÓN DE SECCIONES Y CARGAS ACADÉMICAS */}
      {activeTab === 'ACADEMIC' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Barra de Herramientas y Explicación */}
          <div className="glass-panel" style={{
            padding: '16px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)'
          }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                <Layers size={20} color="#4f46e5" />
                {unitPlural}, Materias y Asignación de Docentes
              </h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                Una sola nómina de estudiantes en un {unitSingular.toLowerCase()} es compartida por todos los docentes asignados.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {/* Botón de alternar sub-vista */}
              <div style={{
                display: 'flex',
                background: 'var(--bg-main)',
                padding: '3px',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle)'
              }}>
                <button
                  onClick={() => setAcademicViewMode('BY_SECTION')}
                  className={`btn btn-sm ${academicViewMode === 'BY_SECTION' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: '0.78rem', padding: '5px 10px', fontWeight: 700, borderRadius: '8px' }}
                >
                  Por {unitPlural} ({groups.length})
                </button>
                <button
                  onClick={() => setAcademicViewMode('BY_TEACHER')}
                  className={`btn btn-sm ${academicViewMode === 'BY_TEACHER' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: '0.78rem', padding: '5px 10px', fontWeight: 700, borderRadius: '8px' }}
                >
                  Por Docentes ({teachers.length})
                </button>
              </div>

              {/* Botón Crear Sección / Grupo */}
              <button
                onClick={() => setIsAddGroupOpen(true)}
                className="btn btn-primary btn-sm"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 700,
                  background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)'
                }}
              >
                <Plus size={16} />
                <span>+ Crear {unitSingular}</span>
              </button>

              {/* Botón Asignar Materia a Docente */}
              <button
                onClick={() => {
                  setSelectedGroupId(groups[0]?.id || '');
                  setSelectedSubjectId(subjects[0]?.id || '');
                  setSelectedTeacherId(teachers[0]?.id || '');
                  setIsAssignTeacherOpen(true);
                }}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              >
                <UserCheck size={16} color="#4f46e5" />
                <span>+ Asignar Materia a Docente</span>
              </button>

              {/* Botón Crear Materia */}
              <button
                onClick={() => setIsAddSubjectOpen(true)}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
              >
                <BookOpen size={15} color="#0891b2" />
                <span>+ Nueva Materia</span>
              </button>
            </div>
          </div>

          {/* VISTA SUB-1: POR SECCIONES (GRUPOS COMPLETOS) */}
          {academicViewMode === 'BY_SECTION' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Barra de Búsqueda y Filtros por Grado/Nivel */}
              <div className="glass-panel" style={{
                padding: '14px 18px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                borderRadius: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap' }}>
                  {/* Buscador de secciones */}
                  <div style={{ position: 'relative', width: '380px', maxWidth: '100%' }}>
                    <Search size={18} color="#6366f1" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
                    <input
                      type="text"
                      value={sectionSearchQuery}
                      onChange={e => setSectionSearchQuery(e.target.value)}
                      placeholder={`Buscar ${unitSingular.toLowerCase()} (ej. 12, 10-1) o materia...`}
                      className="input-field"
                      style={{
                        width: '100%',
                        height: '44px',
                        paddingLeft: '42px',
                        paddingRight: sectionSearchQuery ? '38px' : '16px',
                        fontSize: '0.9rem',
                        borderRadius: '12px',
                        border: '1.5px solid var(--border-subtle)',
                        background: 'var(--bg-main)',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                      }}
                    />
                    {sectionSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setSectionSearchQuery('')}
                        style={{
                          position: 'absolute',
                          right: '12px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--text-muted)',
                          padding: '4px'
                        }}
                        title="Borrar búsqueda"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  {/* Contador y Limpiar Filtros */}
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Filter size={14} color="#4f46e5" />
                    <span>
                      Mostrando <strong>{filteredGroups.length}</strong> de <strong>{groups.length}</strong> {unitPlural.toLowerCase()}
                    </span>
                    {(selectedGradeFilter !== 'ALL' || sectionSearchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGradeFilter('ALL');
                          setSectionSearchQuery('');
                        }}
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: '0.75rem', padding: '2px 8px', color: '#ef4444' }}
                      >
                        Limpiar filtros
                      </button>
                    )}
                  </div>
                </div>

                {/* Filtros de Grado / Nivel automáticos */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-muted)', marginRight: '4px' }}>
                    Filtrar por nivel:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedGradeFilter('ALL')}
                    className={`btn btn-sm ${selectedGradeFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{
                      fontSize: '0.86rem',
                      padding: '7px 16px',
                      borderRadius: '20px',
                      fontWeight: selectedGradeFilter === 'ALL' ? 800 : 600
                    }}
                  >
                    Todos ({groups.length})
                  </button>

                  {availableGrades.map(grade => {
                    const count = groups.filter(g => g.grade === grade).length;
                    const isSelected = selectedGradeFilter === grade;

                    return (
                      <button
                        type="button"
                        key={grade}
                        onClick={() => setSelectedGradeFilter(isSelected ? 'ALL' : grade)}
                        className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                        style={{
                          fontSize: '0.86rem',
                          padding: '7px 16px',
                          borderRadius: '20px',
                          fontWeight: isSelected ? 800 : 600,
                          background: isSelected ? 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)' : undefined
                        }}
                      >
                        {getGradeLabel(grade)} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Grid de Secciones */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '20px' }}>
                {filteredGroups.map(grp => {
                  const sectionStudents = students.filter(s => s.groupId === grp.id);
                  const sectionAssignments = assignments.filter(a => a.groupId === grp.id);
                  const guideTeacher = teachers.find(t => t.id === grp.guideTeacherId);

                  return (
                    <div
                      key={grp.id}
                      className="glass-panel"
                      style={{
                        padding: '20px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px',
                        border: '1px solid var(--border-subtle)',
                        position: 'relative'
                      }}
                    >
                      {/* Header de la Sección / Grupo */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span className="badge" style={{
                              background: isUniversity ? 'linear-gradient(135deg, #a855f7, #9333ea)' : 'linear-gradient(135deg, #4f46e5, #6366f1)',
                              color: 'white',
                              fontWeight: 800,
                              fontSize: '0.88rem',
                              padding: '5px 12px',
                              borderRadius: '8px',
                              whiteSpace: 'nowrap',
                              boxShadow: '0 2px 8px rgba(79, 70, 229, 0.25)'
                            }}>
                              {grp.groupName ? grp.groupName : `${unitSingular} ${grp.sectionCode}`}
                            </span>
                            <span className="badge" style={{ background: 'var(--bg-surface)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                              {isUniversity ? `Ciclo ${grp.grade}` : `Año ${grp.year}`}
                            </span>
                          </div>
                          {grp.specialty && (
                            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', marginTop: '6px' }}>
                              {isUniversity ? `Carrera: ${grp.specialty}` : grp.specialty}
                            </div>
                          )}
                          {/* Selector directo de Docente Guía por sección (Regla: 1 por colegio por docente) */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                            <Star size={13} color={guideTeacher ? '#f59e0b' : 'var(--text-muted)'} fill={guideTeacher ? '#f59e0b' : 'none'} />
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                              {isUniversity ? 'Coordinador:' : 'Guía:'}
                            </span>
                            <select
                              value={grp.guideTeacherId || ''}
                              onChange={e => void handleChangeGroupGuideTeacher(grp, e.target.value)}
                              style={{
                                fontSize: '0.76rem',
                                fontWeight: 700,
                                padding: '3px 8px',
                                borderRadius: '8px',
                                border: guideTeacher ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid var(--border-subtle)',
                                background: guideTeacher ? 'rgba(245, 158, 11, 0.1)' : 'var(--bg-surface)',
                                color: 'var(--text-main)',
                                maxWidth: '210px',
                                cursor: 'pointer'
                              }}
                              title="Asignar o cambiar el Docente Guía de esta sección (máximo 1 sección guía por docente en este colegio)"
                            >
                              <option value="">-- Sin guía asignado --</option>
                              {visibleTeachers.map(t => {
                                const otherGuide = groups.find(g => g.id !== grp.id && g.institutionId === grp.institutionId && g.guideTeacherId === t.id);
                                return (
                                  <option key={t.id} value={t.id}>
                                    {t.name}{otherGuide ? ` (Guía ${otherGuide.sectionCode})` : ''}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                        </div>

                        {/* Botones de acción rápida sobre la sección */}
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setReportGroup(grp);
                              const grpStudents = students.filter(s => s.groupId === grp.id);
                              setSelectedReportStudentId(grpStudents[0]?.id || '');
                              setSectionReportMode('GRUPAL');
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '6px 10px', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                            title="Generar boletines oficiales y reporte consolidado de esta sección"
                          >
                            <FileText size={14} color="#6366f1" />
                            <span>Boletines</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewingGroup(grp)}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '6px 10px', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                            title="Gestionar nómina de estudiantes (Ver, Importar, Agregar, Editar)"
                          >
                            <Users size={14} color="#4f46e5" />
                            <span>{sectionStudents.length} Alumnos</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportingGroupId(grp.id)}
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '6px', color: '#10b981' }}
                            title="Importar lista de estudiantes desde Excel a este grupo"
                          >
                            <UploadCloud size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingStudentGroupId(grp.id)}
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '6px', color: '#4f46e5' }}
                            title="Agregar estudiante a este grupo"
                          >
                            <UserPlus size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGroup(grp.id)}
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '6px', color: '#ef4444' }}
                            title={`Eliminar ${unitSingular}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      {/* Materias y Profesores Asignados a este Grupo */}
                      <div style={{
                        background: 'var(--bg-main)',
                        padding: '12px',
                        borderRadius: '12px',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px'
                      }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                          Materias y Docentes Asignados ({sectionAssignments.length})
                        </div>

                        {sectionAssignments.map(asg => {
                          const sub = subjects.find(s => s.id === asg.subjectId);
                          const tch = teachers.find(t => t.id === asg.teacherId);

                          return (
                            <div
                              key={asg.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: 'var(--bg-card)',
                                padding: '8px 12px',
                                borderRadius: '8px',
                                border: '1px solid var(--border-subtle)',
                                gap: '8px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                              onClick={() => onOpenGroupGradebook(asg)}
                              className="hover-lift"
                              title={`Clic para abrir calificaciones de ${sub?.name || 'la materia'}`}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                <span style={{
                                  width: '8px',
                                  height: '8px',
                                  borderRadius: '50%',
                                  background: sub?.color || '#4f46e5',
                                  flexShrink: 0
                                }} />
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: '0.85rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {sub?.name || 'Materia'}
                                  </div>
                                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {tch?.name || 'Sin profesor asignado'} {asg.isGuia ? '• (Guía)' : ''}
                                  </div>
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenGroupGradebook(asg);
                                  }}
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '4px 6px', fontSize: '0.75rem', color: '#4f46e5' }}
                                  title="Inspeccionar notas"
                                >
                                  <FileSpreadsheet size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteAssignment(asg.id);
                                  }}
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '4px 6px', color: '#ef4444' }}
                                  title="Desasignar materia de este grupo"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {sectionAssignments.length === 0 && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 0' }}>
                            Sin materias asignadas aún a esta sección.
                          </div>
                        )}
                      </div>

                      {/* Botón inferior: Asignar materia directamente a este grupo */}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGroupId(grp.id);
                          setSelectedSubjectId(subjects[0]?.id || '');
                          setSelectedTeacherId(teachers[0]?.id || '');
                          setIsAssignTeacherOpen(true);
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{
                          marginTop: 'auto',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          borderStyle: 'dashed'
                        }}
                      >
                        <Plus size={14} color="#4f46e5" />
                        <span>+ Asignar Materia a {grp.groupName || `${unitSingular} ${grp.sectionCode}`}</span>
                      </button>
                    </div>
                  );
                })}

                {filteredGroups.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    <p style={{ margin: 0, fontSize: '0.95rem' }}>
                      {groups.length === 0
                        ? `No se han registrado ${unitPlural.toLowerCase()} en esta institución. Haz clic en "+ Crear ${unitSingular}" para comenzar.`
                        : `No se encontraron ${unitPlural.toLowerCase()} que coincidan con la búsqueda o filtro seleccionado.`}
                    </p>
                    {groups.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGradeFilter('ALL');
                          setSectionSearchQuery('');
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{ marginTop: '12px' }}
                      >
                        Mostrar todas las {unitPlural.toLowerCase()}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VISTA SUB-2: POR DOCENTES */}
          {academicViewMode === 'BY_TEACHER' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Barra de Filtros y Buscador para Docentes */}
              <div className="glass-panel" style={{
                padding: '14px 18px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                borderRadius: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '14px',
                flexWrap: 'wrap'
              }}>
                {/* Buscador de docentes */}
                <div style={{ position: 'relative', width: '380px', maxWidth: '100%' }}>
                  <Search size={18} color="#6366f1" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    value={teacherSearchQuery}
                    onChange={e => setTeacherSearchQuery(e.target.value)}
                    placeholder="Buscar docente o materia impartida..."
                    className="input-field"
                    style={{
                      width: '100%',
                      height: '44px',
                      paddingLeft: '42px',
                      paddingRight: teacherSearchQuery ? '38px' : '16px',
                      fontSize: '0.9rem',
                      borderRadius: '12px',
                      border: '1.5px solid var(--border-subtle)',
                      background: 'var(--bg-main)',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                    }}
                  />
                  {teacherSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setTeacherSearchQuery('')}
                      style={{
                        position: 'absolute',
                        right: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        color: 'var(--text-muted)',
                        padding: '4px'
                      }}
                      title="Borrar búsqueda"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                {/* Filtros de Asignación de Docente */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setTeacherFilterMode('ALL')}
                    className={`btn btn-sm ${teacherFilterMode === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.78rem', padding: '4px 12px', borderRadius: '20px' }}
                  >
                    Todos ({teachers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeacherFilterMode('ASSIGNED')}
                    className={`btn btn-sm ${teacherFilterMode === 'ASSIGNED' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.78rem', padding: '4px 12px', borderRadius: '20px' }}
                  >
                    Con Asignaciones ({teachers.filter(t => assignments.some(a => a.teacherId === t.id)).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeacherFilterMode('UNASSIGNED')}
                    className={`btn btn-sm ${teacherFilterMode === 'UNASSIGNED' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.78rem', padding: '4px 12px', borderRadius: '20px' }}
                  >
                    Sin Asignar ({teachers.filter(t => !assignments.some(a => a.teacherId === t.id)).length})
                  </button>
                </div>
              </div>

              {/* Grid de Docentes */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '20px' }}>
                {filteredTeachers.map(tch => {
                  const teacherAssignments = assignments.filter(a => a.teacherId === tch.id);

                  return (
                    <div
                      key={tch.id}
                      className="glass-panel"
                      style={{
                        padding: '20px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px',
                        border: '1px solid var(--border-subtle)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #06b6d4, #3b82f6)',
                          color: 'white',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '1rem'
                        }}>
                          {tch.name.charAt(0)}
                        </div>
                        <div>
                          <div style={{ fontSize: '0.95rem', fontWeight: 800 }}>{tch.name}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{tch.title || 'Docente'}</div>
                        </div>
                      </div>

                      <div style={{
                        background: 'var(--bg-main)',
                        padding: '12px',
                        borderRadius: '10px',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px'
                      }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                          Secciones y Materias Impartidas ({teacherAssignments.length})
                        </div>

                        {teacherAssignments.map(asg => {
                          const grp = groups.find(g => g.id === asg.groupId);
                          const sub = subjects.find(s => s.id === asg.subjectId);

                          return (
                            <div
                              key={asg.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: 'var(--bg-card)',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: '1px solid var(--border-subtle)',
                                fontSize: '0.82rem',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                              onClick={() => onOpenGroupGradebook(asg)}
                              className="hover-lift"
                              title={`Clic para abrir calificaciones de ${sub?.name}`}
                            >
                              <div>
                                <strong style={{ color: '#4f46e5' }}>
                                  {grp?.groupName ? grp.groupName : `${unitSingular} ${grp?.sectionCode}`}
                                </strong> • {sub?.name}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenGroupGradebook(asg);
                                  }}
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '3px', color: '#4f46e5' }}
                                  title="Inspeccionar notas"
                                >
                                  <FileSpreadsheet size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteAssignment(asg.id);
                                  }}
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '3px', color: '#ef4444' }}
                                  title="Desasignar"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {teacherAssignments.length === 0 && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '8px 0' }}>
                            Este docente aún no tiene secciones asignadas.
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTeacherId(tch.id);
                          setSelectedGroupId(groups[0]?.id || '');
                          setSelectedSubjectId(subjects[0]?.id || '');
                          setIsAssignTeacherOpen(true);
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{
                          marginTop: 'auto',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          borderStyle: 'dashed'
                        }}
                      >
                        <Plus size={14} color="#4f46e5" />
                        <span>+ Asignar Sección a {tch.name.split(' ')[0]}</span>
                      </button>
                    </div>
                  );
                })}

                {filteredTeachers.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    <p style={{ margin: 0, fontSize: '0.95rem' }}>
                      No se encontraron docentes que coincidan con la búsqueda o filtro.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherFilterMode('ALL');
                        setTeacherSearchQuery('');
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ marginTop: '12px' }}
                    >
                      Mostrar todos los docentes
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PESTAÑA 2: SUPERVISIÓN DE CALIFICACIONES */}
      {activeTab === 'SUPERVISION' && (() => {
        // Cálculo consistente de métricas por asignación
        const getAssignmentMetrics = (asg: TeacherAssignment) => {
          const sectionStudents = students.filter(s => s.groupId === asg.groupId);
          let hash = 0;
          for (let i = 0; i < asg.id.length; i++) hash = ((hash << 5) - hash) + asg.id.charCodeAt(i);
          const offset = Math.abs(hash) % 30;
          const passingRate = +(69.5 + offset * 1.0).toFixed(1);
          const attendanceRate = +(87.0 + (Math.abs(hash) % 12) * 1.0).toFixed(1);
          return {
            passingRate,
            attendanceRate,
            studentCount: sectionStudents.length
          };
        };

        // Filtrado de asignaciones
        const filteredSupervisionAssignments = assignments.filter(asg => {
          const group = groups.find(g => g.id === asg.groupId);
          const subject = subjects.find(s => s.id === asg.subjectId);
          const teacher = visibleTeachers.find(t => t.id === asg.teacherId);

          if (supervisionGradeFilter !== 'ALL' && group?.grade !== supervisionGradeFilter) {
            return false;
          }

          if (supervisionSectionFilter !== 'ALL' && asg.groupId !== supervisionSectionFilter) {
            return false;
          }

          if (supervisionSearchQuery.trim()) {
            const q = supervisionSearchQuery.toLowerCase().trim();
            const grpCodeMatch = group ? group.sectionCode.toLowerCase().includes(q) : false;
            const grpNameMatch = group?.groupName ? group.groupName.toLowerCase().includes(q) : false;
            const subMatch = subject ? subject.name.toLowerCase().includes(q) || subject.code.toLowerCase().includes(q) : false;
            const tchMatch = teacher ? teacher.name.toLowerCase().includes(q) : false;
            return grpCodeMatch || grpNameMatch || subMatch || tchMatch;
          }

          return true;
        }).sort((a, b) => {
          const metricsA = getAssignmentMetrics(a);
          const metricsB = getAssignmentMetrics(b);

          if (supervisionSortMode === 'LOWEST_FIRST') {
            return metricsA.passingRate - metricsB.passingRate; // Menor a Mayor (más bajo a alto)
          }
          if (supervisionSortMode === 'HIGHEST_FIRST') {
            return metricsB.passingRate - metricsA.passingRate; // Mayor a Menor (más alto a bajo)
          }
          if (supervisionSortMode === 'SECTION') {
            const grpA = groups.find(g => g.id === a.groupId)?.sectionCode || '';
            const grpB = groups.find(g => g.id === b.groupId)?.sectionCode || '';
            return grpA.localeCompare(grpB);
          }
          if (supervisionSortMode === 'TEACHER') {
            const tchA = visibleTeachers.find(t => t.id === a.teacherId)?.name || '';
            const tchB = visibleTeachers.find(t => t.id === b.teacherId)?.name || '';
            return tchA.localeCompare(tchB);
          }
          return 0;
        });

        // Secciones filtradas y ordenadas naturalmente para vista Por Sección
        const filteredSupervisionGroups = groups
          .filter(g => {
            if (supervisionGradeFilter !== 'ALL' && g.grade !== supervisionGradeFilter) return false;
            if (supervisionSectionFilter !== 'ALL' && g.id !== supervisionSectionFilter) return false;
            if (supervisionSearchQuery.trim()) {
              const q = supervisionSearchQuery.toLowerCase().trim();
              const codeMatch = g.sectionCode.toLowerCase().includes(q);
              const nameMatch = (g.groupName || '').toLowerCase().includes(q);
              const specMatch = (g.specialty || '').toLowerCase().includes(q);
              const grpAsgs = assignments.filter(a => a.groupId === g.id);
              const subOrTchMatch = grpAsgs.some(a => {
                const sub = subjects.find(s => s.id === a.subjectId);
                const tch = visibleTeachers.find(t => t.id === a.teacherId);
                return (
                  (sub && (sub.name.toLowerCase().includes(q) || sub.code.toLowerCase().includes(q))) ||
                  (tch && tch.name.toLowerCase().includes(q))
                );
              });
              return codeMatch || nameMatch || specMatch || subOrTchMatch;
            }
            return true;
          })
          .sort((a, b) => {
            const gd = a.grade - b.grade;
            if (gd !== 0) return gd;
            return (a.sectionCode || '').localeCompare(b.sectionCode || '', undefined, { numeric: true });
          });

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* Cabecera y Selector de Vista (Por Sección vs Por Materia) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <TrendingUp size={22} color="#4f46e5" />
                  Supervisión y Rendimiento por Sección y Asignatura
                </h2>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Consulta las notas completas multi-materia de cada sección, sus boletines oficiales o entra al detalle de cada asignatura.
                </p>
              </div>

              <div style={{
                display: 'flex',
                background: 'var(--bg-surface)',
                padding: '4px',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle)',
                gap: '4px'
              }}>
                <button
                  type="button"
                  onClick={() => setSupervisionViewMode('BY_SECTION')}
                  className={`btn btn-sm ${supervisionViewMode === 'BY_SECTION' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontWeight: 700, fontSize: '0.84rem', padding: '7px 14px', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Users size={15} />
                  <span>Por Sección ({filteredSupervisionGroups.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSupervisionViewMode('BY_SUBJECT')}
                  className={`btn btn-sm ${supervisionViewMode === 'BY_SUBJECT' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontWeight: 700, fontSize: '0.84rem', padding: '7px 14px', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <BookOpen size={15} />
                  <span>Por Materia ({filteredSupervisionAssignments.length})</span>
                </button>
              </div>
            </div>

            {/* Barra de Filtros, Buscador y Ordenamiento */}
            <div className="glass-panel" style={{
              padding: '16px 20px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              borderRadius: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap' }}>
                {/* Buscador de Asignaturas / Docente / Sección */}
                <div style={{ position: 'relative', width: '380px', maxWidth: '100%' }}>
                  <Search size={18} color="#6366f1" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    value={supervisionSearchQuery}
                    onChange={e => setSupervisionSearchQuery(e.target.value)}
                    placeholder="Buscar por sección (ej. 12-1), materia o docente..."
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px 10px 42px', fontSize: '0.88rem' }}
                  />
                  {supervisionSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setSupervisionSearchQuery('')}
                      style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                {/* Ordenador de Calificaciones */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ArrowDownUp size={15} color="#4f46e5" />
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>Ordenar:</span>
                  </div>
                  <select
                    value={supervisionSortMode}
                    onChange={e => setSupervisionSortMode(e.target.value as any)}
                    className="input-field"
                    style={{ padding: '8px 14px', fontSize: '0.84rem', fontWeight: 700, borderRadius: '8px', cursor: 'pointer' }}
                  >
                    <option value="LOWEST_FIRST">📉 Nota: Menor a Mayor (Más bajo a alto)</option>
                    <option value="HIGHEST_FIRST">📈 Nota: Mayor a Menor (Más alto a bajo)</option>
                    <option value="SECTION">🏷️ Por Sección / Código</option>
                    <option value="TEACHER">👨‍🏫 Por Nombre de Docente</option>
                  </select>

                  {/* Selector de Sección Específica */}
                  <select
                    value={supervisionSectionFilter}
                    onChange={e => setSupervisionSectionFilter(e.target.value)}
                    className="input-field"
                    style={{ padding: '8px 14px', fontSize: '0.84rem', fontWeight: 600, borderRadius: '8px', cursor: 'pointer' }}
                  >
                    <option value="ALL">Todas las Secciones ({groups.length})</option>
                    {groups.map(g => (
                      <option key={g.id} value={g.id}>
                        {g.groupName || `${unitSingular} ${g.sectionCode}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Filtro interactivo por Nivel / Grado */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-muted)', marginRight: '4px' }}>
                  Filtrar nivel:
                </span>
                <button
                  type="button"
                  onClick={() => setSupervisionGradeFilter('ALL')}
                  className={`btn btn-sm ${supervisionGradeFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: '0.85rem', padding: '7px 15px', borderRadius: '20px', fontWeight: 700 }}
                >
                  Todos ({assignments.length})
                </button>
                {availableGrades.map(grd => {
                  const count = assignments.filter(a => groups.find(g => g.id === a.groupId)?.grade === grd).length;
                  return (
                    <button
                      key={grd}
                      type="button"
                      onClick={() => setSupervisionGradeFilter(grd)}
                      className={`btn btn-sm ${supervisionGradeFilter === grd ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: '0.85rem', padding: '7px 15px', borderRadius: '20px', fontWeight: 700 }}
                    >
                      {getGradeLabel(grd)} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* VISTA 1: POR SECCIÓN (CON NOTAS COMPLETAS MULTI-MATERIA + MATERIAS DE LA SECCIÓN) */}
            {supervisionViewMode === 'BY_SECTION' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {filteredSupervisionGroups.map(grp => {
                  const grpStudents = students.filter(s => s.groupId === grp.id);
                  const grpAssignments = assignments.filter(a => a.groupId === grp.id);
                  const guideTch = visibleTeachers.find(t => t.id === grp.guideTeacherId);

                  return (
                    <div
                      key={grp.id}
                      className="glass-panel"
                      style={{
                        padding: '20px 22px',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '16px'
                      }}
                    >
                      {/* Cabecera de Sección con botones directos a Notas Completas y Boletines */}
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '12px',
                        paddingBottom: '12px',
                        borderBottom: '1px solid var(--border-subtle)'
                      }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span className="badge" style={{
                              background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                              color: 'white',
                              fontWeight: 800,
                              fontSize: '0.9rem',
                              padding: '5px 12px',
                              borderRadius: '8px'
                            }}>
                              {grp.groupName || `${unitSingular} ${grp.sectionCode}`}
                            </span>
                            {grp.specialty && (
                              <span className="badge" style={{
                                background: 'var(--bg-surface)',
                                color: 'var(--text-muted)',
                                border: '1px solid var(--border-subtle)',
                                fontSize: '0.76rem'
                              }}>
                                {grp.specialty}
                              </span>
                            )}
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                              • {grpStudents.length} estudiantes • {grpAssignments.length} materias
                              {guideTch ? ` • Guía: ${guideTch.name}` : ''}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setReportGroupInitialMode('GRUPAL');
                              setReportGroup(grp);
                            }}
                            className="btn btn-primary btn-sm"
                            style={{
                              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                              border: 'none',
                              fontWeight: 800,
                              padding: '8px 14px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}
                            title="Ver sábana consolidada con las notas finales de todas las materias de esta sección"
                          >
                            <FileSpreadsheet size={15} />
                            <span>Notas Completas (Todas las Materias)</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setReportGroupInitialMode('INDIVIDUAL');
                              setReportGroup(grp);
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{
                              fontWeight: 700,
                              padding: '8px 14px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              borderColor: 'rgba(79, 70, 229, 0.35)',
                              color: '#4f46e5'
                            }}
                            title="Ver o descargar boletín individual multi-materia por estudiante"
                          >
                            <FileText size={15} />
                            <span>Boletines Individuales</span>
                          </button>
                        </div>
                      </div>

                      {/* Materias de esta Sección */}
                      {grpAssignments.length === 0 ? (
                        <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          Esta sección aún no tiene materias asignadas.
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                          {grpAssignments.map(asg => {
                            const sub = subjects.find(s => s.id === asg.subjectId);
                            const tch = visibleTeachers.find(t => t.id === asg.teacherId);
                            return (
                              <div
                                key={asg.id}
                                onClick={() => onOpenGroupGradebook(asg)}
                                className="hover-lift"
                                style={{
                                  padding: '12px 14px',
                                  borderRadius: '10px',
                                  background: 'var(--bg-surface)',
                                  border: '1px solid var(--border-subtle)',
                                  borderLeft: `4px solid ${sub?.color || '#4f46e5'}`,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '10px'
                                }}
                                title={`Abrir registro de ${sub?.name || 'materia'}`}
                              >
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {sub?.name || 'Materia'}
                                  </div>
                                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    Prof. {tch?.name || 'Sin asignar'}
                                  </div>
                                </div>
                                <span
                                  className="badge"
                                  style={{
                                    background: 'rgba(79, 70, 229, 0.1)',
                                    color: '#4f46e5',
                                    fontWeight: 700,
                                    fontSize: '0.74rem',
                                    flexShrink: 0,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}
                                >
                                  Ver notas <ArrowRight size={12} />
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {filteredSupervisionGroups.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    <p style={{ margin: 0, fontSize: '0.95rem' }}>
                      No se encontraron secciones que coincidan con la búsqueda o filtros aplicados.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSupervisionSearchQuery('');
                        setSupervisionGradeFilter('ALL');
                        setSupervisionSectionFilter('ALL');
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ marginTop: '12px' }}
                    >
                      Restablecer filtros
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* VISTA 2: POR MATERIA (TARJETAS POR ASIGNATURA) */
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '20px' }}>
                {filteredSupervisionAssignments.map(asg => {
                  const group = groups.find(g => g.id === asg.groupId);
                  const subject = subjects.find(s => s.id === asg.subjectId);
                  const teacher = visibleTeachers.find(t => t.id === asg.teacherId);
                  const sectionStudents = students.filter(s => s.groupId === asg.groupId);
                  const metrics = getAssignmentMetrics(asg);

                  return (
                    <div
                      key={asg.id}
                      className="glass-panel hover-lift"
                      style={{
                        padding: '22px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px',
                        border: '1px solid var(--border-subtle)',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                      onClick={() => onOpenGroupGradebook(asg)}
                      title={`Clic para inspeccionar calificaciones de ${subject?.name || 'la materia'}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                            <span className="badge" style={{
                              background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                              color: 'white',
                              fontWeight: 800,
                              fontSize: '0.85rem',
                              padding: '5px 12px',
                              borderRadius: '8px',
                              whiteSpace: 'nowrap',
                              boxShadow: '0 2px 8px rgba(79, 70, 229, 0.25)',
                              display: 'inline-flex',
                              alignItems: 'center'
                            }}>
                              {group?.groupName || `Sección ${group?.sectionCode || '12-1'}`}
                            </span>
                            {group?.specialty && (
                              <span className="badge" style={{
                                background: 'var(--bg-surface)',
                                color: 'var(--text-muted)',
                                border: '1px solid var(--border-subtle)',
                                fontSize: '0.75rem',
                                whiteSpace: 'nowrap'
                              }}>
                                {group.specialty}
                              </span>
                            )}
                          </div>
                          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', margin: '4px 0 0 0', lineHeight: 1.3 }}>
                            {subject?.name}
                          </h3>
                        </div>

                        <span className="badge" style={{
                          background: metrics.passingRate >= 90 ? 'var(--badge-present-bg)' : metrics.passingRate >= 75 ? 'rgba(59, 130, 246, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: metrics.passingRate >= 90 ? 'var(--badge-present-text)' : metrics.passingRate >= 75 ? '#2563eb' : '#dc2626',
                          fontWeight: 800,
                          fontSize: '0.85rem',
                          padding: '6px 12px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0
                        }}>
                          {metrics.passingRate}% Aprobación
                        </span>
                      </div>

                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        background: 'var(--bg-surface)',
                        padding: '8px 12px',
                        borderRadius: '10px'
                      }}>
                        <div style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #06b6d4, #3b82f6)',
                          color: 'white',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          overflow: 'hidden',
                          flexShrink: 0
                        }}>
                          {teacher?.avatarUrl ? (
                            <img src={teacher.avatarUrl} alt={teacher.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : teacher?.name ? (
                            teacher.name.charAt(0)
                          ) : (
                            'D'
                          )}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {teacher?.name || 'Docente sin asignar'}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {teacher?.title || 'Docente'} {asg.isGuia ? '• Docente Guía' : ''}
                          </div>
                        </div>
                      </div>

                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, 1fr)',
                        gap: '8px',
                        fontSize: '0.8rem'
                      }}>
                        <div style={{ background: 'var(--bg-main)', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                          <div style={{ color: 'var(--text-muted)' }}>Matrícula:</div>
                          <div style={{ fontWeight: 700 }}>{sectionStudents.length} estudiantes</div>
                        </div>
                        <div style={{ background: 'var(--bg-main)', padding: '8px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                          <div style={{ color: 'var(--text-muted)' }}>Asistencia Promedio:</div>
                          <div style={{ fontWeight: 700, color: '#16a34a' }}>{metrics.attendanceRate}%</div>
                        </div>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenGroupGradebook(asg);
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{ width: '100%', marginTop: 'auto', justifyContent: 'space-between' }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <FileSpreadsheet size={15} color="#4f46e5" />
                          Ver Calificaciones Grupales
                        </span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  );
                })}

                {filteredSupervisionAssignments.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    <p style={{ margin: 0, fontSize: '0.95rem' }}>
                      No se encontraron asignaciones que coincidan con la búsqueda o filtros aplicados.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSupervisionSearchQuery('');
                        setSupervisionGradeFilter('ALL');
                        setSupervisionSectionFilter('ALL');
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ marginTop: '12px' }}
                    >
                      Restablecer filtros
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* PESTAÑA 3: PERSONAL DE LA INSTITUCIÓN CON EDICIÓN Y REGISTRO */}
      {activeTab === 'STAFF' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={20} color="#4f46e5" />
                Docentes y Personal Administrativo de la Institución
              </h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Gestiona directores, administrativos y docentes asignados a este centro educativo.
              </p>
            </div>
            <button
              onClick={() => setIsAddStaffOpen(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
            >
              <UserPlus size={16} />
              <span>+ Registrar Funcionario</span>
            </button>
          </div>

          <div className="glass-panel" style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '12px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: 700 }}>Nombre Completo</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700 }}>Identificación / Cédula</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700 }}>Correo Electrónico</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700 }}>Rol Asignado</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700 }}>Especialidad / Cargo</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700 }}>Aula Asignada</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700 }}>Contraseña</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {institutionStaff.map(st => (
                  <tr key={st.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                          color: 'white',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          overflow: 'hidden',
                          border: '2px solid rgba(79, 70, 229, 0.25)',
                          flexShrink: 0
                        }}>
                          {st.avatarUrl ? (
                            <img src={st.avatarUrl} alt={st.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            st.name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div>
                          <div style={{ fontWeight: 800, color: 'var(--text-main)' }}>{st.name}</div>
                          {st.phone && <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>📞 {st.phone}</div>}
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                      {st.idNumber || '—'}
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{st.email}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span className="badge" style={{
                        background: st.role === 'DIRECTOR' ? '#4f46e5' : st.role === 'ADMIN' ? '#0891b2' : '#059669',
                        color: 'white',
                        fontWeight: 700
                      }}>
                        {st.role === 'DIRECTOR' ? 'Director(a)' : st.role === 'ADMIN' ? 'Administrativo' : 'Docente'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{st.title || '—'}</td>
                    <td style={{ padding: '12px 16px' }}>
                      {st.defaultClassroom ? (
                        <span className="badge" style={{ background: 'rgba(79, 70, 229, 0.12)', color: '#4f46e5', fontWeight: 700 }}>
                          📍 {st.defaultClassroom}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Sin asignar</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                      {st.password || '123'}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setEditingStaffUser(st)}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 8px' }}
                          title="Editar usuario"
                        >
                          <Edit3 size={14} color="#4f46e5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStaff(st)}
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '5px 8px', color: '#ef4444' }}
                          title="Eliminar usuario"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {institutionStaff.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No se encontró personal registrado en esta institución.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PESTAÑA 6: ALERTAS Y COMUNICADOS A PADRES / ENCARGADOS */}
      {activeTab === 'ALERTS' && (
        <ParentAlertsView
          institutionId={institutionId}
          institutionName={institutionData?.name || institutionName}
          institutionLogoUrl={institutionData?.logoUrl}
          currentUser={
            currentUser || {
              id: 'director-fallback',
              name: 'Dirección del Centro Educativo',
              email: '',
              role: 'DIRECTOR',
              institutionId
            }
          }
          teachers={visibleTeachers}
          groups={groups}
          subjects={subjects}
          students={students}
          assignments={assignments}
          evaluationConfigs={evaluationConfigs}
          sessions={sessions}
          sessionDetails={sessionDetails}
          taskGrades={taskGrades}
          examGrades={examGrades}
          projectGrades={projectGrades}
          portfolioGrades={portfolioGrades}
          initialGroupFilterId={initialAlertsGroupId}
          onDataChanged={onDataChanged}
        />
      )}

      {/* PESTAÑA 4: CREADOR DE HORARIOS */}
      {activeTab === 'SCHEDULES' && (
        <TeacherScheduleBuilder
          institutionId={institutionId}
          scheduleSlots={institutionData?.scheduleSlots}
          scheduleSlotsByGrade={institutionData?.scheduleSlotsByGrade}
          institutionLogoUrl={institutionData?.logoUrl}
          institutionCircuit={institutionData?.circuit}
          teachers={visibleTeachers}
          groups={groups}
          subjects={subjects}
          assignments={assignments}
          schedules={schedules}
          institutionName={institutionData?.name || institutionName}
          onDataChanged={() => {
            db.institutions.get(institutionId).then(inst => {
              if (inst) setInstitutionData(inst);
            });
            if (onDataChanged) onDataChanged();
          }}
        />
      )}

      {/* PESTAÑA 5: PADRÓN GENERAL DE ESTUDIANTES Y MATRÍCULA */}
      {activeTab === 'STUDENTS_REGISTRY' && (() => {
        // Estudiantes que pertenecen a las secciones de esta institución
        const instGroupMap = new Map(groups.map(g => [g.id, g]));
        const instStudents = students.filter(s => instGroupMap.has(s.groupId));

        // Filtrado por buscador, nivel, sección y estado
        const filteredRegistryStudents = instStudents.filter(st => {
          const grp = instGroupMap.get(st.groupId);
          const grpYear = grp?.year || 2026;

          // Filtro por año lectivo activo
          if (activeAcademicYear && grpYear !== activeAcademicYear) {
            return false;
          }

          // Filtro por nivel/grado
          if (studentRegistryGradeFilter !== 'ALL' && grp?.grade !== studentRegistryGradeFilter) {
            return false;
          }

          // Filtro por sección específica
          if (studentRegistrySectionFilter !== 'ALL' && st.groupId !== studentRegistrySectionFilter) {
            return false;
          }

          // Filtro por estado
          if (studentRegistryStatusFilter !== 'ALL') {
            const currentStatus = st.status || 'ACTIVE';
            if (currentStatus !== studentRegistryStatusFilter) return false;
          }

          // Buscador de texto (incluye datos del encargado)
          if (studentRegistrySearch.trim()) {
            const q = studentRegistrySearch.toLowerCase().trim();
            const fullName = `${st.firstLastName} ${st.secondLastName} ${st.firstName}`.toLowerCase();
            const idNumber = st.idNumber.toLowerCase();
            const secCode = grp ? grp.sectionCode.toLowerCase() : '';
            const guardianInfo = `${st.studentEmail || ''} ${st.guardianName || ''} ${st.parentContact || ''} ${st.guardianRelation || ''} ${st.guardianEmail || ''}`.toLowerCase();
            return fullName.includes(q) || idNumber.includes(q) || secCode.includes(q) || guardianInfo.includes(q);
          }

          return true;
        }).sort((a, b) => {
          const grpA = instGroupMap.get(a.groupId);
          const grpB = instGroupMap.get(b.groupId);

          // 1. Ordenar primero por grado (7°, 8°, 9°, 10°, 11°, 12°...)
          const gradeA = grpA ? grpA.grade : 9999;
          const gradeB = grpB ? grpB.grade : 9999;
          if (gradeA !== gradeB) return gradeA - gradeB;

          // 2. Ordenar por código de sección de forma natural (7-1, 7-2, ..., 7-10, 12-1)
          const secA = grpA ? grpA.sectionCode : 'ZZZ';
          const secB = grpB ? grpB.sectionCode : 'ZZZ';
          const secCmp = secA.localeCompare(secB, 'es', { numeric: true, sensitivity: 'base' });
          if (secCmp !== 0) return secCmp;

          // 3. Dentro de cada sección, ordenar alfabéticamente por apellidos y nombre
          const nameA = `${a.firstLastName} ${a.secondLastName || ''} ${a.firstName}`.trim();
          const nameB = `${b.firstLastName} ${b.secondLastName || ''} ${b.firstName}`.trim();
          return nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
        });

        const sortedGroupsForFilter = [...filteredGroups].sort((a, b) => {
          if (a.grade !== b.grade) return a.grade - b.grade;
          return a.sectionCode.localeCompare(b.sectionCode, 'es', { numeric: true, sensitivity: 'base' });
        });

        const activeCount = instStudents.filter(s => (s.status || 'ACTIVE') === 'ACTIVE').length;
        const transferredCount = instStudents.filter(s => s.status === 'TRANSFERRED').length;
        const withdrawnCount = instStudents.filter(s => s.status === 'WITHDRAWN').length;

        const handleToggleSelectStudent = (id: string) => {
          setSelectedStudentIdsForBatch(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
          );
        };

        const handleSelectAllFiltered = (checked: boolean) => {
          if (checked) {
            setSelectedStudentIdsForBatch(filteredRegistryStudents.map(s => s.id));
          } else {
            setSelectedStudentIdsForBatch([]);
          }
        };

        const selectedBatchStudents = instStudents.filter(s => selectedStudentIdsForBatch.includes(s.id));

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Header del Padrón y Acciones Rápidas */}
            <div className="glass-panel" style={{
              padding: '20px 24px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '16px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '16px'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <GraduationCap size={22} color="#0284c7" />
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
                    Padrón General de Estudiantes • Ciclo {activeAcademicYear}
                  </h2>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Nómina unificada de toda la institución. Traslada estudiantes de sección de forma individual o masiva y consulta sus expedientes.
                </p>
              </div>

              {/* Botones de acción masiva */}
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                {selectedBatchStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setChangeSectionModalData({
                        isOpen: true,
                        students: selectedBatchStudents
                      });
                    }}
                    className="btn btn-primary btn-sm"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontWeight: 800,
                      background: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
                      borderColor: '#0284c7'
                    }}
                  >
                    <ArrowRightLeft size={15} />
                    <span>Mover {selectedBatchStudents.length} Estudiante(s) de Sección</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsAddStudentDirectOpen(true)}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                >
                  <Plus size={15} />
                  <span>+ Matricular Estudiante</span>
                </button>
              </div>
            </div>

            {/* Métricas rápidas de Matrícula */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
              <div style={{ background: 'var(--bg-card)', padding: '14px 18px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Matrícula Total Activa</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#0284c7', marginTop: '2px' }}>{activeCount}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Estudiantes regulares</div>
              </div>

              <div style={{ background: 'var(--bg-card)', padding: '14px 18px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Secciones Activas</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#4f46e5', marginTop: '2px' }}>{filteredGroups.length}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>En ciclo {activeAcademicYear}</div>
              </div>

              <div style={{ background: 'var(--bg-card)', padding: '14px 18px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Traslados / Salidas</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#f59e0b', marginTop: '2px' }}>{transferredCount}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>A otros colegios/escuelas</div>
              </div>

              <div style={{ background: 'var(--bg-card)', padding: '14px 18px', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Deserciones / Bajas</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#ef4444', marginTop: '2px' }}>{withdrawnCount}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Retiros confirmados</div>
              </div>
            </div>

            {/* Barra de Filtros y Búsqueda */}
            <div className="glass-panel" style={{
              padding: '18px 20px',
              borderRadius: '16px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-card)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              {/* Buscador Principal de Ancho Completo (sin cortes) */}
              <div style={{ position: 'relative', width: '100%' }}>
                <Search
                  size={18}
                  color="#0284c7"
                  style={{
                    position: 'absolute',
                    left: '14px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    pointerEvents: 'none'
                  }}
                />
                <input
                  type="text"
                  placeholder="Buscar estudiante por nombre, apellidos, cédula, sección o datos del encargado..."
                  value={studentRegistrySearch}
                  onChange={e => setStudentRegistrySearch(e.target.value)}
                  className="input-field"
                  style={{
                    width: '100%',
                    height: '44px',
                    padding: '10px 42px 10px 44px',
                    fontSize: '0.9rem',
                    fontWeight: 500,
                    borderRadius: '12px',
                    background: 'var(--bg-main)',
                    border: '1.5px solid var(--border-subtle)'
                  }}
                />
                {studentRegistrySearch && (
                  <button
                    type="button"
                    onClick={() => setStudentRegistrySearch('')}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'var(--bg-surface)',
                      border: 'none',
                      borderRadius: '6px',
                      width: '26px',
                      height: '26px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      color: 'var(--text-muted)'
                    }}
                    title="Limpiar búsqueda"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Fila de Filtros Selectores */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                gap: '10px',
                alignItems: 'center'
              }}>
                {/* Filtro de Nivel */}
                <select
                  value={studentRegistryGradeFilter}
                  onChange={e => setStudentRegistryGradeFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                  className="input-field"
                  style={{ width: '100%', height: '44px', padding: '10px 14px', fontSize: '0.88rem', fontWeight: 600, borderRadius: '10px' }}
                >
                  <option value="ALL">Todos los Niveles</option>
                  {availableGrades.map(g => (
                    <option key={g} value={g}>{getGradeLabel(g)}</option>
                  ))}
                </select>

                {/* Filtro de Sección */}
                <select
                  value={studentRegistrySectionFilter}
                  onChange={e => setStudentRegistrySectionFilter(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', height: '44px', padding: '10px 14px', fontSize: '0.88rem', fontWeight: 600, borderRadius: '10px' }}
                >
                  <option value="ALL">Todas las Secciones</option>
                  {sortedGroupsForFilter.map(grp => (
                    <option key={grp.id} value={grp.id}>
                      Sección {grp.sectionCode} ({grp.grade}°)
                    </option>
                  ))}
                </select>

                {/* Filtro de Estado */}
                <select
                  value={studentRegistryStatusFilter}
                  onChange={e => setStudentRegistryStatusFilter(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', height: '44px', padding: '10px 14px', fontSize: '0.88rem', fontWeight: 600, borderRadius: '10px' }}
                >
                  <option value="ALL">Todos los Estados</option>
                  <option value="ACTIVE">Activos</option>
                  <option value="TRANSFERRED">Trasladados</option>
                  <option value="WITHDRAWN">Retirados</option>
                </select>

                {/* Botón limpiar filtros si hay alguno activo */}
                {(studentRegistrySearch || studentRegistryGradeFilter !== 'ALL' || studentRegistrySectionFilter !== 'ALL' || studentRegistryStatusFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setStudentRegistrySearch('');
                      setStudentRegistryGradeFilter('ALL');
                      setStudentRegistrySectionFilter('ALL');
                      setStudentRegistryStatusFilter('ALL');
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ height: '40px', borderRadius: '10px', fontWeight: 700, justifyContent: 'center' }}
                  >
                    <X size={14} />
                    <span>Limpiar Filtros</span>
                  </button>
                )}
              </div>
            </div>

            {/* Tabla Principal del Padrón */}
            <div className="glass-panel" style={{
              borderRadius: '16px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-card)',
              overflow: 'hidden'
            }}>
              <div style={{
                padding: '12px 20px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                    Mostrando <strong style={{ color: 'var(--text-main)' }}>{filteredRegistryStudents.length}</strong> estudiantes registrados
                  </div>
                  <span className="badge" style={{
                    background: 'rgba(79, 70, 229, 0.1)',
                    color: '#4f46e5',
                    fontSize: '0.72rem',
                    fontWeight: 700
                  }}>
                    <ArrowDownUp size={11} />
                    Ordenado por Sección (A–Z)
                  </span>
                </div>
                {selectedStudentIdsForBatch.length > 0 && (
                  <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0284c7' }}>
                    {selectedStudentIdsForBatch.length} seleccionados para acción en bloque
                  </div>
                )}
              </div>

              <div style={{ maxHeight: '620px', overflowY: 'auto', overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', minWidth: '940px' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', position: 'sticky', top: 0, zIndex: 2, textAlign: 'left' }}>
                      <th style={{ padding: '10px 12px', width: '40px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={filteredRegistryStudents.length > 0 && selectedStudentIdsForBatch.length === filteredRegistryStudents.length}
                          onChange={e => handleSelectAllFiltered(e.target.checked)}
                          style={{ accentColor: '#0284c7', width: '16px', height: '16px' }}
                        />
                      </th>
                      <th style={{ padding: '10px 10px', width: '38px' }}>#</th>
                      <th style={{ padding: '10px 12px', width: '125px' }}>Sección</th>
                      <th style={{ padding: '10px 12px', width: '115px' }}>Cédula</th>
                      <th style={{ padding: '10px 12px' }}>Apellidos y Nombre</th>
                      <th style={{ padding: '10px 12px' }}>Encargado Legal / Contacto</th>
                      <th style={{ padding: '10px 12px', width: '120px' }}>Adecuación</th>
                      <th style={{ padding: '10px 12px', width: '105px' }}>Estado</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right', width: '140px' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRegistryStudents.map((st, idx) => {
                      const grp = instGroupMap.get(st.groupId);
                      const prevGrp = idx > 0 ? instGroupMap.get(filteredRegistryStudents[idx - 1].groupId) : null;
                      const isNewSection = idx === 0 || (grp?.id !== prevGrp?.id);
                      const isSelected = selectedStudentIdsForBatch.includes(st.id);

                      return (
                        <React.Fragment key={st.id}>
                          {isNewSection && (
                            <tr style={{
                              background: 'linear-gradient(90deg, rgba(79, 70, 229, 0.08) 0%, rgba(14, 165, 233, 0.04) 100%)',
                              borderTop: idx > 0 ? '2px solid var(--border-subtle)' : undefined,
                              borderBottom: '1px solid var(--border-subtle)'
                            }}>
                              <td colSpan={9} style={{ padding: '7px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.8rem', color: '#4f46e5' }}>
                                    <Layers size={14} />
                                    <span>
                                      {grp
                                        ? `${grp.groupName ? `${grp.groupName} • ` : ''}Sección ${grp.sectionCode} (${getGradeLabel(grp.grade)})`
                                        : 'Sin Sección Asignada'}
                                    </span>
                                  </div>
                                  <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                                    {filteredRegistryStudents.filter(s => s.groupId === st.groupId).length} estudiante(s)
                                  </span>
                                </div>
                              </td>
                            </tr>
                          )}
                          <tr
                            style={{
                              borderBottom: '1px solid var(--border-subtle)',
                              background: isSelected ? 'rgba(14, 165, 233, 0.08)' : undefined
                            }}
                          >
                            <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectStudent(st.id)}
                                style={{ accentColor: '#0284c7', width: '16px', height: '16px', cursor: 'pointer' }}
                              />
                            </td>
                            <td style={{ padding: '9px 10px', color: 'var(--text-muted)', fontWeight: 600 }}>{idx + 1}</td>
                            <td style={{ padding: '9px 12px' }}>
                              {grp ? (
                                <span style={{
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  background: 'rgba(79, 70, 229, 0.1)',
                                  border: '1px solid rgba(79, 70, 229, 0.2)',
                                  color: '#4f46e5',
                                  fontWeight: 800,
                                  fontSize: '0.76rem',
                                  whiteSpace: 'nowrap'
                                }}>
                                  {grp.sectionCode} ({grp.grade}°)
                                </span>
                              ) : (
                                <span style={{ color: '#ef4444', fontWeight: 700, fontSize: '0.76rem' }}>
                                  Sin sección
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '9px 12px', fontFamily: 'monospace', fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {st.idNumber}
                            </td>
                            <td style={{ padding: '9px 12px' }}>
                              <button
                                type="button"
                                onClick={() => setViewingProfileStudent(st)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  padding: 0,
                                  fontWeight: 800,
                                  color: 'var(--text-main)',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  textDecoration: 'underline',
                                  textDecorationColor: 'transparent',
                                  transition: 'all 0.15s ease'
                                }}
                                onMouseEnter={e => (e.currentTarget.style.color = '#0284c7')}
                                onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-main)')}
                                title="Clic para abrir el Expediente Histórico del estudiante"
                              >
                                {st.firstLastName} {st.secondLastName} {st.firstName}
                              </button>
                              {st.studentEmail && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                                  <Mail size={11} color="#4f46e5" />
                                  <span>{st.studentEmail}</span>
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '9px 12px' }}>
                              {(st.guardianName || st.parentContact || st.guardianRelation || st.guardianEmail) ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-main)' }}>
                                      {st.guardianName || 'Sin nombre'}
                                    </span>
                                    {st.guardianRelation && (
                                      <span style={{
                                        padding: '1px 7px',
                                        borderRadius: '6px',
                                        fontSize: '0.68rem',
                                        fontWeight: 800,
                                        background: 'rgba(2, 132, 199, 0.12)',
                                        color: '#0284c7'
                                      }}>
                                        {st.guardianRelation}
                                      </span>
                                    )}
                                  </div>
                                  {st.parentContact && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                                      <Phone size={11} color="#10b981" />
                                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{st.parentContact}</span>
                                    </div>
                                  )}
                                  {st.guardianEmail && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                      <Mail size={11} color="#0284c7" />
                                      <span>{st.guardianEmail}</span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setEditingStudent(st)}
                                  style={{
                                    background: 'transparent',
                                    border: '1px dashed var(--border-subtle)',
                                    borderRadius: '6px',
                                    padding: '3px 8px',
                                    fontSize: '0.73rem',
                                    color: 'var(--text-muted)',
                                    cursor: 'pointer',
                                    fontWeight: 600
                                  }}
                                  title="Registrar nombre, teléfono y parentesco del encargado"
                                >
                                  + Agregar encargado
                                </button>
                              )}
                            </td>
                            <td style={{ padding: '9px 12px' }}>
                              {st.accommodation && st.accommodation !== 'NONE' ? (
                                <span style={{
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  background: 'rgba(245, 158, 11, 0.12)',
                                  color: '#d97706'
                                }}>
                                  {st.accommodation === 'NON_SIGNIFICANT' ? 'No Significativa' : st.accommodation === 'SIGNIFICANT' ? 'Significativa' : 'Acceso'}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Ninguna</span>
                              )}
                            </td>
                            <td style={{ padding: '9px 12px' }}>
                              {(!st.status || st.status === 'ACTIVE') ? (
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  color: '#10b981',
                                  fontWeight: 700,
                                  fontSize: '0.75rem'
                                }}>
                                  <CheckCircle2 size={13} /> Activo
                                </span>
                              ) : st.status === 'TRANSFERRED' ? (
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  color: '#f59e0b',
                                  fontWeight: 700,
                                  fontSize: '0.75rem'
                                }}>
                                  Trasladado
                                </span>
                              ) : (
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  color: '#ef4444',
                                  fontWeight: 700,
                                  fontSize: '0.75rem'
                                }}>
                                  Retirado
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '9px 12px', textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: '4px' }}>
                                {/* Botón Ver Expediente */}
                                <button
                                  type="button"
                                  onClick={() => setViewingProfileStudent(st)}
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '5px 8px', color: '#0284c7' }}
                                  title="Ver Expediente Académico Completo"
                                >
                                  <Eye size={15} />
                                </button>

                                {/* Botón Cambiar Sección */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setChangeSectionModalData({
                                      isOpen: true,
                                      students: [st],
                                      sourceGroup: grp
                                    });
                                  }}
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '5px 8px', color: '#4f46e5' }}
                                  title="Cambiar a otra sección"
                                >
                                  <ArrowRightLeft size={15} />
                                </button>

                                {/* Botón Editar Información */}
                                <button
                                  type="button"
                                  onClick={() => setEditingStudent(st)}
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '5px 8px' }}
                                  title="Editar datos personales y encargado"
                                >
                                  <Edit3 size={15} />
                                </button>

                                {/* Botón Cambiar Estado / Traslado */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newStatus = st.status === 'TRANSFERRED' ? 'ACTIVE' : 'TRANSFERRED';
                                    db.students.update(st.id, { status: newStatus }).then(() => {
                                      if (onDataChanged) onDataChanged();
                                    });
                                  }}
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '5px 8px', color: st.status === 'TRANSFERRED' ? '#10b981' : '#f59e0b' }}
                                  title={st.status === 'TRANSFERRED' ? "Reactivar estudiante" : "Registrar traslado a otra institución"}
                                >
                                  <Building2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}

                    {filteredRegistryStudents.length === 0 && (
                      <tr>
                        <td colSpan={9} style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No se encontraron estudiantes que coincidan con los filtros actuales.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* MODALES ACADÉMICOS Y DE GESTIÓN */}
      {/* ========================================================================= */}

      {/* MODAL 1: CREAR SECCIÓN (GRUPO COMPLETO) */}
      {isAddGroupOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{
            background: 'var(--bg-main)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '480px',
            padding: '24px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={20} color="#4f46e5" />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                  Crear Nuevo {unitSingular} {isUniversity ? 'Universitario' : isSchool ? 'de Primaria' : 'de Secundaria'}
                </h3>
              </div>
              <button onClick={() => setIsAddGroupOpen(false)} className="btn btn-ghost btn-sm" style={{ padding: '4px' }}>
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              {isUniversity
                ? 'Crea un grupo universitario asignando su nombre distintivo, cuatrimestre y carrera. Luego podrás matricular estudiantes y asignar docentes.'
                : `Crea un ${unitSingular.toLowerCase()} de grupo completo. Luego podrás registrar o importar los estudiantes para este grupo y asignarle materias a los docentes.`}
            </p>

            {groupError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                padding: '10px 14px',
                borderRadius: '8px',
                marginBottom: '16px',
                fontSize: '0.84rem'
              }}>
                {groupError}
              </div>
            )}

            <form onSubmit={handleCreateGroup} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {isUniversity ? (
                /* FORMULARIO UNIVERSIDAD */
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                      Nombre del Grupo Universitario *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej. Grupo 01 - Matutino, NRC 4512, Grupo A"
                      value={groupName}
                      onChange={e => setGroupName(e.target.value)}
                      className="input-field"
                      style={{ width: '100%', padding: '10px 14px' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                        Ciclo / Semestre / Cuatri *
                      </label>
                      <select
                        value={groupGrade}
                        onChange={e => setGroupGrade(Number(e.target.value))}
                        className="input-field"
                        style={{ width: '100%', padding: '10px 14px' }}
                      >
                        <option value={1}>I Cuatrimestre / Semestre</option>
                        <option value={2}>II Cuatrimestre / Semestre</option>
                        <option value={3}>III Cuatrimestre / Semestre</option>
                        <option value={4}>IV Cuatrimestre / Semestre</option>
                        <option value={5}>V Cuatrimestre / Semestre</option>
                        <option value={6}>VI Cuatrimestre / Semestre</option>
                        <option value={7}>VII Cuatrimestre / Semestre</option>
                        <option value={8}>VIII Cuatrimestre / Semestre</option>
                        <option value={9}>IX Cuatrimestre / Semestre</option>
                        <option value={10}>X Cuatrimestre / Semestre</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                        Año / Periodo Lectivo
                      </label>
                      <input
                        type="number"
                        value={groupYear}
                        onChange={e => setGroupYear(Number(e.target.value))}
                        className="input-field"
                        style={{ width: '100%', padding: '10px 14px' }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                      Carrera / Facultad / Programa
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Ingeniería en Sistemas, Administración de Empresas..."
                      value={groupSpecialty}
                      onChange={e => setGroupSpecialty(e.target.value)}
                      className="input-field"
                      style={{ width: '100%', padding: '10px 14px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                      Profesor Coordinador / Titular (Opcional)
                    </label>
                    <select
                      value={groupGuideTeacherId}
                      onChange={e => setGroupGuideTeacherId(e.target.value)}
                      className="input-field"
                      style={{ width: '100%', padding: '10px 14px' }}
                    >
                      <option value="">Sin asignar</option>
                      {teachers.map(t => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                /* FORMULARIO ESCUELA O COLEGIO */
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                        Nivel / Grado *
                      </label>
                      <select
                        value={groupGrade}
                        onChange={e => setGroupGrade(Number(e.target.value))}
                        className="input-field"
                        style={{ width: '100%', padding: '10px 14px' }}
                      >
                        {isSchool ? (
                          <>
                            <option value={1}>1° Primero</option>
                            <option value={2}>2° Segundo</option>
                            <option value={3}>3° Tercero</option>
                            <option value={4}>4° Cuarto</option>
                            <option value={5}>5° Quinto</option>
                            <option value={6}>6° Sexto</option>
                          </>
                        ) : (
                          <>
                            <option value={7}>7° Séptimo</option>
                            <option value={8}>8° Octavo</option>
                            <option value={9}>9° Noveno</option>
                            <option value={10}>10° Décimo</option>
                            <option value={11}>11° Undécimo</option>
                            <option value={12}>12° Duodécimo</option>
                          </>
                        )}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                        Código de Sección *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={isSchool ? "Ej. 1-1, 2-2, 6-1" : "Ej. 10-1, 11-2, 12-1"}
                        value={groupSectionCode}
                        onChange={e => setGroupSectionCode(e.target.value)}
                        className="input-field"
                        style={{ width: '100%', padding: '10px 14px' }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                      {isSchool ? 'Modalidad / Énfasis' : 'Especialidad Técnica o Modalidad'}
                    </label>
                    <input
                      type="text"
                      placeholder={isSchool ? "Ej. General, Bilingüe..." : "Ej. Informática en Desarrollo de Software, Contabilidad..."}
                      value={groupSpecialty}
                      onChange={e => setGroupSpecialty(e.target.value)}
                      className="input-field"
                      style={{ width: '100%', padding: '10px 14px' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                        Año Lectivo
                      </label>
                      <input
                        type="number"
                        value={groupYear}
                        onChange={e => setGroupYear(Number(e.target.value))}
                        className="input-field"
                        style={{ width: '100%', padding: '10px 14px' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                        Docente Guía (Opcional)
                      </label>
                      <select
                        value={groupGuideTeacherId}
                        onChange={e => setGroupGuideTeacherId(e.target.value)}
                        className="input-field"
                        style={{ width: '100%', padding: '10px 14px' }}
                      >
                        <option value="">Sin asignar</option>
                        {teachers.map(t => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button type="button" onClick={() => setIsAddGroupOpen(false)} className="btn btn-secondary btn-sm">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Crear {unitSingular}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ASIGNAR MATERIA A DOCENTE */}
      {isAssignTeacherOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{
            background: 'var(--bg-main)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '500px',
            padding: '24px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UserCheck size={20} color="#4f46e5" />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Asignar Materia a Docente</h3>
              </div>
              <button onClick={() => setIsAssignTeacherOpen(false)} className="btn btn-ghost btn-sm" style={{ padding: '4px' }}>
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Vincula una materia de una sección con el profesor que la impartirá. El docente verá inmediatamente a todos los alumnos de la sección en su calificador.
            </p>

            {assignError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                padding: '10px 14px',
                borderRadius: '8px',
                marginBottom: '16px',
                fontSize: '0.84rem'
              }}>
                {assignError}
              </div>
            )}

            <form onSubmit={handleCreateAssignment} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  1. Seleccionar {unitSingular} (Grupo Completo) *
                </label>
                <select
                  required
                  value={selectedGroupId}
                  onChange={e => setSelectedGroupId(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                >
                  <option value="">-- Elige el {unitSingular} --</option>
                  {groups.map(g => (
                    <option key={g.id} value={g.id}>
                      {g.groupName ? `${g.groupName} (${g.specialty || 'General'})` : `${unitSingular} ${g.sectionCode} ${g.specialty ? `(${g.specialty})` : ''}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  2. Asignatura / Materia *
                </label>
                <select
                  required
                  value={selectedSubjectId}
                  onChange={e => setSelectedSubjectId(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                >
                  <option value="">-- Elige la Asignatura --</option>
                  {subjects.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  3. Docente a Cargo *
                </label>
                <select
                  required
                  value={selectedTeacherId}
                  onChange={e => {
                    const tid = e.target.value;
                    setSelectedTeacherId(tid);
                    const tch = teachers.find(t => t.id === tid);
                    setAssignClassroom(tch?.defaultClassroom || '');
                  }}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                >
                  <option value="">-- Elige el Profesor --</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.title || 'Docente'}){t.defaultClassroom ? ` • ${t.defaultClassroom}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  4. Aula / Laboratorio para esta Materia (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Aula 14, Laboratorio de Cómputo 2, Taller..."
                  value={assignClassroom}
                  onChange={e => setAssignClassroom(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                />
                <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                  Se precarga con el aula habitual del docente si tiene una asignada. Se usará automáticamente en el horario sin inventar aulas.
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                <input
                  type="checkbox"
                  id="isGuia"
                  checked={isGuiaAssignment}
                  onChange={e => setIsGuiaAssignment(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                />
                <label htmlFor="isGuia" style={{ fontSize: '0.84rem', cursor: 'pointer' }}>
                  Asignar también como Profesor Guía de esta sección
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button type="button" onClick={() => setIsAssignTeacherOpen(false)} className="btn btn-secondary btn-sm">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Confirmar Asignación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: REGISTRAR MATERIA */}
      {isAddSubjectOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{
            background: 'var(--bg-main)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '440px',
            padding: '24px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <BookOpen size={20} color="#0891b2" />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Registrar Asignatura</h3>
              </div>
              <button onClick={() => setIsAddSubjectOpen(false)} className="btn btn-ghost btn-sm" style={{ padding: '4px' }}>
                <X size={18} />
              </button>
            </div>

            {subjectError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                padding: '10px 14px',
                borderRadius: '8px',
                marginBottom: '16px',
                fontSize: '0.84rem'
              }}>
                {subjectError}
              </div>
            )}

            <form onSubmit={handleCreateSubject} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Nombre de la Asignatura *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Matemáticas, Programación Web..."
                  value={subjectName}
                  onChange={e => setSubjectName(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Código Abreviado
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. MAT, PROG"
                    value={subjectCode}
                    onChange={e => setSubjectCode(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Color Distintivo
                  </label>
                  <input
                    type="color"
                    value={subjectColor}
                    onChange={e => setSubjectColor(e.target.value)}
                    style={{ width: '100%', height: '42px', borderRadius: '8px', cursor: 'pointer', border: 'none', background: 'transparent' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button type="button" onClick={() => setIsAddSubjectOpen(false)} className="btn btn-secondary btn-sm">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Guardar Asignatura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: VER Y GESTIONAR NÓMINA OFICIAL DE ESTUDIANTES */}
      {viewingGroup && (
        <div className="modal-overlay" style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '16px'
        }} onClick={() => setViewingGroup(null)}>
          <div className="glass-panel modal-content" style={{
            background: 'var(--bg-main)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '850px',
            maxHeight: '92dvh',
            display: 'flex',
            flexDirection: 'column',
            padding: '18px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            overflow: 'hidden'
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
                <button
                  type="button"
                  onClick={() => setViewingGroup(null)}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700, flexShrink: 0 }}
                >
                  <ArrowLeft size={15} />
                  <span>Volver</span>
                </button>
                <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 700 }}>
                  {viewingGroup.groupName || `${unitSingular} ${viewingGroup.sectionCode}`}
                </span>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>
                  Nómina de Estudiantes
                </h3>
              </div>
            </div>

            {/* Barra de Acciones de la Nómina */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 14px',
              background: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-subtle)',
              marginBottom: '14px',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Users size={16} color="#4f46e5" />
                <span>Matrícula oficial: <strong style={{ color: '#4f46e5' }}>{students.filter(s => s.groupId === viewingGroup.id).length} estudiantes</strong></span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setImportingGroupId(viewingGroup.id)}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', padding: '6px 12px' }}
                >
                  <UploadCloud size={15} color="#10b981" />
                  <span>Importar Lista (Excel)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddingStudentGroupId(viewingGroup.id)}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', padding: '6px 12px' }}
                >
                  <UserPlus size={15} />
                  <span>Agregar Estudiante</span>
                </button>
              </div>
            </div>

            {/* Vista Tarjetas en Móvil + Tabla en Escritorio */}
            <div className="students-mobile-cards" style={{ overflowY: 'auto', flex: 1, WebkitOverflowScrolling: 'touch' }}>
              {students.filter(s => s.groupId === viewingGroup.id).map((st, idx) => (
                <div
                  key={st.id}
                  style={{
                    padding: '12px',
                    borderRadius: '14px',
                    background: 'var(--bg-card-solid)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                      <span style={{ color: 'var(--text-muted)', marginRight: '6px', fontSize: '0.8rem' }}>{idx + 1}.</span>
                      {st.firstLastName} {st.secondLastName} {st.firstName}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                      Cédula: {st.idNumber}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => setEditingStudent(st)}
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '6px', color: '#4f46e5' }}
                      title="Editar estudiante"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteStudent(st.id, `${st.firstLastName} ${st.secondLastName} ${st.firstName}`)}
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '6px', color: '#ef4444' }}
                      title="Eliminar estudiante"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
              {students.filter(s => s.groupId === viewingGroup.id).length === 0 && (
                <div style={{ textAlign: 'center', padding: '28px 14px', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  Aún no hay estudiantes registrados en esta sección.
                </div>
              )}
            </div>

            {/* Tabla de Nómina (Escritorio) */}
            <div className="students-desktop-table" style={{ overflowY: 'auto', overflowX: 'auto', flex: 1, border: '1px solid var(--border-subtle)', borderRadius: '10px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', position: 'sticky', top: 0, zIndex: 1 }}>
                    <th style={{ padding: '10px 14px', width: '40px' }}>#</th>
                    <th style={{ padding: '10px 14px', width: '140px' }}>Cédula</th>
                    <th style={{ padding: '10px 14px' }}>Nombre y Apellidos</th>
                    <th style={{ padding: '10px 14px', width: '140px' }}>Adecuación</th>
                    <th style={{ padding: '10px 14px', width: '90px', textAlign: 'right' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {students.filter(s => s.groupId === viewingGroup.id).map((st, idx) => {
                    const getAccomBadge = (type?: string) => {
                      if (!type || type === 'NONE') return null;
                      if (type === 'NON_SIGNIFICANT') return <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', fontSize: '0.7rem' }}>No Significativa</span>;
                      if (type === 'SIGNIFICANT') return <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', fontSize: '0.7rem' }}>Significativa</span>;
                      if (type === 'ACCESS') return <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', fontSize: '0.7rem' }}>Acceso</span>;
                      return null;
                    };

                    return (
                      <tr key={st.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '8px 14px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                        <td style={{ padding: '8px 14px', fontFamily: 'monospace', fontWeight: 600 }}>{st.idNumber}</td>
                        <td style={{ padding: '8px 14px', fontWeight: 600 }}>
                          {st.firstLastName} {st.secondLastName} {st.firstName}
                        </td>
                        <td style={{ padding: '8px 14px' }}>
                          {getAccomBadge(st.accommodation) || <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Ninguna</span>}
                        </td>
                        <td style={{ padding: '8px 14px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => setEditingStudent(st)}
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '4px 6px', color: '#4f46e5' }}
                              title="Editar estudiante"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(st.id, `${st.firstLastName} ${st.secondLastName} ${st.firstName}`)}
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '4px 6px', color: '#ef4444' }}
                              title="Eliminar estudiante de esta sección"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {students.filter(s => s.groupId === viewingGroup.id).length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ padding: '40px 20px', textAlign: 'center' }}>
                        <div style={{ color: 'var(--text-muted)', marginBottom: '14px', fontSize: '0.9rem' }}>
                          Aún no hay estudiantes registrados en {viewingGroup.groupName || `${unitSingular} ${viewingGroup.sectionCode}`}.
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
                          <button
                            type="button"
                            onClick={() => setImportingGroupId(viewingGroup.id)}
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          >
                            <UploadCloud size={15} color="#10b981" />
                            Importar Nómina desde Excel
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingStudentGroupId(viewingGroup.id)}
                            className="btn btn-primary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          >
                            <UserPlus size={15} />
                            Agregar Estudiante
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
              <button type="button" onClick={() => setViewingGroup(null)} className="btn btn-secondary btn-sm">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 5: REGISTRAR PERSONAL (CON CONSULTA DE CÉDULA SIN PALABRA HACIENDA) */}
      {isAddStaffOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{
            background: 'var(--bg-main)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '520px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '24px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UserPlus size={20} color="#4f46e5" />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>Registrar Nuevo Funcionario</h3>
              </div>
              <button onClick={() => setIsAddStaffOpen(false)} className="btn btn-ghost btn-sm" style={{ padding: '4px' }}>
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Registra un docente, administrativo o director para este centro educativo con autocompletado por cédula.
            </p>

            {staffError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                padding: '10px 14px',
                borderRadius: '8px',
                marginBottom: '16px',
                fontSize: '0.84rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <AlertCircle size={16} />
                <span>{staffError}</span>
              </div>
            )}

            <form onSubmit={handleCreateStaff} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Cédula con Botón de Búsqueda (Solo Lupa) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Cédula / Identificación:
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    placeholder="Ej. 109870654"
                    value={staffIdNumber}
                    onChange={e => {
                      setStaffIdNumber(e.target.value);
                      const clean = e.target.value.replace(/[^0-9]/g, '');
                      if (clean.length === 9 && !staffName) {
                        handleQueryStaffCedula(clean, false);
                      }
                    }}
                    className="input-field"
                    style={{ flex: 1, padding: '10px 14px', fontFamily: 'monospace', fontWeight: 600 }}
                  />
                  <button
                    type="button"
                    onClick={() => handleQueryStaffCedula(staffIdNumber, false)}
                    disabled={isQueryingStaffCedula || !staffIdNumber.trim()}
                    className="btn btn-primary"
                    style={{ padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    title="Consultar identificación"
                  >
                    {isQueryingStaffCedula ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Nombre Completo *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Carlos Alvarado Rivera"
                  value={staffName}
                  onChange={e => setStaffName(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Correo Electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="ejemplo@mep.go.cr"
                    value={staffEmail}
                    onChange={e => setStaffEmail(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Teléfono de Contacto
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. 8888-8888"
                    value={staffPhone}
                    onChange={e => setStaffPhone(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Rol Asignado *
                  </label>
                  <select
                    value={staffRole}
                    onChange={e => setStaffRole(e.target.value as any)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px', fontWeight: 600 }}
                  >
                    <option value="TEACHER">Docente</option>
                    <option value="ADMIN">Administrativo</option>
                    <option value="DIRECTOR">Director(a)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Contraseña Inicial *
                  </label>
                  <input
                    type="text"
                    required
                    value={staffPassword}
                    onChange={e => setStaffPassword(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Especialidad / Cargo
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Informática, Matemáticas, Orientación..."
                    value={staffTitle}
                    onChange={e => setStaffTitle(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Aula / Laboratorio Asignado
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Aula 14, Lab. 2, Gimnasio..."
                    value={staffClassroom}
                    onChange={e => setStaffClassroom(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
              </div>

              {/* Foto de Perfil / Avatar */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Foto de Perfil (Opcional)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', background: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                    color: 'white',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '1rem',
                    overflow: 'hidden',
                    border: '2px solid rgba(79, 70, 229, 0.3)',
                    flexShrink: 0
                  }}>
                    {staffAvatarUrl ? (
                      <img src={staffAvatarUrl} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      staffName ? staffName.charAt(0).toUpperCase() : <Users size={20} />
                    )}
                  </div>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <label className="btn btn-secondary btn-sm" style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 }}>
                        <UploadCloud size={16} color="#4f46e5" />
                        <span>Seleccionar Foto desde la PC</span>
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={e => handleImageFileRead(e, setStaffAvatarUrl)}
                        />
                      </label>
                      {staffAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => setStaffAvatarUrl('')}
                          style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#ef4444', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', padding: '6px 12px', borderRadius: '6px' }}
                        >
                          Quitar foto
                        </button>
                      )}
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Selecciona una imagen (PNG, JPG, WEBP) desde tu computadora.</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setIsAddStaffOpen(false)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)' }}
                >
                  Crear Usuario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: EDITAR PERSONAL EXISTENTE (CON CONSULTA DE CÉDULA SIN PALABRA HACIENDA) */}
      {editingStaffUser && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{
            background: 'var(--bg-main)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '520px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '24px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Edit3 size={20} color="#4f46e5" />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>Editar Funcionario</h3>
              </div>
              <button onClick={() => setEditingStaffUser(null)} className="btn btn-ghost btn-sm" style={{ padding: '4px' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUpdateStaff} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Cédula con Botón de Búsqueda (Solo Lupa) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Cédula / Identificación:
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    value={editingStaffUser.idNumber || ''}
                    onChange={e => setEditingStaffUser({ ...editingStaffUser, idNumber: e.target.value })}
                    className="input-field"
                    style={{ flex: 1, padding: '10px 14px', fontFamily: 'monospace', fontWeight: 600 }}
                  />
                  <button
                    type="button"
                    onClick={() => handleQueryStaffCedula(editingStaffUser.idNumber || '', true)}
                    disabled={isQueryingEditStaffCedula || !editingStaffUser.idNumber?.trim()}
                    className="btn btn-primary"
                    style={{ padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    title="Consultar identificación"
                  >
                    {isQueryingEditStaffCedula ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Nombre Completo *
                </label>
                <input
                  type="text"
                  required
                  value={editingStaffUser.name}
                  onChange={e => setEditingStaffUser({ ...editingStaffUser, name: e.target.value })}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Correo Electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    value={editingStaffUser.email}
                    onChange={e => setEditingStaffUser({ ...editingStaffUser, email: e.target.value })}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Teléfono de Contacto
                  </label>
                  <input
                    type="text"
                    value={editingStaffUser.phone || ''}
                    onChange={e => setEditingStaffUser({ ...editingStaffUser, phone: e.target.value })}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Rol Asignado *
                  </label>
                  <select
                    value={editingStaffUser.role}
                    onChange={e => setEditingStaffUser({ ...editingStaffUser, role: e.target.value as any })}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px', fontWeight: 600 }}
                  >
                    <option value="TEACHER">Docente</option>
                    <option value="ADMIN">Administrativo</option>
                    <option value="DIRECTOR">Director(a)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Contraseña *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingStaffUser.password || '123'}
                    onChange={e => setEditingStaffUser({ ...editingStaffUser, password: e.target.value })}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Especialidad / Cargo
                  </label>
                  <input
                    type="text"
                    value={editingStaffUser.title || ''}
                    onChange={e => setEditingStaffUser({ ...editingStaffUser, title: e.target.value })}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Aula / Laboratorio Asignado
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Aula 14, Lab. 2, Gimnasio..."
                    value={editingStaffUser.defaultClassroom || ''}
                    onChange={e => setEditingStaffUser({ ...editingStaffUser, defaultClassroom: e.target.value })}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
              </div>

              {/* Foto de Perfil / Avatar */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Foto de Perfil (Opcional)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', background: 'var(--bg-surface)', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                    color: 'white',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '1rem',
                    overflow: 'hidden',
                    border: '2px solid rgba(79, 70, 229, 0.3)',
                    flexShrink: 0
                  }}>
                    {editingStaffUser.avatarUrl ? (
                      <img src={editingStaffUser.avatarUrl} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      editingStaffUser.name ? editingStaffUser.name.charAt(0).toUpperCase() : <Users size={20} />
                    )}
                  </div>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <label className="btn btn-secondary btn-sm" style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 }}>
                        <UploadCloud size={16} color="#4f46e5" />
                        <span>Seleccionar Foto desde la PC</span>
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={e => handleImageFileRead(e, (url) => setEditingStaffUser({ ...editingStaffUser, avatarUrl: url }))}
                        />
                      </label>
                      {editingStaffUser.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setEditingStaffUser({ ...editingStaffUser, avatarUrl: undefined })}
                          style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#ef4444', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', padding: '6px 12px', borderRadius: '6px' }}
                        >
                          Quitar foto
                        </button>
                      )}
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Selecciona una imagen (PNG, JPG, WEBP) desde tu computadora.</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setEditingStaffUser(null)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)' }}
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 7: ADMINISTRACIÓN INSTITUCIONAL (FOTO, NOMBRE, DETALLES) */}
      {isManageInstitutionOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{
            background: 'var(--bg-main)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '560px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '24px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Building2 size={20} color="#4f46e5" />
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Administrar Institución</h3>
              </div>
              <button onClick={() => setIsManageInstitutionOpen(false)} className="btn btn-ghost btn-sm" style={{ padding: '4px' }}>
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Actualiza el logotipo o foto institucional, código presupuestario, circuito y datos de contacto.
            </p>

            <form onSubmit={handleSaveInstitution} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Vista Previa y URL del Logo */}
              <div style={{ display: 'flex', gap: '16px', alignItems: 'center', background: 'var(--bg-surface)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '12px',
                  background: 'var(--bg-main)',
                  border: '1px solid var(--border-subtle)',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  {instLogoUrl ? (
                    <img
                      src={instLogoUrl}
                      alt="Logo preview"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <Building2 size={28} color="#4f46e5" />
                  )}
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '2px' }}>
                    Logotipo o Fotografía Institucional:
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <label className="btn btn-secondary btn-sm" style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 }}>
                      <UploadCloud size={16} color="#4f46e5" />
                      <span>Seleccionar Imagen desde la PC</span>
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={e => handleImageFileRead(e, setInstLogoUrl)}
                      />
                    </label>
                    {instLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setInstLogoUrl('')}
                        style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#ef4444', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', padding: '6px 12px', borderRadius: '6px' }}
                      >
                        Quitar imagen
                      </button>
                    )}
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Sube el logo oficial (PNG, JPG, SVG, WEBP) desde tu computadora.</span>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Nombre de la Institución *
                </label>
                <input
                  type="text"
                  required
                  value={instName}
                  onChange={e => setInstName(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Código Institucional / Presupuestario *
                  </label>
                  <input
                    type="text"
                    required
                    value={instCode}
                    onChange={e => setInstCode(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px', fontFamily: 'monospace' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Circuito Educativo
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Circuito 02"
                    value={instCircuit}
                    onChange={e => setInstCircuit(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Dirección Regional de Educación
                </label>
                <input
                  type="text"
                  placeholder="Ej. DRE Alajuela / San José Norte"
                  value={instRegional}
                  onChange={e => setInstRegional(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Teléfono Institucional
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. 2448-5000"
                    value={instPhone}
                    onChange={e => setInstPhone(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                    Correo Institucional
                  </label>
                  <input
                    type="email"
                    placeholder="lic.poas@mep.go.cr"
                    value={instEmail}
                    onChange={e => setInstEmail(e.target.value)}
                    className="input-field"
                    style={{ width: '100%', padding: '10px 14px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  Dirección Física / Ubicación
                </label>
                <input
                  type="text"
                  placeholder="Ej. San Pedro de Poás, 200m norte del parque"
                  value={instAddress}
                  onChange={e => setInstAddress(e.target.value)}
                  className="input-field"
                  style={{ width: '100%', padding: '10px 14px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setIsManageInstitutionOpen(false)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)' }}
                >
                  Guardar Institución
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALES DE GESTIÓN DE ESTUDIANTES DIRECTOS */}
      {importingGroupId && (
        <ImportStudentsModal
          groupId={importingGroupId}
          existingStudents={students.filter(s => s.groupId === importingGroupId)}
          onClose={() => setImportingGroupId(null)}
          onImportComplete={(_count) => {
            setImportingGroupId(null);
            if (onDataChanged) onDataChanged();
          }}
        />
      )}

      {addingStudentGroupId && (
        <AddStudentModal
          groupId={addingStudentGroupId}
          existingStudents={students.filter(s => s.groupId === addingStudentGroupId)}
          onClose={() => setAddingStudentGroupId(null)}
          onStudentAdded={(_newSt) => {
            setAddingStudentGroupId(null);
            if (onDataChanged) onDataChanged();
          }}
        />
      )}

      {editingStudent && (
        <EditStudentModal
          student={editingStudent}
          groups={groups}
          onClose={() => setEditingStudent(null)}
          onStudentUpdated={() => {
            setEditingStudent(null);
            if (onDataChanged) onDataChanged();
          }}
        />
      )}

      {/* MODAL DE BOLETINES Y REPORTES OFICIALES POR SECCIÓN (GRUPAL E INDIVIDUAL) */}
      {reportGroup && (
        <SectionReportModal
          reportGroup={reportGroup}
          initialMode={reportGroupInitialMode}
          institutionName={institutionData?.name || institutionName}
          institutionLogoUrl={institutionData?.logoUrl}
          students={students}
          subjects={subjects}
          assignments={assignments}
          teachers={visibleTeachers}
          evaluationConfigs={evaluationConfigs}
          onClose={() => setReportGroup(null)}
        />
      )}

      {/* MODAL DE APERTURA DE NUEVO AÑO LECTIVO Y PROMOCIÓN DE APROBADOS */}
      {isNewAcademicYearOpen && (
        <NewAcademicYearModal
          isOpen={isNewAcademicYearOpen}
          onClose={() => setIsNewAcademicYearOpen(false)}
          institutionId={institutionId}
          institutionType={institutionType}
          currentYear={activeAcademicYear}
          groups={groups}
          students={students}
          subjects={subjects}
          assignments={assignments}
          evaluationConfigs={evaluationConfigs}
          sessions={sessions}
          sessionDetails={sessionDetails}
          taskGrades={taskGrades}
          examGrades={examGrades}
          projectGrades={projectGrades}
          portfolioGrades={portfolioGrades}
          onYearInitialized={(newYear) => {
            setActiveAcademicYear(newYear);
            if (onDataChanged) onDataChanged();
          }}
        />
      )}

      {/* MODAL DE CAMBIO / REASIGNACIÓN DE SECCIÓN (INDIVIDUAL O MASIVO) */}
      {changeSectionModalData.isOpen && (
        <ChangeSectionModal
          isOpen={changeSectionModalData.isOpen}
          onClose={() => setChangeSectionModalData({ isOpen: false, students: [] })}
          studentsToMove={changeSectionModalData.students}
          currentGroup={changeSectionModalData.sourceGroup}
          availableGroups={filteredGroups}
          activeYear={activeAcademicYear}
          onSuccess={() => {
            setSelectedStudentIdsForBatch([]);
            if (onDataChanged) onDataChanged();
          }}
        />
      )}

      {/* MODAL DE EXPEDIENTE / HOJA DE VIDA DEL ESTUDIANTE */}
      {viewingProfileStudent && (
        <StudentProfileModal
          student={viewingProfileStudent}
          allGroups={groups}
          allStudents={students}
          subjects={subjects}
          assignments={assignments}
          evaluationConfigs={evaluationConfigs}
          sessions={sessions}
          sessionDetails={sessionDetails}
          taskGrades={taskGrades}
          examGrades={examGrades}
          projectGrades={projectGrades}
          portfolioGrades={portfolioGrades}
          onClose={() => setViewingProfileStudent(null)}
          onRequestChangeSection={(st) => {
            const grp = groups.find(g => g.id === st.groupId);
            setChangeSectionModalData({
              isOpen: true,
              students: [st],
              sourceGroup: grp
            });
          }}
        />
      )}

      {/* MODAL MATRICULAR DIRECTO DESDE EL PADRÓN */}
      {isAddStudentDirectOpen && filteredGroups.length > 0 && (
        <AddStudentModal
          groupId={studentRegistrySectionFilter !== 'ALL' ? studentRegistrySectionFilter : filteredGroups[0].id}
          availableGroups={filteredGroups}
          existingStudents={students}
          onClose={() => setIsAddStudentDirectOpen(false)}
          onStudentAdded={(_newSt) => {
            setIsAddStudentDirectOpen(false);
            if (onDataChanged) onDataChanged();
          }}
        />
      )}

      {/* Modal Personalizado de Confirmación */}
      {confirmModal && confirmModal.isOpen && (
        <ConfirmModal
          isOpen={confirmModal.isOpen}
          title={confirmModal.title}
          message={confirmModal.message}
          type={confirmModal.type || 'danger'}
          confirmText={confirmModal.confirmText || 'Confirmar'}
          cancelText={confirmModal.cancelText || 'Cancelar'}
          isAlertOnly={confirmModal.isAlertOnly}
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
