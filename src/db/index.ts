import Dexie, { type Table } from 'dexie';
import { IS_DEMO_MODE } from '../lib/appMode';
import { attachSupabaseSyncHooks, pullAllFromSupabase } from '../lib/supabaseSync';
import { attachAuditQueueDatabase, flushPendingAuditLogs } from '../lib/auditLogger';
import { seedDemoDataset } from './demoSeed';
import type {
  Institution,
  User,
  Group,
  Subject,
  TeacherAssignment,
  EvaluationConfig,
  Student,
  LearningIndicator,
  ClassSession,
  SessionStudentDetail,
  TaskGrade,
  ExamGrade,
  ProjectGrade,
  PortfolioGrade,
  ScheduleItem,
  ConductIncident,
  ParentAlert,
  AuditLogEntry,
  OfflineSyncQueueRecord
} from '../types';

export class AllInDatabase extends Dexie {
  institutions!: Table<Institution, string>;
  users!: Table<User, string>;
  groups!: Table<Group, string>;
  subjects!: Table<Subject, string>;
  assignments!: Table<TeacherAssignment, string>;
  students!: Table<Student, string>;
  evaluationConfigs!: Table<EvaluationConfig, string>;
  indicators!: Table<LearningIndicator, string>;
  classSessions!: Table<ClassSession, string>;
  sessionDetails!: Table<SessionStudentDetail, string>;
  taskGrades!: Table<TaskGrade, string>;
  examGrades!: Table<ExamGrade, string>;
  projectGrades!: Table<ProjectGrade, string>;
  portfolioGrades!: Table<PortfolioGrade, string>;
  schedules!: Table<ScheduleItem, string>;
  conductIncidents!: Table<ConductIncident, string>;
  parentAlerts!: Table<ParentAlert, string>;
  offlineSyncQueue!: Table<OfflineSyncQueueRecord, string>;
  offlineAuditQueue!: Table<AuditLogEntry, string>;

  constructor() {
    // Bases completamente separadas: AllInDemoDB_v3 (Demo) vs AllInProductionDB_v1 (Producción)
    super(IS_DEMO_MODE ? 'AllInDemoDB_v3' : 'AllInProductionDB_v1');
    this.version(1).stores({
      institutions: 'id, code, type',
      users: 'id, email, role, institutionId',
      groups: 'id, institutionId, grade, sectionCode',
      subjects: 'id, institutionId, code',
      assignments: 'id, teacherId, groupId, subjectId',
      students: 'id, groupId, idNumber, firstLastName, secondLastName',
      evaluationConfigs: 'id, assignmentId, periodId',
      indicators: 'id, assignmentId, code',
      classSessions: 'id, assignmentId, periodId, date, indicatorId',
      sessionDetails: 'id, sessionId, studentId, attendance',
      taskGrades: 'id, assignmentId, studentId, periodId, taskId',
      examGrades: 'id, assignmentId, studentId, periodId, examId',
      projectGrades: 'id, assignmentId, studentId, periodId, projectId',
      portfolioGrades: 'id, assignmentId, studentId, periodId',
      schedules: 'id, teacherId, groupId, subjectId, dayOfWeek',
      conductIncidents: 'id, studentId, groupId, periodId, date, faultLevel',
      parentAlerts: 'id, institutionId, studentId, groupId, category, status, createdAt'
    });
    // v2: Colas offline persistentes en IndexedDB (sin límite de 5MB de localStorage)
    this.version(2).stores({
      offlineSyncQueue: 'key, order, updatedAt',
      offlineAuditQueue: 'id, createdAt'
    });
  }
}

export const db = new AllInDatabase();
attachAuditQueueDatabase(db);
attachSupabaseSyncHooks(db);

const CLEAN_BOOT_FLAG = 'allin_prod_clean_v1';
let hasBootstrappedCloud = false;

/**
 * Inicializa la aplicación completamente vacía (sin instituciones, grupos, materias ni alumnos demo).
 * Si Supabase está configurado, descarga primero el estado real desde la nube.
 * Solo crea la cuenta maestra de Desarrollador si la tabla de usuarios está vacía para permitir
 * el primer inicio de sesión y configuración real del sistema.
 */
export async function seedDatabaseIfEmpty() {
  if (IS_DEMO_MODE) {
    const instCount = await db.institutions.count();
    if (instCount === 0) {
      await seedDemoDataset(db);
    }
    return;
  }

  // Limpieza única de la antigua base de pruebas y sesión previa demo (solo producción)
  if (typeof window !== 'undefined' && !localStorage.getItem(CLEAN_BOOT_FLAG)) {
    try {
      await Dexie.delete('EduGradeProDB_v3');
    } catch {
      // Ignorar si no existía la base demo previa
    }
    localStorage.removeItem('allin_auth_user_id');
    localStorage.removeItem('allin_teacher_active_inst_id');
    sessionStorage.removeItem('allin_teacher_active_inst_id');
    localStorage.removeItem('allin_nav_assignment_id');
    localStorage.removeItem('allin_nav_dev_inst_id');
    localStorage.removeItem('allin_nav_dev_panel');
    localStorage.removeItem('allin_nav_teacher_tab');
    localStorage.removeItem('allin_nav_director_tab');
    localStorage.removeItem('allin_nav_dev_tab');
    localStorage.setItem(CLEAN_BOOT_FLAG, 'true');
  }

  // En el arranque inicial, hidratar desde Supabase una sola vez y subir auditoría offline pendiente
  if (!hasBootstrappedCloud) {
    hasBootstrappedCloud = true;
    await pullAllFromSupabase(db);
    void flushPendingAuditLogs();
  }

  // Asegurar únicamente el usuario Desarrollador inicial si no existe ninguno
  const usersCount = await db.users.count();
  if (usersCount === 0) {
    await db.users.add({
      id: 'user-developer',
      name: 'Emmanuel (Desarrollador ALL-IN)',
      email: 'admin@allin.com',
      password: 'admin',
      role: 'DEVELOPER',
      institutionId: '',
      title: 'Desarrollador y Administrador Global'
    });
  }
}

/**
 * Utilidad opcional para reiniciar por completo la base de datos local dejando solo el Desarrollador.
 */
export async function resetLocalDatabase() {
  await Promise.all([
    db.institutions.clear(),
    db.users.clear(),
    db.groups.clear(),
    db.subjects.clear(),
    db.assignments.clear(),
    db.students.clear(),
    db.evaluationConfigs.clear(),
    db.indicators.clear(),
    db.classSessions.clear(),
    db.sessionDetails.clear(),
    db.taskGrades.clear(),
    db.examGrades.clear(),
    db.projectGrades.clear(),
    db.portfolioGrades.clear(),
    db.schedules.clear(),
    db.conductIncidents.clear(),
    db.parentAlerts.clear(),
    db.offlineSyncQueue.clear(),
    db.offlineAuditQueue.clear()
  ]);
  await seedDatabaseIfEmpty();
}

/**
 * Reinicia el entorno DEMO a sus datos iniciales realistas (solo disponible en MODO DEMO).
 */
export async function resetDemoDatabase(): Promise<void> {
  if (!IS_DEMO_MODE) return;
  await resetLocalDatabase();
  if (typeof window !== 'undefined') {
    localStorage.removeItem('allin_auth_user_id');
    localStorage.removeItem('allin_teacher_active_inst_id');
    sessionStorage.removeItem('allin_teacher_active_inst_id');
    localStorage.removeItem('allin_nav_assignment_id');
    localStorage.removeItem('allin_nav_dev_inst_id');
    window.location.reload();
  }
}

// Exportar copia de seguridad completa en JSON
export async function exportDatabaseBackup(): Promise<string> {
  const backup = {
    appName: 'ALL-IN Educational System',
    version: '3.1',
    exportDate: new Date().toISOString(),
    institutions: await db.institutions.toArray(),
    users: await db.users.toArray(),
    groups: await db.groups.toArray(),
    subjects: await db.subjects.toArray(),
    assignments: await db.assignments.toArray(),
    students: await db.students.toArray(),
    evaluationConfigs: await db.evaluationConfigs.toArray(),
    indicators: await db.indicators.toArray(),
    classSessions: await db.classSessions.toArray(),
    sessionDetails: await db.sessionDetails.toArray(),
    taskGrades: await db.taskGrades.toArray(),
    examGrades: await db.examGrades.toArray(),
    projectGrades: await db.projectGrades.toArray(),
    portfolioGrades: await db.portfolioGrades.toArray(),
    schedules: await db.schedules.toArray(),
    conductIncidents: await db.conductIncidents.toArray(),
    parentAlerts: await db.parentAlerts.toArray()
  };
  return JSON.stringify(backup, null, 2);
}

// Importar copia de seguridad desde JSON
export async function importDatabaseBackup(jsonData: string): Promise<boolean> {
  const data = JSON.parse(jsonData);
  if (!data.users || !data.groups || !data.students) {
    throw new Error('El archivo no contiene un formato de respaldo válido de ALL-IN.');
  }

  await db.transaction('rw', [
    db.institutions,
    db.users,
    db.groups,
    db.subjects,
    db.assignments,
    db.students,
    db.evaluationConfigs,
    db.indicators,
    db.classSessions,
    db.sessionDetails,
    db.taskGrades,
    db.examGrades,
    db.projectGrades,
    db.portfolioGrades,
    db.schedules,
    db.conductIncidents,
    db.parentAlerts
  ], async () => {
    if (data.institutions?.length) { await db.institutions.clear(); await db.institutions.bulkAdd(data.institutions); }
    if (data.users?.length) { await db.users.clear(); await db.users.bulkAdd(data.users); }
    if (data.groups?.length) { await db.groups.clear(); await db.groups.bulkAdd(data.groups); }
    if (data.subjects?.length) { await db.subjects.clear(); await db.subjects.bulkAdd(data.subjects); }
    if (data.assignments?.length) { await db.assignments.clear(); await db.assignments.bulkAdd(data.assignments); }
    if (data.students?.length) { await db.students.clear(); await db.students.bulkAdd(data.students); }
    if (data.evaluationConfigs?.length) { await db.evaluationConfigs.clear(); await db.evaluationConfigs.bulkAdd(data.evaluationConfigs); }
    if (data.indicators?.length) { await db.indicators.clear(); await db.indicators.bulkAdd(data.indicators); }
    if (data.classSessions?.length) { await db.classSessions.clear(); await db.classSessions.bulkAdd(data.classSessions); }
    if (data.sessionDetails?.length) { await db.sessionDetails.clear(); await db.sessionDetails.bulkAdd(data.sessionDetails); }
    if (data.taskGrades?.length) { await db.taskGrades.clear(); await db.taskGrades.bulkAdd(data.taskGrades); }
    if (data.examGrades?.length) { await db.examGrades.clear(); await db.examGrades.bulkAdd(data.examGrades); }
    if (data.projectGrades?.length) { await db.projectGrades.clear(); await db.projectGrades.bulkAdd(data.projectGrades); }
    if (data.portfolioGrades?.length) { await db.portfolioGrades.clear(); await db.portfolioGrades.bulkAdd(data.portfolioGrades); }
    if (data.schedules?.length) { await db.schedules.clear(); await db.schedules.bulkAdd(data.schedules); }
    if (data.conductIncidents?.length) { await db.conductIncidents.clear(); await db.conductIncidents.bulkAdd(data.conductIncidents); }
    if (data.parentAlerts?.length) { await db.parentAlerts.clear(); await db.parentAlerts.bulkAdd(data.parentAlerts); }
  });

  return true;
}
