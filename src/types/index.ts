export type InstitutionType = 'COLLEGE' | 'SCHOOL' | 'UNIVERSITY' | 'INDEPENDENT';

export interface ScheduleSlotConfig {
  id: string;
  label: string;       // Ej: "Lección 1", "Receso", "Almuerzo"
  startTime: string;   // "HH:MM"
  endTime: string;     // "HH:MM"
  isBreak?: boolean;   // true = fila separadora de receso o almuerzo
}

export interface Institution {
  id: string;
  name: string;
  code: string;
  type: InstitutionType;
  circuit?: string;
  regionalDirection?: string;
  logoUrl?: string;
  phone?: string;
  email?: string;
  address?: string;
  ownerTeacherId?: string; // Si fue creada por un docente independiente para su gestión privada
  scheduleSlots?: ScheduleSlotConfig[]; // Bloques de horas globales del centro educativo
  scheduleSlotsByGrade?: Record<number, ScheduleSlotConfig[]>; // Bloques de horas por nivel (ej. todos los 10°, 11°, 12°)
  alertRules?: ParentAlertAutoRules; // Reglas configurables para alertas automáticas a padres
  createdAt: string;
}

export type UserRole = 'DEVELOPER' | 'SUPERADMIN' | 'DIRECTOR' | 'ADMIN' | 'TEACHER';

export type MembershipStatus = 'ACTIVE' | 'TRIAL' | 'EXPIRED' | 'INACTIVE';
export type MembershipPlan = 'MONTHLY' | 'ANNUAL' | 'LIFETIME' | 'FREE';

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  institutionId: string;
  institutionIds?: string[]; // Instituciones donde labora el docente
  title?: string;
  defaultClassroom?: string; // Aula o laboratorio habitual asignado al docente (ej. "Aula 14", "Lab. 2")
  avatarUrl?: string;
  idNumber?: string; // Cédula o número de identificación
  phone?: string;
  // Contacto de Emergencia
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
  // Gestión de Membresías y Licencias
  membershipStatus?: MembershipStatus;
  membershipPlan?: MembershipPlan;
  membershipExpiresAt?: string; // YYYY-MM-DD
}

export interface Group {
  id: string;
  institutionId: string;
  institutionName?: string; // Nombre de la institución a la que pertenece esta sección
  grade: number;
  sectionCode: string; // e.g. "12-1" o "01"
  groupName?: string; // e.g. "Grupo 01 - Matutino", "NRC 4512" (para universidades)
  year: number;
  specialty?: string; // e.g. "Ejecutivo para Centro de Servicios", "Ingeniería Informática"
  guideTeacherId?: string;
  scheduleSlots?: ScheduleSlotConfig[]; // Bloques de horas personalizados solo para esta sección
}

export interface Subject {
  id: string;
  institutionId: string;
  name: string;
  code: string;
  color?: string;
  teacherId?: string;
}

export interface TeacherAssignment {
  id: string;
  teacherId: string;
  groupId: string;
  subjectId: string;
  classroom?: string; // Aula o laboratorio específico para esta materia y sección
  isGuia?: boolean;
}

export interface EvaluationRubricItem {
  id: string;
  key: 'asistencia' | 'cotidiano' | 'tareas' | 'evaluaciones' | 'proyectos' | 'portafolio' | string;
  label: string;
  enabled: boolean;
  percentage: number;
  description?: string;
}

export interface ProjectAdvanceDef {
  id: string;
  number: number;
  title: string;        // Ej: "Avance 1: Anteproyecto", "Entrega Final"
  percentage: number;   // Valor porcentual dentro del proyecto (la suma = proyecto.percentage)
  totalPoints?: number; // Base en puntos del avance (ej. 100 o 25 pts)
}

export interface RubricSubItemDef {
  id: string;
  number: number;
  title: string;
  percentage: number;
  periodId?: 'I_PERIODO' | 'II_PERIODO'; // Periodo al que pertenece la tarea, prueba o proyecto
  totalPoints?: number; // Puntos totales (ej. 100 o 45 puntos)
  scoringMode?: 'PERCENTAGE' | 'POINTS';
  gradingMode?: 'SINGLE' | 'ADVANCES'; // Exclusivo para proyectos: nota única o dividido en avances
  advances?: ProjectAdvanceDef[];      // Lista de avances cuando gradingMode === 'ADVANCES'
}

export interface AcademicPeriodConfig {
  periodId: 'I_PERIODO' | 'II_PERIODO';
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  weightPercentage: number; // e.g. 50%
}

export interface RecoveryExamGrade {
  id: string;
  assignmentId: string;
  studentId: string;
  convocatoria1?: number; // 0 - 100
  convocatoria2?: number; // 0 - 100
}

export interface EvaluationConfig {
  id: string;
  assignmentId: string;
  periodId: 'I_PERIODO' | 'II_PERIODO';
  passingGrade: number; // e.g. 70 o 80
  periodWeight: number; // e.g. 50%
  periods?: AcademicPeriodConfig[]; // Configuración de fechas de los periodos
  recoveryGrades?: RecoveryExamGrade[]; // Calificaciones de convocatoria / estrategia de promoción
  rubrics: EvaluationRubricItem[];
  taskDefinitions: RubricSubItemDef[];
  examDefinitions: RubricSubItemDef[];
  projectDefinitions: RubricSubItemDef[];
}

export type DisciplineFaultLevel = 'LEVE' | 'GRAVE' | 'MUY_GRAVE';

export interface ConductIncident {
  id: string;
  studentId: string;
  groupId: string;
  teacherId?: string;
  teacherName?: string; // Nombre del docente que reporta la falta
  subjectId?: string; // Materia en la que ocurrió (opcional, ej. Matemática, Recreo, etc.)
  subjectName?: string;
  periodId: 'I_PERIODO' | 'II_PERIODO';
  date: string; // YYYY-MM-DD
  faultLevel: DisciplineFaultLevel;
  pointsDeducted: number; // e.g. Leve=1-5, Grave=6-14, Muy Grave=15-35
  description: string;
  correctiveAction?: string; // Acción correctiva según reglamento interno MEP
  notifiedGuardian?: boolean;
  signedCommitment?: boolean;
}

export type AccommodationType = 'NONE' | 'NON_SIGNIFICANT' | 'SIGNIFICANT' | 'ACCESS';

export type StudentStatus = 'ACTIVE' | 'TRANSFERRED' | 'WITHDRAWN' | 'GRADUATED';

export interface Student {
  id: string;
  groupId: string;
  idNumber: string; // Cédula
  firstName: string;
  firstLastName: string;
  secondLastName: string;
  studentEmail?: string; // Correo electrónico del estudiante
  accommodation?: AccommodationType;
  parentContact?: string; // Teléfono / Contacto del encargado
  guardianName?: string; // Nombre del encargado legal
  guardianRelation?: string; // Parentesco (Madre, Padre, Abuelo/a, Encargado Legal, etc.)
  guardianEmail?: string; // Correo electrónico del encargado legal
  status?: StudentStatus; // Estado de matrícula (por defecto ACTIVE)
  transferReason?: string; // Motivo de traslado o retiro si aplica
}

export type AttendanceStatus =
  | 'PRESENT'              // Presente
  | 'UNEXCUSED_ABSENCE'   // Ausencia Injustificada
  | 'LESSON_ESCAPE'        // Escape de Lecciones
  | 'TARDY'                // Llegada Tardía
  | 'EXCUSED_ABSENCE';     // Ausencia Justificada / Motivada

export interface LearningIndicator {
  id: string;
  assignmentId: string;
  code: string; // e.g. "IND-01", "L-01"
  skillArea: string; // Manual / editable para cualquier docente
  description: string; // Aprendizaje o indicador general del planeamiento
  initialLevelDesc?: string;
  intermediateLevelDesc?: string;
  advancedLevelDesc?: string;
}

export interface ClassSession {
  id: string;
  assignmentId: string;
  periodId: 'I_PERIODO' | 'II_PERIODO';
  date: string; // YYYY-MM-DD
  lessonsCount: number; // Cantidad de lecciones (ej: 2, 3 o 4 lecciones)
  topic?: string;
  indicatorId?: string; // Ligado al planeamiento docente
}

export interface SessionStudentDetail {
  id: string;
  sessionId: string;
  studentId: string;
  attendance: AttendanceStatus;
  cotidianoLevel: 0 | 1 | 2 | 3; // 0=No eval/ausente, 1=Inicial (0.25), 2=Intermedio (0.50), 3=Avanzado (1.00)
  justificationReason?: string; // Motivo de la justificación médica o de encargado
  justificationDate?: string; // Fecha en que se presentó la justificación
  justificationExpiresAt?: string; // Límite de 3 días hábiles reglamentarios MEP
  observation?: string; // Observación o bitácora pedagógica de clase para este estudiante en esta sesión
}

export interface TaskGrade {
  id: string;
  assignmentId: string;
  studentId: string;
  periodId: 'I_PERIODO' | 'II_PERIODO';
  taskId: string;
  taskNumber: number;
  percentageEarned: number;
  pointsEarned?: number;
}

export interface ExamGrade {
  id: string;
  assignmentId: string;
  studentId: string;
  periodId: 'I_PERIODO' | 'II_PERIODO';
  examId: string;
  examNumber: number;
  percentageEarned: number;
  pointsEarned?: number;
}

export interface ProjectAdvanceGradeEntry {
  percentageEarned: number;
  pointsEarned?: number;
}

export interface ProjectGrade {
  id: string;
  assignmentId: string;
  studentId: string;
  periodId: 'I_PERIODO' | 'II_PERIODO';
  projectId: string;
  projectNumber: number;
  percentageEarned: number;
  pointsEarned?: number;
  advanceGrades?: Record<string, ProjectAdvanceGradeEntry>; // Mapa advanceId -> nota del avance
}

export interface PortfolioGrade {
  id: string;
  assignmentId: string;
  studentId: string;
  periodId: 'I_PERIODO' | 'II_PERIODO';
  percentageEarned: number;
  pointsEarned?: number;
}

export interface ScheduleItem {
  id: string;
  teacherId: string;
  groupId: string;
  subjectId: string;
  dayOfWeek: 1 | 2 | 3 | 4 | 5;
  startTime: string;
  endTime: string;
  classroom?: string;
  assignedByAdmin?: boolean; // true si lo asignó Dirección/Admin (protegido contra manipulación del docente)
}

export type ParentAlertCategory =
  | 'ABSENCE'
  | 'LOW_COTIDIANO'
  | 'MISSING_TASK'
  | 'LOW_EXAM'
  | 'LOW_GRADE'
  | 'CONDUCT'
  | 'CONGRATULATION'
  | 'GENERAL';

export interface ParentAlertAutoRules {
  absences: {
    enabled: boolean;
    minUnexcused: number; // Acumulables en el periodo (ej. 3 ausencias injustificadas)
    alertOnEscape: boolean; // Alertar ante cualquier fuga de lección
    minTardies: number; // Acumulables (ej. 0 = desactivado, o 3 tardías)
  };
  lowCotidiano: {
    enabled: boolean;
    maxLevel: 0 | 1; // 1 = acumula clases con 1 o 0; 0 = acumula solo clases con 0
    minLowCount?: number; // Cantidad acumulada de clases con cotidiano bajo para disparar alerta (ej. 1, 3 o 5)
  };
  missingTasks: {
    enabled: boolean;
    minMissingCount: number; // Ej. 1 o más tareas sin entregar (nota 0)
  };
  lowExams: {
    enabled: boolean;
    mode?: 'BELOW_MIN' | 'ALL_GRADED'; // BELOW_MIN = solo notas menores a minScore100; ALL_GRADED = todos los exámenes calificados
    minScore100: number; // Ej. menor a 60 o 70 sobre 100
  };
  lowAverage: {
    enabled: boolean;
    minGrade: number; // Ej. menor a 70
    requireExamAndTask?: boolean; // true = solo proyectar si ya existe al menos 1 examen y 1 tarea evaluada
    scope?: 'PERIOD' | 'ANNUAL' | 'BOTH'; // Proyección de periodo, anual o ambas
  };
  conduct: {
    enabled: boolean;
    level: 'ALL' | 'GRAVE_OR_HIGHER';
  };
  channels?: {
    whatsappEnabled: boolean;
    emailEnabled: boolean;
    countryCode?: string; // Ej. "506" para Costa Rica
    ccEmail?: string;     // Correo administrativo / institucional obligatorio en copia (CC)
  };
  /**
   * Registro liviano de firmas (alertKey -> signature) de alertas descartadas manualmente (sin enviar).
   * Si el estudiante vuelve a acumular otra ausencia / cotidiano bajo / tarea / examen,
   * la firma cambia y la alerta vuelve a generarse automáticamente.
   */
  dismissedSignals?: Record<string, string>;
  /**
   * Punto de corte por estudiante+materia al ENVIAR una alerta acumulable (ausencias, cotidiano bajo, tareas).
   * Al enviar la alerta, el contador de ese estudiante se reinicia desde este punto y no vuelve a alertar
   * hasta acumular un nuevo bloque completo según el rango configurado (ej. otras 3 ausencias: 3 -> 6 -> 9).
   */
  sentBaselines?: Record<
    string,
    {
      unexcused?: number;
      escapes?: number;
      tardies?: number;
      count?: number;
      sentAt?: string;
    }
  >;
}

export type ParentAlertPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type ParentAlertStatus = 'PENDING' | 'SENT' | 'ACKNOWLEDGED';

export interface ParentAlert {
  id: string;
  institutionId: string;
  studentId: string;
  groupId: string;
  subjectId?: string;
  createdByUserId: string;
  createdByName: string;
  senderEmail?: string; // Correo del docente de la materia donde se originó la alerta/ausencia
  ccEmail?: string;     // Correo administrativo / institucional copiado siempre en el envío
  category: ParentAlertCategory;
  priority: ParentAlertPriority;
  status: ParentAlertStatus;
  title: string;
  message: string;
  guardianName?: string;
  guardianContact?: string;
  guardianEmail?: string;
  sentVia?: 'WHATSAPP' | 'EMAIL' | 'PRINTED' | 'MANUAL';
  createdAt: string;
  sentAt?: string;
  acknowledgedAt?: string;
}

export type AuditActionType = 'LOGIN' | 'LOGOUT' | 'CREATE' | 'UPDATE' | 'DELETE';

export interface AuditLogEntry {
  id: string;
  createdAt: string;
  userId?: string;
  userName: string;
  userEmail?: string;
  userRole: string;
  institutionId?: string;
  institutionName?: string;
  action: AuditActionType;
  entity: string;
  summary: string;
}

export interface OfflineSyncQueueRecord {
  key: string; // `${supabaseTable}::${id}` (auto-deduplica cambios al mismo registro)
  type: 'upsert' | 'delete';
  dexieTable: string;
  supabaseTable: string;
  order: number;
  recordId: string;
  row?: Record<string, unknown>;
  updatedAt: number;
}
