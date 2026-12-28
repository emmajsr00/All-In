import type { ScheduleItem } from '../types';

export interface GroupedScheduleBlock {
  id: string;
  teacherId: string;
  groupId: string;
  subjectId: string;
  dayOfWeek: 1 | 2 | 3 | 4 | 5;
  startTime: string;
  endTime: string;
  lessonsCount: number;
  classroom?: string;
  slots: ScheduleItem[];
}

/**
 * Agrupa lecciones consecutivas de un mismo día que pertenecen a la misma sección y materia
 * en un solo bloque evaluable (ej. 4 lecciones seguidas de la misma materia -> 1 sola tarjeta de 4 lecciones).
 * Solo separa en bloques distintos si hay otra materia o sección diferente en medio.
 */
export function groupDaySchedulesIntoBlocks(daySchedules: ScheduleItem[]): GroupedScheduleBlock[] {
  const sorted = [...daySchedules].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const blocks: GroupedScheduleBlock[] = [];

  for (const sch of sorted) {
    const prev = blocks[blocks.length - 1];
    if (
      prev &&
      prev.teacherId === sch.teacherId &&
      prev.groupId === sch.groupId &&
      prev.subjectId === sch.subjectId
    ) {
      prev.endTime = sch.endTime > prev.endTime ? sch.endTime : prev.endTime;
      prev.lessonsCount += 1;
      prev.slots.push(sch);
      if (!prev.classroom && sch.classroom) {
        prev.classroom = sch.classroom;
      }
    } else {
      blocks.push({
        id: sch.id,
        teacherId: sch.teacherId,
        groupId: sch.groupId,
        subjectId: sch.subjectId,
        dayOfWeek: sch.dayOfWeek,
        startTime: sch.startTime,
        endTime: sch.endTime,
        lessonsCount: 1,
        classroom: sch.classroom,
        slots: [sch]
      });
    }
  }

  return blocks;
}

/**
 * Busca el bloque agrupado que corresponde a la hora actual ("HH:MM").
 */
export function findCurrentActiveBlock(
  blocks: GroupedScheduleBlock[],
  currentTimeHHMM: string
): GroupedScheduleBlock | null {
  return (
    blocks.find(b => currentTimeHHMM >= b.startTime && currentTimeHHMM <= b.endTime) || null
  );
}
