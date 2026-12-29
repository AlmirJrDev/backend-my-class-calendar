/**
 * Regras de semestre, sempre por dia do calendário. As datas do semestre são
 * gravadas à meia-noite de Brasília (03:00Z) e as presenças à 00:00Z: comparar
 * os instantes deixava o primeiro dia de aula fora do semestre.
 */

const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** "2027-02-01" a partir de uma data gravada. */
const diaDe = (data) => new Date(data).toISOString().slice(0, 10);

/** Se o texto é um dia que existe: "2027-02-30" não é. */
exports.ehDia = (texto) => {
  if (typeof texto !== 'string' || !DIA.test(texto)) return false;
  const data = new Date(`${texto}T00:00:00.000Z`);
  return !Number.isNaN(data.getTime()) && diaDe(data) === texto;
};

/** Se o dia (AAAA-MM-DD) cai no semestre da matéria, contando o primeiro e o último. */
exports.dentroDoSemestre = (materia, dia) =>
  (!materia.semesterStartDate || dia >= diaDe(materia.semesterStartDate)) &&
  (!materia.semesterEndDate || dia <= diaDe(materia.semesterEndDate));

/** Aulas entre dois dias (inclusive): cada ocorrência do dia da semana × nº de períodos. */
exports.contarAulas = (schedule, inicio, fim) => {
  let total = 0;
  const cursor = new Date(`${inicio}T12:00:00.000Z`);
  const ultimo = new Date(`${fim}T12:00:00.000Z`);
  while (cursor <= ultimo) {
    for (const { dayOfWeek, periods } of schedule) {
      if (cursor.getUTCDay() === dayOfWeek) total += periods.length;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return total;
};

exports.diaDe = diaDe;
