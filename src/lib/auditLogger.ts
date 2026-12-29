import type { AuditActionType, AuditLogEntry, Institution, User } from '../types';
import type { AllInDatabase } from '../db';
import { supabase, isSupabaseConfigured } from './supabase';

interface ActorContext {
  userId?: string;
  userName: string;
  userEmail?: string;
  userRole: string;
  institutionId?: string;
  institutionName?: string;
}

let currentActor: ActorContext | null = null;
let auditDbRef: AllInDatabase | null = null;
const localFallbackLogs: AuditLogEntry[] = [];
const MAX_LOCAL_FALLBACK = 150;
let isFlushingAudit = false;

export function attachAuditQueueDatabase(database: AllInDatabase): void {
  auditDbRef = database;
}

export function setAuditActorContext(user: User | null, institution?: Institution | null): void {
  if (!user) {
    currentActor = null;
    return;
  }
  currentActor = {
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    userRole: user.role,
    institutionId: institution && institution.id !== 'inst-default' ? institution.id : (user.institutionId || undefined),
    institutionName: institution && institution.id !== 'inst-default' ? institution.name : undefined
  };
}

const ENTITY_LABELS: Record<string, string> = {
  institutions: 'Institución',
  users: 'Usuario',
  groups: 'Sección',
  subjects: 'Materia',
  assignments: 'Asignación',
  students: 'Estudiante',
  evaluationConfigs: 'Evaluación MEP',
  indicators: 'Indicador',
  classSessions: 'Sesión de Clase',
  sessionDetails: 'Asistencia / Cotidiano',
  taskGrades: 'Tareas',
  examGrades: 'Exámenes',
  projectGrades: 'Proyectos',
  portfolioGrades: 'Portafolio',
  schedules: 'Horario',
  conductIncidents: 'Conducta',
  parentAlerts: 'Alerta a Padres'
};

function describeObjectBriefly(dexieTable: string, obj?: Record<string, unknown>): string {
  if (!obj) return '';
  switch (dexieTable) {
    case 'institutions':
      return String(obj.name || obj.code || '');
    case 'users':
      return `${obj.name || ''}${obj.role ? ` (${obj.role})` : ''}`.trim();
    case 'groups':
      return obj.sectionCode ? `Sección ${obj.sectionCode}` : String(obj.groupName || '');
    case 'subjects':
      return String(obj.name || obj.code || '');
    case 'students':
      return `${obj.firstLastName || ''} ${obj.secondLastName || ''} ${obj.firstName || ''}`.replace(/\s+/g, ' ').trim();
    case 'classSessions':
      return `${obj.date || ''}${obj.topic ? ` — ${String(obj.topic).slice(0, 45)}` : ''}`.trim();
    case 'schedules':
      return obj.startTime ? `Bloque ${obj.startTime}-${obj.endTime}` : '';
    case 'conductIncidents':
      return `${obj.faultLevel || ''} (${obj.date || ''})`.trim();
    case 'parentAlerts':
      return String(obj.title || obj.category || '').slice(0, 60);
    case 'indicators':
      return String(obj.code || obj.description || '').slice(0, 50);
    default:
      return '';
  }
}

function toAuditRow(entry: AuditLogEntry) {
  return {
    id: entry.id,
    created_at: entry.createdAt,
    user_id: entry.userId || null,
    user_name: entry.userName,
    user_email: entry.userEmail || null,
    user_role: entry.userRole,
    institution_id: entry.institutionId || null,
    institution_name: entry.institutionName || null,
    action: entry.action,
    entity: entry.entity,
    summary: entry.summary
  };
}

async function saveAuditOffline(entry: AuditLogEntry): Promise<void> {
  if (!auditDbRef) return;
  try {
    await auditDbRef.offlineAuditQueue.put(entry);
  } catch {
    // Silencioso
  }
}

/**
 * Sube a Supabase todos los eventos de consola que se registraron mientras el usuario estuvo sin internet.
 */
export async function flushPendingAuditLogs(): Promise<number> {
  if (!auditDbRef || !isSupabaseConfigured || !supabase || isFlushingAudit) return 0;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;

  isFlushingAudit = true;
  try {
    const queued = await auditDbRef.offlineAuditQueue.orderBy('createdAt').toArray();
    if (queued.length === 0) return 0;

    const rows = queued.map(toAuditRow);
    const { error } = await supabase.from('audit_logs').upsert(rows, { onConflict: 'id' });
    if (error) {
      return 0;
    }

    await auditDbRef.offlineAuditQueue.bulkDelete(queued.map(q => q.id));
    return queued.length;
  } catch {
    return 0;
  } finally {
    isFlushingAudit = false;
  }
}

export async function logAuditEvent(params: {
  action: AuditActionType;
  entity: string;
  summary: string;
  actorOverride?: Partial<ActorContext>;
}): Promise<void> {
  const actor = params.actorOverride?.userName
    ? {
        userId: params.actorOverride.userId,
        userName: params.actorOverride.userName,
        userEmail: params.actorOverride.userEmail,
        userRole: params.actorOverride.userRole || 'USER',
        institutionId: params.actorOverride.institutionId,
        institutionName: params.actorOverride.institutionName
      }
    : currentActor;

  if (!actor) return;

  const entry: AuditLogEntry = {
    id: `alog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    userId: actor.userId,
    userName: actor.userName,
    userEmail: actor.userEmail,
    userRole: actor.userRole,
    institutionId: actor.institutionId,
    institutionName: actor.institutionName,
    action: params.action,
    entity: params.entity,
    summary: params.summary.slice(0, 180)
  };

  localFallbackLogs.unshift(entry);
  if (localFallbackLogs.length > MAX_LOCAL_FALLBACK) {
    localFallbackLogs.length = MAX_LOCAL_FALLBACK;
  }

  if (!isSupabaseConfigured || !supabase) return;

  // Si estamos sin internet, guardar directamente en IndexedDB para subir al reconectar
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await saveAuditOffline(entry);
    return;
  }

  try {
    const { error } = await supabase.from('audit_logs').insert(toAuditRow(entry));
    if (error) {
      await saveAuditOffline(entry);
    }
  } catch {
    await saveAuditOffline(entry);
  }
}

interface PendingAuditBatch {
  dexieTable: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  count: number;
  firstSample?: Record<string, unknown>;
  timer: ReturnType<typeof setTimeout>;
}

const pendingBatches = new Map<string, PendingAuditBatch>();

/**
 * Agrupa operaciones masivas ocurridas en una ventana de 650 ms (por ejemplo, guardar
 * 30 asistencias o importar 25 alumnos) en un único registro compacto para ahorrar espacio.
 */
export function queueTableAuditEvent(
  dexieTable: string,
  action: 'CREATE' | 'UPDATE' | 'DELETE',
  sampleObj?: Record<string, unknown>
): void {
  if (!currentActor) return;
  const key = `${dexieTable}::${action}`;
  const existing = pendingBatches.get(key);

  if (existing) {
    existing.count += 1;
    clearTimeout(existing.timer);
    existing.timer = setTimeout(() => flushAuditBatch(key), 650);
    return;
  }

  const timer = setTimeout(() => flushAuditBatch(key), 650);
  pendingBatches.set(key, {
    dexieTable,
    action,
    count: 1,
    firstSample: sampleObj,
    timer
  });
}

function flushAuditBatch(key: string): void {
  const batch = pendingBatches.get(key);
  if (!batch) return;
  pendingBatches.delete(key);

  const entityLabel = ENTITY_LABELS[batch.dexieTable] || batch.dexieTable;
  const verb =
    batch.action === 'CREATE'
      ? 'Creó'
      : batch.action === 'UPDATE'
      ? 'Actualizó'
      : 'Eliminó';

  let summary = '';
  if (batch.count > 1) {
    summary = `${verb} ${batch.count} registros de ${entityLabel}`;
  } else {
    const detail = describeObjectBriefly(batch.dexieTable, batch.firstSample);
    summary = detail ? `${verb} ${entityLabel}: ${detail}` : `${verb} ${entityLabel}`;
  }

  void logAuditEvent({
    action: batch.action,
    entity: entityLabel,
    summary
  });
}

export async function fetchAuditLogs(limit = 300): Promise<AuditLogEntry[]> {
  // Intentar subir primero cualquier log que se haya generado sin internet
  if (typeof navigator === 'undefined' || navigator.onLine) {
    await flushPendingAuditLogs();
  }

  const offlinePending = auditDbRef
    ? await auditDbRef.offlineAuditQueue.orderBy('createdAt').reverse().toArray()
    : [];

  if (!isSupabaseConfigured || !supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    const merged = new Map<string, AuditLogEntry>();
    for (const item of [...offlinePending, ...localFallbackLogs]) {
      merged.set(item.id, item);
    }
    return Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error || !data) {
    console.warn('[AuditLogger] Error consultando bitácora:', error?.message);
    return [...offlinePending, ...localFallbackLogs];
  }

  const remote = data.map(row => ({
    id: String(row.id),
    createdAt: String(row.created_at),
    userId: row.user_id || undefined,
    userName: String(row.user_name || 'Sistema'),
    userEmail: row.user_email || undefined,
    userRole: String(row.user_role || 'USER'),
    institutionId: row.institution_id || undefined,
    institutionName: row.institution_name || undefined,
    action: row.action as AuditActionType,
    entity: String(row.entity || ''),
    summary: String(row.summary || '')
  }));

  if (offlinePending.length === 0) return remote;
  const dedup = new Map<string, AuditLogEntry>();
  for (const item of [...offlinePending, ...remote]) {
    dedup.set(item.id, item);
  }
  return Array.from(dedup.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export async function pruneOldAuditLogs(daysOld = 30): Promise<number> {
  const cutoffIso = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000).toISOString();
  if (!isSupabaseConfigured || !supabase) return 0;

  const { data, error } = await supabase
    .from('audit_logs')
    .delete()
    .lt('created_at', cutoffIso)
    .select('id');

  if (error) {
    console.error('[AuditLogger] Error limpiando logs antiguos:', error.message);
    return 0;
  }
  return data?.length || 0;
}
