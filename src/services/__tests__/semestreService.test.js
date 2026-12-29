import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { dentroDoSemestre, contarAulas, ehDia, diaDe } = require('../semestreService');

const materia = {
  semesterStartDate: new Date('2026-08-03T03:00:00.000Z'),
  semesterEndDate: new Date('2026-12-16T03:00:00.000Z')
};

describe('dentroDoSemestre', () => {
  it('conta o primeiro e o último dia', () => {
    expect(dentroDoSemestre(materia, '2026-08-03')).toBe(true);
    expect(dentroDoSemestre(materia, '2026-12-16')).toBe(true);
  });

  it('deixa de fora a véspera e as férias', () => {
    expect(dentroDoSemestre(materia, '2026-08-02')).toBe(false);
    expect(dentroDoSemestre(materia, '2026-12-17')).toBe(false);
    expect(dentroDoSemestre(materia, '2026-12-29')).toBe(false);
  });

  it('a presença gravada à 00:00Z do primeiro dia vale', () => {
    expect(dentroDoSemestre(materia, diaDe(new Date('2026-08-03')))).toBe(true);
  });
});

describe('contarAulas', () => {
  it('bate com o total de uma matéria já cadastrada em 2026/2', () => {
    // Estrutura de Dados II: segunda, 3 aulas, 03/08 a 16/12 → 60.
    expect(contarAulas([{ dayOfWeek: 1, periods: [3, 4, 5] }], '2026-08-03', '2026-12-16')).toBe(60);
  });

  it('soma os dias de uma matéria com dois dias na semana', () => {
    const grade = [{ dayOfWeek: 2, periods: [4, 5] }, { dayOfWeek: 3, periods: [1, 2] }];
    expect(contarAulas(grade, '2026-08-03', '2026-08-09')).toBe(4);
  });
});

describe('ehDia', () => {
  it('aceita só um dia que existe', () => {
    expect(ehDia('2027-02-01')).toBe(true);
    expect(ehDia('2027-02-30')).toBe(false);
    expect(ehDia('01/02/2027')).toBe(false);
    expect(ehDia(undefined)).toBe(false);
  });
});
