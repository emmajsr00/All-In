import React, { useState, useRef } from 'react';
import {
  Clock,
  Calendar,
  UserCheck,
  BookOpen,
  Layers,
  Printer,
  Trash2,
  Check,
  AlertCircle,
  GripVertical,
  Plus,
  Sparkles,
  Info,
  Users,
  User as UserIcon,
  Filter,
  Search,
  X,
  Settings,
  Download,
  Loader2
} from 'lucide-react';
import type { User, Group, Subject, TeacherAssignment, ScheduleItem, ScheduleSlotConfig } from '../types';
import { db } from '../db';
import { appConfirm } from '../lib/uiNotify';
import {
  DEFAULT_MEP_SCHEDULE_SLOTS,
  ScheduleHoursEditorModal,
  resolveScheduleSlotsForGroup,
  mergeScheduleSlotLists
} from './ScheduleHoursEditorModal';
import { downloadElementAsPDF, printElement } from '../utils/pdfExport';
import { DEMO_LOGO_BASE64 } from '../assets/demoLogo';

interface TeacherScheduleBuilderProps {
  institutionId: string;
  scheduleSlots?: ScheduleSlotConfig[];
  scheduleSlotsByGrade?: Record<number, ScheduleSlotConfig[]>;
  institutionLogoUrl?: string;
  institutionCircuit?: string;
  teachers: User[];
  groups: Group[];
  subjects: Subject[];
  assignments: TeacherAssignment[];
  schedules: ScheduleItem[];
  institutionName: string;
  onDataChanged?: () => void;
}

const WEEK_DAYS: { dayOfWeek: 1 | 2 | 3 | 4 | 5; label: string; short: string }[] = [
  { dayOfWeek: 1, label: 'Lunes', short: 'LUN' },
  { dayOfWeek: 2, label: 'Martes', short: 'MAR' },
  { dayOfWeek: 3, label: 'Miércoles', short: 'MIÉ' },
  { dayOfWeek: 4, label: 'Jueves', short: 'JUE' },
  { dayOfWeek: 5, label: 'Viernes', short: 'VIE' }
];

export const TeacherScheduleBuilder: React.FC<TeacherScheduleBuilderProps> = ({
  institutionId,
  scheduleSlots,
  scheduleSlotsByGrade,
  institutionLogoUrl,
  institutionCircuit,
  teachers,
  groups,
  subjects,
  assignments,
  schedules,
  institutionName,
  onDataChanged
}) => {
  const [localGlobalSlots, setLocalGlobalSlots] = useState<ScheduleSlotConfig[] | null>(null);
  const [localSlotsByGrade, setLocalSlotsByGrade] = useState<Record<number, ScheduleSlotConfig[]> | null>(null);
  const [localGroupSlotOverrides, setLocalGroupSlotOverrides] = useState<Record<string, ScheduleSlotConfig[] | null>>({});
  const [isHoursEditorOpen, setIsHoursEditorOpen] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [mergeConsecutive, setMergeConsecutive] = useState(true);
  const [conflictAlert, setConflictAlert] = useState<string | null>(null);
  const scheduleMatrixRef = useRef<HTMLDivElement>(null);
  const effectiveLogo = institutionLogoUrl || DEMO_LOGO_BASE64;
  // Modo general: Por Sección (default institucional), Horario Maestro (todas las secciones), o Por Docente
  const [builderMode, setBuilderMode] = useState<'by-group' | 'master' | 'by-teacher'>('by-group');
  const [masterSelectedDay, setMasterSelectedDay] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Selecciones principales
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(teachers[0]?.id || '');
  const [selectedGroupId, setSelectedGroupId] = useState<string>(groups[0]?.id || '');

  // Buscador y filtros de Grupo / Sección interactivos (para instituciones con muchos grupos)
  const [groupSearchQuery, setGroupSearchQuery] = useState('');
  const [groupGradeFilter, setGroupGradeFilter] = useState<'ALL' | number>('ALL');
  const [paletteGroupSearch, setPaletteGroupSearch] = useState('');

  // Filtros de matriz en modo Por Docente (para filtrar por Nivel o Sección específica sin ver todas)
  const [teacherMatrixGradeFilter, setTeacherMatrixGradeFilter] = useState<'ALL' | number>('ALL');
  const [teacherMatrixGroupFilter, setTeacherMatrixGroupFilter] = useState<string>('ALL');
  const [teacherMatrixFilterMode, setTeacherMatrixFilterMode] = useState<'ISOLATE' | 'DIM'>('ISOLATE');

  const getEffectiveGrade = (g: Group): number => {
    const match = (g.sectionCode || '').trim().match(/^(\d{1,2})\s*[-_.\s/]/);
    if (match) {
      const n = Number(match[1]);
      if (n >= 1 && n <= 12) return n;
    }
    return g.grade;
  };

  // Niveles y lista filtrada de grupos
  const availableGroupGrades = Array.from(new Set(groups.map(g => getEffectiveGrade(g)))).sort((a, b) => a - b);

  const getGradeShortLabel = (grade: number) => {
    switch (grade) {
      case 0: return 'Tutoría';
      case 7: return '7°';
      case 8: return '8°';
      case 9: return '9°';
      case 10: return '10°';
      case 11: return '11°';
      case 12: return '12°';
      default: return `${grade}°`;
    }
  };

  const getGradeFullLabel = (grade: number) => {
    switch (grade) {
      case 0: return 'Tutoría / Libre';
      case 1: return 'Primeros (1°)';
      case 2: return 'Segundos (2°)';
      case 3: return 'Terceros (3°)';
      case 4: return 'Cuartos (4°)';
      case 5: return 'Quintos (5°)';
      case 6: return 'Sextos (6°)';
      case 7: return 'Sétimos (7°)';
      case 8: return 'Octavos (8°)';
      case 9: return 'Novenos (9°)';
      case 10: return 'Décimos (10°)';
      case 11: return 'Undécimos (11°)';
      case 12: return 'Duodécimos (12°)';
      default: return `${grade}° Año`;
    }
  };

  const filteredGroups = groups.filter(g => {
    if (groupGradeFilter !== 'ALL' && getEffectiveGrade(g) !== groupGradeFilter) return false;
    if (groupSearchQuery.trim()) {
      const q = groupSearchQuery.toLowerCase().trim();
      const codeMatch = g.sectionCode.toLowerCase().includes(q);
      const nameMatch = (g.groupName || '').toLowerCase().includes(q);
      const gradeMatch = getEffectiveGrade(g).toString() === q;
      return codeMatch || nameMatch || gradeMatch;
    }
    return true;
  });

  // Sub-modo en paleta por docente: por materia o por sección
  const [paletteMode, setPaletteMode] = useState<'by-subject' | 'by-group'>('by-subject');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedPaletteGroupId, setSelectedPaletteGroupId] = useState<string>('');

  // Item seleccionado para hacer clic y colocar
  const [selectedItemForClick, setSelectedItemForClick] = useState<{
    groupId: string;
    subjectId: string;
    teacherId?: string;
    groupCode: string;
    subjectName: string;
    teacherName?: string;
  } | null>(null);

  // Item arrastrado
  const [draggedItem, setDraggedItem] = useState<{
    groupId: string;
    subjectId: string;
    teacherId?: string;
    groupCode: string;
    subjectName: string;
    teacherName?: string;
  } | null>(null);

  const [classroomInput, setClassroomInput] = useState<string>('');
  const [editingClassroomSlotId, setEditingClassroomSlotId] = useState<string | null>(null);
  const [editingClassroomValue, setEditingClassroomValue] = useState<string>('');

  const selectedTeacher = teachers.find(t => t.id === selectedTeacherId) || teachers[0];
  const selectedGroup = groups.find(g => g.id === selectedGroupId) || groups[0];

  // ---------------------------------------------------------------------------
  // CASO A: PROGRAMACIÓN POR DOCENTE
  // ---------------------------------------------------------------------------
  const teacherAssignments = selectedTeacher
    ? assignments.filter(a => a.teacherId === selectedTeacher.id)
    : [];

  const teacherSubjectIds = Array.from(new Set(teacherAssignments.map(a => a.subjectId)));
  const teacherDistinctSubjects = subjects.filter(s => teacherSubjectIds.includes(s.id));

  const teacherGroupIds = Array.from(new Set(teacherAssignments.map(a => a.groupId)));
  const teacherDistinctGroups = groups.filter(g => teacherGroupIds.includes(g.id));

  const activeTeacherSubject = teacherDistinctSubjects.find(s => s.id === selectedSubjectId) || teacherDistinctSubjects[0];
  const activeTeacherPaletteGroup = teacherDistinctGroups.find(g => g.id === selectedPaletteGroupId) || teacherDistinctGroups[0];

  // ---------------------------------------------------------------------------
  // CASO B: PROGRAMACIÓN POR GRUPO / SECCIÓN
  // ---------------------------------------------------------------------------
  const groupAssignments = selectedGroup
    ? assignments.filter(a => a.groupId === selectedGroup.id)
    : [];

  // Secciones ordenadas naturalmente para el Horario Maestro
  const sortedFilteredGroups = [...filteredGroups].sort((a, b) => {
    const gradeDiff = getEffectiveGrade(a) - getEffectiveGrade(b);
    if (gradeDiff !== 0) return gradeDiff;
    return (a.sectionCode || '').localeCompare(b.sectionCode || '', undefined, { numeric: true });
  });

  // Lecciones actuales según el modo activo
  const activeSchedules =
    builderMode === 'by-teacher'
      ? (selectedTeacher ? schedules.filter(s => s.teacherId === selectedTeacher.id) : [])
      : builderMode === 'master'
        ? schedules.filter(
          s =>
            s.dayOfWeek === masterSelectedDay &&
            sortedFilteredGroups.some(g => g.id === s.groupId)
        )
        : (selectedGroup ? schedules.filter(s => s.groupId === selectedGroup.id) : []);

  // Asignar lección a un bloque con detección de choques en tiempo real
  const handleAssignToSlot = async (
    dayOfWeek: 1 | 2 | 3 | 4 | 5,
    startTime: string,
    endTime: string,
    groupId: string,
    subjectId: string,
    slotTeacherId?: string
  ) => {
    const finalTeacherId = slotTeacherId || selectedTeacher?.id;
    if (!finalTeacherId) return;

    setConflictAlert(null);

    const dayLabel = WEEK_DAYS.find(d => d.dayOfWeek === dayOfWeek)?.label || 'ese día';

    // 1. Verificar choque de docente: ¿el profesor ya da clases en OTRA sección a esa misma hora?
    const teacherConflict = schedules.find(
      s =>
        s.teacherId === finalTeacherId &&
        s.dayOfWeek === dayOfWeek &&
        s.startTime === startTime &&
        s.groupId !== groupId
    );
    if (teacherConflict) {
      const tName = teachers.find(t => t.id === finalTeacherId)?.name || 'El docente';
      const cGrp = groups.find(g => g.id === teacherConflict.groupId)?.sectionCode || 'otra sección';
      const cSub = subjects.find(sub => sub.id === teacherConflict.subjectId)?.name || 'otra materia';
      setConflictAlert(
        `Choque de horario: ${tName} ya está impartiendo ${cSub} en la Sección ${cGrp} el ${dayLabel} a las ${startTime}.`
      );
      return;
    }

    // 2. Verificar choque de sección: ¿esa sección ya tiene OTRO docente asignado a esa misma hora?
    const groupConflict = schedules.find(
      s =>
        s.groupId === groupId &&
        s.dayOfWeek === dayOfWeek &&
        s.startTime === startTime &&
        s.teacherId !== finalTeacherId
    );
    if (groupConflict && builderMode === 'by-teacher') {
      const cGrp = groups.find(g => g.id === groupId)?.sectionCode || 'esa sección';
      const cTeacher = teachers.find(t => t.id === groupConflict.teacherId)?.name || 'otro docente';
      const cSub = subjects.find(sub => sub.id === groupConflict.subjectId)?.name || 'otra materia';
      setConflictAlert(
        `Choque en Sección ${cGrp}: ya tiene clase de ${cSub} con ${cTeacher} el ${dayLabel} a las ${startTime}.`
      );
      return;
    }

    if (builderMode === 'by-teacher') {
      // Reemplazar lección del profesor a esa hora si existe
      const existing = schedules.find(
        s => s.teacherId === finalTeacherId && s.dayOfWeek === dayOfWeek && s.startTime === startTime
      );
      if (existing) {
        await db.schedules.delete(existing.id);
      }
    } else {
      // Reemplazar lección de la sección a esa hora si existe (modo Por Sección o Horario Maestro)
      const existing = schedules.find(
        s => s.groupId === groupId && s.dayOfWeek === dayOfWeek && s.startTime === startTime
      );
      if (existing) {
        await db.schedules.delete(existing.id);
      }
    }

    const matchedAssignment = assignments.find(
      a => a.teacherId === finalTeacherId && a.groupId === groupId && a.subjectId === subjectId
    );
    const matchedTeacher = teachers.find(t => t.id === finalTeacherId);
    const resolvedClassroom =
      classroomInput.trim() ||
      matchedAssignment?.classroom?.trim() ||
      matchedTeacher?.defaultClassroom?.trim() ||
      undefined;

    const newItem: ScheduleItem = {
      id: `sch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      teacherId: finalTeacherId,
      groupId,
      subjectId,
      dayOfWeek,
      startTime,
      endTime,
      classroom: resolvedClassroom,
      assignedByAdmin: true
    };

    await db.schedules.add(newItem);
    if (onDataChanged) onDataChanged();
  };

  const effectiveGlobalSlots =
    localGlobalSlots && localGlobalSlots.length > 0
      ? localGlobalSlots
      : scheduleSlots && scheduleSlots.length > 0
        ? scheduleSlots
        : DEFAULT_MEP_SCHEDULE_SLOTS;

  const effectiveSlotsByGrade: Record<number, ScheduleSlotConfig[]> = {
    ...(scheduleSlotsByGrade || {}),
    ...(localSlotsByGrade || {})
  };

  const getGroupWithLocalSlots = (g: Group | undefined): Group | undefined => {
    if (!g) return undefined;
    if (Object.prototype.hasOwnProperty.call(localGroupSlotOverrides, g.id)) {
      const ov = localGroupSlotOverrides[g.id];
      return { ...g, scheduleSlots: ov || undefined };
    }
    return g;
  };

  // Resolver los bloques horarios activos según el modo (Sección -> Nivel -> Global)
  const resolvedHoursContext = (() => {
    if (builderMode === 'by-group') {
      return resolveScheduleSlotsForGroup(
        getGroupWithLocalSlots(selectedGroup),
        effectiveGlobalSlots,
        effectiveSlotsByGrade
      );
    }
    if (builderMode === 'master') {
      if (groupGradeFilter !== 'ALL' && effectiveSlotsByGrade[groupGradeFilter]?.length) {
        return {
          slots: effectiveSlotsByGrade[groupGradeFilter],
          sourceScope: 'GRADE' as const,
          sourceLabel: `Horas de ${getGradeFullLabel(groupGradeFilter)}`
        };
      }
      const lists = sortedFilteredGroups.map(
        g => resolveScheduleSlotsForGroup(getGroupWithLocalSlots(g), effectiveGlobalSlots, effectiveSlotsByGrade).slots
      );
      return {
        slots: mergeScheduleSlotLists(lists.length > 0 ? lists : [effectiveGlobalSlots]),
        sourceScope: 'GLOBAL' as const,
        sourceLabel: lists.length > 1 ? 'Horas combinadas del colegio' : 'Horas Globales del Colegio'
      };
    }
    // by-teacher
    if (teacherMatrixGroupFilter !== 'ALL') {
      const g = groups.find(grp => grp.id === teacherMatrixGroupFilter);
      return resolveScheduleSlotsForGroup(getGroupWithLocalSlots(g), effectiveGlobalSlots, effectiveSlotsByGrade);
    }
    if (teacherMatrixGradeFilter !== 'ALL' && effectiveSlotsByGrade[teacherMatrixGradeFilter]?.length) {
      return {
        slots: effectiveSlotsByGrade[teacherMatrixGradeFilter],
        sourceScope: 'GRADE' as const,
        sourceLabel: `Horas de ${getGradeFullLabel(teacherMatrixGradeFilter)}`
      };
    }
    const teacherLists = teacherDistinctGroups.map(
      g => resolveScheduleSlotsForGroup(getGroupWithLocalSlots(g), effectiveGlobalSlots, effectiveSlotsByGrade).slots
    );
    return {
      slots: mergeScheduleSlotLists(teacherLists.length > 0 ? teacherLists : [effectiveGlobalSlots]),
      sourceScope: 'GLOBAL' as const,
      sourceLabel: 'Horas según secciones del docente'
    };
  })();

  const activeTimeSlots = resolvedHoursContext.slots;

  // Helper para fusionar lecciones consecutivas de la misma materia/docente/sección/aula (cortando siempre en recreos)
  type MergedCellInfo = {
    span: number;
    slots: ScheduleItem[];
    endTime: string;
    skip?: boolean;
  };

  const buildMergeMap = (
    getVisibleSlot: (slot: ScheduleSlotConfig) => ScheduleItem | undefined
  ): Map<number, MergedCellInfo> => {
    const map = new Map<number, MergedCellInfo>();
    if (!mergeConsecutive) return map;
    let i = 0;
    while (i < activeTimeSlots.length) {
      const cur = activeTimeSlots[i];
      if (cur.isBreak) {
        i++;
        continue;
      }
      const item = getVisibleSlot(cur);
      if (!item) {
        i++;
        continue;
      }
      const grouped: ScheduleItem[] = [item];
      let endTime = cur.endTime;
      let j = i + 1;
      while (j < activeTimeSlots.length) {
        const next = activeTimeSlots[j];
        if (next.isBreak) break;
        const nextItem = getVisibleSlot(next);
        if (
          nextItem &&
          nextItem.subjectId === item.subjectId &&
          nextItem.teacherId === item.teacherId &&
          nextItem.groupId === item.groupId &&
          (nextItem.classroom || '').trim() === (item.classroom || '').trim()
        ) {
          grouped.push(nextItem);
          endTime = next.endTime;
          map.set(j, { span: 0, slots: [], endTime: '', skip: true });
          j++;
        } else {
          break;
        }
      }
      map.set(i, { span: grouped.length, slots: grouped, endTime });
      i = j;
    }
    return map;
  };

  const handleDeleteSlot = async (scheduleId: string) => {
    setConflictAlert(null);
    await db.schedules.delete(scheduleId);
    if (onDataChanged) onDataChanged();
  };

  const handleDeleteSlots = async (scheduleIds: string[]) => {
    setConflictAlert(null);
    for (const id of scheduleIds) {
      await db.schedules.delete(id);
    }
    if (onDataChanged) onDataChanged();
  };

  const handleSaveSlotClassroom = async (scheduleIds: string | string[], value: string) => {
    const ids = Array.isArray(scheduleIds) ? scheduleIds : [scheduleIds];
    const cleaned = value.trim() || undefined;
    for (const id of ids) {
      await db.schedules.update(id, { classroom: cleaned });
    }
    setEditingClassroomSlotId(null);
    if (onDataChanged) onDataChanged();
  };

  const handleClearAll = async () => {
    const dayName = WEEK_DAYS.find(d => d.dayOfWeek === masterSelectedDay)?.label || 'el día';
    const title =
      builderMode === 'by-teacher'
        ? `el horario del profesor ${selectedTeacher?.name}`
        : builderMode === 'master'
          ? `todas las lecciones visibles del ${dayName}`
          : `el horario de la Sección ${selectedGroup?.sectionCode}`;

    if (await appConfirm(`¿Estás seguro de vaciar ${title}?`, { title: 'Vaciar horario', confirmLabel: 'Sí, vaciar', variant: 'danger' })) {
      const toDelete = activeSchedules.map(s => s.id);
      for (const id of toDelete) {
        await db.schedules.delete(id);
      }
      if (onDataChanged) onDataChanged();
    }
  };

  const handlePrintSchedule = () => {
    if (!scheduleMatrixRef.current) return;
    const dayName = WEEK_DAYS.find(d => d.dayOfWeek === masterSelectedDay)?.label || 'Dia';
    const title =
      builderMode === 'by-teacher'
        ? `Horario_${selectedTeacher?.name || 'Docente'}`
        : builderMode === 'master'
          ? `Horario_Maestro_${dayName}_${institutionName}`
          : `Horario_Seccion_${selectedGroup?.sectionCode || 'Grupo'}`;
    printElement(scheduleMatrixRef.current, {
      orientation: 'landscape',
      title,
      fitToSinglePage: true
    });
  };

  const handleDownloadSchedulePDF = async () => {
    if (!scheduleMatrixRef.current) return;
    setIsExportingPDF(true);
    try {
      const dayName = WEEK_DAYS.find(d => d.dayOfWeek === masterSelectedDay)?.label || 'Dia';
      const label =
        builderMode === 'by-teacher'
          ? `Horario_${(selectedTeacher?.name || 'Docente').replace(/\s+/g, '_')}`
          : builderMode === 'master'
            ? `Horario_Maestro_${dayName}_${institutionName.replace(/\s+/g, '_')}`
            : `Horario_Seccion_${(selectedGroup?.sectionCode || 'Grupo').replace(/\s+/g, '_')}`;
      await downloadElementAsPDF(scheduleMatrixRef.current, {
        filename: `${label}.pdf`,
        orientation: 'landscape',
        format: 'letter',
        marginMm: 6,
        fitToSinglePage: true
      });
    } catch (err) {
      console.error('Error descargando PDF de horario:', err);
      alert('No se pudo generar el PDF del horario.');
    } finally {
      setIsExportingPDF(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Encabezado y Selector de Modo */}
      <div className="glass-panel no-print" style={{
        padding: '20px 24px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)'
          }}>
            <Clock size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
                Creador de Horarios
              </h2>
              {/* Pill selector de Modo: Por Sección, Horario Maestro (Todas), Por Docente */}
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
                  onClick={() => {
                    setBuilderMode('by-group');
                    setSelectedItemForClick(null);
                    setConflictAlert(null);
                  }}
                  className={`btn btn-sm ${builderMode === 'by-group' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: '0.84rem', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                >
                  <Users size={14} />
                  <span>Por Sección</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBuilderMode('master');
                    setSelectedItemForClick(null);
                    setConflictAlert(null);
                  }}
                  className={`btn btn-sm ${builderMode === 'master' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: '0.84rem', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                >
                  <Layers size={14} />
                  <span>Horario Maestro (Todas)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBuilderMode('by-teacher');
                    setSelectedItemForClick(null);
                    setConflictAlert(null);
                  }}
                  className={`btn btn-sm ${builderMode === 'by-teacher' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: '0.84rem', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                >
                  <UserIcon size={14} />
                  <span>Por Docente</span>
                </button>
              </div>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
              {builderMode === 'by-group'
                ? 'Arma el horario semanal de cada sección con todas sus materias; cada docente recibirá automáticamente sus lecciones.'
                : builderMode === 'master'
                  ? 'Vista maestra del colegio por día: asigna y coordina todas las secciones hora por hora sin choques de docentes.'
                  : 'Visualiza o edita la carga horaria semanal consolidada de un docente específico.'}
            </p>
          </div>
        </div>

        {/* Selector de Elemento Activo según el modo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          {builderMode === 'by-teacher' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)' }}>
                Docente:
              </label>
              <select
                value={selectedTeacher?.id || ''}
                onChange={(e) => {
                  setSelectedTeacherId(e.target.value);
                  setSelectedItemForClick(null);
                  setSelectedSubjectId('');
                  setSelectedPaletteGroupId('');
                  setTeacherMatrixGradeFilter('ALL');
                  setTeacherMatrixGroupFilter('ALL');
                  setConflictAlert(null);
                }}
                className="input-field"
                style={{ padding: '9px 14px', minWidth: '250px', fontWeight: 700, fontSize: '0.88rem' }}
              >
                {teachers.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.title ? `(${t.title})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : builderMode === 'master' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {/* Selector de Día para Horario Maestro */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={15} color="#4f46e5" />
                  <span>Día:</span>
                </span>
                {WEEK_DAYS.map(day => (
                  <button
                    key={day.dayOfWeek}
                    type="button"
                    onClick={() => {
                      setMasterSelectedDay(day.dayOfWeek);
                      setConflictAlert(null);
                    }}
                    className={`btn btn-sm ${masterSelectedDay === day.dayOfWeek ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.85rem', padding: '6px 14px', borderRadius: '20px', fontWeight: 700 }}
                  >
                    {day.label}
                  </button>
                ))}
              </div>

              {/* Filtro por Nivel en Horario Maestro */}
              {availableGroupGrades.length > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 700, marginRight: '4px' }}>
                    Nivel:
                  </span>
                  <button
                    type="button"
                    onClick={() => setGroupGradeFilter('ALL')}
                    className={`btn btn-sm ${groupGradeFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.84rem', padding: '6px 14px', borderRadius: '20px', fontWeight: 700 }}
                  >
                    Todos ({groups.length})
                  </button>
                  {availableGroupGrades.map(grd => {
                    const count = groups.filter(g => getEffectiveGrade(g) === grd).length;
                    const isSelected = groupGradeFilter === grd;
                    return (
                      <button
                        key={grd}
                        type="button"
                        onClick={() => setGroupGradeFilter(isSelected ? 'ALL' : grd)}
                        className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ fontSize: '0.84rem', padding: '6px 14px', borderRadius: '20px', fontWeight: 700 }}
                      >
                        {getGradeShortLabel(grd)} ({count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Users size={15} color="#4f46e5" />
                  <span>Grupo o Sección:</span>
                </label>

                {/* Buscador Interactivo */}
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={groupSearchQuery}
                    onChange={(e) => {
                      setGroupSearchQuery(e.target.value);
                      const q = e.target.value.toLowerCase().trim();
                      const match = groups.find(g =>
                        g.sectionCode.toLowerCase().includes(q) || (g.groupName || '').toLowerCase().includes(q)
                      );
                      if (match) setSelectedGroupId(match.id);
                    }}
                    placeholder="Buscar sección (ej: 7-1, 10)..."
                    className="input-field"
                    style={{
                      paddingLeft: '34px',
                      paddingRight: groupSearchQuery ? '30px' : '12px',
                      paddingTop: '9px',
                      paddingBottom: '9px',
                      fontSize: '0.88rem',
                      width: '250px',
                      borderRadius: '10px'
                    }}
                  />
                  {groupSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setGroupSearchQuery('')}
                      style={{
                        position: 'absolute',
                        right: '8px',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: 'var(--text-muted)',
                        padding: '2px'
                      }}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Dropdown de Grupos Filtrados */}
                <select
                  value={selectedGroup?.id || ''}
                  onChange={(e) => {
                    setSelectedGroupId(e.target.value);
                    setSelectedItemForClick(null);
                  }}
                  className="input-field"
                  style={{ padding: '9px 14px', minWidth: '240px', fontWeight: 700, fontSize: '0.88rem' }}
                >
                  {filteredGroups.length === 0 ? (
                    <option value="">Sin secciones encontradas</option>
                  ) : (
                    filteredGroups.map(g => (
                      <option key={g.id} value={g.id}>
                        Sección {g.sectionCode} {g.groupName ? `(${g.groupName})` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Píldoras de Filtro por Grado / Nivel */}
              {availableGroupGrades.length > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 700, marginRight: '4px' }}>
                    Nivel:
                  </span>
                  <button
                    type="button"
                    onClick={() => setGroupGradeFilter('ALL')}
                    className={`btn btn-sm ${groupGradeFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.84rem', padding: '6px 14px', borderRadius: '20px', fontWeight: 700 }}
                  >
                    Todos ({groups.length})
                  </button>
                  {availableGroupGrades.map(grd => {
                    const count = groups.filter(g => getEffectiveGrade(g) === grd).length;
                    const isSelected = groupGradeFilter === grd;
                    return (
                      <button
                        key={grd}
                        type="button"
                        onClick={() => {
                          const newFilter = isSelected ? 'ALL' : grd;
                          setGroupGradeFilter(newFilter);
                          if (newFilter !== 'ALL') {
                            const first = groups.find(g => getEffectiveGrade(g) === grd);
                            if (first) setSelectedGroupId(first.id);
                          }
                        }}
                        className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ fontSize: '0.84rem', padding: '6px 14px', borderRadius: '20px', fontWeight: 700 }}
                      >
                        {getGradeShortLabel(grd)} ({count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setMergeConsecutive(prev => !prev)}
              className={`btn btn-sm ${mergeConsecutive ? 'btn-primary' : 'btn-secondary'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              title="Agrupar visualmente lecciones seguidas de la misma materia en un solo bloque"
            >
              <Layers size={14} />
              <span>{mergeConsecutive ? 'Agrupar Seguidas: Sí' : 'Agrupar Seguidas: No'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsHoursEditorOpen(true)}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', borderColor: 'rgba(79, 70, 229, 0.35)', color: '#4f46e5', fontWeight: 700 }}
              title="Configurar horas globalmente, por nivel (ej. todos los 10°) o por sección"
            >
              <Settings size={15} />
              <span>Configurar Horas</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSchedulePDF}
              disabled={isExportingPDF}
              className="btn btn-primary btn-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                fontWeight: 700
              }}
              title="Descargar horario ajustado en 1 página PDF"
            >
              {isExportingPDF ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              <span>{isExportingPDF ? 'Generando...' : 'Descargar PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintSchedule}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              title="Imprimir horario ajustado a 1 página horizontal"
            >
              <Printer size={15} />
              <span>Imprimir</span>
            </button>
            {activeSchedules.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="btn btn-ghost btn-sm"
                style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '6px' }}
                title="Vaciar horario"
              >
                <Trash2 size={15} />
                <span>Vaciar</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Alerta de Choque de Horario en Tiempo Real */}
      {conflictAlert && (
        <div
          className="no-print"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '12px 18px',
            borderRadius: '12px',
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1.5px solid rgba(239, 68, 68, 0.45)',
            color: '#ef4444',
            fontWeight: 700,
            fontSize: '0.88rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{conflictAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setConflictAlert(null)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#ef4444',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
              alignItems: 'center'
            }}
            title="Cerrar aviso"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* MODO HORARIO MAESTRO: TODAS LAS SECCIONES DEL COLEGIO POR DÍA */}
      {builderMode === 'master' ? (
        <div
          ref={scheduleMatrixRef}
          className="glass-panel"
          style={{
            padding: '24px',
            overflowX: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid var(--border-subtle)', paddingBottom: '12px', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{
                width: '54px',
                height: '54px',
                borderRadius: '10px',
                background: '#ffffff',
                border: '1px solid var(--border-subtle)',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                overflow: 'hidden'
              }}>
                <img
                  src={effectiveLogo}
                  alt={`Logo ${institutionName}`}
                  onError={(e) => { (e.target as HTMLImageElement).src = DEMO_LOGO_BASE64; }}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                  Ministerio de Educación Pública • Ciclo Lectivo 2026{institutionCircuit ? ` • Circuito ${institutionCircuit}` : ''}
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#4f46e5', lineHeight: 1.2, marginTop: '1px' }}>
                  {institutionName}
                </div>
                <h2 style={{ fontSize: '1.18rem', fontWeight: 900, margin: '2px 0 0 0' }}>
                  Horario Maestro — {WEEK_DAYS.find(d => d.dayOfWeek === masterSelectedDay)?.label}
                  {groupGradeFilter !== 'ALL' ? ` (${getGradeFullLabel(groupGradeFilter)})` : ` (Todas las Secciones: ${sortedFilteredGroups.length})`}
                </h2>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 800 }}>
                {activeSchedules.length} Lecciones este día
              </span>
            </div>
          </div>

          {sortedFilteredGroups.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No hay secciones registradas para el filtro seleccionado.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'center',
                fontSize: '0.82rem'
              }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                    <th style={{ padding: '10px 8px', minWidth: '115px', textAlign: 'center', borderRight: '1px solid var(--border-subtle)' }}>
                      Hora / Bloque
                    </th>
                    {sortedFilteredGroups.map(grp => (
                      <th
                        key={grp.id}
                        style={{
                          padding: '10px 8px',
                          minWidth: '165px',
                          borderRight: '1px solid var(--border-subtle)'
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Secc. {grp.sectionCode}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                          {grp.groupName || getGradeShortLabel(getEffectiveGrade(grp))}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const masterMergeByGroup = new Map<string, Map<number, MergedCellInfo>>();
                    sortedFilteredGroups.forEach(grp => {
                      masterMergeByGroup.set(
                        grp.id,
                        buildMergeMap(s =>
                          schedules.find(
                            sch =>
                              sch.groupId === grp.id &&
                              sch.dayOfWeek === masterSelectedDay &&
                              sch.startTime === s.startTime
                          )
                        )
                      );
                    });

                    return activeTimeSlots.map((slot, rowIdx) => {
                      if (slot.isBreak) {
                        return (
                          <tr key={slot.id} style={{ background: 'var(--bg-surface)' }}>
                            <td
                              colSpan={sortedFilteredGroups.length + 1}
                              style={{
                                padding: '5px',
                                textAlign: 'center',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                color: 'var(--text-muted)',
                                borderBottom: '1px solid var(--border-subtle)',
                                letterSpacing: '0.5px'
                              }}
                            >
                              ☕ {slot.label} ({slot.startTime} - {slot.endTime})
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={slot.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{
                            padding: '10px 8px',
                            background: 'var(--bg-surface)',
                            borderRight: '1px solid var(--border-subtle)',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.78rem'
                          }}>
                            <div style={{ fontWeight: 800, color: 'var(--text-main)' }}>{slot.label}</div>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                              {slot.startTime} - {slot.endTime}
                            </div>
                          </td>

                          {sortedFilteredGroups.map(grp => {
                            const mergeInfo = masterMergeByGroup.get(grp.id)?.get(rowIdx);
                            if (mergeInfo?.skip) return null;

                            const existingSlot = schedules.find(
                              s =>
                                s.groupId === grp.id &&
                                s.dayOfWeek === masterSelectedDay &&
                                s.startTime === slot.startTime
                            );
                            const blockSpan = mergeInfo?.span || 1;
                            const blockSlots = mergeInfo?.slots && mergeInfo.slots.length > 0 ? mergeInfo.slots : (existingSlot ? [existingSlot] : []);
                            const blockIds = blockSlots.map(s => s.id);
                            const blockEndTime = mergeInfo?.endTime || slot.endTime;

                            const slotSubject = existingSlot ? subjects.find(sub => sub.id === existingSlot.subjectId) : null;
                            const slotTeacher = existingSlot ? teachers.find(t => t.id === existingSlot.teacherId) : null;
                            const grpAsgs = assignments.filter(a => a.groupId === grp.id);

                            return (
                              <td
                                key={grp.id}
                                rowSpan={blockSpan > 1 ? blockSpan : undefined}
                                style={{
                                  padding: '6px',
                                  borderRight: '1px solid var(--border-subtle)',
                                  height: '66px',
                                  verticalAlign: 'middle',
                                  background: existingSlot ? 'var(--bg-main)' : 'transparent'
                                }}
                              >
                                {existingSlot ? (
                                  <div style={{
                                    background: slotSubject?.color ? `${slotSubject.color}15` : 'rgba(79, 70, 229, 0.12)',
                                    border: `1.5px solid ${slotSubject?.color || '#4f46e5'}`,
                                    borderRadius: '8px',
                                    padding: '8px',
                                    position: 'relative',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    height: '100%',
                                    minHeight: '54px'
                                  }}>
                                    <div
                                      className="no-print"
                                      style={{
                                        position: 'absolute',
                                        top: '2px',
                                        right: '2px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '2px'
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteSlots(blockIds)}
                                        style={{
                                          background: 'transparent',
                                          border: 'none',
                                          cursor: 'pointer',
                                          color: '#ef4444',
                                          padding: '2px',
                                          opacity: 0.75
                                        }}
                                        title={blockSpan > 1 ? `Quitar las ${blockSpan} lecciones del bloque` : 'Quitar lección'}
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                    <div style={{
                                      fontWeight: 800,
                                      fontSize: blockSpan > 1 ? '0.86rem' : '0.8rem',
                                      color: slotSubject?.color || '#4f46e5',
                                      lineHeight: 1.2,
                                      paddingRight: '14px'
                                    }}>
                                      {slotSubject?.name || 'Materia'}
                                    </div>
                                    <div style={{
                                      fontSize: '0.7rem',
                                      fontWeight: 600,
                                      color: 'var(--text-muted)',
                                      marginTop: '2px',
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      maxWidth: '145px'
                                    }}>
                                      Prof. {slotTeacher?.name || 'Docente'}
                                    </div>
                                    {blockSpan > 1 && (
                                      <div style={{
                                        fontSize: '0.66rem',
                                        fontWeight: 800,
                                        color: slotSubject?.color || '#4f46e5',
                                        background: 'rgba(255,255,255,0.65)',
                                        borderRadius: '999px',
                                        padding: '1px 7px',
                                        marginTop: '3px'
                                      }}>
                                        {blockSpan} lec. • {slot.startTime}–{blockEndTime}
                                      </div>
                                    )}
                                    {editingClassroomSlotId === existingSlot.id ? (
                                      <div
                                        className="no-print"
                                        onClick={(e) => e.stopPropagation()}
                                        style={{ display: 'flex', alignItems: 'center', gap: '3px', marginTop: '3px', width: '100%' }}
                                      >
                                        <input
                                          type="text"
                                          autoFocus
                                          value={editingClassroomValue}
                                          onChange={(e) => setEditingClassroomValue(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              handleSaveSlotClassroom(blockIds, editingClassroomValue);
                                            } else if (e.key === 'Escape') {
                                              setEditingClassroomSlotId(null);
                                            }
                                          }}
                                          onBlur={() => handleSaveSlotClassroom(blockIds, editingClassroomValue)}
                                          placeholder="Vacío = sin aula"
                                          style={{
                                            width: '100%',
                                            minWidth: 0,
                                            padding: '2px 5px',
                                            fontSize: '0.68rem',
                                            borderRadius: '4px',
                                            border: '1px solid #4f46e5',
                                            background: 'var(--bg-main)',
                                            color: 'var(--text-main)',
                                            textAlign: 'center',
                                            outline: 'none'
                                          }}
                                        />
                                      </div>
                                    ) : existingSlot.classroom ? (
                                      <div
                                        role="button"
                                        tabIndex={0}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setEditingClassroomSlotId(existingSlot.id);
                                          setEditingClassroomValue(existingSlot.classroom || '');
                                        }}
                                        style={{
                                          fontSize: '0.66rem',
                                          color: 'var(--text-muted)',
                                          marginTop: '2px',
                                          padding: '1px 4px',
                                          borderRadius: '4px',
                                          cursor: 'pointer',
                                          fontWeight: 600
                                        }}
                                        title="Clic para editar o borrar el aula"
                                      >
                                        📍 {existingSlot.classroom}
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        className="no-print"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setEditingClassroomSlotId(existingSlot.id);
                                          setEditingClassroomValue('');
                                        }}
                                        style={{
                                          fontSize: '0.64rem',
                                          color: '#4f46e5',
                                          marginTop: '2px',
                                          background: 'rgba(79, 70, 229, 0.08)',
                                          border: '1px dashed rgba(79, 70, 229, 0.35)',
                                          padding: '1px 6px',
                                          borderRadius: '4px',
                                          cursor: 'pointer',
                                          fontWeight: 700
                                        }}
                                        title="Asignar aula a esta lección (o dejar vacía)"
                                      >
                                        + Aula
                                      </button>
                                    )}
                                  </div>
                                ) : grpAsgs.length === 0 ? (
                                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', opacity: 0.45 }}>
                                    Sin materias
                                  </span>
                                ) : (
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      const asg = grpAsgs.find(a => a.id === e.target.value);
                                      if (asg) {
                                        handleAssignToSlot(
                                          masterSelectedDay,
                                          slot.startTime,
                                          slot.endTime,
                                          asg.groupId,
                                          asg.subjectId,
                                          asg.teacherId
                                        );
                                      }
                                    }}
                                    className="input-field no-print"
                                    style={{
                                      width: '100%',
                                      padding: '6px 8px',
                                      fontSize: '0.76rem',
                                      borderRadius: '8px',
                                      borderStyle: 'dashed',
                                      color: 'var(--text-muted)',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    <option value="">+ Asignar...</option>
                                    {grpAsgs.map(asg => {
                                      const sub = subjects.find(s => s.id === asg.subjectId);
                                      const tch = teachers.find(t => t.id === asg.teacherId);
                                      const busyElsewhere = schedules.find(
                                        s =>
                                          s.teacherId === asg.teacherId &&
                                          s.dayOfWeek === masterSelectedDay &&
                                          s.startTime === slot.startTime &&
                                          s.groupId !== grp.id
                                      );
                                      const busyGrp = busyElsewhere
                                        ? groups.find(g => g.id === busyElsewhere.groupId)?.sectionCode || 'otra'
                                        : '';
                                      const assignedRoom = asg.classroom?.trim() || tch?.defaultClassroom?.trim();
                                      return (
                                        <option key={asg.id} value={asg.id} disabled={Boolean(busyElsewhere)}>
                                          {sub?.name || 'Materia'} — {tch?.name || 'Docente'}
                                          {assignedRoom ? ` (${assignedRoom})` : ''}
                                          {busyElsewhere ? ` [Ocupado en Secc. ${busyGrp}]` : ''}
                                        </option>
                                      );
                                    })}
                                  </select>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Grid Principal: Paleta de Asignaciones (Izquierda) + Matriz Semanal (Derecha) */
        <div className="schedule-split-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(290px, 340px) 1fr', gap: '20px' }}>

          {/* COLUMNA IZQUIERDA: PALETA DE ASIGNACIONES */}
          <div className="glass-panel no-print" style={{
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            height: 'fit-content'
          }}>
            {/* Header de la paleta */}
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {builderMode === 'by-teacher' ? 'Carga del Docente' : 'Plan de Estudio del Grupo'}
              </div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '4px 0 0 0' }}>
                {builderMode === 'by-teacher' ? selectedTeacher?.name : `Sección ${selectedGroup?.sectionCode} ${selectedGroup?.groupName ? `(${selectedGroup.groupName})` : ''}`}
              </h3>
              <div style={{ fontSize: '0.8rem', color: '#4f46e5', fontWeight: 600, marginTop: '2px' }}>
                {activeSchedules.length} lecciones programadas en la semana
              </div>
            </div>

            {/* MODO A: PALETA POR DOCENTE */}
            {builderMode === 'by-teacher' && (
              <>
                {/* Toggle de Paleta: Por Materia vs Por Sección */}
                <div style={{
                  display: 'flex',
                  background: 'var(--bg-main)',
                  padding: '3px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  gap: '2px'
                }}>
                  <button
                    type="button"
                    onClick={() => {
                      setPaletteMode('by-subject');
                      setSelectedItemForClick(null);
                    }}
                    className={`btn btn-sm ${paletteMode === 'by-subject' ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ flex: 1, fontSize: '0.75rem', padding: '4px 8px' }}
                  >
                    <BookOpen size={12} />
                    <span>Por Materia</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaletteMode('by-group');
                      setSelectedItemForClick(null);
                    }}
                    className={`btn btn-sm ${paletteMode === 'by-group' ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ flex: 1, fontSize: '0.75rem', padding: '4px 8px' }}
                  >
                    <Users size={12} />
                    <span>Por Sección</span>
                  </button>
                </div>

                {/* Sub-caso 1: Por Materia */}
                {paletteMode === 'by-subject' && (
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                      1. Selecciona Materia:
                    </label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                      {teacherDistinctSubjects.map(sub => {
                        const isSubActive = activeTeacherSubject?.id === sub.id;
                        const countForSub = teacherAssignments.filter(a => a.subjectId === sub.id).length;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setSelectedSubjectId(sub.id);
                              setSelectedItemForClick(null);
                            }}
                            style={{
                              padding: '8px 10px',
                              borderRadius: '8px',
                              border: `1px solid ${isSubActive ? sub.color || '#4f46e5' : 'var(--border-subtle)'}`,
                              background: isSubActive ? 'var(--bg-surface)' : 'transparent',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              cursor: 'pointer',
                              textAlign: 'left'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: sub.color || '#4f46e5' }} />
                              <span style={{ fontWeight: isSubActive ? 800 : 600, fontSize: '0.82rem' }}>
                                {sub.name}
                              </span>
                            </div>
                            <span className="badge" style={{ fontSize: '0.7rem' }}>
                              {countForSub} grupos
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ marginTop: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                          2. Secciones a ubicar:
                        </label>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          Arrastra o clic
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {teacherAssignments
                          .filter(a => a.subjectId === activeTeacherSubject?.id)
                          .map(asg => {
                            const grp = groups.find(g => g.id === asg.groupId);
                            const sub = activeTeacherSubject;
                            const groupCode = grp?.groupName || `Sección ${grp?.sectionCode || 'N/A'}`;
                            const subjectName = sub?.name || 'Materia';
                            const countScheduled = activeSchedules.filter(
                              s => s.groupId === asg.groupId && s.subjectId === asg.subjectId
                            ).length;

                            const isSelected = selectedItemForClick?.groupId === asg.groupId &&
                              selectedItemForClick?.subjectId === asg.subjectId;

                            const payload = {
                              groupId: asg.groupId,
                              subjectId: asg.subjectId,
                              groupCode,
                              subjectName
                            };

                            return (
                              <div
                                key={asg.id}
                                draggable={true}
                                onDragStart={(e) => {
                                  setDraggedItem(payload);
                                  e.dataTransfer.setData('application/json', JSON.stringify(payload));
                                }}
                                onDragEnd={() => setDraggedItem(null)}
                                onClick={() => {
                                  setSelectedItemForClick(isSelected ? null : payload);
                                }}
                                style={{
                                  padding: '10px 12px',
                                  borderRadius: '10px',
                                  border: `2px solid ${isSelected ? '#4f46e5' : 'var(--border-subtle)'}`,
                                  background: isSelected ? 'rgba(79, 70, 229, 0.1)' : 'var(--bg-main)',
                                  cursor: 'grab',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <GripVertical size={14} color="var(--text-muted)" />
                                  <div>
                                    <div style={{ fontWeight: 800, fontSize: '0.85rem' }}>
                                      {groupCode}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: sub?.color || '#4f46e5', fontWeight: 600 }}>
                                      {subjectName}
                                    </div>
                                  </div>
                                </div>
                                <span className="badge" style={{
                                  background: countScheduled > 0 ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-surface)',
                                  color: countScheduled > 0 ? '#10b981' : 'var(--text-muted)',
                                  fontSize: '0.7rem',
                                  fontWeight: 700
                                }}>
                                  {countScheduled} lec.
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Sub-caso 2: Por Sección */}
                {paletteMode === 'by-group' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                        1. Selecciona Sección:
                      </label>
                      {teacherDistinctGroups.length > 3 && (
                        <input
                          type="text"
                          value={paletteGroupSearch}
                          onChange={(e) => setPaletteGroupSearch(e.target.value)}
                          placeholder="Filtrar..."
                          style={{
                            fontSize: '0.72rem',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-main)',
                            color: 'var(--text-main)',
                            width: '95px'
                          }}
                        />
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                      {teacherDistinctGroups
                        .filter(grp => {
                          if (!paletteGroupSearch.trim()) return true;
                          const q = paletteGroupSearch.toLowerCase().trim();
                          return grp.sectionCode.toLowerCase().includes(q) || (grp.groupName || '').toLowerCase().includes(q);
                        })
                        .map(grp => {
                          const isGrpActive = activeTeacherPaletteGroup?.id === grp.id;
                          const countForGrp = teacherAssignments.filter(a => a.groupId === grp.id).length;
                          return (
                            <button
                              key={grp.id}
                              type="button"
                              onClick={() => {
                                setSelectedPaletteGroupId(grp.id);
                                setSelectedItemForClick(null);
                              }}
                              style={{
                                padding: '8px 10px',
                                borderRadius: '8px',
                                border: `1px solid ${isGrpActive ? '#4f46e5' : 'var(--border-subtle)'}`,
                                background: isGrpActive ? 'var(--bg-surface)' : 'transparent',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                cursor: 'pointer',
                                textAlign: 'left'
                              }}
                            >
                              <span style={{ fontWeight: isGrpActive ? 800 : 600, fontSize: '0.82rem' }}>
                                Sección {grp.sectionCode} {grp.groupName ? `(${grp.groupName})` : ''}
                              </span>
                              <span className="badge" style={{ fontSize: '0.7rem' }}>
                                {countForGrp} materias
                              </span>
                            </button>
                          );
                        })}
                    </div>

                    <div style={{ marginTop: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                          2. Materias a ubicar en esta sección:
                        </label>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          Arrastra o clic
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {teacherAssignments
                          .filter(a => a.groupId === activeTeacherPaletteGroup?.id)
                          .map(asg => {
                            const sub = subjects.find(s => s.id === asg.subjectId);
                            const grp = activeTeacherPaletteGroup;
                            const groupCode = grp?.groupName || `Sección ${grp?.sectionCode || 'N/A'}`;
                            const subjectName = sub?.name || 'Materia';
                            const countScheduled = activeSchedules.filter(
                              s => s.groupId === asg.groupId && s.subjectId === asg.subjectId
                            ).length;

                            const isSelected = selectedItemForClick?.groupId === asg.groupId &&
                              selectedItemForClick?.subjectId === asg.subjectId;

                            const payload = {
                              groupId: asg.groupId,
                              subjectId: asg.subjectId,
                              groupCode,
                              subjectName
                            };

                            return (
                              <div
                                key={asg.id}
                                draggable={true}
                                onDragStart={(e) => {
                                  setDraggedItem(payload);
                                  e.dataTransfer.setData('application/json', JSON.stringify(payload));
                                }}
                                onDragEnd={() => setDraggedItem(null)}
                                onClick={() => {
                                  setSelectedItemForClick(isSelected ? null : payload);
                                }}
                                style={{
                                  padding: '10px 12px',
                                  borderRadius: '10px',
                                  border: `2px solid ${isSelected ? '#4f46e5' : 'var(--border-subtle)'}`,
                                  background: isSelected ? 'rgba(79, 70, 229, 0.1)' : 'var(--bg-main)',
                                  cursor: 'grab',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <GripVertical size={14} color="var(--text-muted)" />
                                  <div>
                                    <div style={{ fontWeight: 800, fontSize: '0.85rem', color: sub?.color || '#4f46e5' }}>
                                      {subjectName}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                      {groupCode}
                                    </div>
                                  </div>
                                </div>
                                <span className="badge" style={{
                                  background: countScheduled > 0 ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-surface)',
                                  color: countScheduled > 0 ? '#10b981' : 'var(--text-muted)',
                                  fontSize: '0.7rem',
                                  fontWeight: 700
                                }}>
                                  {countScheduled} lec.
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* MODO B: PALETA POR GRUPO / SECCIÓN */}
            {builderMode === 'by-group' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    Materias y Docentes Asignados:
                  </label>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    Arrastra al bloque
                  </span>
                </div>

                {groupAssignments.length === 0 ? (
                  <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem', background: 'var(--bg-main)', borderRadius: '10px' }}>
                    Esta sección no tiene docentes o materias asignadas aún en Gestión Académica.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '350px', overflowY: 'auto' }}>
                    {groupAssignments.map(asg => {
                      const sub = subjects.find(s => s.id === asg.subjectId);
                      const teacher = teachers.find(t => t.id === asg.teacherId);
                      const groupCode = selectedGroup?.groupName || `Sección ${selectedGroup?.sectionCode}`;
                      const subjectName = sub?.name || 'Materia';
                      const teacherName = teacher?.name || 'Docente';

                      const countScheduled = activeSchedules.filter(
                        s => s.groupId === asg.groupId && s.subjectId === asg.subjectId && s.teacherId === asg.teacherId
                      ).length;

                      const isSelected = selectedItemForClick?.groupId === asg.groupId &&
                        selectedItemForClick?.subjectId === asg.subjectId &&
                        selectedItemForClick?.teacherId === asg.teacherId;

                      const payload = {
                        groupId: asg.groupId,
                        subjectId: asg.subjectId,
                        teacherId: asg.teacherId,
                        groupCode,
                        subjectName,
                        teacherName
                      };

                      return (
                        <div
                          key={asg.id}
                          draggable={true}
                          onDragStart={(e) => {
                            setDraggedItem(payload);
                            e.dataTransfer.setData('application/json', JSON.stringify(payload));
                          }}
                          onDragEnd={() => setDraggedItem(null)}
                          onClick={() => {
                            setSelectedItemForClick(isSelected ? null : payload);
                          }}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '10px',
                            border: `2px solid ${isSelected ? '#4f46e5' : 'var(--border-subtle)'}`,
                            background: isSelected ? 'rgba(79, 70, 229, 0.1)' : 'var(--bg-main)',
                            cursor: 'grab',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <GripVertical size={14} color="var(--text-muted)" />
                            <div>
                              <div style={{ fontWeight: 800, fontSize: '0.85rem', color: sub?.color || '#4f46e5' }}>
                                {subjectName}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                Prof. {teacherName}
                                {(asg.classroom || teacher?.defaultClassroom) && (
                                  <span style={{ color: '#4f46e5', fontWeight: 700 }}>
                                    {' '}• {asg.classroom || teacher?.defaultClassroom}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <span className="badge" style={{
                            background: countScheduled > 0 ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-surface)',
                            color: countScheduled > 0 ? '#10b981' : 'var(--text-muted)',
                            fontSize: '0.7rem',
                            fontWeight: 700
                          }}>
                            {countScheduled} lec.
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Sobrescribir aula opcional */}
            <div style={{ marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Sobrescribir Aula (opcional):
              </label>
              <input
                type="text"
                placeholder="Vacío = usa el aula del docente/materia"
                value={classroomInput}
                onChange={(e) => setClassroomInput(e.target.value)}
                className="input-field"
                style={{ width: '100%', padding: '6px 10px', fontSize: '0.8rem' }}
              />
            </div>

            {/* Ayuda interactiva */}
            <div style={{
              background: 'rgba(79, 70, 229, 0.06)',
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid rgba(79, 70, 229, 0.15)',
              fontSize: '0.75rem',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px'
            }}>
              <Info size={16} color="#6366f1" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>
                <strong>Tip:</strong> Puedes arrastrar cada tarjeta a una hora o hacer clic en ella y luego tocar la casilla del horario para fijarla.
              </span>
            </div>
          </div>

          {/* COLUMNA DERECHA: MATRIZ SEMANAL DE HORARIO (LUNES A VIERNES) */}
          <div
            ref={scheduleMatrixRef}
            className="glass-panel"
            style={{
              padding: '24px',
              overflowX: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            {/* Encabezado Oficial del Horario (con Logo y Nombre de la Institución) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid var(--border-subtle)', paddingBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '10px',
                  background: '#ffffff',
                  border: '1px solid var(--border-subtle)',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  overflow: 'hidden'
                }}>
                  <img
                    src={effectiveLogo}
                    alt={`Logo ${institutionName}`}
                    onError={(e) => { (e.target as HTMLImageElement).src = DEMO_LOGO_BASE64; }}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Ministerio de Educación Pública • Ciclo Lectivo 2026{institutionCircuit ? ` • Circuito ${institutionCircuit}` : ''}
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#4f46e5', lineHeight: 1.2, marginTop: '1px' }}>
                    {institutionName}
                  </div>
                  <h2 style={{ fontSize: '1.18rem', fontWeight: 900, margin: '2px 0 0 0' }}>
                    {builderMode === 'by-teacher'
                      ? `Horario Docente: ${selectedTeacher?.name}`
                      : `Horario de Grupo: Sección ${selectedGroup?.sectionCode} ${selectedGroup?.groupName ? `(${selectedGroup.groupName})` : ''}`}
                  </h2>
                </div>
              </div>
              <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 800 }}>
                  {activeSchedules.length} Lecciones Semanales
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                  🕒 {resolvedHoursContext.sourceLabel}
                </span>
              </div>
            </div>

            {/* Filtro por Nivel y Sección en la Matriz del Docente */}
            {builderMode === 'by-teacher' && teacherDistinctGroups.length > 0 && (() => {
              const teacherGrades = Array.from(new Set(teacherDistinctGroups.map(g => getEffectiveGrade(g)))).sort((a, b) => a - b);
              const filteredTeacherGroups = teacherDistinctGroups.filter(
                g => teacherMatrixGradeFilter === 'ALL' || getEffectiveGrade(g) === teacherMatrixGradeFilter
              );
              const hasMatrixFilter = teacherMatrixGradeFilter !== 'ALL' || teacherMatrixGroupFilter !== 'ALL';

              return (
                <div className="no-print" style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Filter size={15} color="#4f46e5" />
                      Filtrar vista:
                    </span>

                    {/* Nivel */}
                    <select
                      value={teacherMatrixGradeFilter}
                      onChange={(e) => {
                        const val = e.target.value === 'ALL' ? 'ALL' : Number(e.target.value);
                        setTeacherMatrixGradeFilter(val);
                        setTeacherMatrixGroupFilter('ALL');
                      }}
                      className="input-field"
                      style={{ padding: '8px 14px', fontSize: '0.86rem', fontWeight: 700 }}
                    >
                      <option value="ALL">Todos los Niveles ({teacherGrades.length})</option>
                      {teacherGrades.map(grd => (
                        <option key={grd} value={grd}>
                          {getGradeFullLabel(grd)} ({teacherDistinctGroups.filter(g => getEffectiveGrade(g) === grd).length})
                        </option>
                      ))}
                    </select>

                    {/* Sección */}
                    <select
                      value={teacherMatrixGroupFilter}
                      onChange={(e) => setTeacherMatrixGroupFilter(e.target.value)}
                      className="input-field"
                      style={{ padding: '8px 14px', fontSize: '0.86rem', fontWeight: 700 }}
                    >
                      <option value="ALL">
                        {teacherMatrixGradeFilter === 'ALL'
                          ? `Todas las Secciones (${teacherDistinctGroups.length})`
                          : `Todas de ${getGradeShortLabel(teacherMatrixGradeFilter)} (${filteredTeacherGroups.length})`}
                      </option>
                      {filteredTeacherGroups.map(g => (
                        <option key={g.id} value={g.id}>
                          Sección {g.sectionCode} {g.groupName ? `(${g.groupName})` : ''}
                        </option>
                      ))}
                    </select>

                    {/* Modo Solo Selección vs Atenuar */}
                    <div style={{
                      display: 'flex',
                      background: 'var(--bg-main)',
                      padding: '3px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-subtle)',
                      gap: '3px'
                    }}>
                      <button
                        type="button"
                        onClick={() => setTeacherMatrixFilterMode('ISOLATE')}
                        className={`btn btn-sm ${teacherMatrixFilterMode === 'ISOLATE' ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ fontSize: '0.8rem', padding: '5px 12px', fontWeight: 700 }}
                      >
                        Solo Selección
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeacherMatrixFilterMode('DIM')}
                        className={`btn btn-sm ${teacherMatrixFilterMode === 'DIM' ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ fontSize: '0.8rem', padding: '5px 12px', fontWeight: 700 }}
                      >
                        Atenuar Resto
                      </button>
                    </div>

                    {hasMatrixFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setTeacherMatrixGradeFilter('ALL');
                          setTeacherMatrixGroupFilter('ALL');
                        }}
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: '0.82rem', color: '#ef4444', padding: '6px 12px', fontWeight: 700 }}
                      >
                        Restablecer
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Tabla de Horario Semanal */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'center',
                fontSize: '0.82rem'
              }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                    <th style={{ padding: '10px 8px', width: '110px', textAlign: 'center' }}>Hora / Bloque</th>
                    {WEEK_DAYS.map(day => (
                      <th key={day.dayOfWeek} style={{ padding: '10px 8px', width: '18%' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{day.label}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{day.short}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const isSlotVisibleInWeekly = (s: ScheduleItem | undefined): ScheduleItem | undefined => {
                      if (!s) return undefined;
                      if (builderMode !== 'by-teacher') return s;
                      const isFilterActive = teacherMatrixGradeFilter !== 'ALL' || teacherMatrixGroupFilter !== 'ALL';
                      if (!isFilterActive) return s;
                      const grp = groups.find(g => g.id === s.groupId);
                      const matchesGrade = teacherMatrixGradeFilter === 'ALL' || (grp ? getEffectiveGrade(grp) === teacherMatrixGradeFilter : false);
                      const matchesGroup = teacherMatrixGroupFilter === 'ALL' || s.groupId === teacherMatrixGroupFilter;
                      const filteredOut = !matchesGrade || !matchesGroup;
                      if (filteredOut && teacherMatrixFilterMode === 'ISOLATE') return undefined;
                      return s;
                    };

                    const weeklyMergeByDay = new Map<number, Map<number, MergedCellInfo>>();
                    WEEK_DAYS.forEach(d => {
                      weeklyMergeByDay.set(
                        d.dayOfWeek,
                        buildMergeMap(slotCfg =>
                          isSlotVisibleInWeekly(
                            activeSchedules.find(s => s.dayOfWeek === d.dayOfWeek && s.startTime === slotCfg.startTime)
                          )
                        )
                      );
                    });

                    return activeTimeSlots.map((slot, rowIdx) => {
                      if (slot.isBreak) {
                        return (
                          <tr key={slot.id} style={{ background: 'var(--bg-surface)' }}>
                            <td
                              colSpan={6}
                              style={{
                                padding: '5px',
                                textAlign: 'center',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                color: 'var(--text-muted)',
                                borderBottom: '1px solid var(--border-subtle)',
                                letterSpacing: '0.5px'
                              }}
                            >
                              ☕ {slot.label} ({slot.startTime} - {slot.endTime})
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <React.Fragment key={slot.id}>
                          <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            {/* Celda de Hora */}
                            <td style={{
                              padding: '10px 8px',
                              background: 'var(--bg-surface)',
                              borderRight: '1px solid var(--border-subtle)',
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.78rem'
                            }}>
                              <div style={{ fontWeight: 800, color: 'var(--text-main)' }}>{slot.label}</div>
                              <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                                {slot.startTime} - {slot.endTime}
                              </div>
                            </td>

                            {/* Celdas para cada día */}
                            {WEEK_DAYS.map(day => {
                              const mergeInfo = weeklyMergeByDay.get(day.dayOfWeek)?.get(rowIdx);
                              if (mergeInfo?.skip) return null;

                              const existingSlot = activeSchedules.find(
                                s => s.dayOfWeek === day.dayOfWeek && s.startTime === slot.startTime
                              );
                              const blockSpan = mergeInfo?.span || 1;
                              const blockSlots = mergeInfo?.slots && mergeInfo.slots.length > 0 ? mergeInfo.slots : (existingSlot ? [existingSlot] : []);
                              const blockIds = blockSlots.map(s => s.id);
                              const blockEndTime = mergeInfo?.endTime || slot.endTime;

                              const slotGroup = existingSlot ? groups.find(g => g.id === existingSlot.groupId) : null;
                              const slotSubject = existingSlot ? subjects.find(s => s.id === existingSlot.subjectId) : null;
                              const slotTeacher = existingSlot ? teachers.find(t => t.id === existingSlot.teacherId) : null;

                              const isTeacherFilterActive =
                                builderMode === 'by-teacher' &&
                                (teacherMatrixGradeFilter !== 'ALL' || teacherMatrixGroupFilter !== 'ALL');
                              const matchesTeacherGrade =
                                teacherMatrixGradeFilter === 'ALL' ||
                                (slotGroup ? getEffectiveGrade(slotGroup) === teacherMatrixGradeFilter : false);
                              const matchesTeacherGroup =
                                teacherMatrixGroupFilter === 'ALL' || existingSlot?.groupId === teacherMatrixGroupFilter;
                              const isTeacherSlotFilteredOut =
                                isTeacherFilterActive && (!matchesTeacherGrade || !matchesTeacherGroup);
                              const isTeacherSlotHidden =
                                isTeacherSlotFilteredOut && teacherMatrixFilterMode === 'ISOLATE';

                              return (
                                <td
                                  key={day.dayOfWeek}
                                  rowSpan={blockSpan > 1 ? blockSpan : undefined}
                                  onDragOver={(e) => e.preventDefault()}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    const payload = draggedItem || (e.dataTransfer.getData('application/json') ? JSON.parse(e.dataTransfer.getData('application/json')) : null);
                                    if (payload) {
                                      handleAssignToSlot(
                                        day.dayOfWeek,
                                        slot.startTime,
                                        slot.endTime,
                                        payload.groupId,
                                        payload.subjectId,
                                        payload.teacherId
                                      );
                                    }
                                  }}
                                  onClick={() => {
                                    if (selectedItemForClick && (!existingSlot || isTeacherSlotHidden)) {
                                      handleAssignToSlot(
                                        day.dayOfWeek,
                                        slot.startTime,
                                        slot.endTime,
                                        selectedItemForClick.groupId,
                                        selectedItemForClick.subjectId,
                                        selectedItemForClick.teacherId
                                      );
                                    }
                                  }}
                                  style={{
                                    padding: '6px',
                                    borderRight: '1px solid var(--border-subtle)',
                                    height: '62px',
                                    verticalAlign: 'middle',
                                    background: (existingSlot && !isTeacherSlotHidden)
                                      ? 'var(--bg-main)'
                                      : selectedItemForClick
                                        ? 'rgba(79, 70, 229, 0.03)'
                                        : 'transparent',
                                    opacity: (existingSlot && !isTeacherSlotHidden && isTeacherSlotFilteredOut) ? 0.25 : 1,
                                    cursor: selectedItemForClick && (!existingSlot || isTeacherSlotHidden) ? 'pointer' : 'default',
                                    transition: 'background 0.15s ease, opacity 0.2s ease'
                                  }}
                                >
                                  {existingSlot && !isTeacherSlotHidden ? (
                                    <div style={{
                                      background: slotSubject?.color ? `${slotSubject.color}15` : 'rgba(79, 70, 229, 0.12)',
                                      border: `1.5px solid ${slotSubject?.color || '#4f46e5'}`,
                                      borderRadius: '8px',
                                      padding: '8px',
                                      position: 'relative',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      height: '100%'
                                    }}>
                                      <div
                                        className="no-print"
                                        style={{
                                          position: 'absolute',
                                          top: '2px',
                                          right: '2px',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '2px'
                                        }}
                                      >
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDeleteSlots(blockIds);
                                          }}
                                          style={{
                                            background: 'transparent',
                                            border: 'none',
                                            cursor: 'pointer',
                                            color: '#ef4444',
                                            padding: '2px',
                                            opacity: 0.7
                                          }}
                                          title={blockSpan > 1 ? `Quitar las ${blockSpan} lecciones del bloque` : 'Quitar lección'}
                                        >
                                          <Trash2 size={12} />
                                        </button>
                                      </div>

                                      {/* Si es por docente, muestra el Grupo arriba; si es por grupo, muestra la Materia arriba */}
                                      {builderMode === 'by-teacher' ? (
                                        <>
                                          <div style={{
                                            fontWeight: 800,
                                            fontSize: blockSpan > 1 ? '0.88rem' : '0.82rem',
                                            color: 'var(--text-main)',
                                            lineHeight: 1.2
                                          }}>
                                            {slotGroup?.groupName || `Secc. ${slotGroup?.sectionCode || '1'}`}
                                          </div>
                                          <div style={{
                                            fontSize: blockSpan > 1 ? '0.76rem' : '0.7rem',
                                            fontWeight: 700,
                                            color: slotSubject?.color || '#4f46e5',
                                            marginTop: '2px',
                                            whiteSpace: blockSpan > 1 ? 'normal' : 'nowrap',
                                            overflow: blockSpan > 1 ? 'visible' : 'hidden',
                                            textOverflow: 'ellipsis',
                                            maxWidth: blockSpan > 1 ? '100%' : '120px'
                                          }}>
                                            {slotSubject?.name}
                                          </div>
                                        </>
                                      ) : (
                                        <>
                                          <div style={{
                                            fontWeight: 800,
                                            fontSize: blockSpan > 1 ? '0.88rem' : '0.82rem',
                                            color: slotSubject?.color || '#4f46e5',
                                            lineHeight: 1.2
                                          }}>
                                            {slotSubject?.name}
                                          </div>
                                          <div style={{
                                            fontSize: '0.72rem',
                                            fontWeight: 600,
                                            color: 'var(--text-muted)',
                                            marginTop: '2px',
                                            whiteSpace: blockSpan > 1 ? 'normal' : 'nowrap',
                                            overflow: blockSpan > 1 ? 'visible' : 'hidden',
                                            textOverflow: 'ellipsis',
                                            maxWidth: blockSpan > 1 ? '100%' : '120px'
                                          }}>
                                            Prof. {slotTeacher?.name || 'Docente'}
                                          </div>
                                        </>
                                      )}

                                      {blockSpan > 1 && (
                                        <div style={{
                                          fontSize: '0.67rem',
                                          fontWeight: 800,
                                          color: slotSubject?.color || '#4f46e5',
                                          background: 'rgba(255,255,255,0.65)',
                                          borderRadius: '999px',
                                          padding: '1px 8px',
                                          marginTop: '4px'
                                        }}>
                                          {blockSpan} lec. • {slot.startTime}–{blockEndTime}
                                        </div>
                                      )}

                                      {editingClassroomSlotId === existingSlot.id ? (
                                        <div
                                          className="no-print"
                                          onClick={(e) => e.stopPropagation()}
                                          style={{ display: 'flex', alignItems: 'center', gap: '3px', marginTop: '3px', width: '100%' }}
                                        >
                                          <input
                                            type="text"
                                            autoFocus
                                            value={editingClassroomValue}
                                            onChange={(e) => setEditingClassroomValue(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleSaveSlotClassroom(blockIds, editingClassroomValue);
                                              } else if (e.key === 'Escape') {
                                                setEditingClassroomSlotId(null);
                                              }
                                            }}
                                            onBlur={() => handleSaveSlotClassroom(blockIds, editingClassroomValue)}
                                            placeholder="Vacío = sin aula"
                                            style={{
                                              width: '100%',
                                              minWidth: 0,
                                              padding: '2px 5px',
                                              fontSize: '0.68rem',
                                              borderRadius: '4px',
                                              border: '1px solid #4f46e5',
                                              background: 'var(--bg-main)',
                                              color: 'var(--text-main)',
                                              textAlign: 'center',
                                              outline: 'none'
                                            }}
                                          />
                                        </div>
                                      ) : existingSlot.classroom ? (
                                        <div
                                          role="button"
                                          tabIndex={0}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingClassroomSlotId(existingSlot.id);
                                            setEditingClassroomValue(existingSlot.classroom || '');
                                          }}
                                          style={{
                                            fontSize: '0.66rem',
                                            color: 'var(--text-muted)',
                                            marginTop: '2px',
                                            padding: '1px 4px',
                                            borderRadius: '4px',
                                            cursor: 'pointer',
                                            fontWeight: 600
                                          }}
                                          title="Clic para editar o borrar el aula"
                                        >
                                          📍 {existingSlot.classroom}
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          className="no-print"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingClassroomSlotId(existingSlot.id);
                                            setEditingClassroomValue('');
                                          }}
                                          style={{
                                            fontSize: '0.64rem',
                                            color: '#4f46e5',
                                            marginTop: '2px',
                                            background: 'rgba(79, 70, 229, 0.08)',
                                            border: '1px dashed rgba(79, 70, 229, 0.35)',
                                            padding: '1px 6px',
                                            borderRadius: '4px',
                                            cursor: 'pointer',
                                            fontWeight: 700
                                          }}
                                          title="Asignar aula a esta lección (o dejar vacía)"
                                        >
                                          + Aula
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <div style={{
                                      border: '1px dashed var(--border-subtle)',
                                      borderRadius: '6px',
                                      height: '100%',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      color: 'var(--text-muted)',
                                      fontSize: '0.7rem'
                                    }}>
                                      {selectedItemForClick ? (
                                        <>
                                          <span className="no-print" style={{ color: '#4f46e5', fontWeight: 600 }}>+ Asignar</span>
                                          <span className="print-only" style={{ display: 'none', opacity: 0.35 }}>—</span>
                                        </>
                                      ) : (
                                        <span style={{ opacity: 0.4 }}>—</span>
                                      )}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        </React.Fragment>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Editar Horas del Colegio (Global, por Nivel o por Sección) */}
      {isHoursEditorOpen && (
        <ScheduleHoursEditorModal
          institutionId={institutionId}
          institutionName={institutionName}
          initialSlots={effectiveGlobalSlots}
          scheduleSlotsByGrade={effectiveSlotsByGrade}
          institutionGroups={groups.map(g => getGroupWithLocalSlots(g) || g)}
          initialScope={builderMode === 'by-group' ? 'GROUP' : groupGradeFilter !== 'ALL' ? 'GRADE' : 'GLOBAL'}
          initialGrade={
            groupGradeFilter !== 'ALL'
              ? groupGradeFilter
              : selectedGroup
                ? getEffectiveGrade(selectedGroup)
                : undefined
          }
          initialGroupId={selectedGroup?.id}
          onClose={() => setIsHoursEditorOpen(false)}
          onSaved={(payload) => {
            if (payload.scope === 'GLOBAL') {
              setLocalGlobalSlots(payload.slots);
            } else if (payload.scope === 'GRADE' && payload.grade !== undefined) {
              setLocalSlotsByGrade(prev => {
                const next = { ...(prev || scheduleSlotsByGrade || {}) };
                if (payload.clearedOverride) {
                  delete next[payload.grade!];
                } else {
                  next[payload.grade!] = payload.slots;
                }
                return next;
              });
            } else if (payload.scope === 'GROUP' && payload.groupId) {
              setLocalGroupSlotOverrides(prev => ({
                ...prev,
                [payload.groupId!]: payload.clearedOverride ? null : payload.slots
              }));
            }
            if (onDataChanged) onDataChanged();
          }}
        />
      )}
    </div>
  );
};
