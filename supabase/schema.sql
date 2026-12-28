-- ============================================================================
-- ALL-IN • Esquema PostgreSQL de Producción para Supabase
-- 100% alineado con src/types/index.ts y src/db/index.ts
-- ============================================================================

-- 1. INSTITUCIONES / CENTROS EDUCATIVOS
CREATE TABLE IF NOT EXISTS public.institutions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('COLLEGE', 'SCHOOL', 'UNIVERSITY', 'INDEPENDENT')),
  circuit TEXT,
  regional_direction TEXT,
  logo_url TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  owner_teacher_id TEXT,
  schedule_slots JSONB,
  schedule_slots_by_grade JSONB,
  alert_rules JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. USUARIOS (DEVELOPER, SUPERADMIN, DIRECTOR, ADMIN, TEACHER + futuro STUDENT/GUARDIAN)
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  auth_user_id UUID UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT,
  role TEXT NOT NULL CHECK (role IN ('DEVELOPER', 'SUPERADMIN', 'DIRECTOR', 'ADMIN', 'TEACHER', 'STUDENT', 'GUARDIAN')),
  institution_id TEXT REFERENCES public.institutions(id) ON DELETE SET NULL,
  institution_ids JSONB DEFAULT '[]'::jsonb,
  title TEXT,
  default_classroom TEXT,
  avatar_url TEXT,
  id_number TEXT,
  phone TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  emergency_contact_relation TEXT,
  membership_status TEXT DEFAULT 'ACTIVE',
  membership_plan TEXT DEFAULT 'FREE',
  membership_expires_at TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. GRUPOS / SECCIONES
CREATE TABLE IF NOT EXISTS public.groups (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  institution_name TEXT,
  grade INTEGER NOT NULL,
  section_code TEXT NOT NULL,
  group_name TEXT,
  year INTEGER NOT NULL,
  specialty TEXT,
  guide_teacher_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  schedule_slots JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. MATERIAS / ASIGNATURAS
CREATE TABLE IF NOT EXISTS public.subjects (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  color TEXT,
  teacher_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. ASIGNACIONES DOCENTE - SECCIÓN - MATERIA
CREATE TABLE IF NOT EXISTS public.teacher_assignments (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  classroom TEXT,
  is_guia BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ESTUDIANTES (PADRÓN)
CREATE TABLE IF NOT EXISTS public.students (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  id_number TEXT NOT NULL,
  first_name TEXT NOT NULL,
  first_last_name TEXT NOT NULL,
  second_last_name TEXT NOT NULL DEFAULT '',
  student_email TEXT,
  accommodation TEXT DEFAULT 'NONE' CHECK (accommodation IN ('NONE', 'NON_SIGNIFICANT', 'SIGNIFICANT', 'ACCESS')),
  parent_contact TEXT,
  guardian_name TEXT,
  guardian_relation TEXT,
  guardian_email TEXT,
  status TEXT DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'TRANSFERRED', 'WITHDRAWN', 'GRADUATED')),
  transfer_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. CONFIGURACIÓN DE EVALUACIÓN MEP POR ASIGNACIÓN
CREATE TABLE IF NOT EXISTS public.evaluation_configs (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.teacher_assignments(id) ON DELETE CASCADE,
  period_id TEXT NOT NULL DEFAULT 'I_PERIODO',
  passing_grade NUMERIC(5,2) NOT NULL DEFAULT 70,
  period_weight NUMERIC(5,2) NOT NULL DEFAULT 50,
  periods JSONB DEFAULT '[]'::jsonb,
  recovery_grades JSONB DEFAULT '[]'::jsonb,
  rubrics JSONB NOT NULL DEFAULT '[]'::jsonb,
  task_definitions JSONB NOT NULL DEFAULT '[]'::jsonb,
  exam_definitions JSONB NOT NULL DEFAULT '[]'::jsonb,
  project_definitions JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. INDICADORES DE APRENDIZAJE
CREATE TABLE IF NOT EXISTS public.learning_indicators (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.teacher_assignments(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  skill_area TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  initial_level_desc TEXT,
  intermediate_level_desc TEXT,
  advanced_level_desc TEXT
);

-- 9. SESIONES DE CLASE (ASISTENCIA Y COTIDIANO)
CREATE TABLE IF NOT EXISTS public.class_sessions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.teacher_assignments(id) ON DELETE CASCADE,
  period_id TEXT NOT NULL CHECK (period_id IN ('I_PERIODO', 'II_PERIODO')),
  date TEXT NOT NULL,
  lessons_count INTEGER NOT NULL DEFAULT 1,
  topic TEXT,
  indicator_id TEXT REFERENCES public.learning_indicators(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. DETALLE POR ESTUDIANTE EN CADA SESIÓN
CREATE TABLE IF NOT EXISTS public.session_student_details (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES public.class_sessions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  attendance TEXT NOT NULL CHECK (attendance IN ('PRESENT', 'UNEXCUSED_ABSENCE', 'LESSON_ESCAPE', 'TARDY', 'EXCUSED_ABSENCE')),
  cotidiano_level INTEGER NOT NULL DEFAULT 0 CHECK (cotidiano_level IN (0, 1, 2, 3)),
  justification_reason TEXT,
  justification_date TEXT,
  justification_expires_at TEXT,
  observation TEXT
);

-- 11. CALIFICACIONES DE TAREAS
CREATE TABLE IF NOT EXISTS public.task_grades (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.teacher_assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  period_id TEXT NOT NULL CHECK (period_id IN ('I_PERIODO', 'II_PERIODO')),
  task_id TEXT NOT NULL,
  task_number INTEGER NOT NULL,
  percentage_earned NUMERIC(6,2) NOT NULL DEFAULT 0,
  points_earned NUMERIC(6,2)
);

-- 12. CALIFICACIONES DE EXÁMENES / PRUEBAS
CREATE TABLE IF NOT EXISTS public.exam_grades (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.teacher_assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  period_id TEXT NOT NULL CHECK (period_id IN ('I_PERIODO', 'II_PERIODO')),
  exam_id TEXT NOT NULL,
  exam_number INTEGER NOT NULL,
  percentage_earned NUMERIC(6,2) NOT NULL DEFAULT 0,
  points_earned NUMERIC(6,2)
);

-- 13. CALIFICACIONES DE PROYECTOS
CREATE TABLE IF NOT EXISTS public.project_grades (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.teacher_assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  period_id TEXT NOT NULL CHECK (period_id IN ('I_PERIODO', 'II_PERIODO')),
  project_id TEXT NOT NULL,
  project_number INTEGER NOT NULL,
  percentage_earned NUMERIC(6,2) NOT NULL DEFAULT 0,
  points_earned NUMERIC(6,2)
);

-- 14. CALIFICACIONES DE PORTAFOLIO
CREATE TABLE IF NOT EXISTS public.portfolio_grades (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.teacher_assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  period_id TEXT NOT NULL CHECK (period_id IN ('I_PERIODO', 'II_PERIODO')),
  percentage_earned NUMERIC(6,2) NOT NULL DEFAULT 0,
  points_earned NUMERIC(6,2)
);

-- 15. HORARIOS SEMANALES
CREATE TABLE IF NOT EXISTS public.schedules (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  subject_id TEXT NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 1 AND 5),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  classroom TEXT,
  assigned_by_admin BOOLEAN DEFAULT FALSE
);

-- 16. INCIDENTES DE CONDUCTA
CREATE TABLE IF NOT EXISTS public.conduct_incidents (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  teacher_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  teacher_name TEXT,
  subject_id TEXT REFERENCES public.subjects(id) ON DELETE SET NULL,
  subject_name TEXT,
  period_id TEXT NOT NULL CHECK (period_id IN ('I_PERIODO', 'II_PERIODO')),
  date TEXT NOT NULL,
  fault_level TEXT NOT NULL CHECK (fault_level IN ('LEVE', 'GRAVE', 'MUY_GRAVE')),
  points_deducted NUMERIC(5,2) NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  corrective_action TEXT,
  notified_guardian BOOLEAN DEFAULT FALSE,
  signed_commitment BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. ALERTAS A PADRES / ENCARGADOS
CREATE TABLE IF NOT EXISTS public.parent_alerts (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  subject_id TEXT REFERENCES public.subjects(id) ON DELETE SET NULL,
  created_by_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_by_name TEXT NOT NULL,
  sender_email TEXT,
  cc_email TEXT,
  category TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'SENT', 'ACKNOWLEDGED')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  guardian_name TEXT,
  guardian_contact TEXT,
  guardian_email TEXT,
  sent_via TEXT CHECK (sent_via IN ('WHATSAPP', 'EMAIL', 'PRINTED', 'MANUAL')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ
);

-- ============================================================================
-- ÍNDICES PARA CLAVES FORÁNEAS Y CONSULTAS FRECUENTES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_users_institution ON public.users(institution_id);
CREATE INDEX IF NOT EXISTS idx_groups_institution ON public.groups(institution_id);
CREATE INDEX IF NOT EXISTS idx_groups_guide_teacher ON public.groups(guide_teacher_id);
CREATE INDEX IF NOT EXISTS idx_subjects_institution ON public.subjects(institution_id);
CREATE INDEX IF NOT EXISTS idx_subjects_teacher ON public.subjects(teacher_id);
CREATE INDEX IF NOT EXISTS idx_assignments_teacher ON public.teacher_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_assignments_group ON public.teacher_assignments(group_id);
CREATE INDEX IF NOT EXISTS idx_assignments_subject ON public.teacher_assignments(subject_id);
CREATE INDEX IF NOT EXISTS idx_students_group ON public.students(group_id);
CREATE INDEX IF NOT EXISTS idx_eval_configs_assignment ON public.evaluation_configs(assignment_id);
CREATE INDEX IF NOT EXISTS idx_indicators_assignment ON public.learning_indicators(assignment_id);
CREATE INDEX IF NOT EXISTS idx_sessions_assignment_period ON public.class_sessions(assignment_id, period_id);
CREATE INDEX IF NOT EXISTS idx_sessions_indicator ON public.class_sessions(indicator_id);
CREATE INDEX IF NOT EXISTS idx_session_details_session ON public.session_student_details(session_id);
CREATE INDEX IF NOT EXISTS idx_session_details_student ON public.session_student_details(student_id);
CREATE INDEX IF NOT EXISTS idx_task_grades_assignment ON public.task_grades(assignment_id);
CREATE INDEX IF NOT EXISTS idx_task_grades_student ON public.task_grades(student_id);
CREATE INDEX IF NOT EXISTS idx_exam_grades_assignment ON public.exam_grades(assignment_id);
CREATE INDEX IF NOT EXISTS idx_exam_grades_student ON public.exam_grades(student_id);
CREATE INDEX IF NOT EXISTS idx_project_grades_assignment ON public.project_grades(assignment_id);
CREATE INDEX IF NOT EXISTS idx_project_grades_student ON public.project_grades(student_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_grades_assignment ON public.portfolio_grades(assignment_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_grades_student ON public.portfolio_grades(student_id);
CREATE INDEX IF NOT EXISTS idx_schedules_teacher ON public.schedules(teacher_id);
CREATE INDEX IF NOT EXISTS idx_schedules_group ON public.schedules(group_id);
CREATE INDEX IF NOT EXISTS idx_schedules_subject ON public.schedules(subject_id);
CREATE INDEX IF NOT EXISTS idx_conduct_student ON public.conduct_incidents(student_id);
CREATE INDEX IF NOT EXISTS idx_conduct_group ON public.conduct_incidents(group_id);
CREATE INDEX IF NOT EXISTS idx_parent_alerts_inst_created ON public.parent_alerts(institution_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_parent_alerts_student ON public.parent_alerts(student_id);
CREATE INDEX IF NOT EXISTS idx_parent_alerts_group ON public.parent_alerts(group_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) + PERMISOS DATA API
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'institutions', 'users', 'groups', 'subjects', 'teacher_assignments',
    'students', 'evaluation_configs', 'learning_indicators', 'class_sessions',
    'session_student_details', 'task_grades', 'exam_grades', 'project_grades',
    'portfolio_grades', 'schedules', 'conduct_incidents', 'parent_alerts'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO anon, authenticated;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'allin_client_access_' || tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);',
      'allin_client_access_' || tbl,
      tbl
    );
  END LOOP;
END $$;

-- ============================================================================
-- 18. CONSOLA DE ACCIONES / AUDITORÍA LIGERA (SOLO DESARROLLADOR)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_id TEXT,
  user_name TEXT NOT NULL,
  user_email TEXT,
  user_role TEXT NOT NULL,
  institution_id TEXT,
  institution_name TEXT,
  action TEXT NOT NULL CHECK (action IN ('LOGIN', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE')),
  entity TEXT NOT NULL,
  summary TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_institution ON public.audit_logs(institution_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON public.audit_logs(user_id);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.audit_logs TO anon, authenticated;
DROP POLICY IF EXISTS allin_client_access_audit_logs ON public.audit_logs;
CREATE POLICY allin_client_access_audit_logs
  ON public.audit_logs
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- USUARIO MAESTRO INICIAL (DESARROLLADOR) — cambiar contraseña al primer ingreso
-- ============================================================================
INSERT INTO public.users (id, name, email, password, role, title, membership_status, membership_plan)
VALUES (
  'user-developer',
  'Emmanuel (Desarrollador ALL-IN)',
  'admin@allin.com',
  'admin',
  'DEVELOPER',
  'Desarrollador y Administrador Global',
  'ACTIVE',
  'LIFETIME'
)
ON CONFLICT (id) DO NOTHING;
