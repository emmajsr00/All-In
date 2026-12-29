import React, { useState, useRef } from 'react';
import {
  X,
  Clock,
  Calendar,
  Plus,
  Play,
  MapPin,
  Trash2,
  Filter,
  Users,
  BookOpen,
  Printer,
  Layers,
  GripVertical,
  Info,
  Check,
  AlertCircle,
  Search,
  Lock,
  Settings,
  Download,
  Loader2
} from 'lucide-react';
import type { ScheduleItem, Group, Subject, TeacherAssignment, Institution, ScheduleSlotConfig } from '../types';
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

interface ScheduleModalProps {
  institution: Institution;
  isIndependent: boolean;
  schedules: ScheduleItem[];
  groups: Group[];
  subjects: Subject[];
  assignments: TeacherAssignment[];
  teacherId: string;
  onClose: () => void;
  onStartEvaluatingClass: (assignmentId: string, lessonsCount?: number) => void;
  onRefreshSchedules: () => void;
  onDataChanged?: () => void;
}

const WEEK_DAYS: { dayOfWeek: 1 | 2 | 3 | 4 | 5; label: string; short: string }[] = [
  { dayOfWeek: 1, label: 'Lunes', short: 'LUN' },
  { dayOfWeek: 2, label: 'Martes', short: 'MAR' },
  { dayOfWeek: 3, label: 'Miércoles', short: 'MIÉ' },
  { dayOfWeek: 4, label: 'Jueves', short: 'JUE' },
  { dayOfWeek: 5, label: 'Viernes', short: 'VIE' }
];

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  institution,
  isIndependent,
  schedules,
  groups,
  subjects,
  assignments,
  teacherId,
  onClose,
  onStartEvaluatingClass,
  onRefreshSchedules,
  onDataChanged
}) => {
  const [localGlobalSlots, setLocalGlobalSlots] = useState<ScheduleSlotConfig[] | null>(null);
  const [localSlotsByGrade, setLocalSlotsByGrade] = useState<Record<number, ScheduleSlotConfig[]> | null>(null);
  const [localGroupSlotOverrides, setLocalGroupSlotOverrides] = useState<Record<string, ScheduleSlotConfig[] | null>>({});
  const [isHoursEditorOpen, setIsHoursEditorOpen] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [mergeConsecutive, setMergeConsecutive] = useState(true);
  const scheduleMatrixRef = useRef<HTMLDivElement>(null);

  // Un docente de institución oficial NO puede manipular/eliminar el horario asignado por Dirección.
  // Solo los docentes independientes en su propio espacio o colegios propios pueden editar libremente.
  const canEditSchedule = isIndependent;
  // Paleta izquierda: organizar por Materia o por Sección
  const [paletteMode, setPaletteMode] = useState<'by-group' | 'by-subject'>('by-group');
  const [selectedPaletteGroupId, setSelectedPaletteGroupId] = useState<string>('');
  const [selectedPaletteSubjectId, setSelectedPaletteSubjectId] = useState<string>('');

  // Item seleccionado para arrastrar o hacer clic
  const [selectedItemForClick, setSelectedItemForClick] = useState<{
    groupId: string;
    subjectId: string;
    groupCode: string;
    subjectName: string;
  } | null>(null);

  const [draggedItem, setDraggedItem] = useState<{
    groupId: string;
    subjectId: string;
    groupCode: string;
    subjectName: string;
  } | null>(null);

  const [classroomInput, setClassroomInput] = useState<string>('');
  const [editingClassroomSlotId, setEditingClassroomSlotId] = useState<string | null>(null);
  const [editingClassroomValue, setEditingClassroomValue] = useState<string>('');

  // Filtros de visualización en la matriz semanal
  const [highlightGroupId, setHighlightGroupId] = useState<string>('ALL');
  const [highlightSubjectId, setHighlightSubjectId] = useState<string>('ALL');
  const [filterMode, setFilterMode] = useState<'ISOLATE' | 'DIM'>('ISOLATE');

  // Solo horarios de este docente en la institución activa
  const instGroupIds = new Set(groups.map(g => g.id));
  const mySchedules = schedules.filter(s => s.teacherId === teacherId && instGroupIds.has(s.groupId));

  // Secciones y materias únicas de este docente
  const myGroupIds = Array.from(new Set(assignments.map(a => a.groupId)));
  const myGroups = groups.filter(g => myGroupIds.includes(g.id));

  // Buscador y filtros de Grupo / Sección interactivos en el Horario
  const [sectionSearchQuery, setSectionSearchQuery] = useState('');
  const [sectionGradeFilter, setSectionGradeFilter] = useState<'ALL' | number>('ALL');
  const [paletteSectionSearch, setPaletteSectionSearch] = useState('');

  const getEffectiveGrade = (g: Group): number => {
    const match = (g.sectionCode || '').trim().match(/^(\d{1,2})\s*[-_.\s/]/);
    if (match) {
      const n = Number(match[1]);
      if (n >= 1 && n <= 12) return n;
    }
    return g.grade;
  };

  const effectiveGlobalSlots =
    localGlobalSlots && localGlobalSlots.length > 0
      ? localGlobalSlots
      : institution.scheduleSlots && institution.scheduleSlots.length > 0
        ? institution.scheduleSlots
        : DEFAULT_MEP_SCHEDULE_SLOTS;

  const effectiveSlotsByGrade: Record<number, ScheduleSlotConfig[]> = {
    ...(institution.scheduleSlotsByGrade || {}),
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

  const activeTimeSlots = (() => {
    if (highlightGroupId !== 'ALL') {
      const g = groups.find(grp => grp.id === highlightGroupId);
      return resolveScheduleSlotsForGroup(getGroupWithLocalSlots(g), effectiveGlobalSlots, effectiveSlotsByGrade).slots;
    }
    if (sectionGradeFilter !== 'ALL' && effectiveSlotsByGrade[sectionGradeFilter]?.length) {
      return effectiveSlotsByGrade[sectionGradeFilter];
    }
    const lists = myGroups.map(
      g => resolveScheduleSlotsForGroup(getGroupWithLocalSlots(g), effectiveGlobalSlots, effectiveSlotsByGrade).slots
    );
    return mergeScheduleSlotLists(lists.length > 0 ? lists : [effectiveGlobalSlots]);
  })();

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
          nextItem.groupId === item.groupId &&
          (nextItem.classroom || '').trim() === (item.classroom || '').trim() &&
          Boolean(nextItem.assignedByAdmin) === Boolean(item.assignedByAdmin)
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

  const availableScheduleGrades = Array.from(new Set(myGroups.map(g => getEffectiveGrade(g)))).sort((a, b) => a - b);

  const getGradeShortLabel = (grade: number) => {
    switch (grade) {
      case 1: return '1°';
      case 2: return '2°';
      case 3: return '3°';
      case 4: return '4°';
      case 5: return '5°';
      case 6: return '6°';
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

  const filteredMyGroups = myGroups.filter(g => {
    if (sectionGradeFilter !== 'ALL' && getEffectiveGrade(g) !== sectionGradeFilter) return false;
    if (sectionSearchQuery.trim()) {
      const q = sectionSearchQuery.toLowerCase().trim();
      const codeMatch = g.sectionCode.toLowerCase().includes(q);
      const nameMatch = (g.groupName || '').toLowerCase().includes(q);
      const gradeMatch = getEffectiveGrade(g).toString() === q;
      return codeMatch || nameMatch || gradeMatch;
    }
    return true;
  });

  const mySubjectIds = Array.from(new Set(assignments.map(a => a.subjectId)));
  const mySubjects = subjects.filter(s => mySubjectIds.includes(s.id));

  const activePaletteGroup = myGroups.find(g => g.id === selectedPaletteGroupId) || myGroups[0];
  const activePaletteSubject = mySubjects.find(s => s.id === selectedPaletteSubjectId) || mySubjects[0];

  // Asignar bloque al soltar o hacer clic en una casilla
  const handleAssignToSlot = async (
    dayOfWeek: 1 | 2 | 3 | 4 | 5,
    startTime: string,
    endTime: string,
    groupId: string,
    subjectId: string
  ) => {
    if (!canEditSchedule) return;

    // Si ya existe una lección a esa hora para el docente, verificar que no esté bloqueada por Dirección
    const existing = mySchedules.find(
      s => s.dayOfWeek === dayOfWeek && s.startTime === startTime
    );
    if (existing) {
      if (existing.assignedByAdmin) {
        alert('Este bloque horario fue asignado por la Dirección y no puede modificarse.');
        return;
      }
      await db.schedules.delete(existing.id);
    }

    const matchedAssignment = assignments.find(
      a => a.teacherId === teacherId && a.groupId === groupId && a.subjectId === subjectId
    );
    const resolvedClassroom =
      classroomInput.trim() ||
      matchedAssignment?.classroom?.trim() ||
      undefined;

    const newItem: ScheduleItem = {
      id: `sch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      teacherId,
      groupId,
      subjectId,
      dayOfWeek,
      startTime,
      endTime,
      classroom: resolvedClassroom,
      assignedByAdmin: false
    };

    await db.schedules.add(newItem);
    onRefreshSchedules();
  };

  const handleDeleteSlot = async (scheduleId: string) => {
    if (!canEditSchedule) return;
    const target = mySchedules.find(s => s.id === scheduleId);
    if (target?.assignedByAdmin) {
      alert('Este bloque fue asignado por la Dirección y no puede eliminarse.');
      return;
    }
    await db.schedules.delete(scheduleId);
    onRefreshSchedules();
  };

  const handleDeleteSlots = async (scheduleIds: string[]) => {
    if (!canEditSchedule) return;
    for (const id of scheduleIds) {
      const target = mySchedules.find(s => s.id === id);
      if (target && !target.assignedByAdmin) {
        await db.schedules.delete(id);
      }
    }
    onRefreshSchedules();
  };

  const handleSaveSlotClassroom = async (scheduleIds: string | string[], value: string) => {
    if (!canEditSchedule) return;
    const ids = Array.isArray(scheduleIds) ? scheduleIds : [scheduleIds];
    const cleaned = value.trim() || undefined;
    for (const id of ids) {
      const target = mySchedules.find(s => s.id === id);
      if (target && !target.assignedByAdmin) {
        await db.schedules.update(id, { classroom: cleaned });
      }
    }
    setEditingClassroomSlotId(null);
    onRefreshSchedules();
  };

  const handleClearAll = async () => {
    if (!canEditSchedule) return;
    const editableSchedules = mySchedules.filter(s => !s.assignedByAdmin);
    if (editableSchedules.length === 0) {
      alert('Los bloques asignados por la Dirección están protegidos y no pueden vaciarse.');
      return;
    }
    if (await appConfirm('¿Estás seguro de vaciar tus bloques editables del horario semanal?', { title: 'Vaciar horario', confirmLabel: 'Vaciar', variant: 'danger' })) {
      for (const sch of editableSchedules) {
        await db.schedules.delete(sch.id);
      }
      onRefreshSchedules();
    }
  };

  const handlePrintSchedule = () => {
    if (!scheduleMatrixRef.current) return;
    printElement(scheduleMatrixRef.current, {
      orientation: 'landscape',
      title: `Horario_${institution.name}`,
      fitToSinglePage: true
    });
  };

  const handleDownloadSchedulePDF = async () => {
    if (!scheduleMatrixRef.current) return;
    setIsExportingPDF(true);
    try {
      await downloadElementAsPDF(scheduleMatrixRef.current, {
        filename: `Horario_${institution.name.replace(/\s+/g, '_')}.pdf`,
        orientation: 'landscape',
        format: 'letter',
        marginMm: 6,
        fitToSinglePage: true
      });
    } catch (err) {
      console.error('Error generando PDF de horario:', err);
      alert('No se pudo generar el PDF del horario.');
    } finally {
      setIsExportingPDF(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.8)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 100,
      padding: '16px'
    }}>
      <div className="glass-panel" style={{
        width: '100%',
        maxWidth: '1240px',
        maxHeight: '94vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6)',
        border: '1px solid var(--border-subtle)'
      }}>
        {/* Encabezado Superior */}
        <div style={{
          padding: '14px 18px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          background: 'var(--bg-surface)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '220px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)',
              flexShrink: 0
            }}>
              <Clock size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, lineHeight: 1.2 }}>
                  Horario Semanal • {institution.name}
                </h2>
                <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 800, justifyContent: 'center', textAlign: 'center' }}>
                  {mySchedules.length} lecciones programadas
                </span>
                {!canEditSchedule && (
                  <span
                    className="badge"
                    style={{
                      background: 'rgba(245, 158, 11, 0.16)',
                      color: '#d97706',
                      border: '1px solid rgba(245, 158, 11, 0.35)',
                      fontWeight: 800,
                      justifyContent: 'center',
                      textAlign: 'center'
                    }}
                    title="El horario institucional solo puede ser modificado por la Dirección"
                  >
                    <Lock size={12} style={{ flexShrink: 0 }} />
                    <span>Asignado por Dirección (Solo Lectura)</span>
                  </span>
                )}
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
                {canEditSchedule
                  ? 'Arrastra o haz clic en tus secciones y materias hacia cualquier hora de la matriz, o configura las horas de tu colegio.'
                  : 'Horario oficial asignado por la Dirección. Haz clic en "Eval" en cualquier clase para ir directo a calificar.'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setMergeConsecutive(prev => !prev)}
              className={`btn btn-sm ${mergeConsecutive ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontWeight: 700, whiteSpace: 'nowrap' }}
              title="Agrupar visualmente lecciones seguidas de la misma materia en un solo bloque"
            >
              <Layers size={14} />
              <span>{mergeConsecutive ? 'Agrupado: Sí' : 'Agrupado: No'}</span>
            </button>
            {canEditSchedule && (
              <button
                type="button"
                onClick={() => setIsHoursEditorOpen(true)}
                className="btn btn-secondary btn-sm"
                style={{ borderColor: 'rgba(79, 70, 229, 0.35)', color: '#4f46e5', fontWeight: 700, whiteSpace: 'nowrap' }}
                title="Configurar horas globalmente, por nivel (ej. todos los 10°) o por sección"
              >
                <Settings size={15} />
                <span>Horas</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadSchedulePDF}
              disabled={isExportingPDF}
              className="btn btn-primary btn-sm"
              style={{
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                fontWeight: 700,
                whiteSpace: 'nowrap'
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
              style={{ whiteSpace: 'nowrap', fontWeight: 700 }}
              title="Imprimir horario ajustado a 1 página horizontal"
            >
              <Printer size={15} />
              <span>Imprimir</span>
            </button>
            {canEditSchedule && mySchedules.some(s => !s.assignedByAdmin) && (
              <button
                onClick={handleClearAll}
                className="btn btn-ghost btn-sm"
                style={{ color: '#ef4444', whiteSpace: 'nowrap' }}
                title="Vaciar bloques editables del horario"
              >
                <Trash2 size={15} />
                <span>Vaciar</span>
              </button>
            )}
            <div style={{ width: '1px', height: '24px', background: 'var(--border-subtle)', margin: '0 2px' }} />
            <button
              type="button"
              onClick={onClose}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                color: '#ef4444',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
                transition: 'all 0.15s ease'
              }}
              title="Cerrar horario"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Barra de Filtros de Sección y Materia */}
        <div style={{
          padding: '12px 24px',
          background: 'var(--bg-main)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Filtrar Horario:
              </span>

              {/* Selector de Nivel / Grado */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={16} color="#7c3aed" />
                <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>Nivel:</span>
                <select
                  value={sectionGradeFilter}
                  onChange={(e) => {
                    const val = e.target.value === 'ALL' ? 'ALL' : Number(e.target.value);
                    setSectionGradeFilter(val);
                    setHighlightGroupId('ALL');
                  }}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '10px',
                    border: '1.5px solid var(--border-subtle)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-main)',
                    fontSize: '0.86rem',
                    fontWeight: 700
                  }}
                >
                  <option value="ALL">Todos los Niveles ({availableScheduleGrades.length})</option>
                  {availableScheduleGrades.map(grd => (
                    <option key={grd} value={grd}>
                      {getGradeFullLabel(grd)} ({myGroups.filter(g => getEffectiveGrade(g) === grd).length})
                    </option>
                  ))}
                </select>
              </div>

              {/* Selector de Sección con Buscador Interactivo */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Users size={16} color="#4f46e5" />
                  <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>Sección:</span>
                </div>

                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Search size={15} style={{ position: 'absolute', left: '10px', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={sectionSearchQuery}
                    onChange={(e) => {
                      setSectionSearchQuery(e.target.value);
                      const q = e.target.value.toLowerCase().trim();
                      if (!q) {
                        setHighlightGroupId('ALL');
                        return;
                      }
                      const match = filteredMyGroups.find(g =>
                        g.sectionCode.toLowerCase().includes(q) || (g.groupName || '').toLowerCase().includes(q)
                      );
                      if (match) setHighlightGroupId(match.id);
                    }}
                    placeholder="Buscar sección (ej: 7-1)..."
                    style={{
                      paddingLeft: '32px',
                      paddingRight: sectionSearchQuery ? '28px' : '12px',
                      paddingTop: '8px',
                      paddingBottom: '8px',
                      fontSize: '0.86rem',
                      width: '205px',
                      borderRadius: '10px',
                      border: '1.5px solid var(--border-subtle)',
                      background: 'var(--bg-card)',
                      color: 'var(--text-main)',
                      fontWeight: 600
                    }}
                  />
                  {sectionSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSectionSearchQuery('');
                        setHighlightGroupId('ALL');
                      }}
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
                      <X size={14} />
                    </button>
                  )}
                </div>

                <select
                  value={highlightGroupId}
                  onChange={(e) => setHighlightGroupId(e.target.value)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '10px',
                    border: '1.5px solid var(--border-subtle)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-main)',
                    fontSize: '0.86rem',
                    fontWeight: 700
                  }}
                >
                  <option value="ALL">
                    {sectionGradeFilter === 'ALL'
                      ? `Todas las Secciones (${myGroups.length})`
                      : `Todas de ${getGradeShortLabel(sectionGradeFilter)} (${filteredMyGroups.length})`}
                  </option>
                  {filteredMyGroups.map(g => (
                    <option key={g.id} value={g.id}>
                      Sección {g.sectionCode} {g.groupName ? `(${g.groupName})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Selector de Materia */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <BookOpen size={16} color="#10b981" />
                <select
                  value={highlightSubjectId}
                  onChange={(e) => setHighlightSubjectId(e.target.value)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '10px',
                    border: '1.5px solid var(--border-subtle)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-main)',
                    fontSize: '0.86rem',
                    fontWeight: 700
                  }}
                >
                  <option value="ALL">Todas las Materias ({mySubjects.length})</option>
                  {mySubjects.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Toggle de Modo: Solo Mostrar vs Atenuar */}
              <div style={{
                display: 'flex',
                background: 'var(--bg-surface)',
                padding: '3px',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle)',
                gap: '3px'
              }}>
                <button
                  type="button"
                  onClick={() => setFilterMode('ISOLATE')}
                  className={`btn btn-sm ${filterMode === 'ISOLATE' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: '0.82rem', padding: '6px 12px', fontWeight: 700 }}
                  title="Oculta las lecciones que no coinciden con la sección o materia seleccionada"
                >
                  Solo Selección
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('DIM')}
                  className={`btn btn-sm ${filterMode === 'DIM' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: '0.82rem', padding: '6px 12px', fontWeight: 700 }}
                  title="Mantiene todas las lecciones pero resalta la sección o materia seleccionada"
                >
                  Atenuar Resto
                </button>
              </div>

              {(sectionGradeFilter !== 'ALL' || highlightGroupId !== 'ALL' || highlightSubjectId !== 'ALL' || sectionSearchQuery) && (
                <button
                  onClick={() => {
                    setSectionGradeFilter('ALL');
                    setHighlightGroupId('ALL');
                    setHighlightSubjectId('ALL');
                    setSectionSearchQuery('');
                  }}
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.82rem', padding: '6px 12px', color: '#ef4444', fontWeight: 700 }}
                >
                  Restablecer
                </button>
              )}
            </div>

            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              💡 Clic en cualquier lección colocada para evaluarla de inmediato.
            </div>
          </div>

          {/* Píldoras rápidas de acceso a secciones y filtro por nivel en el Horario */}
          {myGroups.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)', whiteSpace: 'nowrap', marginRight: '4px' }}>
                Filtro rápido:
              </span>
              <button
                type="button"
                onClick={() => {
                  setSectionGradeFilter('ALL');
                  setHighlightGroupId('ALL');
                }}
                className={`btn btn-sm ${sectionGradeFilter === 'ALL' && highlightGroupId === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.82rem', padding: '6px 14px', borderRadius: '999px', whiteSpace: 'nowrap', fontWeight: 700 }}
              >
                Todas ({myGroups.length})
              </button>

              {availableScheduleGrades.length > 0 && availableScheduleGrades.map(grd => {
                const count = myGroups.filter(g => getEffectiveGrade(g) === grd).length;
                const isSelected = sectionGradeFilter === grd;
                return (
                  <button
                    key={`grd-${grd}`}
                    type="button"
                    onClick={() => {
                      const next = isSelected ? 'ALL' : grd;
                      setSectionGradeFilter(next);
                      setHighlightGroupId('ALL');
                    }}
                    className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.82rem', padding: '6px 14px', borderRadius: '999px', whiteSpace: 'nowrap', fontWeight: 700 }}
                  >
                    {getGradeFullLabel(grd)} ({count})
                  </button>
                );
              })}

              <div style={{ width: '1px', height: '18px', background: 'var(--border-subtle)', margin: '0 4px' }} />

              {filteredMyGroups.map(g => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setHighlightGroupId(highlightGroupId === g.id ? 'ALL' : g.id)}
                  className={`btn btn-sm ${highlightGroupId === g.id ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: '0.82rem', padding: '6px 14px', borderRadius: '999px', whiteSpace: 'nowrap', fontWeight: 700 }}
                >
                  Secc. {g.sectionCode}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Cuerpo Principal: Paleta Drag & Drop a la izquierda (solo si puede editar) + Matriz Semanal */}
        <div className="schedule-split-grid" style={{
          display: 'grid',
          gridTemplateColumns: canEditSchedule ? 'minmax(280px, 320px) 1fr' : '1fr',
          gap: '18px',
          padding: '18px 24px',
          overflowY: 'auto',
          flex: 1
        }}>

          {/* PALETA IZQUIERDA: SECCIONES Y MATERIAS ARRASTRABLES (Oculta en horario institucional bloqueado) */}
          {canEditSchedule && (
            <div className="glass-panel" style={{
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              height: 'fit-content',
              background: 'var(--bg-surface)'
            }}>
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Organizar Paleta por:
                </div>
                <div style={{
                  display: 'flex',
                  background: 'var(--bg-main)',
                  padding: '3px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  marginTop: '6px',
                  gap: '2px'
                }}>
                  <button
                    type="button"
                    onClick={() => {
                      setPaletteMode('by-group');
                      setSelectedItemForClick(null);
                    }}
                    className={`btn btn-sm ${paletteMode === 'by-group' ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ flex: 1, fontSize: '0.75rem', padding: '4px 6px' }}
                  >
                    <Users size={13} />
                    <span>Por Sección</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaletteMode('by-subject');
                      setSelectedItemForClick(null);
                    }}
                    className={`btn btn-sm ${paletteMode === 'by-subject' ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ flex: 1, fontSize: '0.75rem', padding: '4px 6px' }}
                  >
                    <BookOpen size={13} />
                    <span>Por Materia</span>
                  </button>
                </div>
              </div>

              {/* CASO 1: ORGANIZAR POR SECCIÓN (Eliges Sección -> Arrastras Materias) */}
              {paletteMode === 'by-group' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      1. Selecciona Sección a Programar:
                    </label>
                    {myGroups.length > 3 && (
                      <input
                        type="text"
                        value={paletteSectionSearch}
                        onChange={(e) => setPaletteSectionSearch(e.target.value)}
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
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '150px', overflowY: 'auto' }}>
                    {myGroups
                      .filter(grp => {
                        if (!paletteSectionSearch.trim()) return true;
                        const q = paletteSectionSearch.toLowerCase().trim();
                        return grp.sectionCode.toLowerCase().includes(q) || (grp.groupName || '').toLowerCase().includes(q);
                      })
                      .map(grp => {
                        const isGrpActive = activePaletteGroup?.id === grp.id;
                        const countForGrp = assignments.filter(a => a.groupId === grp.id && a.teacherId === teacherId).length;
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
                              border: `1.5px solid ${isGrpActive ? '#4f46e5' : 'var(--border-subtle)'}`,
                              background: isGrpActive ? 'rgba(79, 70, 229, 0.1)' : 'var(--bg-main)',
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
                            <span className="badge" style={{ fontSize: '0.68rem' }}>
                              {countForGrp} materias
                            </span>
                          </button>
                        );
                      })}
                  </div>

                  <div style={{ marginTop: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                        2. Materias a impartir:
                      </label>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        Arrastra al horario
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {assignments
                        .filter(a => a.groupId === activePaletteGroup?.id && a.teacherId === teacherId)
                        .map(asg => {
                          const sub = subjects.find(s => s.id === asg.subjectId);
                          const grp = activePaletteGroup;
                          const groupCode = grp?.groupName || `Sección ${grp?.sectionCode || 'N/A'}`;
                          const subjectName = sub?.name || 'Materia';
                          const countScheduled = mySchedules.filter(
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
                                background: isSelected ? 'rgba(79, 70, 229, 0.12)' : 'var(--bg-main)',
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
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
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

              {/* CASO 2: ORGANIZAR POR MATERIA (Eliges Materia -> Arrastras Secciones) */}
              {paletteMode === 'by-subject' && (
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    1. Selecciona Materia a Programar:
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '150px', overflowY: 'auto' }}>
                    {mySubjects.map(sub => {
                      const isSubActive = activePaletteSubject?.id === sub.id;
                      const countForSub = assignments.filter(a => a.subjectId === sub.id && a.teacherId === teacherId).length;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setSelectedPaletteSubjectId(sub.id);
                            setSelectedItemForClick(null);
                          }}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            border: `1.5px solid ${isSubActive ? sub.color || '#4f46e5' : 'var(--border-subtle)'}`,
                            background: isSubActive ? 'rgba(79, 70, 229, 0.1)' : 'var(--bg-main)',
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
                          <span className="badge" style={{ fontSize: '0.68rem' }}>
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
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        Arrastra al horario
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {assignments
                        .filter(a => a.subjectId === activePaletteSubject?.id && a.teacherId === teacherId)
                        .map(asg => {
                          const grp = groups.find(g => g.id === asg.groupId);
                          const sub = activePaletteSubject;
                          const groupCode = grp?.groupName || `Sección ${grp?.sectionCode || 'N/A'}`;
                          const subjectName = sub?.name || 'Materia';
                          const countScheduled = mySchedules.filter(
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
                                background: isSelected ? 'rgba(79, 70, 229, 0.12)' : 'var(--bg-main)',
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
                                  <div style={{ fontSize: '0.7rem', color: sub?.color || '#4f46e5', fontWeight: 600 }}>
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

              {/* Aula opcional para sobrescribir */}
              <div style={{ marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Sobrescribir Aula (opcional):
                </label>
                <input
                  type="text"
                  placeholder="Vacío = usa el aula asignada a la materia"
                  value={classroomInput}
                  onChange={(e) => setClassroomInput(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-main)',
                    fontSize: '0.8rem'
                  }}
                />
              </div>

              {/* Tip interactivo */}
              <div style={{
                background: 'rgba(79, 70, 229, 0.06)',
                padding: '10px',
                borderRadius: '8px',
                border: '1px solid rgba(79, 70, 229, 0.15)',
                fontSize: '0.72rem',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '6px'
              }}>
                <Info size={14} color="#6366f1" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  <strong>Atajo:</strong> Puedes arrastrar cada tarjeta a una celda del horario o hacer clic en ella y luego tocar la casilla para fijarla.
                </span>
              </div>
            </div>
          )}

          {/* MATRIZ SEMANAL INTERACTIVA (LUNES A VIERNES) */}
          <div
            ref={scheduleMatrixRef}
            className="glass-panel"
            style={{
              padding: '20px',
              overflowX: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid var(--border-subtle)', paddingBottom: '10px', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '50px',
                  height: '50px',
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
                    src={institution.logoUrl || DEMO_LOGO_BASE64}
                    alt={`Logo ${institution.name}`}
                    onError={(e) => { (e.target as HTMLImageElement).src = DEMO_LOGO_BASE64; }}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Ministerio de Educación Pública • Ciclo Lectivo 2026{institution.circuit ? ` • Circuito ${institution.circuit}` : ''}
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: '#4f46e5', lineHeight: 1.2, marginTop: '1px' }}>
                    {institution.name}
                  </div>
                  <h3 style={{ fontSize: '1.08rem', fontWeight: 900, margin: '2px 0 0 0' }}>
                    Horario Semanal de Lecciones
                  </h3>
                </div>
              </div>
              <span className="badge" style={{ background: '#4f46e5', color: 'white', fontWeight: 800 }}>
                {mySchedules.length} Lecciones Semanales
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'center',
                fontSize: '0.8rem'
              }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface)', borderBottom: '2px solid var(--border-subtle)' }}>
                    <th style={{ padding: '8px 6px', width: '105px', textAlign: 'center' }}>Hora / Bloque</th>
                    {WEEK_DAYS.map(day => (
                      <th key={day.dayOfWeek} style={{ padding: '8px 6px', width: '18%' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{day.label}</div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{day.short}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const isSlotVisible = (s: ScheduleItem | undefined): ScheduleItem | undefined => {
                      if (!s) return undefined;
                      const hasAnyFilter =
                        sectionGradeFilter !== 'ALL' ||
                        highlightGroupId !== 'ALL' ||
                        highlightSubjectId !== 'ALL';
                      if (!hasAnyFilter) return s;
                      const grp = groups.find(g => g.id === s.groupId);
                      const isGradeMatch =
                        sectionGradeFilter === 'ALL' ||
                        (grp ? getEffectiveGrade(grp) === sectionGradeFilter : false);
                      const isGroupMatch = highlightGroupId === 'ALL' || s.groupId === highlightGroupId;
                      const isSubjectMatch = highlightSubjectId === 'ALL' || s.subjectId === highlightSubjectId;
                      const isFilteredOut = !(isGradeMatch && isGroupMatch && isSubjectMatch);
                      if (isFilteredOut && filterMode === 'ISOLATE') return undefined;
                      return s;
                    };

                    const mergeByDay = new Map<number, Map<number, MergedCellInfo>>();
                    WEEK_DAYS.forEach(d => {
                      mergeByDay.set(
                        d.dayOfWeek,
                        buildMergeMap(slotCfg =>
                          isSlotVisible(
                            mySchedules.find(s => s.dayOfWeek === d.dayOfWeek && s.startTime === slotCfg.startTime)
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
                                padding: '4px',
                                textAlign: 'center',
                                fontSize: '0.7rem',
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
                            {/* Columna de Hora */}
                            <td style={{
                              padding: '8px 6px',
                              background: 'var(--bg-surface)',
                              borderRight: '1px solid var(--border-subtle)',
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.75rem'
                            }}>
                              <div style={{ fontWeight: 800, color: 'var(--text-main)' }}>{slot.label}</div>
                              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                                {slot.startTime} - {slot.endTime}
                              </div>
                            </td>

                            {/* Columnas para cada día Lunes - Viernes */}
                            {WEEK_DAYS.map(day => {
                              const mergeInfo = mergeByDay.get(day.dayOfWeek)?.get(rowIdx);
                              if (mergeInfo?.skip) return null;

                              const existingSlot = mySchedules.find(
                                s => s.dayOfWeek === day.dayOfWeek && s.startTime === slot.startTime
                              );
                              const blockSpan = mergeInfo?.span || 1;
                              const blockSlots = mergeInfo?.slots && mergeInfo.slots.length > 0 ? mergeInfo.slots : (existingSlot ? [existingSlot] : []);
                              const blockIds = blockSlots.map(s => s.id);
                              const blockEndTime = mergeInfo?.endTime || slot.endTime;

                              const slotGroup = existingSlot ? groups.find(g => g.id === existingSlot.groupId) : null;
                              const slotSubject = existingSlot ? subjects.find(s => s.id === existingSlot.subjectId) : null;
                              const asg = existingSlot ? assignments.find(a => a.groupId === existingSlot.groupId && a.subjectId === existingSlot.subjectId) : null;

                              // Comprobar si coincide con los filtros de Nivel, Sección y Materia
                              const hasAnyFilter =
                                sectionGradeFilter !== 'ALL' ||
                                highlightGroupId !== 'ALL' ||
                                highlightSubjectId !== 'ALL';
                              const isGradeMatch =
                                sectionGradeFilter === 'ALL' ||
                                (slotGroup ? getEffectiveGrade(slotGroup) === sectionGradeFilter : false);
                              const isGroupMatch = highlightGroupId === 'ALL' || existingSlot?.groupId === highlightGroupId;
                              const isSubjectMatch = highlightSubjectId === 'ALL' || existingSlot?.subjectId === highlightSubjectId;
                              const isHighlighted = isGradeMatch && isGroupMatch && isSubjectMatch;
                              const isFilteredOut = hasAnyFilter && !isHighlighted;
                              const isHiddenByFilter = isFilteredOut && filterMode === 'ISOLATE';

                              const isSlotLocked = !canEditSchedule || !!existingSlot?.assignedByAdmin;

                              return (
                                <td
                                  key={day.dayOfWeek}
                                  rowSpan={blockSpan > 1 ? blockSpan : undefined}
                                  onDragOver={(e) => {
                                    if (canEditSchedule && !existingSlot?.assignedByAdmin) e.preventDefault();
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    if (!canEditSchedule || existingSlot?.assignedByAdmin) return;
                                    const payload = draggedItem || (e.dataTransfer.getData('application/json') ? JSON.parse(e.dataTransfer.getData('application/json')) : null);
                                    if (payload) {
                                      handleAssignToSlot(
                                        day.dayOfWeek,
                                        slot.startTime,
                                        slot.endTime,
                                        payload.groupId,
                                        payload.subjectId
                                      );
                                    }
                                  }}
                                  onClick={() => {
                                    if (canEditSchedule && selectedItemForClick && (!existingSlot || isHiddenByFilter)) {
                                      handleAssignToSlot(
                                        day.dayOfWeek,
                                        slot.startTime,
                                        slot.endTime,
                                        selectedItemForClick.groupId,
                                        selectedItemForClick.subjectId
                                      );
                                    }
                                  }}
                                  style={{
                                    padding: '5px',
                                    borderRight: '1px solid var(--border-subtle)',
                                    height: '62px',
                                    verticalAlign: 'middle',
                                    background: (existingSlot && !isHiddenByFilter)
                                      ? (isHighlighted ? 'var(--bg-main)' : 'rgba(0,0,0,0.05)')
                                      : (canEditSchedule && selectedItemForClick)
                                        ? 'rgba(79, 70, 229, 0.04)'
                                        : 'transparent',
                                    opacity: (existingSlot && !isHiddenByFilter && isFilteredOut) ? 0.3 : 1,
                                    cursor: (canEditSchedule && selectedItemForClick && (!existingSlot || isHiddenByFilter)) ? 'pointer' : 'default',
                                    transition: 'background 0.15s ease, opacity 0.2s ease'
                                  }}
                                >
                                  {existingSlot && !isHiddenByFilter ? (
                                    <div style={{
                                      background: slotSubject?.color ? `${slotSubject.color}15` : 'rgba(79, 70, 229, 0.12)',
                                      border: `1.5px solid ${slotSubject?.color || '#4f46e5'}`,
                                      borderRadius: '8px',
                                      padding: '6px',
                                      position: 'relative',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      height: '100%'
                                    }}>
                                      {/* Quitar lección (solo editable) o Candado si fue asignado por Dirección */}
                                      {isSlotLocked ? (
                                        <span
                                          className="no-print"
                                          style={{
                                            position: 'absolute',
                                            top: '3px',
                                            right: '4px',
                                            color: '#d97706',
                                            opacity: 0.85,
                                            display: 'inline-flex'
                                          }}
                                          title="Horario asignado por Dirección — protegido contra edición"
                                        >
                                          <Lock size={11} />
                                        </span>
                                      ) : (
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
                                            <Trash2 size={11} />
                                          </button>
                                        </div>
                                      )}

                                      {/* Botón Evaluar Rápido */}
                                      {asg && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onStartEvaluatingClass(asg.id, blockSpan);
                                            onClose();
                                          }}
                                          className="no-print"
                                          style={{
                                            position: 'absolute',
                                            top: '2px',
                                            left: '2px',
                                            background: 'rgba(79, 70, 229, 0.9)',
                                            border: 'none',
                                            borderRadius: '4px',
                                            cursor: 'pointer',
                                            color: 'white',
                                            padding: '2px 4px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '2px',
                                            fontSize: '0.62rem',
                                            fontWeight: 700
                                          }}
                                          title="Evaluar esta clase ahora"
                                        >
                                          <Play size={8} /> Eval
                                        </button>
                                      )}

                                      <div style={{
                                        fontWeight: 800,
                                        fontSize: blockSpan > 1 ? '0.86rem' : '0.8rem',
                                        color: 'var(--text-main)',
                                        lineHeight: 1.15,
                                        marginTop: '6px'
                                      }}>
                                        {slotGroup?.groupName || `Secc. ${slotGroup?.sectionCode || '1'}`}
                                      </div>

                                      <div style={{
                                        fontSize: blockSpan > 1 ? '0.74rem' : '0.68rem',
                                        fontWeight: 700,
                                        color: slotSubject?.color || '#4f46e5',
                                        marginTop: '2px',
                                        whiteSpace: blockSpan > 1 ? 'normal' : 'nowrap',
                                        overflow: blockSpan > 1 ? 'visible' : 'hidden',
                                        textOverflow: 'ellipsis',
                                        maxWidth: blockSpan > 1 ? '100%' : '110px'
                                      }}>
                                        {slotSubject?.name}
                                      </div>

                                      {blockSpan > 1 && (
                                        <div style={{
                                          fontSize: '0.64rem',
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

                                      {canEditSchedule && !existingSlot.assignedByAdmin && editingClassroomSlotId === existingSlot.id ? (
                                        <div
                                          className="no-print"
                                          onClick={(e) => e.stopPropagation()}
                                          style={{ display: 'flex', alignItems: 'center', marginTop: '2px', width: '100%' }}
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
                                              padding: '2px 4px',
                                              fontSize: '0.65rem',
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
                                        canEditSchedule && !existingSlot.assignedByAdmin ? (
                                          <div
                                            role="button"
                                            tabIndex={0}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setEditingClassroomSlotId(existingSlot.id);
                                              setEditingClassroomValue(existingSlot.classroom || '');
                                            }}
                                            style={{
                                              fontSize: '0.62rem',
                                              color: 'var(--text-muted)',
                                              marginTop: '1px',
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
                                          <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '1px' }}>
                                            📍 {existingSlot.classroom}
                                          </div>
                                        )
                                      ) : canEditSchedule && !existingSlot.assignedByAdmin ? (
                                        <button
                                          type="button"
                                          className="no-print"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingClassroomSlotId(existingSlot.id);
                                            setEditingClassroomValue('');
                                          }}
                                          style={{
                                            fontSize: '0.6rem',
                                            color: '#4f46e5',
                                            marginTop: '2px',
                                            background: 'rgba(79, 70, 229, 0.08)',
                                            border: '1px dashed rgba(79, 70, 229, 0.35)',
                                            padding: '1px 5px',
                                            borderRadius: '4px',
                                            cursor: 'pointer',
                                            fontWeight: 700
                                          }}
                                          title="Asignar aula a esta lección (o dejar vacía)"
                                        >
                                          + Aula
                                        </button>
                                      ) : null}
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
                                      fontSize: '0.68rem'
                                    }}>
                                      {selectedItemForClick ? (
                                        <>
                                          <span className="no-print" style={{ color: '#4f46e5', fontWeight: 600 }}>+ Asignar</span>
                                          <span className="print-only" style={{ display: 'none', opacity: 0.35 }}>—</span>
                                        </>
                                      ) : (
                                        <span style={{ opacity: 0.35 }}>—</span>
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

        {/* Footer */}
        <div style={{
          padding: '12px 24px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--bg-surface)'
        }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Total de <strong>{mySchedules.length}</strong> lecciones en tu horario semanal
          </div>
          <button onClick={onClose} className="btn btn-secondary">
            Cerrar
          </button>
        </div>
      </div>

      {/* Modal de Configuración de Horas (Solo si el docente puede editar este colegio) */}
      {canEditSchedule && isHoursEditorOpen && (
        <ScheduleHoursEditorModal
          institutionId={institution.id}
          institutionName={institution.name}
          initialSlots={effectiveGlobalSlots}
          scheduleSlotsByGrade={effectiveSlotsByGrade}
          institutionGroups={groups.map(g => getGroupWithLocalSlots(g) || g)}
          initialScope={highlightGroupId !== 'ALL' ? 'GROUP' : sectionGradeFilter !== 'ALL' ? 'GRADE' : 'GLOBAL'}
          initialGrade={sectionGradeFilter !== 'ALL' ? sectionGradeFilter : undefined}
          initialGroupId={highlightGroupId !== 'ALL' ? highlightGroupId : undefined}
          onClose={() => setIsHoursEditorOpen(false)}
          onSaved={(payload) => {
            if (payload.scope === 'GLOBAL') {
              setLocalGlobalSlots(payload.slots);
            } else if (payload.scope === 'GRADE' && payload.grade !== undefined) {
              setLocalSlotsByGrade(prev => {
                const next = { ...(prev || institution.scheduleSlotsByGrade || {}) };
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
            onRefreshSchedules();
            if (onDataChanged) onDataChanged();
          }}
        />
      )}
    </div>
  );
};
