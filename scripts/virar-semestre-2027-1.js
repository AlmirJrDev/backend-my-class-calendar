/**
 * Vira UMA turma de 2026/2 para 2027/1: cadastra as matérias novas, arquiva as
 * que estavam ativas e troca o semestre da turma.
 *
 *   node scripts/virar-semestre-2027-1.js --turma=<id> --inicio=AAAA-MM-DD --fim=AAAA-MM-DD
 *   (o mesmo, com --apply)    # grava
 *
 * Calendário da UNASP (unasp.edu.br/calendario): aulas de 2027-02-01 a 2027-06-25.
 *
 * Sem --apply só mostra o que faria. Tudo é gravado numa transação: ou vira
 * inteiro ou não muda nada. Rodar de novo não duplica.
 *
 * Nada é apagado: as matérias antigas ficam com active: false e seguram as
 * notas, as presenças e os eventos do semestre passado.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Subject = require('../src/models/subject');
const Turma = require('../src/models/turma');
const { contarAulas, ehDia, diaDe } = require('../src/services/semestreService');

const SEMESTRE = '2027/1';
const APLICAR = process.argv.includes('--apply');
const opcao = (nome) => process.argv.find((a) => a.startsWith(`--${nome}=`))?.split('=')[1];

const NOME_DIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

// Do portal: horários do quadro; código, professor e carga horária (CH) da ficha
// de cada disciplina. O total de aulas é a CH, que é sobre o que a faculdade
// conta o limite de faltas. A fórmula da média entra com o plano de ensino.
const MATERIAS = [
  {
    name: 'Computação Gráfica',
    code: 'G00265.2',
    teacher: 'Fabiano Alves de Souza',
    color: '#3b82f6',
    totalClasses: 40,
    schedule: [{ dayOfWeek: 1, periods: [4, 5] }],
  },
  {
    name: 'Interpretação Bíblica da História',
    code: 'G2577.6',
    teacher: 'Admilson Gonçalves de Almeida',
    color: '#f59e0b',
    totalClasses: 40,
    schedule: [{ dayOfWeek: 2, periods: [2, 3] }],
  },
  {
    name: 'Modelagem de Sistemas',
    code: 'G00562.1',
    teacher: 'Armando Augusto Dias Neto',
    color: '#10b981',
    totalClasses: 80,
    schedule: [{ dayOfWeek: 2, periods: [4, 5] }, { dayOfWeek: 3, periods: [1, 2] }],
  },
  {
    name: 'Arquitetura e Organização de Computadores',
    code: 'G0231.5',
    teacher: 'Robson Silva de Souza',
    color: '#ef4444',
    totalClasses: 60,
    schedule: [{ dayOfWeek: 3, periods: [3, 4, 5] }],
  },
  {
    name: 'Fundamentos WEB',
    code: 'G00565.1',
    teacher: 'Armando Augusto Dias Neto',
    color: '#8b5cf6',
    totalClasses: 60,
    schedule: [{ dayOfWeek: 4, periods: [1, 2, 3] }],
  },
  {
    name: 'Administração de Redes',
    code: 'G00564.1',
    teacher: 'Robson Silva de Souza',
    color: '#ec4899',
    totalClasses: 40,
    schedule: [{ dayOfWeek: 4, periods: [4, 5] }],
  },
];

async function main() {
  const [turmaId, inicio, fim] = [opcao('turma'), opcao('inicio'), opcao('fim')];
  if (!mongoose.isValidObjectId(turmaId)) throw new Error('informe a turma: --turma=<id>');
  if (!ehDia(inicio) || !ehDia(fim) || fim <= inicio) {
    throw new Error('informe o semestre: --inicio=AAAA-MM-DD --fim=AAAA-MM-DD');
  }

  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });

  const turma = await Turma.findById(turmaId);
  if (!turma) throw new Error('turma não encontrada');

  console.log(`\nTurma: ${turma.name}`);
  console.log(APLICAR ? '>>> GRAVAÇÃO\n' : '>>> SIMULAÇÃO (use --apply para gravar)\n');
  console.log(`Semestre: ${turma.semester ?? '-'} → ${SEMESTRE} (${inicio} a ${fim})`);

  // Só as desta turma, e só as de outro semestre: rodar de novo não arquiva as novas.
  const ativas = await Subject.find({ turmaId: turma._id, active: true }).sort({ name: 1 });
  const antigas = ativas.filter((m) => diaDe(m.semesterEndDate) < inicio);
  const sobram = ativas.filter((m) => !antigas.includes(m) && !MATERIAS.some((n) => n.name === m.name));

  console.log(`\nArquivar ${antigas.length}:`);
  antigas.forEach((m) => console.log(`  - ${m.name}`));
  if (sobram.length > 0) {
    console.log(`\nContinuam ativas, porque não terminam antes de ${inicio}: ${sobram.map((m) => m.name).join(', ')}`);
  }

  console.log(`\nCadastrar ${MATERIAS.length}:`);
  const novas = [];
  for (const m of MATERIAS) {
    const existe = ativas.some((a) => a.name === m.name && !antigas.includes(a));
    const noCalendario = contarAulas(m.schedule, inicio, fim);
    const grade = m.schedule.map((s) => `${NOME_DIA[s.dayOfWeek]} ${s.periods.join(',')}`).join(' | ');
    console.log(
      `  - ${existe ? '[já existe, não muda] ' : ''}${m.name} (${m.code}) — ${grade} — ` +
        `CH ${m.totalClasses}, ${noCalendario} aulas no calendário — ${m.teacher}`
    );
    if (existe) continue;
    novas.push({
      ...m,
      minimumGrade: 6,
      // T03:00Z = meia-noite em Brasília.
      semesterStartDate: new Date(`${inicio}T03:00:00.000Z`),
      semesterEndDate: new Date(`${fim}T03:00:00.000Z`),
      turmaId: turma._id,
      userId: turma.ownerId,
      active: true,
    });
  }

  // Valida já na simulação, para a gravação não descobrir um dado ruim.
  for (const m of novas) await new Subject(m).validate();
  console.log(`\n${novas.length} matéria(s) válida(s) para gravar.`);

  if (!APLICAR) return;

  await mongoose.connection.transaction(async (session) => {
    if (novas.length > 0) await Subject.create(novas, { session, ordered: true });
    await Subject.updateMany({ _id: { $in: antigas.map((m) => m._id) } }, { active: false }, { session });
    await Turma.updateOne({ _id: turma._id }, { semester: SEMESTRE }, { session, runValidators: true });
  });

  const total = await Subject.countDocuments({ turmaId: turma._id, active: true });
  console.log(`\nGravado. Matérias ativas na turma: ${total}`);
}

main()
  .catch((e) => {
    console.error('\nFALHOU:', e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
