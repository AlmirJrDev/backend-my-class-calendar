const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema({
  // Turma dona do registro. Opcional enquanto a migração roda; depois que
  // todo documento tiver uma, vira obrigatório.
  turmaId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Turma',
    index: true
  },
  name: {
    type: String,
    required: [true, 'O nome da matéria é obrigatório'],
    trim: true
  },
  teacher: {
    type: String,
    required: [true, 'O nome do professor é obrigatório'],
    trim: true
  },
  // Código da disciplina no plano de ensino (ex.: G00253.1). Opcional: as
  // matérias cadastradas antes deste campo não têm um.
  code: {
    type: String,
    trim: true
  },
  color: {
    type: String,
    default: '#3b82f6',
    trim: true
  },
  gradeFormula: [
  {
    key: {
      type: String,
      required: true,
      trim: true,
      uppercase: true  // "p1" vira "P1" automaticamente
    },
    label: {
      type: String,
      required: true,
      trim: true
    },
    weight: {
      type: Number,
      required: true,
      min: [0, 'Peso mínimo é 0'],
      max: [1, 'Peso máximo é 1']
    },
    date: {
      type: Date
    },
    // Média de médias: instrumentos com o mesmo grupo (ex.: "M1") formam uma
    // média parcial. O peso acima continua sendo o peso efetivo na média final.
    grupo: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 12
    },
    // Nota mínima neste instrumento para passar direto, além da média.
    notaMinima: {
      type: Number,
      min: 0,
      max: 10
    }
  }
],
minimumGrade: {
  type: Number,
  default: 6.0,
  min: 0,
  max: 10
},
// Exame final: quem não passa direto, mas tem média ≥ mediaMinimaParaExame,
// faz o exame; aprova com pesoDaMedia × média + (1 − pesoDaMedia) × exame ≥
// notaFinalMinima. Ver gradeService.
exame: {
  ativo: { type: Boolean, default: false },
  mediaMinimaParaExame: { type: Number, min: 0, max: 10, default: 4 },
  notaFinalMinima: { type: Number, min: 0, max: 10, default: 5 },
  pesoDaMedia: { type: Number, min: 0, max: 0.95, default: 0.5 }
},
// Recuperação (substitutiva): a nota dela entra no lugar da menor nota entre
// as avaliações de `chaves` (vazio = qualquer uma). Com `soSeMaior`, só
// substitui quando melhora. Ver gradeService.
recuperacao: {
  ativo: { type: Boolean, default: false },
  chaves: { type: [String], default: [] },
  soSeMaior: { type: Boolean, default: true }
},
  // Configuração das aulas por dia da semana
  schedule: [
    {
      dayOfWeek: {
        type: Number,
        required: true,
        min: 0,
        max: 6,
        validate: {
          validator: Number.isInteger,
          message: 'O dia da semana deve ser um número inteiro entre 0 e 6'
        }
      },
      periods: {
        type: [Number],
        required: true,
        validate: {
          validator: function(periods) {
            return periods.length > 0 && periods.every(p => p >= 1 && p <= 5);
          },
          message: 'Os períodos devem estar entre 1 e 5 e ter pelo menos um período'
        }
      }
    }
  ],
  // NOVAS PROPRIEDADES
  semesterStartDate: {
    type: Date,
    required: [true, 'A data de início do semestre é obrigatória']
  },
  semesterEndDate: {
    type: Date,
    required: [true, 'A data de término do semestre é obrigatória']
  },
  totalClasses: {
    type: Number,
    required: [true, 'O total de aulas no semestre é obrigatório'],
    min: [1, 'Deve haver pelo menos 1 aula'],
    validate: {
      validator: Number.isInteger,
      message: 'O total de aulas deve ser um número inteiro'
    }
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'O ID do usuário é obrigatório']
  },
  active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Índices
subjectSchema.index({ userId: 1 });
subjectSchema.index({ userId: 1, active: 1 });
subjectSchema.index({ 'schedule.dayOfWeek': 1 });

// Validação customizada para evitar duplicação de dias
subjectSchema.pre('validate', function(next) {
  if (this.schedule && this.schedule.length > 0) {
    const days = this.schedule.map(s => s.dayOfWeek);
    const uniqueDays = [...new Set(days)];
    
    if (days.length !== uniqueDays.length) {
      return next(new Error('Não é permitido ter o mesmo dia da semana repetido'));
    }
  }
  
  // Validar datas - CORRIGIDO
  if (this.semesterStartDate && this.semesterEndDate) {
    const startDate = new Date(this.semesterStartDate);
    const endDate = new Date(this.semesterEndDate);
    
    if (endDate <= startDate) {
      return next(new Error('A data de término deve ser posterior à data de início'));
    }
  }
  
  next();
});

// Método para obter a grade horária formatada
subjectSchema.methods.getFormattedSchedule = function() {
  const daysOfWeekMap = {
    0: 'Domingo',
    1: 'Segunda',
    2: 'Terça',
    3: 'Quarta',
    4: 'Quinta',
    5: 'Sexta',
    6: 'Sábado'
  };

  return this.schedule.map(s => ({
    day: daysOfWeekMap[s.dayOfWeek],
    dayNumber: s.dayOfWeek,
    periods: s.periods.sort((a, b) => a - b)
  }));
};

// Método para calcular o máximo de faltas permitidas (25%)
subjectSchema.methods.getMaxAbsencesAllowed = function() {
  return Math.floor(this.totalClasses * 0.25);
};

// Método para verificar se o semestre está ativo
subjectSchema.methods.isSemesterActive = function() {
  const now = new Date();
  return now >= this.semesterStartDate && now <= this.semesterEndDate;
};

// Método para calcular aulas restantes no semestre
subjectSchema.methods.getRemainingClasses = async function() {
  const Attendance = mongoose.model('Attendance');
  const attendedClasses = await Attendance.countDocuments({
    subjectId: this._id,
    userId: this.userId
  });
  
  return Math.max(0, this.totalClasses - attendedClasses);
};

module.exports = mongoose.model('Subject', subjectSchema);