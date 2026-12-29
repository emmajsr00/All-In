import type { Table } from 'dexie';
import { supabase, isSupabaseConfigured } from './supabase';
import { queueTableAuditEvent, flushPendingAuditLogs } from './auditLogger';
import type { AllInDatabase } from '../db';
import type { OfflineSyncQueueRecord } from '../types';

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
    columns: ['id', 'assignment_id', 'student_id', 'period_id', 'project_id', 'project_number', 'percentage_earned', 'points_earned', 'advance_grades'],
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

const SPEC_BY_DEXIE = new Map<DexieTableName, TableSpec>(TABLE_SPECS.map(s => [s.dexie, s]));
const LEGACY_LOCALSTORAGE_KEY = 'allin_offline_sync_queue_v1';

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

export interface SyncStatusSnapshot {
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedAt: string | null;
}

let dbRef: AllInDatabase | null = null;
let isApplyingRemoteSync = false;
let hooksAttached = false;
let migratedLegacyStorage = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let isFlushing = false;
let cachedPendingCount = 0;
let lastSyncedAt: string | null = null;
const statusListeners = new Set<(state: SyncStatusSnapshot) => void>();
let onCloudRefreshCallback: (() => void) | null = null;

export function setOnCloudRefreshCallback(cb: (() => void) | null): void {
  onCloudRefreshCallback = cb;
}

export function getSyncStatus(): SyncStatusSnapshot {
  return {
    pendingCount: cachedPendingCount,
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
  void refreshPendingCount();
  return () => {
    statusListeners.delete(listener);
  };
}

async function refreshPendingCount(): Promise<number> {
  if (!dbRef) return cachedPendingCount;
  try {
    cachedPendingCount = await dbRef.offlineSyncQueue.count();
    emitSyncStatus();
    return cachedPendingCount;
  } catch {
    return cachedPendingCount;
  }
}

/**
 * Migra una sola vez cualquier cola offline vieja que hubiera quedado en localStorage
 * hacia la tabla IndexedDB offlineSyncQueue (sin límite de 5MB).
 */
async function migrateLegacyLocalStorageQueue(): Promise<void> {
  if (migratedLegacyStorage || !dbRef || typeof window === 'undefined') return;
  migratedLegacyStorage = true;
  try {
    const raw = localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Array<{
      type: 'upsert' | 'delete';
      dexie: DexieTableName;
      id: string;
      row?: Record<string, unknown>;
    }>;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const records: OfflineSyncQueueRecord[] = [];
      const now = Date.now();
      for (const item of parsed) {
        const spec = SPEC_BY_DEXIE.get(item.dexie);
        if (!spec || !item.id) continue;
        records.push({
          key: `${spec.supabase}::${item.id}`,
          type: item.type,
          dexieTable: spec.dexie,
          supabaseTable: spec.supabase,
          order: spec.order,
          recordId: item.id,
          row: item.row,
          updatedAt: now
        });
      }
      if (records.length > 0) {
        await dbRef.offlineSyncQueue.bulkPut(records);
      }
    }
    localStorage.removeItem(LEGACY_LOCALSTORAGE_KEY);
    await refreshPendingCount();
  } catch {
    // Silencioso
  }
}

async function drainSyncQueue(): Promise<boolean> {
  if (!dbRef || !supabase || isFlushing) return false;
  await migrateLegacyLocalStorageQueue();

  const totalPending = await dbRef.offlineSyncQueue.count();
  cachedPendingCount = totalPending;
  if (totalPending === 0) {
    emitSyncStatus();
    return true;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitSyncStatus();
    return false;
  }

  isFlushing = true;
  emitSyncStatus();

  let allSucceeded = true;

  try {
    while (true) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        allSucceeded = false;
        break;
      }

      const ops = await dbRef.offlineSyncQueue.toArray();
      if (ops.length === 0) break;

      const upserts = ops.filter(o => o.type === 'upsert').sort((a, b) => a.order - b.order);
      const deletes = ops.filter(o => o.type === 'delete').sort((a, b) => b.order - a.order);

      const succeededKeys: string[] = [];
      let hitNetworkError = false;

      // Agrupar upserts por tabla en orden Padre -> Hijo
      const upsertsByTable = new Map<string, OfflineSyncQueueRecord[]>();
      for (const op of upserts) {
        if (!op.row) {
          succeededKeys.push(op.key);
          continue;
        }
        const arr = upsertsByTable.get(op.supabaseTable) || [];
        arr.push(op);
        upsertsByTable.set(op.supabaseTable, arr);
      }

      for (const [tableName, tableOps] of upsertsByTable.entries()) {
        if (hitNetworkError) break;
        try {
          const rows = tableOps.map(o => o.row!);
          const { error } = await supabase.from(tableName).upsert(rows, { onConflict: 'id' });
          if (error) {
            if (/fetch|network|offline/i.test(error.message)) {
              hitNetworkError = true;
              allSucceeded = false;
            } else {
              console.error(`[Supabase Sync] Error en upsert de ${tableName}:`, error.message, rows);
              // Error lógico/esquema: evitar bucle infinito quitando el item defectuoso tras loguear
              succeededKeys.push(...tableOps.map(o => o.key));
            }
          } else {
            succeededKeys.push(...tableOps.map(o => o.key));
          }
        } catch {
          hitNetworkError = true;
          allSucceeded = false;
        }
      }

      // Ejecutar deletes en orden Hijo -> Padre
      const deletesByTable = new Map<string, OfflineSyncQueueRecord[]>();
      for (const op of deletes) {
        const arr = deletesByTable.get(op.supabaseTable) || [];
        arr.push(op);
        deletesByTable.set(op.supabaseTable, arr);
      }

      for (const [tableName, tableOps] of deletesByTable.entries()) {
        if (hitNetworkError) break;
        try {
          const ids = tableOps.map(o => o.recordId);
          const { error } = await supabase.from(tableName).delete().in('id', ids);
          if (error) {
            if (/fetch|network|offline/i.test(error.message)) {
              hitNetworkError = true;
              allSucceeded = false;
            } else {
              console.error(`[Supabase Sync] Error en delete de ${tableName}:`, error.message, ids);
              succeededKeys.push(...tableOps.map(o => o.key));
            }
          } else {
            succeededKeys.push(...tableOps.map(o => o.key));
          }
        } catch {
          hitNetworkError = true;
          allSucceeded = false;
        }
      }

      // Eliminar solo las claves que NO fueron modificadas de nuevo mientras subían
      if (succeededKeys.length > 0) {
        const snapshotUpdatedAt = new Map(ops.map(o => [o.key, o.updatedAt]));
        const latestRows = await dbRef.offlineSyncQueue.bulkGet(succeededKeys);
        const keysToRemove: string[] = [];
        latestRows.forEach((row, idx) => {
          const key = succeededKeys[idx];
          if (row && row.updatedAt === snapshotUpdatedAt.get(key)) {
            keysToRemove.push(key);
          }
        });
        if (keysToRemove.length > 0) {
          await dbRef.offlineSyncQueue.bulkDelete(keysToRemove);
          lastSyncedAt = new Date().toISOString();
        }
      }

      if (hitNetworkError) break;

      const remaining = await dbRef.offlineSyncQueue.count();
      if (remaining === 0) break;
    }
  } finally {
    isFlushing = false;
    await refreshPendingCount();
    if (cachedPendingCount > 0 && (typeof navigator === 'undefined' || navigator.onLine) && allSucceeded) {
      scheduleFlush();
    }
  }

  return allSucceeded && cachedPendingCount === 0;
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void drainSyncQueue();
  }, 150);
}

function enqueueSyncOp(record: OfflineSyncQueueRecord) {
  if (!dbRef || !isSupabaseConfigured || !supabase || isApplyingRemoteSync) return;
  void dbRef.offlineSyncQueue
    .put(record)
    .then(() => refreshPendingCount())
    .then(() => scheduleFlush())
    .catch(err => console.error('[Supabase Sync] Error guardando en cola offline IndexedDB:', err));
}

export async function flushPendingSync(): Promise<boolean> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  return drainSyncQueue();
}

/**
 * Sincronización bidireccional completa (Subir cambios offline + Subir auditoría offline +
 * Descargar cambios recientes de otros usuarios + Refrescar pantalla sin F5).
 */
export async function syncNowWithCloud(database?: AllInDatabase): Promise<boolean> {
  const targetDb = database || dbRef;
  if (!targetDb || !isSupabaseConfigured || !supabase) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitSyncStatus();
    return false;
  }

  const pushedCleanly = await flushPendingSync();
  await flushPendingAuditLogs();

  if (!pushedCleanly) return false;

  const pulled = await pullAllFromSupabase(targetDb);
  if (pulled) {
    lastSyncedAt = new Date().toISOString();
    emitSyncStatus();
    if (onCloudRefreshCallback) {
      onCloudRefreshCallback();
    }
  }
  return pulled;
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    // Al volver internet: sube cambios locales pendientes, sube auditoría offline y refresca novedades de otros usuarios
    void syncNowWithCloud();
  });
  window.addEventListener('offline', () => {
    emitSyncStatus();
  });
}

/**
 * Conecta hooks automáticos en todas las tablas de Dexie para sincronizar cada creación,
 * edición y eliminación hacia Supabase con respaldo persistente en IndexedDB.
 */
export function attachSupabaseSyncHooks(database: AllInDatabase): void {
  dbRef = database;
  if (hooksAttached) return;
  hooksAttached = true;

  void migrateLegacyLocalStorageQueue().then(() => refreshPendingCount());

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
          key: `${spec.supabase}::${id}`,
          type: 'upsert',
          dexieTable: spec.dexie,
          supabaseTable: spec.supabase,
          order: spec.order,
          recordId: id,
          row: toSupabaseRow(spec, snapshot),
          updatedAt: Date.now()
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
          key: `${spec.supabase}::${id}`,
          type: 'upsert',
          dexieTable: spec.dexie,
          supabaseTable: spec.supabase,
          order: spec.order,
          recordId: id,
          row: toSupabaseRow(spec, merged),
          updatedAt: Date.now()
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
          key: `${spec.supabase}::${id}`,
          type: 'delete',
          dexieTable: spec.dexie,
          supabaseTable: spec.supabase,
          order: spec.order,
          recordId: id,
          updatedAt: Date.now()
        });
      });
    });
  }
}

/**
 * Descarga todas las tablas desde Supabase e hidrata la caché local de Dexie.
 * Si no hay conexión o quedan cambios offline sin poder subir, protege los datos locales.
 */
export async function pullAllFromSupabase(database: AllInDatabase): Promise<boolean> {
  dbRef = database;
  if (!isSupabaseConfigured || !supabase) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

  await migrateLegacyLocalStorageQueue();

  // Subir primero cualquier cambio offline pendiente antes de hidratar desde la nube
  const pushedCleanly = await flushPendingSync();
  const remaining = await database.offlineSyncQueue.count();
  if (!pushedCleanly || remaining > 0) return false;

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
