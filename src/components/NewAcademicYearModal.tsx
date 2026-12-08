import React, { useState, useMemo } from 'react';
import {
  Calendar,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Users,
  Copy,
  GraduationCap,
  Sparkles,
  Info,
  Check,
  X,
  Loader2,
  Layers
} from 'lucide-react';
import type {
  Group,
  Student,
  Subject,
  TeacherAssignment,
  EvaluationConfig,
  ClassSession,
  SessionStudentDetail,
  TaskGrade,
  ExamGrade,
  ProjectGrade,
  PortfolioGrade,
  InstitutionType
} from '../types';
import { db } from '../db';
import { computeMEPStudentGrades } from '../utils/gradeCalculations';

interface NewAcademicYearModalProps {
  isOpen: boolean;
  onClose: () => void;
  institutionId: string;
  institutionType: InstitutionType;
  currentYear: number;
  groups: Group[];
  students: Student[];
  subjects: Subject[];
  assignments: TeacherAssignment[];
  evaluationConfigs: EvaluationConfig[];
  sessions: ClassSession[];
  sessionDetails: SessionStudentDetail[];
  taskGrades: TaskGrade[];
  examGrades: ExamGrade[];
  projectGrades: ProjectGrade[];
  portfolioGrades: PortfolioGrade[];
  onYearInitialized: (newYear: number) => void;
}

export interface StudentPromotionStatus {
  student: Student;
  sourceGroup: Group;
  sourceGrade: number;
  promotedGrade: number | null; // null if graduated
  isGraduating: boolean;
  isPassingAll: boolean;
  failedSubjectsCount: number;
  failedSubjectsNames: string[];
  finalAverage: number;
  selectedForPromotion: boolean;
  targetSectionCode?: string;
}

export const NewAcademicYearModal: React.FC<NewAcademicYearModalProps> = ({
  isOpen,
  onClose,
  institutionId,
  institutionType,
  currentYear,
  groups,
  students,
  subjects,
  assignments,
  evaluationConfigs,
  sessions,
  sessionDetails,
  taskGrades,
  examGrades,
  projectGrades,
  portfolioGrades,
  onYearInitialized
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [targetYear, setTargetYear] = useState<number>(currentYear + 1);
  const [cloneSectionsStructure, setCloneSectionsStructure] = useState<boolean>(true);
  const [cloneSubjectAssignments, setCloneSubjectAssignments] = useState<boolean>(true);
  const [onlyPromoteApproved, setOnlyPromoteApproved] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [searchStudent, setSearchStudent] = useState<string>('');
  const [filterPromotionStatus, setFilterPromotionStatus] = useState<'ALL' | 'APPROVED' | 'FAILED'>('ALL');

  // Máximo grado según tipo de institución
  const maxGradeForInstitution = useMemo(() => {
    if (institutionType === 'SCHOOL') return 6;
    if (institutionType === 'COLLEGE') {
      const hasGrade12 = groups.some(g => g.institutionId === institutionId && g.grade === 12);
      return hasGrade12 ? 12 : 11;
    }
    return 12;
  }, [institutionType, groups, institutionId]);

  // Secciones actuales del año en curso
  const currentYearGroups = useMemo(() => {
    return groups.filter(g => g.institutionId === institutionId && (g.year === currentYear || (!g.year && currentYear === 2026)));
  }, [groups, institutionId, currentYear]);

  // Cálculo del estado académico de cada estudiante en el año actual
  const evaluatedStudents = useMemo<StudentPromotionStatus[]>(() => {
    const list: StudentPromotionStatus[] = [];
    const grpMap = new Map(currentYearGroups.map(g => [g.id, g]));

    for (const student of students) {
      const grp = grpMap.get(student.groupId);
      if (!grp) continue;

      const grpAssignments = assignments.filter(a => a.groupId === grp.id);
      let failedCount = 0;
      const failedNames: string[] = [];
      let totalSumGrades = 0;
      let evaluatedSubjectsCount = 0;

      for (const asg of grpAssignments) {
        const sub = subjects.find(s => s.id === asg.subjectId);
        const cfg = evaluationConfigs.find(c => c.assignmentId === asg.id && c.periodId === 'I_PERIODO');
        const passMark = cfg?.passingGrade ?? 70;

        // Calcular periodo 1
        const asgSessionsP1 = sessions.filter(s => s.assignmentId === asg.id && s.periodId === 'I_PERIODO');
        const asgSessionsP2 = sessions.filter(s => s.assignmentId === asg.id && s.periodId === 'II_PERIODO');

        const activeCfg: EvaluationConfig = cfg || {
          id: `tmp-${asg.id}`,
          assignmentId: asg.id,
          periodId: 'I_PERIODO',
          passingGrade: passMark,
          periodWeight: 50,
          rubrics: [
            { id: '1', key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 5 },
            { id: '2', key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 25 },
            { id: '3', key: 'tareas', label: 'Tareas', enabled: true, percentage: 10 },
            { id: '4', key: 'evaluaciones', label: 'Evaluaciones', enabled: true, percentage: 45 },
            { id: '5', key: 'proyectos', label: 'Proyectos', enabled: true, percentage: 15 }
          ],
          taskDefinitions: [],
          examDefinitions: [],
          projectDefinitions: []
        };

        const resP1 = computeMEPStudentGrades(
          student,
          activeCfg,
          asgSessionsP1,
          sessionDetails,
          taskGrades.filter(t => t.periodId === 'I_PERIODO'),
          examGrades.filter(e => e.periodId === 'I_PERIODO'),
          projectGrades.filter(p => p.periodId === 'I_PERIODO'),
          portfolioGrades.filter(pf => pf.periodId === 'I_PERIODO')
        );

        let finalSubjectGrade = resP1.notaFinal;

        // Si hay sesiones en P2, calcular ponderado
        if (asgSessionsP2.length > 0) {
          const resP2 = computeMEPStudentGrades(
            student,
            activeCfg,
            asgSessionsP2,
            sessionDetails,
            taskGrades.filter(t => t.periodId === 'II_PERIODO'),
            examGrades.filter(e => e.periodId === 'II_PERIODO'),
            projectGrades.filter(p => p.periodId === 'II_PERIODO'),
            portfolioGrades.filter(pf => pf.periodId === 'II_PERIODO')
          );
          finalSubjectGrade = Number(((resP1.notaFinal * 0.5) + (resP2.notaFinal * 0.5)).toFixed(1));
        }

        // Revisar si hubo nota de convocatoria que salve la materia
        const recExam = cfg?.recoveryGrades?.find(r => r.studentId === student.id);
        if (recExam) {
          if ((recExam.convocatoria1 !== undefined && recExam.convocatoria1 >= passMark) ||
              (recExam.convocatoria2 !== undefined && recExam.convocatoria2 >= passMark)) {
            finalSubjectGrade = passMark;
          }
        }

        totalSumGrades += finalSubjectGrade;
        evaluatedSubjectsCount++;

        if (finalSubjectGrade < passMark) {
          failedCount++;
          failedNames.push(sub?.name || 'Materia');
        }
      }

      const finalAverage = evaluatedSubjectsCount > 0 ? Number((totalSumGrades / evaluatedSubjectsCount).toFixed(1)) : 80;
      const isPassingAll = failedCount === 0;
      const isGraduating = grp.grade >= maxGradeForInstitution;
      const promotedGrade = isGraduating ? null : grp.grade + 1;

      // Código objetivo tentativo (ej. de 7-1 pasa a 8-1)
      let targetSectionCode = '';
      if (!isGraduating && promotedGrade !== null) {
        const parts = grp.sectionCode.split(/[-_]/);
        if (parts.length > 1) {
          targetSectionCode = `${promotedGrade}-${parts[1]}`;
        } else {
          targetSectionCode = `${promotedGrade}-1`;
        }
      }

      list.push({
        student,
        sourceGroup: grp,
        sourceGrade: grp.grade,
        promotedGrade,
        isGraduating,
        isPassingAll,
        failedSubjectsCount: failedCount,
        failedSubjectsNames: failedNames,
        finalAverage,
        selectedForPromotion: isPassingAll && !isGraduating,
        targetSectionCode
      });
    }

    return list;
  }, [
    currentYearGroups,
    students,
    assignments,
    subjects,
    evaluationConfigs,
    sessions,
    sessionDetails,
    taskGrades,
    examGrades,
    projectGrades,
    portfolioGrades,
    maxGradeForInstitution
  ]);

  // Estado editable de selección de estudiantes para promoción
  const [promotionsState, setPromotionsState] = useState<Record<string, boolean>>({});

  // Sincronizar estado inicial al abrir o cambiar evaluatedStudents
  React.useEffect(() => {
    const init: Record<string, boolean> = {};
    for (const est of evaluatedStudents) {
      init[est.student.id] = est.isPassingAll && !est.isGraduating;
    }
    setPromotionsState(init);
  }, [evaluatedStudents]);

  if (!isOpen) return null;

  const toggleStudentPromotion = (studentId: string) => {
    setPromotionsState(prev => ({
      ...prev,
      [studentId]: !prev[studentId]
    }));
  };

  const handleSelectAllApproved = (val: boolean) => {
    const next = { ...promotionsState };
    for (const est of evaluatedStudents) {
      if (est.isPassingAll && !est.isGraduating) {
        next[est.student.id] = val;
      }
    }
    setPromotionsState(next);
  };

  // Filtrado de la tabla del Paso 2
  const filteredEvaluatedStudents = evaluatedStudents.filter(est => {
    const matchesSearch =
      `${est.student.firstName} ${est.student.firstLastName} ${est.student.secondLastName}`.toLowerCase().includes(searchStudent.toLowerCase()) ||
      est.student.idNumber.toLowerCase().includes(searchStudent.toLowerCase()) ||
      est.sourceGroup.sectionCode.toLowerCase().includes(searchStudent.toLowerCase());

    if (!matchesSearch) return false;

    if (filterPromotionStatus === 'APPROVED') return est.isPassingAll;
    if (filterPromotionStatus === 'FAILED') return !est.isPassingAll;
    return true;
  });

  const totalApproved = evaluatedStudents.filter(e => e.isPassingAll && !e.isGraduating).length;
  const totalFailed = evaluatedStudents.filter(e => !e.isPassingAll).length;
  const totalGraduating = evaluatedStudents.filter(e => e.isGraduating && e.isPassingAll).length;
  const totalSelectedToPromote = Object.values(promotionsState).filter(Boolean).length;

  // Ejecución definitiva de la Apertura del Año Lectivo
  const handleExecuteApertura = async () => {
    setIsProcessing(true);
    try {
      // 1. Mapa de nuevas secciones a crear para targetYear
      const newGroupsToCreate: Group[] = [];
      const sectionCodeToNewGroupId: Record<string, string> = {};

      if (cloneSectionsStructure) {
        for (const oldGrp of currentYearGroups) {
          const newGrpId = `grp-${targetYear}-${oldGrp.grade}-${oldGrp.sectionCode}-${Date.now().toString().slice(-4)}`;
          const newGroup: Group = {
            id: newGrpId,
            institutionId,
            institutionName: oldGrp.institutionName,
            grade: oldGrp.grade,
            sectionCode: oldGrp.sectionCode,
            groupName: oldGrp.groupName,
            year: targetYear,
            specialty: oldGrp.specialty,
            guideTeacherId: oldGrp.guideTeacherId
          };
          newGroupsToCreate.push(newGroup);
          sectionCodeToNewGroupId[oldGrp.sectionCode] = newGrpId;
        }
      }

      // Asegurar que si hay estudiantes promovidos a niveles cuyas secciones no existen en sectionCodeToNewGroupId, se creen
      for (const est of evaluatedStudents) {
        if (!promotionsState[est.student.id] || !est.targetSectionCode || !est.promotedGrade) continue;

        if (!sectionCodeToNewGroupId[est.targetSectionCode]) {
          const newGrpId = `grp-${targetYear}-${est.promotedGrade}-${est.targetSectionCode}-${Date.now().toString().slice(-4)}`;
          const autoGroup: Group = {
            id: newGrpId,
            institutionId,
            grade: est.promotedGrade,
            sectionCode: est.targetSectionCode,
            groupName: `Sección ${est.targetSectionCode}`,
            year: targetYear
          };
          newGroupsToCreate.push(autoGroup);
          sectionCodeToNewGroupId[est.targetSectionCode] = newGrpId;
        }
      }

      // Guardar los nuevos grupos en Dexie
      if (newGroupsToCreate.length > 0) {
        await db.groups.bulkAdd(newGroupsToCreate);
      }

      // 2. Si se solicitó clonar la carga de asignaturas de los docentes:
      if (cloneSubjectAssignments && cloneSectionsStructure) {
        const newAssignmentsToCreate: TeacherAssignment[] = [];
        const newConfigsToCreate: EvaluationConfig[] = [];

        for (const oldGrp of currentYearGroups) {
          const newGroupId = sectionCodeToNewGroupId[oldGrp.sectionCode];
          if (!newGroupId) continue;

          const oldGrpAssignments = assignments.filter(a => a.groupId === oldGrp.id);
          for (const oldAsg of oldGrpAssignments) {
            const newAsgId = `asg-${targetYear}-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 6)}`;
            newAssignmentsToCreate.push({
              id: newAsgId,
              teacherId: oldAsg.teacherId,
              groupId: newGroupId,
              subjectId: oldAsg.subjectId,
              isGuia: oldAsg.isGuia
            });

            // Configuración de evaluación limpia por defecto para el nuevo año
            newConfigsToCreate.push({
              id: `cfg-${newAsgId}`,
              assignmentId: newAsgId,
              periodId: 'I_PERIODO',
              passingGrade: 70,
              periodWeight: 50,
              rubrics: [
                { id: `r1-${newAsgId}`, key: 'asistencia', label: 'Asistencia', enabled: true, percentage: 5 },
                { id: `r2-${newAsgId}`, key: 'cotidiano', label: 'Trabajo Cotidiano', enabled: true, percentage: 25 },
                { id: `r3-${newAsgId}`, key: 'tareas', label: 'Tareas', enabled: true, percentage: 10 },
                { id: `r4-${newAsgId}`, key: 'evaluaciones', label: 'Evaluaciones / Pruebas', enabled: true, percentage: 45 },
                { id: `r5-${newAsgId}`, key: 'proyectos', label: 'Proyectos', enabled: true, percentage: 15 },
                { id: `r6-${newAsgId}`, key: 'portafolio', label: 'Portafolio', enabled: false, percentage: 0 }
              ],
              taskDefinitions: [
                { id: `t1-${newAsgId}`, number: 1, title: 'Tarea 1', percentage: 5 },
                { id: `t2-${newAsgId}`, number: 2, title: 'Tarea 2', percentage: 5 }
              ],
              examDefinitions: [
                { id: `e1-${newAsgId}`, number: 1, title: 'Evaluación I', percentage: 20 },
                { id: `e2-${newAsgId}`, number: 2, title: 'Evaluación II', percentage: 25 }
              ],
              projectDefinitions: [
                { id: `p1-${newAsgId}`, number: 1, title: 'Proyecto I', percentage: 15 }
              ]
            });
          }
        }

        if (newAssignmentsToCreate.length > 0) {
          await db.assignments.bulkAdd(newAssignmentsToCreate);
          await db.evaluationConfigs.bulkAdd(newConfigsToCreate);
        }
      }

      // 3. Promover a los estudiantes seleccionados (APROBADOS) al nuevo año lectivo
      // Para preservar el historial del año anterior, se crean los nuevos registros de matrícula
      // con un nuevo ID de estudiante ligado a la nueva sección del año targetYear,
      // O se actualiza si es un sistema donde el estudiante tiene un ID por curso.
      // En este sistema, cada Student tiene un groupId. Para conservar el historial de calificaciones
      // ligadas a las sesiones anteriores, creamos el estudiante en el nuevo grupo manteniendo su misma cédula y datos.
      const newStudentsToEnroll: Student[] = [];

      for (const est of evaluatedStudents) {
        const isPromoted = promotionsState[est.student.id];

        if (isPromoted && est.targetSectionCode && est.promotedGrade) {
          const targetGroupId = sectionCodeToNewGroupId[est.targetSectionCode];
          if (targetGroupId) {
            newStudentsToEnroll.push({
              id: `std-${targetYear}-${est.student.idNumber.replace(/[^a-zA-Z0-9]/g, '')}`,
              groupId: targetGroupId,
              idNumber: est.student.idNumber,
              firstName: est.student.firstName,
              firstLastName: est.student.firstLastName,
              secondLastName: est.student.secondLastName,
              accommodation: est.student.accommodation,
              parentContact: est.student.parentContact
            });
          }
        } else if (!isPromoted && !est.isGraduating && est.failedSubjectsCount > 0) {
          // Si reprobó y se desea que permanezca en el mismo nivel para el nuevo año (recursar en la misma sección del nuevo año):
          const sameGradeTargetSection = sectionCodeToNewGroupId[est.sourceGroup.sectionCode];
          if (sameGradeTargetSection) {
            newStudentsToEnroll.push({
              id: `std-${targetYear}-${est.student.idNumber.replace(/[^a-zA-Z0-9]/g, '')}-rep`,
              groupId: sameGradeTargetSection,
              idNumber: est.student.idNumber,
              firstName: est.student.firstName,
              firstLastName: est.student.firstLastName,
              secondLastName: est.student.secondLastName,
              accommodation: est.student.accommodation,
              parentContact: est.student.parentContact
            });
          }
        }
      }

      if (newStudentsToEnroll.length > 0) {
        await db.students.bulkAdd(newStudentsToEnroll);
      }

      // Guardar el año seleccionado como activo en el almacenamiento local
      localStorage.setItem('allin_selected_academic_year', targetYear.toString());

      onYearInitialized(targetYear);
      onClose();
    } catch (err) {
      console.error('Error al aperturar nuevo curso lectivo:', err);
      alert('Ocurrió un error al crear el nuevo año lectivo. Consulta la consola para más detalles.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '16px'
    }}>
      <div className="glass-panel" style={{
        width: '1000px',
        maxWidth: '96vw',
        maxHeight: '92vh',
        background: 'var(--bg-main)',
        borderRadius: '20px',
        border: '1px solid var(--border-subtle)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Cabecera del Modal */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.08), rgba(6, 182, 212, 0.05))'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '46px',
              height: '46px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #4f46e5, #06b6d4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)'
            }}>
              <Sparkles size={24} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
                Apertura y Promoción de Nuevo Año Lectivo
              </h3>
              <p style={{ margin: '3px 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Ciclo Actual: <strong style={{ color: 'var(--text-main)' }}>{currentYear}</strong> ➔ Nuevo Ciclo: <strong style={{ color: '#4f46e5' }}>{targetYear}</strong>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isProcessing}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              padding: '6px',
              borderRadius: '8px'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Indicador de Pasos */}
        <div style={{
          display: 'flex',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)'
        }}>
          <div style={{
            flex: 1,
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            borderBottom: step === 1 ? '3px solid #4f46e5' : '3px solid transparent',
            color: step === 1 ? '#4f46e5' : 'var(--text-muted)',
            fontWeight: step === 1 ? 800 : 600,
            fontSize: '0.85rem'
          }}>
            <span style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              background: step === 1 ? '#4f46e5' : 'rgba(0,0,0,0.08)',
              color: step === 1 ? 'white' : 'inherit',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.75rem'
            }}>1</span>
            Configuración del Período
          </div>

          <div style={{
            flex: 1,
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            borderBottom: step === 2 ? '3px solid #4f46e5' : '3px solid transparent',
            color: step === 2 ? '#4f46e5' : 'var(--text-muted)',
            fontWeight: step === 2 ? 800 : 600,
            fontSize: '0.85rem'
          }}>
            <span style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              background: step === 2 ? '#4f46e5' : 'rgba(0,0,0,0.08)',
              color: step === 2 ? 'white' : 'inherit',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.75rem'
            }}>2</span>
            Promoción de Estudiantes Aprobados ({totalSelectedToPromote})
          </div>

          <div style={{
            flex: 1,
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            borderBottom: step === 3 ? '3px solid #4f46e5' : '3px solid transparent',
            color: step === 3 ? '#4f46e5' : 'var(--text-muted)',
            fontWeight: step === 3 ? 800 : 600,
            fontSize: '0.85rem'
          }}>
            <span style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              background: step === 3 ? '#4f46e5' : 'rgba(0,0,0,0.08)',
              color: step === 3 ? 'white' : 'inherit',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.75rem'
            }}>3</span>
            Confirmación y Apertura
          </div>
        </div>

        {/* Cuerpo del Asistente */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {/* PASO 1: CONFIGURACIÓN GENERAL */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
              <div style={{
                background: 'rgba(79, 70, 229, 0.05)',
                border: '1px solid rgba(79, 70, 229, 0.2)',
                padding: '16px 20px',
                borderRadius: '14px',
                display: 'flex',
                gap: '14px'
              }}>
                <Info size={22} color="#4f46e5" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '0.86rem', lineHeight: '1.5' }}>
                  <strong>¿Cómo funciona el cambio de año lectivo?</strong>
                  <br />
                  Los datos del año actual <strong>({currentYear})</strong> permanecerán guardados intactos (notas, asistencias y reportes). La aplicación creará el espacio de trabajo para el nuevo ciclo lectivo, promoviendo al siguiente nivel a los estudiantes que hayan aprobado sus asignaturas.
                </div>
              </div>

              {/* Año Destino */}
              <div style={{ background: 'var(--bg-surface)', padding: '20px', borderRadius: '14px', border: '1px solid var(--border-subtle)' }}>
                <label style={{ display: 'block', fontSize: '0.9rem', fontWeight: 800, marginBottom: '8px' }}>
                  Nuevo Año Lectivo a Iniciar:
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <input
                    type="number"
                    min={currentYear + 1}
                    max={currentYear + 5}
                    value={targetYear}
                    onChange={e => setTargetYear(Number(e.target.value))}
                    className="input-field"
                    style={{ width: '160px', fontSize: '1.2rem', fontWeight: 800, textAlign: 'center', padding: '10px' }}
                  />
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    (Año lectivo entrante oficial)
                  </span>
                </div>
              </div>

              {/* Opciones de Duplicación de Estructura */}
              <div style={{ background: 'var(--bg-surface)', padding: '20px', borderRadius: '14px', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800 }}>
                  Estructura Base del Nuevo Curso:
                </h4>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={cloneSectionsStructure}
                    onChange={e => setCloneSectionsStructure(e.target.checked)}
                    style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: '#4f46e5' }}
                  />
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700 }}>
                      Clonar secciones existentes ({currentYearGroups.length} secciones en {currentYear})
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Crea automáticamente las mismas secciones para el año {targetYear} (ej. 7-1, 8-1, 10-1) listas para recibir a los estudiantes promovidos o nuevo ingreso.
                    </div>
                  </div>
                </label>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={cloneSubjectAssignments}
                    disabled={!cloneSectionsStructure}
                    onChange={e => setCloneSubjectAssignments(e.target.checked)}
                    style={{ marginTop: '3px', width: '18px', height: '18px', accentColor: '#4f46e5' }}
                  />
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700 }}>
                      Mantener asignación de materias a docentes
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Copia las cargas de materias asignadas a los profesores para que inicien con su horario y listas preparadas en blanco.
                    </div>
                  </div>
                </label>
              </div>

              {/* Resumen del Año que Cierra */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                <div style={{ padding: '14px 18px', background: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Estudiantes Evaluados</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#4f46e5' }}>{evaluatedStudents.length}</div>
                </div>
                <div style={{ padding: '14px 18px', background: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Aprobados para Promoción</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#10b981' }}>{totalApproved}</div>
                </div>
                <div style={{ padding: '14px 18px', background: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Aplazados / Con Reprobación</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#ef4444' }}>{totalFailed}</div>
                </div>
                <div style={{ padding: '14px 18px', background: 'var(--bg-surface)', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>Graduados (Fin de Ciclo)</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#8b5cf6' }}>{totalGraduating}</div>
                </div>
              </div>
            </div>
          )}

          {/* PASO 2: REVISIÓN Y PROMOCIÓN DE ESTUDIANTES */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                    Nómina de Promoción a Grados Superiores
                  </h4>
                  <p style={{ margin: '3px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Solo los estudiantes aprobados están marcados para avanzar de nivel (ej. 7° ➔ 8°). Los reprobados se mantienen en su grado actual.
                  </p>
                </div>

                {/* Acciones Rápidas */}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => handleSelectAllApproved(true)}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.78rem', fontWeight: 700 }}
                  >
                    Seleccionar Todos los Aprobados
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectAllApproved(false)}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.78rem' }}
                  >
                    Deseleccionar
                  </button>
                </div>
              </div>

              {/* Filtros de la Tabla */}
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="Buscar por nombre, cédula o sección..."
                  value={searchStudent}
                  onChange={e => setSearchStudent(e.target.value)}
                  className="input-field"
                  style={{ flex: 1, minWidth: '220px', padding: '8px 12px', fontSize: '0.85rem' }}
                />

                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setFilterPromotionStatus('ALL')}
                    className={`btn btn-sm ${filterPromotionStatus === 'ALL' ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ fontSize: '0.78rem' }}
                  >
                    Todos ({evaluatedStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterPromotionStatus('APPROVED')}
                    className={`btn btn-sm ${filterPromotionStatus === 'APPROVED' ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ fontSize: '0.78rem', color: '#10b981' }}
                  >
                    Solo Aprobados ({totalApproved})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterPromotionStatus('FAILED')}
                    className={`btn btn-sm ${filterPromotionStatus === 'FAILED' ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ fontSize: '0.78rem', color: '#ef4444' }}
                  >
                    Con Reprobación ({totalFailed})
                  </button>
                </div>
              </div>

              {/* Tabla de Estudiantes */}
              <div style={{
                maxHeight: '400px',
                overflowY: 'auto',
                border: '1px solid var(--border-subtle)',
                borderRadius: '12px',
                background: 'var(--bg-surface)'
              }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                      <th style={{ padding: '10px 14px', width: '40px', textAlign: 'center' }}>Promover</th>
                      <th style={{ padding: '10px 14px' }}>Cédula</th>
                      <th style={{ padding: '10px 14px' }}>Estudiante</th>
                      <th style={{ padding: '10px 14px' }}>Nivel Actual ({currentYear})</th>
                      <th style={{ padding: '10px 14px' }}>Promedio Anual</th>
                      <th style={{ padding: '10px 14px' }}>Condición Final</th>
                      <th style={{ padding: '10px 14px' }}>Destino en {targetYear}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEvaluatedStudents.map(est => {
                      const isChecked = !!promotionsState[est.student.id];

                      return (
                        <tr
                          key={est.student.id}
                          style={{
                            borderBottom: '1px solid var(--border-subtle)',
                            background: !est.isPassingAll ? 'rgba(239, 68, 68, 0.04)' : undefined
                          }}
                        >
                          <td style={{ padding: '8px 14px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={est.isGraduating}
                              onChange={() => toggleStudentPromotion(est.student.id)}
                              style={{ width: '16px', height: '16px', accentColor: '#4f46e5', cursor: est.isGraduating ? 'not-allowed' : 'pointer' }}
                            />
                          </td>
                          <td style={{ padding: '8px 14px', fontFamily: 'monospace' }}>
                            {est.student.idNumber}
                          </td>
                          <td style={{ padding: '8px 14px', fontWeight: 700 }}>
                            {est.student.firstLastName} {est.student.secondLastName} {est.student.firstName}
                          </td>
                          <td style={{ padding: '8px 14px' }}>
                            <span style={{
                              padding: '2px 8px',
                              borderRadius: '6px',
                              background: 'var(--bg-card)',
                              border: '1px solid var(--border-subtle)',
                              fontWeight: 600
                            }}>
                              {est.sourceGroup.sectionCode} ({est.sourceGrade}°)
                            </span>
                          </td>
                          <td style={{ padding: '8px 14px', fontWeight: 800 }}>
                            <span style={{ color: est.finalAverage >= 70 ? '#10b981' : '#ef4444' }}>
                              {est.finalAverage}
                            </span>
                          </td>
                          <td style={{ padding: '8px 14px' }}>
                            {est.isPassingAll ? (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                color: '#10b981',
                                fontWeight: 700
                              }}>
                                <CheckCircle2 size={14} />
                                Aprobado
                              </span>
                            ) : (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                color: '#ef4444',
                                fontWeight: 700
                              }} title={`Reprobó: ${est.failedSubjectsNames.join(', ')}`}>
                                <AlertTriangle size={14} />
                                {est.failedSubjectsCount} Reprobada(s)
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '8px 14px' }}>
                            {est.isGraduating ? (
                              <span style={{
                                padding: '3px 8px',
                                borderRadius: '6px',
                                background: 'rgba(139, 92, 246, 0.1)',
                                color: '#8b5cf6',
                                fontWeight: 700,
                                fontSize: '0.75rem'
                              }}>
                                🎓 Graduado
                              </span>
                            ) : isChecked ? (
                              <span style={{
                                padding: '3px 8px',
                                borderRadius: '6px',
                                background: 'rgba(16, 185, 129, 0.1)',
                                color: '#10b981',
                                fontWeight: 800,
                                fontSize: '0.78rem'
                              }}>
                                Avanza a {est.targetSectionCode} ({est.promotedGrade}°)
                              </span>
                            ) : (
                              <span style={{
                                padding: '3px 8px',
                                borderRadius: '6px',
                                background: 'rgba(239, 68, 68, 0.1)',
                                color: '#ef4444',
                                fontWeight: 700,
                                fontSize: '0.75rem'
                              }}>
                                Repite {est.sourceGroup.sectionCode} ({est.sourceGrade}°)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PASO 3: CONFIRMACIÓN Y APERTURA */}
          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ textAlign: 'center', padding: '16px 0' }}>
                <div style={{
                  width: '60px',
                  height: '60px',
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.1)',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px auto'
                }}>
                  <Sparkles size={32} />
                </div>
                <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>
                  ¿Listo para aperturar el Año Lectivo {targetYear}?
                </h3>
                <p style={{ margin: '6px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Por favor revisa el resumen de las operaciones que se aplicarán en la base de datos:
                </p>
              </div>

              <div style={{
                background: 'var(--bg-surface)',
                borderRadius: '14px',
                border: '1px solid var(--border-subtle)',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9rem' }}>
                  <Check size={18} color="#10b981" />
                  <span>
                    <strong>Ciclo Lectivo {currentYear}:</strong> Queda sellado e histórico. No se perderá ninguna nota, asistencia ni planeamiento.
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9rem' }}>
                  <Check size={18} color="#10b981" />
                  <span>
                    <strong>Nuevas Secciones {targetYear}:</strong> {cloneSectionsStructure ? `Se crearán las secciones del nuevo curso lectivo ${targetYear}.` : 'No se duplicarán secciones automáticas.'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9rem' }}>
                  <Check size={18} color="#10b981" />
                  <span>
                    <strong>Estudiantes Aprobados:</strong> Se promoverán <strong>{totalSelectedToPromote} estudiantes</strong> al nivel inmediatamente superior.
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9rem' }}>
                  <Check size={18} color="#10b981" />
                  <span>
                    <strong>Estudiantes no promovidos / Reprobados:</strong> Permanecerán en el mismo nivel para recursar en el ciclo {targetYear}.
                  </span>
                </div>
                {cloneSubjectAssignments && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9rem' }}>
                    <Check size={18} color="#10b981" />
                    <span>
                      <strong>Docentes:</strong> Se replicarán sus asignaciones de materia en blanco para comenzar las evaluaciones de {targetYear}.
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer con Botones de Navegación */}
        <div style={{
          padding: '16px 24px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--bg-card)'
        }}>
          <div>
            {step > 1 && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setStep((step - 1) as any)}
                className="btn btn-secondary"
                style={{ fontWeight: 700 }}
              >
                Volver
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              type="button"
              disabled={isProcessing}
              onClick={onClose}
              className="btn btn-ghost"
            >
              Cancelar
            </button>

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((step + 1) as any)}
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}
              >
                <span>Siguiente Paso</span>
                <ArrowRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleExecuteApertura}
                className="btn btn-primary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 800,
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  borderColor: '#10b981'
                }}
              >
                {isProcessing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Aperturando Ciclo {targetYear}...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>Confirmar y Comenzar Año {targetYear}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
