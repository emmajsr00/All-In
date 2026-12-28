import React, { useState, useEffect } from 'react';
import {
  Clock,
  Plus,
  Trash2,
  X,
  Check,
  Coffee,
  ArrowUp,
  ArrowDown,
  Sun,
  Sunset,
  Moon,
  RotateCcw,
  Globe,
  GraduationCap,
  Users
} from 'lucide-react';
import type { ScheduleSlotConfig, Group } from '../types';
import { db } from '../db';

export const DEFAULT_MEP_SCHEDULE_SLOTS: ScheduleSlotConfig[] = [
  { id: 'slot-1', label: 'Lección 1', startTime: '07:00', endTime: '07:40' },
  { id: 'slot-2', label: 'Lección 2', startTime: '07:40', endTime: '08:20' },
  { id: 'brk-1', label: 'Receso', startTime: '08:20', endTime: '08:35', isBreak: true },
  { id: 'slot-3', label: 'Lección 3', startTime: '08:35', endTime: '09:15' },
  { id: 'slot-4', label: 'Lección 4', startTime: '09:15', endTime: '09:55' },
  { id: 'brk-2', label: 'Receso', startTime: '09:55', endTime: '10:15', isBreak: true },
  { id: 'slot-5', label: 'Lección 5', startTime: '10:15', endTime: '10:55' },
  { id: 'slot-6', label: 'Lección 6', startTime: '10:55', endTime: '11:35' },
  { id: 'brk-3', label: 'Almuerzo', startTime: '11:35', endTime: '12:15', isBreak: true },
  { id: 'slot-7', label: 'Lección 7', startTime: '12:15', endTime: '12:55' },
  { id: 'slot-8', label: 'Lección 8', startTime: '12:55', endTime: '13:35' },
  { id: 'slot-9', label: 'Lección 9', startTime: '13:35', endTime: '14:15' },
  { id: 'slot-10', label: 'Lección 10', startTime: '14:15', endTime: '14:55' }
];

const VESPERTINO_SLOTS: ScheduleSlotConfig[] = [
  { id: 'v-1', label: 'Lección 1', startTime: '12:30', endTime: '13:10' },
  { id: 'v-2', label: 'Lección 2', startTime: '13:10', endTime: '13:50' },
  { id: 'v-b1', label: 'Receso', startTime: '13:50', endTime: '14:05', isBreak: true },
  { id: 'v-3', label: 'Lección 3', startTime: '14:05', endTime: '14:45' },
  { id: 'v-4', label: 'Lección 4', startTime: '14:45', endTime: '15:25' },
  { id: 'v-b2', label: 'Receso', startTime: '15:25', endTime: '15:40', isBreak: true },
  { id: 'v-5', label: 'Lección 5', startTime: '15:40', endTime: '16:20' },
  { id: 'v-6', label: 'Lección 6', startTime: '16:20', endTime: '17:00' },
  { id: 'v-7', label: 'Lección 7', startTime: '17:00', endTime: '17:40' }
];

const NOCTURNO_SLOTS: ScheduleSlotConfig[] = [
  { id: 'n-1', label: 'Lección 1', startTime: '18:00', endTime: '18:40' },
  { id: 'n-2', label: 'Lección 2', startTime: '18:40', endTime: '19:20' },
  { id: 'n-b1', label: 'Receso', startTime: '19:20', endTime: '19:35', isBreak: true },
  { id: 'n-3', label: 'Lección 3', startTime: '19:35', endTime: '20:15' },
  { id: 'n-4', label: 'Lección 4', startTime: '20:15', endTime: '20:55' },
  { id: 'n-5', label: 'Lección 5', startTime: '20:55', endTime: '21:35' }
];

export function getEffectiveGroupGrade(g: Group): number {
  const match = (g.sectionCode || '').trim().match(/^(\d{1,2})\s*[-_.\s/]/);
  if (match) {
    const n = Number(match[1]);
    if (n >= 1 && n <= 12) return n;
  }
  return g.grade;
}

export function getGradeDisplayName(grade: number): string {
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
}

export function resolveScheduleSlotsForGroup(
  group: Group | undefined,
  globalSlots?: ScheduleSlotConfig[],
  slotsByGrade?: Record<number, ScheduleSlotConfig[]>
): {
  slots: ScheduleSlotConfig[];
  sourceScope: 'GROUP' | 'GRADE' | 'GLOBAL';
  sourceLabel: string;
} {
  if (group?.scheduleSlots && group.scheduleSlots.length > 0) {
    return {
      slots: group.scheduleSlots,
      sourceScope: 'GROUP',
      sourceLabel: `Horas propias de Secc. ${group.sectionCode}`
    };
  }
  if (group) {
    const grd = getEffectiveGroupGrade(group);
    const gradeSlots = slotsByGrade?.[grd];
    if (gradeSlots && gradeSlots.length > 0) {
      return {
        slots: gradeSlots,
        sourceScope: 'GRADE',
        sourceLabel: `Horas de ${getGradeDisplayName(grd)}`
      };
    }
  }
  if (globalSlots && globalSlots.length > 0) {
    return {
      slots: globalSlots,
      sourceScope: 'GLOBAL',
      sourceLabel: 'Horas Globales del Colegio'
    };
  }
  return {
    slots: DEFAULT_MEP_SCHEDULE_SLOTS,
    sourceScope: 'GLOBAL',
    sourceLabel: 'Horario MEP Estándar'
  };
}

/**
 * Combina listas de bloques horarios (por ejemplo, cuando un docente da clases en 7° y 12° con horarios distintos)
 * conservando orden cronológico sin duplicar bloques con la misma hora de inicio.
 */
export function mergeScheduleSlotLists(lists: ScheduleSlotConfig[][]): ScheduleSlotConfig[] {
  const valid = lists.filter(l => l && l.length > 0);
  if (valid.length === 0) return DEFAULT_MEP_SCHEDULE_SLOTS;
  if (valid.length === 1) return valid[0];

  // Si todas las listas tienen exactamente los mismos bloques, devolver la primera intacta
  const sig = (l: ScheduleSlotConfig[]) =>
    l.map(s => `${s.startTime}-${s.endTime}-${s.isBreak ? 'B' : 'L'}`).join('|');
  const firstSig = sig(valid[0]);
  if (valid.every(l => sig(l) === firstSig)) {
    return valid[0];
  }

  // Unir por clave (startTime + isBreak) priorizando lecciones sobre recreos si coinciden
  const byKey = new Map<string, ScheduleSlotConfig>();
  const lessonStartTimes = new Set<string>();
  valid.forEach(list => {
    list.forEach(slot => {
      if (!slot.isBreak) lessonStartTimes.add(slot.startTime);
    });
  });

  valid.forEach(list => {
    list.forEach(slot => {
      // Si en algún nivel esa hora es lección, omitir receso duplicado a la misma hora
      if (slot.isBreak && lessonStartTimes.has(slot.startTime)) return;
      const key = `${slot.startTime}-${slot.isBreak ? 'B' : 'L'}`;
      if (!byKey.has(key)) {
        byKey.set(key, { ...slot });
      }
    });
  });

  return Array.from(byKey.values()).sort((a, b) => {
    const cmp = a.startTime.localeCompare(b.startTime);
    if (cmp !== 0) return cmp;
    return (a.isBreak ? 1 : 0) - (b.isBreak ? 1 : 0);
  });
}

const addMinutes = (timeStr: string, mins: number): string => {
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return '07:40';
  const total = (h * 60 + m + mins) % (24 * 60);
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
};

export type HoursEditorScope = 'GLOBAL' | 'GRADE' | 'GROUP';

interface ScheduleHoursEditorModalProps {
  institutionId: string;
  institutionName: string;
  initialSlots?: ScheduleSlotConfig[];
  scheduleSlotsByGrade?: Record<number, ScheduleSlotConfig[]>;
  institutionGroups: Group[];
  initialScope?: HoursEditorScope;
  initialGrade?: number;
  initialGroupId?: string;
  onClose: () => void;
  onSaved: (payload: {
    scope: HoursEditorScope;
    slots: ScheduleSlotConfig[];
    grade?: number;
    groupId?: string;
    clearedOverride?: boolean;
  }) => void;
}

export const ScheduleHoursEditorModal: React.FC<ScheduleHoursEditorModalProps> = ({
  institutionId,
  institutionName,
  initialSlots,
  scheduleSlotsByGrade,
  institutionGroups,
  initialScope = 'GLOBAL',
  initialGrade,
  initialGroupId,
  onClose,
  onSaved
}) => {
  const availableGrades = Array.from(
    new Set(institutionGroups.map(g => getEffectiveGroupGrade(g)))
  ).sort((a, b) => a - b);

  const sortedGroups = [...institutionGroups].sort((a, b) => {
    const gd = getEffectiveGroupGrade(a) - getEffectiveGroupGrade(b);
    if (gd !== 0) return gd;
    return (a.sectionCode || '').localeCompare(b.sectionCode || '', undefined, { numeric: true });
  });

  const [scope, setScope] = useState<HoursEditorScope>(
    initialScope === 'GRADE' && availableGrades.length === 0
      ? 'GLOBAL'
      : initialScope === 'GROUP' && sortedGroups.length === 0
        ? 'GLOBAL'
        : initialScope
  );
  const [selectedGrade, setSelectedGrade] = useState<number>(
    initialGrade !== undefined && availableGrades.includes(initialGrade)
      ? initialGrade
      : (availableGrades[0] ?? 7)
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    initialGroupId && sortedGroups.some(g => g.id === initialGroupId)
      ? initialGroupId
      : (sortedGroups[0]?.id || '')
  );

  const globalBase =
    initialSlots && initialSlots.length > 0 ? initialSlots : DEFAULT_MEP_SCHEDULE_SLOTS;

  const getSlotsForCurrentTarget = (
    targetScope: HoursEditorScope,
    targetGrade: number,
    targetGroupId: string
  ): { slots: ScheduleSlotConfig[]; hasCustomOverride: boolean; inheritedFrom: string } => {
    if (targetScope === 'GLOBAL') {
      return {
        slots: globalBase.map(s => ({ ...s })),
        hasCustomOverride: Boolean(initialSlots && initialSlots.length > 0),
        inheritedFrom: 'Estándar MEP'
      };
    }
    if (targetScope === 'GRADE') {
      const existing = scheduleSlotsByGrade?.[targetGrade];
      if (existing && existing.length > 0) {
        return {
          slots: existing.map(s => ({ ...s })),
          hasCustomOverride: true,
          inheritedFrom: 'Personalizado para este nivel'
        };
      }
      return {
        slots: globalBase.map(s => ({ ...s })),
        hasCustomOverride: false,
        inheritedFrom: 'Heredado del Horario Global'
      };
    }
    // GROUP
    const grp = sortedGroups.find(g => g.id === targetGroupId);
    if (grp?.scheduleSlots && grp.scheduleSlots.length > 0) {
      return {
        slots: grp.scheduleSlots.map(s => ({ ...s })),
        hasCustomOverride: true,
        inheritedFrom: 'Personalizado para esta sección'
      };
    }
    const grpGrade = grp ? getEffectiveGroupGrade(grp) : targetGrade;
    const gradeBase = scheduleSlotsByGrade?.[grpGrade];
    if (gradeBase && gradeBase.length > 0) {
      return {
        slots: gradeBase.map(s => ({ ...s })),
        hasCustomOverride: false,
        inheritedFrom: `Heredado de ${getGradeDisplayName(grpGrade)}`
      };
    }
    return {
      slots: globalBase.map(s => ({ ...s })),
      hasCustomOverride: false,
      inheritedFrom: 'Heredado del Horario Global'
    };
  };

  const currentMeta = getSlotsForCurrentTarget(scope, selectedGrade, selectedGroupId);
  const [slots, setSlots] = useState<ScheduleSlotConfig[]>(() => currentMeta.slots);
  const [originSlots, setOriginSlots] = useState<ScheduleSlotConfig[]>(() => currentMeta.slots);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const meta = getSlotsForCurrentTarget(scope, selectedGrade, selectedGroupId);
    setSlots(meta.slots);
    setOriginSlots(meta.slots);
  }, [scope, selectedGrade, selectedGroupId]);

  const handleUpdateRow = (index: number, patch: Partial<ScheduleSlotConfig>) => {
    setSlots(prev => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const handleMoveRow = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= slots.length) return;
    setSlots(prev => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleDeleteRow = (index: number) => {
    setSlots(prev => prev.filter((_, i) => i !== index));
  };

  const handleAddLesson = () => {
    const last = slots[slots.length - 1];
    const start = last ? last.endTime : '07:00';
    const end = addMinutes(start, 40);
    const lessonCount = slots.filter(s => !s.isBreak).length + 1;
    setSlots(prev => [
      ...prev,
      {
        id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label: `Lección ${lessonCount}`,
        startTime: start,
        endTime: end,
        isBreak: false
      }
    ]);
  };

  const handleAddBreak = () => {
    const last = slots[slots.length - 1];
    const start = last ? last.endTime : '08:20';
    const end = addMinutes(start, 15);
    setSlots(prev => [
      ...prev,
      {
        id: `brk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label: 'Receso',
        startTime: start,
        endTime: end,
        isBreak: true
      }
    ]);
  };

  const remapAffectedSchedules = async (
    oldSlots: ScheduleSlotConfig[],
    newSlots: ScheduleSlotConfig[],
    affectedGroupIds: Set<string>
  ) => {
    const oldLessonsById = new Map(oldSlots.filter(s => !s.isBreak).map(s => [s.id, s]));
    const timeRemap = new Map<string, { startTime: string; endTime: string }>();
    newSlots
      .filter(s => !s.isBreak)
      .forEach(ns => {
        const old = oldLessonsById.get(ns.id);
        if (old && (old.startTime !== ns.startTime || old.endTime !== ns.endTime)) {
          timeRemap.set(old.startTime, { startTime: ns.startTime, endTime: ns.endTime });
        }
      });

    if (timeRemap.size > 0 && affectedGroupIds.size > 0) {
      const allSchedules = await db.schedules.toArray();
      const toUpdate = allSchedules.filter(
        sch => affectedGroupIds.has(sch.groupId) && timeRemap.has(sch.startTime)
      );
      for (const sch of toUpdate) {
        const mapped = timeRemap.get(sch.startTime)!;
        await db.schedules.update(sch.id, {
          startTime: mapped.startTime,
          endTime: mapped.endTime
        });
      }
    }
  };

  const handleClearOverride = async () => {
    if (scope === 'GLOBAL') return;
    setIsSaving(true);
    try {
      if (scope === 'GRADE') {
        const inst = await db.institutions.get(institutionId);
        const nextByGrade = { ...(inst?.scheduleSlotsByGrade || {}) };
        delete nextByGrade[selectedGrade];
        await db.institutions.update(institutionId, { scheduleSlotsByGrade: nextByGrade });
        onSaved({ scope: 'GRADE', slots: globalBase, grade: selectedGrade, clearedOverride: true });
      } else if (scope === 'GROUP' && selectedGroupId) {
        await db.groups.update(selectedGroupId, { scheduleSlots: undefined });
        onSaved({ scope: 'GROUP', slots: globalBase, groupId: selectedGroupId, clearedOverride: true });
      }
      onClose();
    } catch (err) {
      console.error('Error restableciendo horario personalizado:', err);
      alert('No se pudo restablecer el horario.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    const validSlots = slots.filter(s => s.label.trim() && s.startTime && s.endTime);
    if (validSlots.filter(s => !s.isBreak).length === 0) {
      alert('Debes mantener al menos una lección en el horario.');
      return;
    }

    setIsSaving(true);
    try {
      if (scope === 'GLOBAL') {
        await db.institutions.update(institutionId, { scheduleSlots: validSlots });
        // Solo remapea grupos que heredan Global (sin override propio de grupo ni de nivel)
        const affected = new Set(
          institutionGroups
            .filter(g => {
              if (g.scheduleSlots && g.scheduleSlots.length > 0) return false;
              const grd = getEffectiveGroupGrade(g);
              if (scheduleSlotsByGrade?.[grd] && scheduleSlotsByGrade[grd].length > 0) return false;
              return true;
            })
            .map(g => g.id)
        );
        await remapAffectedSchedules(originSlots, validSlots, affected);
        onSaved({ scope: 'GLOBAL', slots: validSlots });
      } else if (scope === 'GRADE') {
        const inst = await db.institutions.get(institutionId);
        const nextByGrade = {
          ...(inst?.scheduleSlotsByGrade || {}),
          [selectedGrade]: validSlots
        };
        await db.institutions.update(institutionId, { scheduleSlotsByGrade: nextByGrade });
        // Remapea todos los grupos de ese nivel que no tienen override individual de sección
        const affected = new Set(
          institutionGroups
            .filter(
              g =>
                getEffectiveGroupGrade(g) === selectedGrade &&
                (!g.scheduleSlots || g.scheduleSlots.length === 0)
            )
            .map(g => g.id)
        );
        await remapAffectedSchedules(originSlots, validSlots, affected);
        onSaved({ scope: 'GRADE', slots: validSlots, grade: selectedGrade });
      } else if (scope === 'GROUP' && selectedGroupId) {
        await db.groups.update(selectedGroupId, { scheduleSlots: validSlots });
        await remapAffectedSchedules(originSlots, validSlots, new Set([selectedGroupId]));
        onSaved({ scope: 'GROUP', slots: validSlots, groupId: selectedGroupId });
      }

      onClose();
    } catch (err) {
      console.error('Error guardando configuración de horas:', err);
      alert('No se pudo guardar la configuración de horas.');
    } finally {
      setIsSaving(false);
    }
  };

  const selectedGroupObj = sortedGroups.find(g => g.id === selectedGroupId);
  const affectedCountForGrade = institutionGroups.filter(
    g => getEffectiveGroupGrade(g) === selectedGrade
  ).length;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1400,
        padding: '16px'
      }}
      onClick={onClose}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '760px',
          maxHeight: '92vh',
          background: 'var(--bg-main)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '18px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div style={{
          padding: '18px 22px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #4f46e5, #0ea5e9)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <Clock size={19} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                Configurar Horas de Lecciones y Recesos
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Aplica las horas a <strong>todo {institutionName}</strong>, a un <strong>nivel completo</strong> (ej. todos los 10°) o a una <strong>sección específica</strong>.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-sm" style={{ padding: '6px' }}>
            <X size={18} />
          </button>
        </div>

        {/* Selector de Alcance: Global / Por Nivel / Por Sección */}
        <div style={{
          padding: '14px 22px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-main)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginRight: '4px' }}>
              Aplicar a:
            </span>
            <button
              type="button"
              onClick={() => setScope('GLOBAL')}
              className={`btn btn-sm ${scope === 'GLOBAL' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontWeight: 700, fontSize: '0.82rem', padding: '6px 12px', borderRadius: '10px' }}
            >
              <Globe size={14} />
              <span>Global (Todo el Colegio)</span>
            </button>

            {availableGrades.length > 0 && (
              <button
                type="button"
                onClick={() => setScope('GRADE')}
                className={`btn btn-sm ${scope === 'GRADE' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontWeight: 700, fontSize: '0.82rem', padding: '6px 12px', borderRadius: '10px' }}
              >
                <GraduationCap size={14} />
                <span>Por Nivel (ej. Todos los 10°)</span>
              </button>
            )}

            {sortedGroups.length > 0 && (
              <button
                type="button"
                onClick={() => setScope('GROUP')}
                className={`btn btn-sm ${scope === 'GROUP' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontWeight: 700, fontSize: '0.82rem', padding: '6px 12px', borderRadius: '10px' }}
              >
                <Users size={14} />
                <span>Por Sección</span>
              </button>
            )}
          </div>

          {/* Sub-selector de Nivel o Sección */}
          {scope === 'GRADE' && availableGrades.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', background: 'var(--bg-surface)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Nivel:</span>
                {availableGrades.map(grd => {
                  const hasCustom = Boolean(scheduleSlotsByGrade?.[grd]?.length);
                  const isActive = selectedGrade === grd;
                  return (
                    <button
                      key={grd}
                      type="button"
                      onClick={() => setSelectedGrade(grd)}
                      className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ fontSize: '0.8rem', padding: '5px 12px', borderRadius: '20px', fontWeight: 700 }}
                    >
                      {getGradeDisplayName(grd)} {hasCustom ? '★' : ''}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="badge" style={{
                  background: currentMeta.hasCustomOverride ? 'rgba(16, 185, 129, 0.14)' : 'rgba(99, 102, 241, 0.12)',
                  color: currentMeta.hasCustomOverride ? '#059669' : '#4f46e5',
                  fontSize: '0.73rem',
                  fontWeight: 700
                }}>
                  {currentMeta.inheritedFrom} ({affectedCountForGrade} secc.)
                </span>
                {currentMeta.hasCustomOverride && (
                  <button
                    type="button"
                    onClick={handleClearOverride}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.74rem', color: '#ef4444', padding: '4px 8px', fontWeight: 700 }}
                    title="Eliminar horas propias de este nivel y volver a heredar las del colegio"
                  >
                    Usar Global
                  </button>
                )}
              </div>
            </div>
          )}

          {scope === 'GROUP' && sortedGroups.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', background: 'var(--bg-surface)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Sección:</span>
                <select
                  value={selectedGroupId}
                  onChange={e => setSelectedGroupId(e.target.value)}
                  className="input-field"
                  style={{ padding: '7px 12px', fontSize: '0.85rem', fontWeight: 700, minWidth: '220px' }}
                >
                  {sortedGroups.map(g => (
                    <option key={g.id} value={g.id}>
                      Sección {g.sectionCode}{g.groupName ? ` (${g.groupName})` : ''}{g.scheduleSlots?.length ? ' ★ Personalizado' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="badge" style={{
                  background: currentMeta.hasCustomOverride ? 'rgba(16, 185, 129, 0.14)' : 'rgba(99, 102, 241, 0.12)',
                  color: currentMeta.hasCustomOverride ? '#059669' : '#4f46e5',
                  fontSize: '0.73rem',
                  fontWeight: 700
                }}>
                  {currentMeta.inheritedFrom}
                </span>
                {currentMeta.hasCustomOverride && (
                  <button
                    type="button"
                    onClick={handleClearOverride}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.74rem', color: '#ef4444', padding: '4px 8px', fontWeight: 700 }}
                    title="Quitar horas exclusivas de esta sección y heredar del nivel/colegio"
                  >
                    Volver a Heredar
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Plantillas Rápidas */}
        <div style={{
          padding: '10px 22px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-card)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Plantillas rápidas:
          </span>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setSlots(DEFAULT_MEP_SCHEDULE_SLOTS.map(s => ({ ...s })))}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.74rem', fontWeight: 700 }}
            >
              <Sun size={13} color="#f59e0b" />
              <span>Diurno MEP (07:00)</span>
            </button>
            <button
              type="button"
              onClick={() => setSlots(VESPERTINO_SLOTS.map(s => ({ ...s })))}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.74rem', fontWeight: 700 }}
            >
              <Sunset size={13} color="#f97316" />
              <span>Vespertino (12:30)</span>
            </button>
            <button
              type="button"
              onClick={() => setSlots(NOCTURNO_SLOTS.map(s => ({ ...s })))}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.74rem', fontWeight: 700 }}
            >
              <Moon size={13} color="#6366f1" />
              <span>Nocturno / CINDEA (18:00)</span>
            </button>
          </div>
        </div>

        {/* Lista Editable de Bloques */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 22px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {slots.map((slot, idx) => (
            <div
              key={slot.id}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 115px 115px auto auto',
                gap: '8px',
                alignItems: 'center',
                padding: '8px 10px',
                borderRadius: '10px',
                background: slot.isBreak ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-surface)',
                border: slot.isBreak
                  ? '1px dashed rgba(245, 158, 11, 0.45)'
                  : '1px solid var(--border-subtle)'
              }}
            >
              {/* Nombre / Etiqueta */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {slot.isBreak ? (
                  <Coffee size={15} color="#d97706" style={{ flexShrink: 0 }} />
                ) : (
                  <Clock size={14} color="#4f46e5" style={{ flexShrink: 0 }} />
                )}
                <input
                  type="text"
                  value={slot.label}
                  onChange={e => handleUpdateRow(idx, { label: e.target.value })}
                  placeholder={slot.isBreak ? 'Ej. Receso / Almuerzo' : 'Ej. Lección 1'}
                  className="input-field"
                  style={{ width: '100%', padding: '6px 10px', fontSize: '0.82rem', fontWeight: 700 }}
                />
              </div>

              {/* Hora Inicio */}
              <input
                type="time"
                value={slot.startTime}
                onChange={e => handleUpdateRow(idx, { startTime: e.target.value })}
                className="input-field"
                style={{ width: '100%', padding: '6px 8px', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}
                title="Hora de inicio"
              />

              {/* Hora Fin */}
              <input
                type="time"
                value={slot.endTime}
                onChange={e => handleUpdateRow(idx, { endTime: e.target.value })}
                className="input-field"
                style={{ width: '100%', padding: '6px 8px', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}
                title="Hora de finalización"
              />

              {/* Tipo: Lección o Receso */}
              <button
                type="button"
                onClick={() => handleUpdateRow(idx, { isBreak: !slot.isBreak })}
                className="btn btn-secondary btn-sm"
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '5px 8px',
                  color: slot.isBreak ? '#d97706' : '#4f46e5',
                  borderColor: slot.isBreak ? 'rgba(245, 158, 11, 0.4)' : 'var(--border-subtle)'
                }}
                title="Cambiar entre Lección y Receso/Almuerzo"
              >
                {slot.isBreak ? 'Receso' : 'Lección'}
              </button>

              {/* Controles Orden y Eliminar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                <button
                  type="button"
                  onClick={() => handleMoveRow(idx, -1)}
                  disabled={idx === 0}
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '4px', opacity: idx === 0 ? 0.3 : 1 }}
                  title="Subir"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveRow(idx, 1)}
                  disabled={idx === slots.length - 1}
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '4px', opacity: idx === slots.length - 1 ? 0.3 : 1 }}
                  title="Bajar"
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteRow(idx)}
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '4px', color: '#ef4444' }}
                  title="Eliminar fila"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}

          {/* Botones Agregar Lección / Agregar Receso */}
          <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleAddLesson}
              className="btn btn-secondary btn-sm"
              style={{ fontWeight: 700, color: '#4f46e5' }}
            >
              <Plus size={14} />
              <span>+ Agregar Lección</span>
            </button>
            <button
              type="button"
              onClick={handleAddBreak}
              className="btn btn-secondary btn-sm"
              style={{ fontWeight: 700, color: '#d97706' }}
            >
              <Coffee size={14} />
              <span>+ Agregar Receso / Almuerzo</span>
            </button>
            <button
              type="button"
              onClick={() => setSlots(DEFAULT_MEP_SCHEDULE_SLOTS.map(s => ({ ...s })))}
              className="btn btn-ghost btn-sm"
              style={{ marginLeft: 'auto', fontSize: '0.75rem' }}
            >
              <RotateCcw size={13} />
              <span>Restaurar MEP</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          padding: '14px 22px',
          borderTop: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap'
        }}>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            {scope === 'GLOBAL' && 'Se aplicará como horario base a todo el colegio.'}
            {scope === 'GRADE' && `Se aplicará a todas las secciones de ${getGradeDisplayName(selectedGrade)} (${affectedCountForGrade} secc.).`}
            {scope === 'GROUP' && `Se aplicará exclusivamente a la Sección ${selectedGroupObj?.sectionCode || ''}.`}
          </span>
          <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="btn btn-primary btn-sm"
              style={{ fontWeight: 800 }}
            >
              <Check size={15} />
              <span>
                {isSaving
                  ? 'Guardando...'
                  : scope === 'GLOBAL'
                    ? 'Guardar Global'
                    : scope === 'GRADE'
                      ? `Guardar para ${getGradeDisplayName(selectedGrade)}`
                      : `Guardar Secc. ${selectedGroupObj?.sectionCode || ''}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
