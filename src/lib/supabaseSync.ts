import type { Table } from 'dexie';
import { supabase, isSupabaseConfigured } from './supabase';
import { queueTableAuditEvent } from './auditLogger';
import type { AllInDatabase } from '../db';

type DexieTableName =
  | 'institutions'
  | 'users'
  | 'groups'
  | 'subjects'
  | 'assignments'
  | 'students'
  | 'evaluationConfigs'
  | 'indicators'
  | 'classSessions'
  | 'sessionDetails'
  | 'taskGrades'
  | 'examGrades'
  | 'projectGrades'
  | 'portfolioGrades'
  | 'schedules'
  | 'conductIncidents'
  | 'parentAlerts';

interface TableSpec {
  dexie: DexieTableName;
  supabase: string;
  order: number;
  columns: string[];
  nullableFks: string[];
  numericCols?: string[];
}

// Orden estricto Padre -> Hijo para respetar llaves foráneas en Postgres
const TABLE_SPECS: TableSpec[] = [
  {
    dexie: 'institutions',
    supabase: 'institutions',
    order: 1,
    columns: [
      'id', 'name', 'code', 'type', 'circuit', 'regional_direction',
      'logo_url', 'phone', 'email', 'address', 'owner_teacher_id',
      'schedule_slots', 'schedule_slots_by_grade', 'alert_rules', 'created_at'
    ],
    nullableFks: []
  },
  {
    dexie: 'users',
    supabase: 'users',
    order: 2,
    columns: [
      'id', 'name', 'email', 'password', 'role', 'institution_id',
      'institution_ids', 'title', 'default_classroom', 'avatar_url',
      'id_number', 'phone', 'emergency_contact_name', 'emergency_contact_phone',
      'emergency_contact_relation', 'membership_status', 'membership_plan',
      'membership_expires_at'
    ],
    nullableFks: ['institution_id']
  },
  {
    dexie: 'groups',
    supabase: 'groups',
    order: 3,
    columns: [
      'id', 'institution_id', 'institution_name', 'grade', 'section_code',
      'group_name', 'year', 'specialty', 'guide_teacher_id', 'schedule_slots'
    ],
    nullableFks: ['guide_teacher_id'],
    numericCols: ['grade', 'year']
  },
  {
    dexie: 'subjects',
    supabase: 'subjects',
    order: 4,
    columns: ['id', 'institution_id', 'name', 'code', 'color', 'teacher_id'],
    nullableFks: ['teacher_id']
  },
  {
    dexie: 'assignments',
    supabase: 'teacher_assignments',
    order: 5,
    columns: ['id', 'teacher_id', 'group_id', 'subject_id', 'classroom', 'is_guia'],
    nullableFks: []
  },
  {
    dexie: 'students',
    supabase: 'students',
    order: 6,
    columns: [
      'id', 'group_id', 'id_number', 'first_name', 'first_last_name',
      'second_last_name', 'student_email', 'accommodation', 'parent_contact',
      'guardian_name', 'guardian_relation', 'guardian_email', 'status', 'transfer_reason'
    ],
    nullableFks: []
  },
  {
    dexie: 'evaluationConfigs',
    supabase: 'evaluation_configs',
    order: 7,
    columns: [
      'id', 'assignment_id', 'period_id', 'passing_grade', 'period_weight',
      'periods', 'recovery_grades', 'rubrics', 'task_definitions',
      'exam_definitions', 'project_definitions'
    ],
    nullableFks: [],
    numericCols: ['passing_grade', 'period_weight']
  },
  {
    dexie: 'indicators',
    supabase: 'learning_indicators',
    order: 8,
    columns: [
      'id', 'assignment_id', 'code', 'skill_area', 'description',
      'initial_level_desc', 'intermediate_level_desc', 'advanced_level_desc'
    ],
    nullableFks: []
  },
  {
    dexie: 'classSessions',
    supabase: 'class_sessions',
    order: 9,
    columns: ['id', 'assignment_id', 'period_id', 'date', 'lessons_count', 'topic', 'indicator_id'],
    nullableFks: ['indicator_id'],
    numericCols: ['lessons_count']
  },
  {
    dexie: 'sessionDetails',
    supabase: 'session_student_details',
    order: 10,
    columns: [
      'id', 'session_id', 'student_id', 'attendance', 'cotidiano_level',
      'justification_reason', 'justification_date', 'justification_expires_at', 'observation'
    ],
    nullableFks: [],
    numericCols: ['cotidiano_level']
  },
  {
    dexie: 'taskGrades',
    supabase: 'task_grades',
    order: 11,
    columns: ['id', 'assignment_id', 'student_id', 'period_id', 'task_id', 'task_number', 'percentage_earned', 'points_earned'],
    nullableFks: [],
    numericCols: ['task_number', 'percentage_earned', 'points_earned']
  },
  {
    dexie: 'examGrades',
    supabase: 'exam_grades',
    order: 12,
    columns: ['id', 'assignment_id', 'student_id', 'period_id', 'exam_id', 'exam_number', 'percentage_earned', 'points_earned'],
    nullableFks: [],
    numericCols: ['exam_number', 'percentage_earned', 'points_earned']
  },
  {
    dexie: 'projectGrades',
    supabase: 'project_grades',
    order: 13,
    columns: ['id', 'assignment_id', 'student_id', 'period_id', 'project_id', 'project_number', 'percentage_earned', 'points_earned'],
    nullableFks: [],
    numericCols: ['project_number', 'percentage_earned', 'points_earned']
  },
  {
    dexie: 'portfolioGrades',
    supabase: 'portfolio_grades',
    order: 14,
    columns: ['id', 'assignment_id', 'student_id', 'period_id', 'percentage_earned', 'points_earned'],
    nullableFks: [],
    numericCols: ['percentage_earned', 'points_earned']
  },
  {
    dexie: 'schedules',
    supabase: 'schedules',
    order: 15,
    columns: ['id', 'teacher_id', 'group_id', 'subject_id', 'day_of_week', 'start_time', 'end_time', 'classroom', 'assigned_by_admin'],
    nullableFks: [],
    numericCols: ['day_of_week']
  },
  {
    dexie: 'conductIncidents',
    supabase: 'conduct_incidents',
    order: 16,
    columns: [
      'id', 'student_id', 'group_id', 'teacher_id', 'teacher_name',
      'subject_id', 'subject_name', 'period_id', 'date', 'fault_level',
      'points_deducted', 'description', 'corrective_action',
      'notified_guardian', 'signed_commitment'
    ],
    nullableFks: ['teacher_id', 'subject_id'],
    numericCols: ['points_deducted']
  },
  {
    dexie: 'parentAlerts',
    supabase: 'parent_alerts',
    order: 17,
    columns: [
      'id', 'institution_id', 'student_id', 'group_id', 'subject_id',
      'created_by_user_id', 'created_by_name', 'sender_email', 'cc_email',
      'category', 'priority', 'status', 'title', 'message',
      'guardian_name', 'guardian_contact', 'guardian_email',
      'sent_via', 'created_at', 'sent_at', 'acknowledged_at'
    ],
    nullableFks: ['subject_id', 'created_by_user_id']
  }
];

const camelToSnake = (key: string): string =>
  key.replace(/([A-Z])/g, '_$1').toLowerCase();

const snakeToCamel = (key: string): string =>
  key.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());

function toSupabaseRow(spec: TableSpec, obj: Record<string, unknown>): Record<string, unknown> {
  const allowed = new Set(spec.columns);
  const nullableFks = new Set(spec.nullableFks);
  const out: Record<string, unknown> = {};

  for (const [k, rawVal] of Object.entries(obj)) {
    const snake = camelToSnake(k);
    if (!allowed.has(snake)) continue;
    if (rawVal === undefined) continue;
    if (nullableFks.has(snake) && (rawVal === '' || rawVal === null)) {
      out[snake] = null;
      continue;
    }
    out[snake] = rawVal;
  }

  return out;
}

function fromSupabaseRow(spec: TableSpec, row: Record<string, unknown>): Record<string, unknown> {
  const allowed = new Set(spec.columns);
  const numericSet = new Set(spec.numericCols || []);
  const out: Record<string, unknown> = {};

  for (const [k, rawVal] of Object.entries(row)) {
    if (!allowed.has(k)) continue;
    const camel = snakeToCamel(k);
    if (rawVal === null || rawVal === undefined) {
      if (spec.dexie === 'users' && k === 'institution_id') {
        out[camel] = '';
      }
      continue;
    }
    if (numericSet.has(k) && typeof rawVal === 'string') {
      const parsed = Number(rawVal);
      out[camel] = Number.isNaN(parsed) ? rawVal : parsed;
    } else {
      out[camel] = rawVal;
    }
  }

  return out;
}

// Aplica modificaciones estilo Dexie (incluye claves con puntos ej. "a.b") sobre un objeto clonado
function applyDexieMods(
  baseObj: Record<string, unknown>,
  mods: Record<string, unknown>
): Record<string, unknown> {
  const clone: Record<string, unknown> = { ...baseObj };
  for (const [keyPath, value] of Object.entries(mods)) {
    if (!keyPath.includes('.')) {
      if (value === undefined) {
        delete clone[keyPath];
      } else {
        clone[keyPath] = value;
      }
    } else {
      const parts = keyPath.split('.');
      let cursor: Record<string, unknown> = clone;
      for (let i = 0; i < parts.length - 1; i++) {
        const p = parts[i];
        const next = cursor[p];
        cursor[p] = next && typeof next === 'object' ? { ...(next as Record<string, unknown>) } : {};
        cursor = cursor[p] as Record<string, unknown>;
      }
      cursor[parts[parts.length - 1]] = value;
    }
  }
  return clone;
}

interface SyncOp {
  type: 'upsert' | 'delete';
  spec: TableSpec;
  id: string;
  row?: Record<string, unknown>;
}

interface SerializedSyncOp {
  type: 'upsert' | 'delete';
  dexie: DexieTableName;
  id: string;
  row?: Record<string, unknown>;
}

export interface SyncStatusSnapshot {
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedAt: string | null;
}

const OFFLINE_QUEUE_STORAGE_KEY = 'allin_offline_sync_queue_v1';
const SPEC_BY_DEXIE = new Map<DexieTableName, TableSpec>(TABLE_SPECS.map(s => [s.dexie, s]));

let isApplyingRemoteSync = false;
let hooksAttached = false;
let syncQueue: SyncOp[] = loadPersistedQueue();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let isFlushing = false;
let lastSyncedAt: string | null = null;
const statusListeners = new Set<(state: SyncStatusSnapshot) => void>();

function loadPersistedQueue(): SyncOp[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SerializedSyncOp[];
    if (!Array.isArray(parsed)) return [];
    const restored: SyncOp[] = [];
    for (const item of parsed) {
      const spec = SPEC_BY_DEXIE.get(item.dexie);
      if (!spec || !item.id) continue;
      restored.push({
        type: item.type,
        spec,
        id: item.id,
        row: item.row
      });
    }
    return restored;
  } catch {
    return [];
  }
}

function persistSyncQueue(): void {
  if (typeof window === 'undefined') return;
  try {
    if (syncQueue.length === 0) {
      localStorage.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
    } else {
      const serialized: SerializedSyncOp[] = syncQueue.map(op => ({
        type: op.type,
        dexie: op.spec.dexie,
        id: op.id,
        row: op.row
      }));
      localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(serialized));
    }
  } catch {
    // Ignorar si excede cuota de localStorage
  }
}

function getDeduplicatedPendingCount(): number {
  const keys = new Set<string>();
  for (const op of syncQueue) {
    keys.add(`${op.spec.supabase}::${op.id}`);
  }
  return keys.size;
}

export function getSyncStatus(): SyncStatusSnapshot {
  return {
    pendingCount: getDeduplicatedPendingCount(),
    isSyncing: isFlushing,
    lastSyncedAt
  };
}

function emitSyncStatus(): void {
  const snap = getSyncStatus();
  statusListeners.forEach(fn => {
    try {
      fn(snap);
    } catch {
      // Ignorar errores en listeners de UI
    }
  });
}

export function subscribeSyncStatus(listener: (state: SyncStatusSnapshot) => void): () => void {
  statusListeners.add(listener);
  listener(getSyncStatus());
  return () => {
    statusListeners.delete(listener);
  };
}

async function drainSyncQueue(): Promise<void> {
  if (!supabase || isFlushing || syncQueue.length === 0) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitSyncStatus();
    return;
  }
  isFlushing = true;
  emitSyncStatus();

  try {
    while (syncQueue.length > 0) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) break;

      // Tomar lote actual y deduplicar por (tabla, id) manteniendo la operación más reciente
      const batch = syncQueue.splice(0, syncQueue.length);
      const dedupMap = new Map<string, SyncOp>();
      for (const op of batch) {
        dedupMap.set(`${op.spec.supabase}::${op.id}`, op);
      }

      const ops = Array.from(dedupMap.values());
      const upserts = ops.filter(o => o.type === 'upsert').sort((a, b) => a.spec.order - b.spec.order);
      const deletes = ops.filter(o => o.type === 'delete').sort((a, b) => b.spec.order - a.spec.order);

      const failedOps: SyncOp[] = [];
      let hitNetworkError = false;

      // Agrupar upserts consecutivos de la misma tabla en una sola llamada de red
      const upsertsByTable = new Map<string, SyncOp[]>();
      for (const op of upserts) {
        if (!op.row) continue;
        const arr = upsertsByTable.get(op.spec.supabase) || [];
        arr.push(op);
        upsertsByTable.set(op.spec.supabase, arr);
      }

      for (const [tableName, tableOps] of upsertsByTable.entries()) {
        if (hitNetworkError) {
          failedOps.push(...tableOps);
          continue;
        }
        try {
          const rows = tableOps.map(o => o.row!);
          const { error } = await supabase.from(tableName).upsert(rows, { onConflict: 'id' });
          if (error) {
            if (/fetch|network|offline/i.test(error.message)) {
              hitNetworkError = true;
              failedOps.push(...tableOps);
            } else {
              console.error(`[Supabase Sync] Error en upsert de ${tableName}:`, error.message, rows);
            }
          }
        } catch {
          hitNetworkError = true;
          failedOps.push(...tableOps);
        }
      }

      // Ejecutar deletes en orden hijo -> padre
      const deletesByTable = new Map<string, SyncOp[]>();
      for (const op of deletes) {
        const arr = deletesByTable.get(op.spec.supabase) || [];
        arr.push(op);
        deletesByTable.set(op.spec.supabase, arr);
      }

      for (const [tableName, tableOps] of deletesByTable.entries()) {
        if (hitNetworkError) {
          failedOps.push(...tableOps);
          continue;
        }
        try {
          const ids = tableOps.map(o => o.id);
          const { error } = await supabase.from(tableName).delete().in('id', ids);
          if (error) {
            if (/fetch|network|offline/i.test(error.message)) {
              hitNetworkError = true;
              failedOps.push(...tableOps);
            } else {
              console.error(`[Supabase Sync] Error en delete de ${tableName}:`, error.message, ids);
            }
          }
        } catch {
          hitNetworkError = true;
          failedOps.push(...tableOps);
        }
      }

      if (failedOps.length > 0) {
        // Re-encolar al frente y persistir para sobrevivir recargas o cierres sin internet
        syncQueue = [...failedOps, ...syncQueue];
        persistSyncQueue();
        break;
      } else {
        persistSyncQueue();
        lastSyncedAt = new Date().toISOString();
      }
    }
  } finally {
    isFlushing = false;
    persistSyncQueue();
    emitSyncStatus();
    if (syncQueue.length > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
      scheduleFlush();
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void drainSyncQueue();
  });
  window.addEventListener('offline', () => {
    emitSyncStatus();
  });
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void drainSyncQueue();
  }, 120);
}

function enqueueSyncOp(op: SyncOp) {
  if (!isSupabaseConfigured || !supabase || isApplyingRemoteSync) return;
  syncQueue.push(op);
  persistSyncQueue();
  emitSyncStatus();
  scheduleFlush();
}

export async function flushPendingSync(): Promise<void> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  await drainSyncQueue();
}

/**
 * Conecta hooks automáticos en todas las tablas de Dexie para sincronizar cada creación,
 * edición y eliminación hacia Supabase en segundo plano sin alterar los componentes React.
 */
export function attachSupabaseSyncHooks(database: AllInDatabase): void {
  if (hooksAttached) return;
  hooksAttached = true;

  for (const spec of TABLE_SPECS) {
    const table = database[spec.dexie] as unknown as Table<Record<string, unknown>, string>;

    table.hook('creating', function (primKey, obj, trans) {
      if (isApplyingRemoteSync) return;
      const snapshot = { ...obj };
      if (!snapshot.id && primKey) snapshot.id = String(primKey);
      trans.on('complete', () => {
        const id = String(snapshot.id || primKey || '');
        if (!id) return;
        queueTableAuditEvent(spec.dexie, 'CREATE', snapshot);
        enqueueSyncOp({
          type: 'upsert',
          spec,
          id,
          row: toSupabaseRow(spec, snapshot)
        });
      });
    });

    table.hook('updating', function (mods, primKey, obj, trans) {
      if (isApplyingRemoteSync) return;
      const merged = applyDexieMods(obj, mods as Record<string, unknown>);
      const id = String(merged.id || primKey || '');
      trans.on('complete', () => {
        if (!id) return;
        queueTableAuditEvent(spec.dexie, 'UPDATE', merged);
        enqueueSyncOp({
          type: 'upsert',
          spec,
          id,
          row: toSupabaseRow(spec, merged)
        });
      });
    });

    table.hook('deleting', function (primKey, obj, trans) {
      if (isApplyingRemoteSync) return;
      const id = String(primKey || '');
      const snapshot = obj ? { ...obj } : undefined;
      trans.on('complete', () => {
        if (!id) return;
        queueTableAuditEvent(spec.dexie, 'DELETE', snapshot);
        enqueueSyncOp({
          type: 'delete',
          spec,
          id
        });
      });
    });
  }
}

/**
 * Descarga todas las tablas desde Supabase e hidrata la caché local de Dexie.
 * Si no hay conexión o Supabase no está configurado, mantiene los datos locales (Offline-First).
 */
export async function pullAllFromSupabase(database: AllInDatabase): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

  // Asegurar que no queden escrituras locales pendientes antes de hidratar desde la nube
  await flushPendingSync();

  // Si aún quedaron cambios locales sin poder subir (ej. internet inestable), no sobreescribir Dexie
  if (syncQueue.length > 0) return false;

  try {
    const results = await Promise.all(
      TABLE_SPECS.map(async spec => {
        const { data, error } = await supabase!.from(spec.supabase).select('*');
        if (error) {
          throw new Error(`Tabla ${spec.supabase}: ${error.message}`);
        }
        return {
          spec,
          rows: (data || []).map(r => fromSupabaseRow(spec, r as Record<string, unknown>))
        };
      })
    );

    isApplyingRemoteSync = true;
    try {
      const dexieTables = TABLE_SPECS.map(
        s => database[s.dexie] as unknown as Table<Record<string, unknown>, string>
      );
      await database.transaction('rw', dexieTables, async () => {
        for (const { spec, rows } of results) {
          const table = database[spec.dexie] as unknown as Table<Record<string, unknown>, string>;
          await table.clear();
          if (rows.length > 0) {
            await table.bulkPut(rows);
          }
        }
      });
    } finally {
      isApplyingRemoteSync = false;
    }

    return true;
  } catch (err) {
    console.warn('[Supabase Sync] No se pudo sincronizar desde la nube, usando caché local:', err);
    return false;
  }
}
