import type { AllInDatabase } from './index';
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
  ScheduleItem,
  ConductIncident,
  ParentAlert
} from '../types';

/**
 * Carga un entorno de demostración completo y realista (MEP Costa Rica) únicamente cuando
 * la aplicación corre en MODO DEMO (VITE_APP_MODE=demo). Nunca se ejecuta en producción.
 */
export async function seedDemoDataset(db: AllInDatabase): Promise<void> {
  const nowIso = new Date().toISOString();

  const institutions: Institution[] = [
    {
      id: 'inst-ctp-poas',
      name: 'CTP San Rafael de Poás',
      code: '7345',
      type: 'COLLEGE',
      circuit: 'Circuito 07',
      regionalDirection: 'DRE Alajuela',
      phone: '2448-5100',
      email: 'direccion@ctppoas.ed.cr',
      address: 'San Rafael de Poás, Alajuela',
      alertRules: {
        absences: { enabled: true, minUnexcused: 2, alertOnEscape: true, minTardies: 3 },
        lowCotidiano: { enabled: true, maxLevel: 1 },
        missingTasks: { enabled: true, minMissingCount: 1 },
        lowExams: { enabled: true, minScore100: 60 },
        lowAverage: { enabled: false, minGrade: 70 },
        conduct: { enabled: true, level: 'ALL' },
        channels: {
          whatsappEnabled: true,
          emailEnabled: true,
          countryCode: '506',
          ccEmail: 'orientacion@ctppoas.ed.cr'
        }
      },
      createdAt: nowIso
    },
    {
      id: 'inst-indep-01',
      name: 'Espacio Docente Independiente',
      code: 'INDEP-001',
      type: 'INDEPENDENT',
      ownerTeacherId: 'user-marcos-indep',
      createdAt: nowIso
    }
  ];

  const users: User[] = [
    {
      id: 'user-developer',
      name: 'Emmanuel (Desarrollador ALL-IN)',
      email: 'admin@allin.com',
      password: 'admin',
      role: 'DEVELOPER',
      institutionId: 'inst-ctp-poas',
      title: 'Desarrollador y Administrador Global',
      membershipStatus: 'ACTIVE',
      membershipPlan: 'LIFETIME'
    },
    {
      id: 'user-director-poas',
      name: 'Lic. Carlos Méndez A.',
      email: 'director.ctppoas@mep.go.cr',
      password: '123',
      role: 'DIRECTOR',
      institutionId: 'inst-ctp-poas',
      institutionIds: ['inst-ctp-poas'],
      title: 'Director Institucional',
      phone: '8812-3456',
      membershipStatus: 'ACTIVE',
      membershipPlan: 'ANNUAL'
    },
    {
      id: 'user-hellen',
      name: 'Prof. Hellen María Rodríguez R.',
      email: 'hrodriguez@mep.go.cr',
      password: '123',
      role: 'TEACHER',
      institutionId: 'inst-ctp-poas',
      institutionIds: ['inst-ctp-poas'],
      title: 'Docente de Inglés Conversacional',
      defaultClassroom: 'Lab. Idiomas 2',
      phone: '8701-4422',
      membershipStatus: 'ACTIVE',
      membershipPlan: 'ANNUAL'
    },
    {
      id: 'user-marcos-indep',
      name: 'Prof. Marcos Varela Q.',
      email: 'marcos.tutor@gmail.com',
      password: '123',
      role: 'TEACHER',
      institutionId: 'inst-indep-01',
      institutionIds: ['inst-indep-01'],
      title: 'Docente y Tutor Particular',
      phone: '8655-1100',
      membershipStatus: 'ACTIVE',
      membershipPlan: 'ANNUAL'
    }
  ];

  const groups: Group[] = [
    {
      id: 'grp-12-1',
      institutionId: 'inst-ctp-poas',
      institutionName: 'CTP San Rafael de Poás',
      grade: 12,
      sectionCode: '12-1',
      specialty: 'Ejecutivo para Centro de Servicios',
      year: 2026,
      guideTeacherId: 'user-hellen'
    },
    {
      id: 'grp-11-2',
      institutionId: 'inst-ctp-poas',
      institutionName: 'CTP San Rafael de Poás',
      grade: 11,
      sectionCode: '11-2',
      specialty: 'Ejecutivo para Centro de Servicios',
      year: 2026,
      guideTeacherId: 'user-hellen'
    },
    {
      id: 'grp-tutor-a',
      institutionId: 'inst-indep-01',
      institutionName: 'Espacio Docente Independiente',
      grade: 10,
      sectionCode: 'Bachillerato Intensivo',
      groupName: 'Tutoría Grupal Sábados',
      specialty: 'Preparación MEP',
      year: 2026,
      guideTeacherId: 'user-marcos-indep'
    }
  ];

  const subjects: Subject[] = [
    {
      id: 'sub-eng-business',
      institutionId: 'inst-ctp-poas',
      name: 'English Oriented to Business & Customer Service',
      code: 'ENG-BUS',
      color: '#4f46e5',
      teacherId: 'user-hellen'
    },
    {
      id: 'sub-eng-oral',
      institutionId: 'inst-ctp-poas',
      name: 'Oral Communication Lab',
      code: 'ENG-ORAL',
      color: '#0891b2',
      teacherId: 'user-hellen'
    },
    {
      id: 'sub-math-tutoring',
      institutionId: 'inst-indep-01',
      name: 'Matemática y Lógica Preparatoria',
      code: 'MAT-PREP',
      color: '#059669',
      teacherId: 'user-marcos-indep'
    }
  ];

  const assignments: TeacherAssignment[] = [
    {
      id: 'asg-hellen-12-1-bus',
      teacherId: 'user-hellen',
      groupId: 'grp-12-1',
      subjectId: 'sub-eng-business',
      classroom: 'Lab. Idiomas 2',
      isGuia: true
    },
    {
      id: 'asg-hellen-12-1-oral',
      teacherId: 'user-hellen',
      groupId: 'grp-12-1',
      subjectId: 'sub-eng-oral',
      classroom: 'Aula 14',
      isGuia: false
    },
    {
      id: 'asg-hellen-11-2-bus',
      teacherId: 'user-hellen',
      groupId: 'grp-11-2',
      subjectId: 'sub-eng-business',
      classroom: 'Aula 22',
      isGuia: false
    },
    {
      id: 'asg-marcos-indep',
      teacherId: 'user-marcos-indep',
      groupId: 'grp-tutor-a',
      subjectId: 'sub-math-tutoring',
      classroom: 'Sala Virtual 1',
      isGuia: true
    }
  ];

  const demo12StudentsRaw = [
    { id: 'std-01', ced: '209070147', ape1: 'Alfaro', ape2: 'Céspedes', nom: 'Bryan Mauricio', enc: 'María Céspedes', rel: 'Madre', tel: '8841-2201', acc: 'NONE' as const },
    { id: 'std-02', ced: '209040532', ape1: 'Alfaro', ape2: 'González', nom: 'Ian', enc: 'Roberto Alfaro', rel: 'Padre', tel: '8841-2202', acc: 'NONE' as const },
    { id: 'std-03', ced: '120100787', ape1: 'Blanco', ape2: 'Ulloa', nom: 'Gloriana', enc: 'Ana Patricia Ulloa', rel: 'Madre', tel: '8841-2203', acc: 'NONE' as const },
    { id: 'std-04', ced: '209010382', ape1: 'Chaves', ape2: 'Castro', nom: 'Steven Josué', enc: 'Laura Castro', rel: 'Madre', tel: '8841-2204', acc: 'NONE' as const },
    { id: 'std-05', ced: '209050852', ape1: 'Chaves', ape2: 'Corella', nom: 'José Luis', enc: 'Luis Chaves', rel: 'Padre', tel: '8841-2205', acc: 'NON_SIGNIFICANT' as const },
    { id: 'std-06', ced: '209050481', ape1: 'Herrera', ape2: 'Rodríguez', nom: 'Derek', enc: 'Silvia Rodríguez', rel: 'Madre', tel: '8841-2206', acc: 'NONE' as const },
    { id: 'std-07', ced: '208910947', ape1: 'León', ape2: 'Brenes', nom: 'Jordan David', enc: 'Carmen Brenes', rel: 'Madre', tel: '8841-2207', acc: 'NONE' as const },
    { id: 'std-08', ced: '209100689', ape1: 'Marín', ape2: 'Ugalde', nom: 'Yoseph David', enc: 'Jorge Marín', rel: 'Padre', tel: '8841-2208', acc: 'NONE' as const },
    { id: 'std-09', ced: '209060003', ape1: 'Martínez', ape2: 'Irola', nom: 'Danny', enc: 'Marta Irola', rel: 'Madre', tel: '8841-2209', acc: 'NONE' as const },
    { id: 'std-10', ced: '208980531', ape1: 'Morales', ape2: 'Alfaro', nom: 'Dereck Josué', enc: 'Sofía Alfaro', rel: 'Madre', tel: '8841-2210', acc: 'NONE' as const },
    { id: 'std-11', ced: '208990532', ape1: 'Morera', ape2: 'Quirós', nom: 'Kendall Steff', enc: 'Rosa Quirós', rel: 'Madre', tel: '8841-2211', acc: 'NONE' as const },
    { id: 'std-12', ced: '209040294', ape1: 'Murillo', ape2: 'Morales', nom: 'Emily Zharick', enc: 'Esteban Murillo', rel: 'Padre', tel: '8841-2212', acc: 'NONE' as const }
  ];

  const students: Student[] = [
    ...demo12StudentsRaw.map(s => ({
      id: s.id,
      groupId: 'grp-12-1',
      idNumber: s.ced,
      firstLastName: s.ape1,
      secondLastName: s.ape2,
      firstName: s.nom,
      accommodation: s.acc,
      guardianName: s.enc,
      guardianRelation: s.rel,
      parentContact: s.tel,
      guardianEmail: `encargado.${s.id}@demo.allin.cr`,
      studentEmail: `${s.nom.split(' ')[0].toLowerCase()}.${s.ape1.toLowerCase()}@est.mep.go.cr`,
      status: 'ACTIVE' as const
    })),
    {
      id: 'std-11-01',
      groupId: 'grp-11-2',
      idNumber: '209120411',
      firstLastName: 'Araya',
      secondLastName: 'Mora',
      firstName: 'Camila',
      accommodation: 'NONE',
      guardianName: 'Patricia Mora',
      guardianRelation: 'Madre',
      parentContact: '8711-0011',
      guardianEmail: 'patricia.mora@demo.allin.cr',
      studentEmail: 'camila.araya@est.mep.go.cr',
      status: 'ACTIVE'
    },
    {
      id: 'std-11-02',
      groupId: 'grp-11-2',
      idNumber: '209150822',
      firstLastName: 'Cordero',
      secondLastName: 'Salas',
      firstName: 'Sebastián',
      accommodation: 'NONE',
      guardianName: 'Diego Cordero',
      guardianRelation: 'Padre',
      parentContact: '8711-0022',
      guardianEmail: 'diego.cordero@demo.allin.cr',
      studentEmail: 'sebastian.cordero@est.mep.go.cr',
      status: 'ACTIVE'
    },
    {
      id: 'std-11-03',
      groupId: 'grp-11-2',
      idNumber: '209160933',
      firstLastName: 'Quesada',
      secondLastName: 'Rojas',
      firstName: 'Mariana',
      accommodation: 'NON_SIGNIFICANT',
      guardianName: 'Gabriela Rojas',
      guardianRelation: 'Madre',
      parentContact: '8711-0033',
      guardianEmail: 'gabriela.rojas@demo.allin.cr',
      studentEmail: 'mariana.quesada@est.mep.go.cr',
      status: 'ACTIVE'
    },
    {
      id: 'std-indep-01',
      groupId: 'grp-tutor-a',
      idNumber: '118540932',
      firstLastName: 'Alvarado',
      secondLastName: 'Solano',
      firstName: 'Sofía Elena',
      accommodation: 'NONE',
      guardianName: 'Elena Solano',
      guardianRelation: 'Madre',
      parentContact: '8820-3301',
      guardianEmail: 'elena.solano@demo.allin.cr',
      studentEmail: 'sofia.alvarado@demo.allin.cr',
      status: 'ACTIVE'
    },
    {
      id: 'std-indep-02',
      groupId: 'grp-tutor-a',
      idNumber: '119230485',
      firstLastName: 'Castillo',
      secondLastName: 'Navarro',
      firstName: 'Matías José',
      accommodation: 'NONE',
      guardianName: 'Andrés Castillo',
      guardianRelation: 'Padre',
      parentContact: '8820-3302',
      guardianEmail: 'andres.castillo@demo.allin.cr',
      studentEmail: 'matias.castillo@demo.allin.cr',
      status: 'ACTIVE'
    },
    {
      id: 'std-indep-03',
      groupId: 'grp-tutor-a',
      idNumber: '117890321',
      firstLastName: 'Vargas',
      secondLastName: 'Chinchilla',
      firstName: 'Valeria',
      accommodation: 'NON_SIGNIFICANT',
      guardianName: 'Mónica Chinchilla',
      guardianRelation: 'Madre',
      parentContact: '8820-3303',
      guardianEmail: 'monica.chinchilla@demo.allin.cr',
      studentEmail: 'valeria.vargas@demo.allin.cr',
      status: 'ACTIVE'
    }
  ];

  const defaultPeriods = [
    { periodId: 'I_PERIODO' as const, name: 'I Periodo', startDate: '2026-02-09', endDate: '2026-06-26', weightPercentage: 50 },
    { periodId: 'II_PERIODO' as const, name: 'II Periodo', startDate: '2026-07-13', endDate: '2026-12-11', weightPercentage: 50 }
  ];

  const evaluationConfigs: EvaluationConfig[] = [
    {
      id: 'cfg-asg-hellen-12-1-bus',
      assignmentId: 'asg-hellen-12-1-bus',
      periodId: 'I_PERIODO',
      passingGrade: 70,
      periodWeight: 50,
      periods: defaultPeriods,
      rubrics: [
        { id: 'r-1', key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 5, description: 'Asistencia y puntualidad MEP' },
        { id: 'r-2', key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 25, description: 'Desempeño diario en aula' },
        { id: 'r-3', key: 'tareas', label: 'Tareas', enabled: true, percentage: 10, description: 'Trabajos extraclase' },
        { id: 'r-4', key: 'evaluaciones', label: 'Evaluaciones / Pruebas', enabled: true, percentage: 45, description: 'Pruebas escritas u orales' },
        { id: 'r-5', key: 'proyectos', label: 'Proyectos', enabled: true, percentage: 15, description: 'Proyecto integrador' },
        { id: 'r-6', key: 'portafolio', label: 'Portafolio', enabled: false, percentage: 0, description: 'Portafolio de evidencias' }
      ],
      taskDefinitions: [
        { id: 'tdef-1', number: 1, title: 'Customer Service Email Script', percentage: 5, periodId: 'I_PERIODO', totalPoints: 20, scoringMode: 'POINTS' },
        { id: 'tdef-2', number: 2, title: 'Complaint Handling Roleplay', percentage: 5, periodId: 'I_PERIODO', totalPoints: 20, scoringMode: 'POINTS' },
        { id: 'tdef-3', number: 1, title: 'Sales Pitch Deck Draft', percentage: 5, periodId: 'II_PERIODO', totalPoints: 20, scoringMode: 'POINTS' },
        { id: 'tdef-4', number: 2, title: 'KPI Summary Report', percentage: 5, periodId: 'II_PERIODO', totalPoints: 20, scoringMode: 'POINTS' }
      ],
      examDefinitions: [
        { id: 'edef-1', number: 1, title: 'I Prueba Escrita y Oral', percentage: 20, periodId: 'I_PERIODO', totalPoints: 40, scoringMode: 'POINTS' },
        { id: 'edef-2', number: 2, title: 'II Prueba Práctica', percentage: 25, periodId: 'I_PERIODO', totalPoints: 50, scoringMode: 'POINTS' },
        { id: 'edef-3', number: 1, title: 'I Prueba II Periodo', percentage: 20, periodId: 'II_PERIODO', totalPoints: 40, scoringMode: 'POINTS' },
        { id: 'edef-4', number: 2, title: 'II Prueba II Periodo', percentage: 25, periodId: 'II_PERIODO', totalPoints: 50, scoringMode: 'POINTS' }
      ],
      projectDefinitions: [
        { id: 'pdef-1', number: 1, title: 'Simulación Centro de Servicio', percentage: 15, periodId: 'I_PERIODO', totalPoints: 30, scoringMode: 'POINTS' },
        { id: 'pdef-2', number: 1, title: 'Propuesta Empresarial Final', percentage: 15, periodId: 'II_PERIODO', totalPoints: 30, scoringMode: 'POINTS' }
      ]
    },
    {
      id: 'cfg-asg-hellen-12-1-oral',
      assignmentId: 'asg-hellen-12-1-oral',
      periodId: 'I_PERIODO',
      passingGrade: 70,
      periodWeight: 50,
      periods: defaultPeriods,
      rubrics: [
        { id: 'r-1', key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 10 },
        { id: 'r-2', key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 40 },
        { id: 'r-3', key: 'tareas', label: 'Tareas', enabled: true, percentage: 10 },
        { id: 'r-4', key: 'evaluaciones', label: 'Evaluaciones / Pruebas', enabled: true, percentage: 40 }
      ],
      taskDefinitions: [],
      examDefinitions: [],
      projectDefinitions: []
    },
    {
      id: 'cfg-asg-hellen-11-2-bus',
      assignmentId: 'asg-hellen-11-2-bus',
      periodId: 'I_PERIODO',
      passingGrade: 70,
      periodWeight: 50,
      periods: defaultPeriods,
      rubrics: [
        { id: 'r-1', key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 5 },
        { id: 'r-2', key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 25 },
        { id: 'r-3', key: 'tareas', label: 'Tareas', enabled: true, percentage: 10 },
        { id: 'r-4', key: 'evaluaciones', label: 'Evaluaciones / Pruebas', enabled: true, percentage: 45 },
        { id: 'r-5', key: 'proyectos', label: 'Proyectos', enabled: true, percentage: 15 }
      ],
      taskDefinitions: [],
      examDefinitions: [],
      projectDefinitions: []
    },
    {
      id: 'cfg-asg-marcos-indep',
      assignmentId: 'asg-marcos-indep',
      periodId: 'I_PERIODO',
      passingGrade: 70,
      periodWeight: 50,
      periods: defaultPeriods,
      rubrics: [
        { id: 'r-1', key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 5 },
        { id: 'r-2', key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 25 },
        { id: 'r-3', key: 'tareas', label: 'Tareas', enabled: true, percentage: 10 },
        { id: 'r-4', key: 'evaluaciones', label: 'Evaluaciones / Pruebas', enabled: true, percentage: 60 }
      ],
      taskDefinitions: [],
      examDefinitions: [],
      projectDefinitions: []
    }
  ];

  const indicators: LearningIndicator[] = [
    { id: 'ind-01', assignmentId: 'asg-hellen-12-1-bus', code: 'IND-01', skillArea: 'Listening & Speaking', description: 'Identifies customer needs during business calls accurately.' },
    { id: 'ind-02', assignmentId: 'asg-hellen-12-1-bus', code: 'IND-02', skillArea: 'Business Writing', description: 'Drafts formal follow-up emails and service proposals.' },
    { id: 'ind-03', assignmentId: 'asg-hellen-12-1-bus', code: 'IND-03', skillArea: 'Problem Solving', description: 'Resolves escalated customer complaints using polite formulas.' }
  ];

  const classSessions: ClassSession[] = [
    { id: 'sess-01', assignmentId: 'asg-hellen-12-1-bus', periodId: 'I_PERIODO', date: '2026-03-02', lessonsCount: 3, topic: 'Business Etiquette & Greeting Customers', indicatorId: 'ind-01' },
    { id: 'sess-02', assignmentId: 'asg-hellen-12-1-bus', periodId: 'I_PERIODO', date: '2026-03-09', lessonsCount: 3, topic: 'Handling Phone Escalations', indicatorId: 'ind-01' },
    { id: 'sess-03', assignmentId: 'asg-hellen-12-1-bus', periodId: 'I_PERIODO', date: '2026-03-16', lessonsCount: 3, topic: 'Professional Email Writing Workshop', indicatorId: 'ind-02' },
    { id: 'sess-04', assignmentId: 'asg-hellen-12-1-bus', periodId: 'II_PERIODO', date: '2026-07-20', lessonsCount: 3, topic: 'Advanced Negotiation & Client Retention', indicatorId: 'ind-03' },
    { id: 'sess-05', assignmentId: 'asg-hellen-12-1-bus', periodId: 'II_PERIODO', date: '2026-08-03', lessonsCount: 3, topic: 'Final Business Pitch Practice', indicatorId: 'ind-03' }
  ];

  const grp12Students = students.filter(s => s.groupId === 'grp-12-1');
  const sessionDetails: SessionStudentDetail[] = [];
  classSessions.forEach(sess => {
    grp12Students.forEach((st, idx) => {
      const isAlertStudent = idx === 8; // Danny Martínez con 2 ausencias + cotidiano 1 para demostrar alertas automáticas
      sessionDetails.push({
        id: `dtl-${sess.id}-${st.id}`,
        sessionId: sess.id,
        studentId: st.id,
        attendance:
          isAlertStudent && (sess.id === 'sess-02' || sess.id === 'sess-04')
            ? 'UNEXCUSED_ABSENCE'
            : idx === 5 && sess.id === 'sess-03'
            ? 'TARDY'
            : 'PRESENT',
        cotidianoLevel: isAlertStudent ? 1 : idx % 4 === 0 ? 2 : 3,
        observation: isAlertStudent && sess.id === 'sess-05' ? 'Requiere reforzar participación oral y entrega puntual.' : undefined
      });
    });
  });

  const taskGrades: TaskGrade[] = [];
  const examGrades: ExamGrade[] = [];
  const projectGrades: ProjectGrade[] = [];

  grp12Students.forEach((st, idx) => {
    const isLow = idx === 8;
    taskGrades.push(
      { id: `tg-${st.id}-1-p1`, assignmentId: 'asg-hellen-12-1-bus', studentId: st.id, periodId: 'I_PERIODO', taskId: 'tdef-1', taskNumber: 1, percentageEarned: isLow ? 0 : 4.8, pointsEarned: isLow ? 0 : 19 },
      { id: `tg-${st.id}-2-p1`, assignmentId: 'asg-hellen-12-1-bus', studentId: st.id, periodId: 'I_PERIODO', taskId: 'tdef-2', taskNumber: 2, percentageEarned: isLow ? 2.5 : 4.6, pointsEarned: isLow ? 10 : 18 },
      { id: `tg-${st.id}-1-p2`, assignmentId: 'asg-hellen-12-1-bus', studentId: st.id, periodId: 'II_PERIODO', taskId: 'tdef-3', taskNumber: 1, percentageEarned: isLow ? 3.0 : 4.9, pointsEarned: isLow ? 12 : 19.5 }
    );
    examGrades.push(
      { id: `eg-${st.id}-1-p1`, assignmentId: 'asg-hellen-12-1-bus', studentId: st.id, periodId: 'I_PERIODO', examId: 'edef-1', examNumber: 1, percentageEarned: isLow ? 10.0 : 18.5, pointsEarned: isLow ? 20 : 37 },
      { id: `eg-${st.id}-2-p1`, assignmentId: 'asg-hellen-12-1-bus', studentId: st.id, periodId: 'I_PERIODO', examId: 'edef-2', examNumber: 2, percentageEarned: isLow ? 14.0 : 23.0, pointsEarned: isLow ? 28 : 46 },
      { id: `eg-${st.id}-1-p2`, assignmentId: 'asg-hellen-12-1-bus', studentId: st.id, periodId: 'II_PERIODO', examId: 'edef-3', examNumber: 1, percentageEarned: isLow ? 12.0 : 19.0, pointsEarned: isLow ? 24 : 38 }
    );
    projectGrades.push(
      { id: `pg-${st.id}-1-p1`, assignmentId: 'asg-hellen-12-1-bus', studentId: st.id, periodId: 'I_PERIODO', projectId: 'pdef-1', projectNumber: 1, percentageEarned: isLow ? 10.5 : 14.5, pointsEarned: isLow ? 21 : 29 },
      { id: `pg-${st.id}-1-p2`, assignmentId: 'asg-hellen-12-1-bus', studentId: st.id, periodId: 'II_PERIODO', projectId: 'pdef-2', projectNumber: 1, percentageEarned: isLow ? 11.0 : 14.8, pointsEarned: isLow ? 22 : 29.5 }
    );
  });

  const schedules: ScheduleItem[] = [
    { id: 'sch-01', teacherId: 'user-hellen', groupId: 'grp-12-1', subjectId: 'sub-eng-business', dayOfWeek: 1, startTime: '07:00', endTime: '07:40', classroom: 'Lab. Idiomas 2', assignedByAdmin: true },
    { id: 'sch-02', teacherId: 'user-hellen', groupId: 'grp-12-1', subjectId: 'sub-eng-business', dayOfWeek: 1, startTime: '07:40', endTime: '08:20', classroom: 'Lab. Idiomas 2', assignedByAdmin: true },
    { id: 'sch-03', teacherId: 'user-hellen', groupId: 'grp-12-1', subjectId: 'sub-eng-oral', dayOfWeek: 2, startTime: '08:35', endTime: '09:15', classroom: 'Aula 14', assignedByAdmin: true },
    { id: 'sch-04', teacherId: 'user-hellen', groupId: 'grp-12-1', subjectId: 'sub-eng-oral', dayOfWeek: 2, startTime: '09:15', endTime: '09:55', classroom: 'Aula 14', assignedByAdmin: true },
    { id: 'sch-05', teacherId: 'user-hellen', groupId: 'grp-11-2', subjectId: 'sub-eng-business', dayOfWeek: 4, startTime: '07:00', endTime: '07:40', classroom: 'Aula 22', assignedByAdmin: true },
    { id: 'sch-06', teacherId: 'user-hellen', groupId: 'grp-11-2', subjectId: 'sub-eng-business', dayOfWeek: 4, startTime: '07:40', endTime: '08:20', classroom: 'Aula 22', assignedByAdmin: true }
  ];

  const conductIncidents: ConductIncident[] = [
    {
      id: 'cond-demo-01',
      studentId: 'std-09',
      groupId: 'grp-12-1',
      teacherId: 'user-hellen',
      teacherName: 'Prof. Hellen María Rodríguez R.',
      subjectId: 'sub-eng-business',
      subjectName: 'English Oriented to Business & Customer Service',
      periodId: 'I_PERIODO',
      date: '2026-03-18',
      faultLevel: 'LEVE',
      pointsDeducted: 3,
      description: 'Uso reiterado del teléfono celular durante práctica evaluada.',
      correctiveAction: 'Llamado de atención verbal y conversación con el estudiante.',
      notifiedGuardian: false,
      signedCommitment: false
    }
  ];

  const parentAlerts: ParentAlert[] = [
    {
      id: 'palert-demo-01',
      institutionId: 'inst-ctp-poas',
      studentId: 'std-09',
      groupId: 'grp-12-1',
      subjectId: 'sub-eng-business',
      createdByUserId: 'user-hellen',
      createdByName: 'Prof. Hellen María Rodríguez R.',
      senderEmail: 'hrodriguez@mep.go.cr',
      ccEmail: 'orientacion@ctppoas.ed.cr',
      category: 'ABSENCE',
      priority: 'HIGH',
      status: 'SENT',
      title: 'Aviso de Ausencias — English Oriented to Business & Customer Service',
      message: 'Estimado(a) Marta Irola:\n\nLe informamos desde CTP San Rafael de Poás que Danny Martínez Irola (Sección 12-1) registra 2 ausencias injustificadas recientes en English Oriented to Business & Customer Service. Agradecemos su comunicación y respaldo.\n\nAtentamente,\nProf. Hellen María Rodríguez R.\nCorreo docente: hrodriguez@mep.go.cr',
      guardianName: 'Marta Irola',
      guardianContact: '8841-2209',
      guardianEmail: 'encargado.std-09@demo.allin.cr',
      sentVia: 'EMAIL',
      createdAt: nowIso,
      sentAt: nowIso
    }
  ];

  await db.institutions.bulkPut(institutions);
  await db.users.bulkPut(users);
  await db.groups.bulkPut(groups);
  await db.subjects.bulkPut(subjects);
  await db.assignments.bulkPut(assignments);
  await db.students.bulkPut(students);
  await db.evaluationConfigs.bulkPut(evaluationConfigs);
  await db.indicators.bulkPut(indicators);
  await db.classSessions.bulkPut(classSessions);
  await db.sessionDetails.bulkPut(sessionDetails);
  await db.taskGrades.bulkPut(taskGrades);
  await db.examGrades.bulkPut(examGrades);
  await db.projectGrades.bulkPut(projectGrades);
  await db.schedules.bulkPut(schedules);
  await db.conductIncidents.bulkPut(conductIncidents);
  await db.parentAlerts.bulkPut(parentAlerts);
}
