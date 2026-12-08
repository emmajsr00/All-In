import * as XLSX from 'xlsx';
import type { Student, Group, Subject, EvaluationConfig } from '../types';

export interface SeaStudentGradeRecord {
  student: Student;
  period1Grade: number;
  period2Grade: number;
  annualAverage: number;
  annualCondition: string;
  convocatoria1?: number;
  convocatoria2?: number;
  finalCondition: string;
  faltasJustificadas: number;
  faltasInjustificadas: number;
}

export function exportSeaMepExcel(
  institutionName: string,
  institutionCode: string,
  group: Group,
  subject: Subject,
  teacherName: string,
  records: SeaStudentGradeRecord[],
  exportPeriod: 'I_PERIODO' | 'II_PERIODO' | 'ANUAL' = 'ANUAL'
) {
  // Limpieza de código institucional y de asignatura
  const codInst = institutionCode || '4125';
  const codSub = (subject.code || subject.name.substring(0, 4)).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const anio = group.year || new Date().getFullYear();

  // Encabezado técnico requerido para carga oficial SEA / Plataformas MEP
  const headers = [
    'COD_CENTRO_EDUCATIVO',
    'ANIO_LECTIVO',
    'NIVEL',
    'SECCION',
    'COD_ASIGNATURA',
    'TIPO_IDENTIFICACION',
    'NUM_IDENTIFICACION',
    'PRIMER_APELLIDO',
    'SEGUNDO_APELLIDO',
    'NOMBRE_ESTUDIANTE',
    'NOTA_PERIODO_1',
    'NOTA_PERIODO_2',
    'NOTA_FINAL_ANUAL',
    'ESTRATEGIA_PROMOCION_1',
    'ESTRATEGIA_PROMOCION_2',
    'CONDICION_FINAL',
    'FALTAS_JUSTIFICADAS',
    'FALTAS_INJUSTIFICADAS'
  ];

  const dataRows: (string | number)[][] = [];

  records.forEach(rec => {
    // Limpieza de cédula (solo dígitos numéricos para el SEA)
    const cleanId = rec.student.idNumber.replace(/[^0-9]/g, '');
    const tipoId = cleanId.length === 9 ? 'NACIONAL' : 'EXTRANJERO/DIMEX';

    const p1 = Number(rec.period1Grade.toFixed(1));
    const p2 = exportPeriod === 'I_PERIODO' ? '' : Number(rec.period2Grade.toFixed(1));
    const anual = exportPeriod === 'I_PERIODO' ? '' : Number(rec.annualAverage.toFixed(1));

    dataRows.push([
      codInst,
      anio,
      group.grade,
      group.sectionCode,
      codSub,
      tipoId,
      cleanId || rec.student.idNumber,
      rec.student.firstLastName.toUpperCase().trim(),
      rec.student.secondLastName.toUpperCase().trim(),
      rec.student.firstName.toUpperCase().trim(),
      p1,
      p2,
      anual,
      rec.convocatoria1 !== undefined ? rec.convocatoria1 : '',
      rec.convocatoria2 !== undefined ? rec.convocatoria2 : '',
      rec.finalCondition.toUpperCase(),
      rec.faltasJustificadas,
      rec.faltasInjustificadas
    ]);
  });

  // Hoja 1: PLANTILLA OFICIAL SEA PARA SUBIDA
  const wsData = [headers, ...dataRows];
  const wsSea = XLSX.utils.aoa_to_sheet(wsData);

  // Autoajuste de columnas
  wsSea['!cols'] = [
    { wch: 15 }, // COD_CENTRO_EDUCATIVO
    { wch: 12 }, // ANIO_LECTIVO
    { wch: 8 },  // NIVEL
    { wch: 10 }, // SECCION
    { wch: 14 }, // COD_ASIGNATURA
    { wch: 16 }, // TIPO_IDENTIFICACION
    { wch: 18 }, // NUM_IDENTIFICACION
    { wch: 18 }, // PRIMER_APELLIDO
    { wch: 18 }, // SEGUNDO_APELLIDO
    { wch: 22 }, // NOMBRE_ESTUDIANTE
    { wch: 14 }, // NOTA_P1
    { wch: 14 }, // NOTA_P2
    { wch: 16 }, // NOTA_FINAL
    { wch: 18 }, // ESTRATEGIA_1
    { wch: 18 }, // ESTRATEGIA_2
    { wch: 16 }, // CONDICION_FINAL
    { wch: 14 }, // FALTAS_JUST
    { wch: 14 }  // FALTAS_INJUST
  ];

  // Hoja 2: CARÁTULA INFORMATIVA INSTITUCIONAL
  const coverRows = [
    ['SISTEMA NACIONAL DE EVALUACIÓN DE LOS APRENDIZAJES (SEA - MEP)'],
    ['FICHA TÉCNICA OFICIAL DE EXPORTACIÓN INSTITUCIONAL'],
    [],
    ['INSTITUCIÓN:', institutionName],
    ['CÓDIGO PRESUPUESTARIO:', codInst],
    ['CURSO LECTIVO:', anio],
    ['SECCIÓN:', group.sectionCode],
    ['NIVEL / GRADO:', `${group.grade}°`],
    ['ASIGNATURA:', subject.name],
    ['CÓDIGO OFICIAL ASIGNATURA:', codSub],
    ['DOCENTE RESPONSABLE:', teacherName],
    ['TOTAL ESTUDIANTES REPORTADOS:', records.length],
    ['FECHA GENERACIÓN:', new Date().toLocaleString('es-CR')],
    [],
    ['INSTRUCCIONES PARA LA PLATAFORMA SEA / SIRIMEP:'],
    ['1. La hoja "CARGA_SEA_MEP" contiene el formato exacto requerido por el validador ministerial.'],
    ['2. No altere los encabezados de la fila 1.'],
    ['3. Si su plataforma requiere archivo de texto (.csv), utilice el botón "Exportar SEA (.csv)" en el sistema.']
  ];
  const wsCover = XLSX.utils.aoa_to_sheet(coverRows);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsSea, 'CARGA_SEA_MEP');
  XLSX.utils.book_append_sheet(wb, wsCover, 'FICHA_CONTROL');

  const fileName = `SEA_MEP_${codInst}_${group.sectionCode}_${codSub}_${anio}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

// Exportación en formato CSV estándar delimitado (para importación rápida)
export function exportSeaMepCsv(
  institutionCode: string,
  group: Group,
  subject: Subject,
  records: SeaStudentGradeRecord[]
) {
  const codInst = institutionCode || '4125';
  const codSub = (subject.code || subject.name.substring(0, 4)).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const anio = group.year || new Date().getFullYear();

  const headers = [
    'COD_CENTRO',
    'ANIO',
    'NIVEL',
    'SECCION',
    'COD_MATERIA',
    'CEDULA',
    'PRIMER_APELLIDO',
    'SEGUNDO_APELLIDO',
    'NOMBRE',
    'P1',
    'P2',
    'NOTA_FINAL',
    'CONDICION'
  ];

  const rows = [headers.join(',')];

  records.forEach(r => {
    const cleanId = r.student.idNumber.replace(/[^0-9]/g, '') || r.student.idNumber;
    const line = [
      codInst,
      anio,
      group.grade,
      `"${group.sectionCode}"`,
      codSub,
      cleanId,
      `"${r.student.firstLastName.trim()}"`,
      `"${r.student.secondLastName.trim()}"`,
      `"${r.student.firstName.trim()}"`,
      r.period1Grade.toFixed(1),
      r.period2Grade.toFixed(1),
      r.annualAverage.toFixed(1),
      `"${r.finalCondition.toUpperCase()}"`
    ].join(',');

    rows.push(line);
  });

  const csvContent = '\uFEFF' + rows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `SEA_MEP_${codInst}_${group.sectionCode}_${codSub}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
