// ============================================================
// PROGRAM DATA
// ============================================================
// The program has changed over time, so each version records the date it took
// effect. A session is always shown and judged against the version in effect on
// its date — swapping an exercise never makes old sessions look incomplete.
//
// Exercise names are the key that links logged sets across sessions, so renaming
// one splits its history in two. Reuse a name only for the same movement.
export const ACTIVE_DAYS = [1, 2];
export const WEEKLY_TARGET = ACTIVE_DAYS.length;

// A "quick session" is every set of the first QUICK_LIFT_COUNT main lifts. The
// program allows stopping after the presses on a short day.
export const QUICK_LIFT_COUNT = 3;

// Weight added when progression says to go up. Bodyweight work progresses by reps.
export const INCREMENTS = {
  kg: { barbell: 2.5, dumbbell: 2, machine: 5 },
  lb: { barbell: 5, dumbbell: 5, machine: 10 },
};

export const DAY_LABELS = {
  1: 'Hinge & Pull',
  2: 'Legs & Row',
  3: 'Split Squat & Press',
};

const ex = (name, sets, repTarget, restSeconds, equipment, optional = false) =>
  ({ name, sets, repTarget, restSeconds, equipment, optional });

const DAY_3_LEGACY = [
  ex('Bulgarian Split Squats', 3, '10-12', 120, 'dumbbell'),
  ex('DB Row', 3, '10-12', 120, 'dumbbell'),
  ex('Close-grip Bench Press', 3, '8-10', 120, 'barbell'),
  ex('Barbell Bicep Curls', 3, '10-12', 120, 'barbell', true),
  ex('Toes to Bar', 2, 'To failure', 90, 'bodyweight', true),
  ex('Skull Crushers', 3, '10-12', 90, 'barbell', true),
];

const BARBELL_DAY_2 = [
  ex('Zercher Squat', 5, '6-8', 120, 'barbell'),
  ex('Barbell Row', 3, '8-10', 120, 'barbell'),
  ex('Half-kneeling Landmine Press', 3, '8-10', 120, 'barbell'),
  ex('Hammer Bicep Curls', 3, '10-12', 60, 'dumbbell', true),
  ex('Toes to Bar', 2, 'To failure', 90, 'bodyweight', true),
  ex('Single-arm DB Lateral Raises', 2, '12-15', 90, 'dumbbell', true),
];

const DAY_1_OPTIONAL = [
  ex('Incline Bicep Curls', 3, '10-12', 60, 'dumbbell', true),
  ex('Toes to Bar', 2, 'To failure', 90, 'bodyweight', true),
  ex('Lu Lateral Raises', 2, '10-12', 90, 'dumbbell', true),
];

const PROGRAM_VERSIONS = [
  {
    from: '0000-01-01', // original 3-day barbell program
    days: {
      1: [
        ex('Trap Bar Deadlift', 3, '4-6', 120, 'barbell'),
        ex('Pull-ups', 3, '6-8', 120, 'bodyweight'),
        ex('Low Incline DB Press', 3, '8-10', 120, 'dumbbell'),
        ...DAY_1_OPTIONAL,
      ],
      2: BARBELL_DAY_2,
      3: DAY_3_LEGACY,
    },
  },
  {
    from: '2026-10-22', // 2 days/week; Day 1 gains a row
    days: {
      1: [
        ex('Trap Bar Deadlift', 3, '4-6', 120, 'barbell'),
        ex('Pull-ups', 3, '6-8', 120, 'bodyweight'),
        ex('Low Incline DB Press', 3, '8-10', 120, 'dumbbell'),
        ex('Barbell Row', 3, '8-10', 120, 'barbell'),
        ...DAY_1_OPTIONAL,
      ],
      2: BARBELL_DAY_2,
      3: DAY_3_LEGACY,
    },
  },
  {
    from: '2026-12-29', // machine/dumbbell swaps: nothing that needs a bar loaded
    days: {
      1: [
        ex('Dumbbell RDL', 3, '8-10', 120, 'dumbbell'),
        ex('Pull-ups', 3, '6-8', 120, 'bodyweight'),
        ex('Low Incline DB Press', 3, '8-10', 120, 'dumbbell'),
        ex('Chest-Supported Machine Row', 3, '8-10', 120, 'machine'),
        ex('Incline Bicep Curls', 3, '10-12', 60, 'dumbbell'),
        ex('Lu Lateral Raises', 3, '10-12', 90, 'dumbbell'),
        ex('Toes to Bar', 2, 'To failure', 90, 'bodyweight', true),
      ],
      2: [
        ex('Leg Press', 4, '8-10', 120, 'machine'),
        ex('Machine Chest Press', 3, '8-10', 120, 'machine'),
        ex('Seated Cable Row', 3, '8-10', 120, 'machine'),
        ex('Machine Shoulder Press', 3, '8-10', 120, 'machine'),
        ex('Single-arm DB Lateral Raises', 3, '12-15', 90, 'dumbbell'),
        ex('Hammer Bicep Curls', 3, '10-12', 60, 'dumbbell', true),
        ex('Toes to Bar', 2, 'To failure', 90, 'bodyweight', true),
      ],
      3: DAY_3_LEGACY,
    },
  },
];

// The exercises for a day as programmed on a given date (YYYY-MM-DD).
export function programFor(dayNumber, date) {
  const version = PROGRAM_VERSIONS.filter((v) => v.from <= date).pop();
  return version.days[dayNumber] || [];
}

export function findExerciseInProgram(dayNumber, date, name) {
  return programFor(dayNumber, date).find((e) => e.name === name);
}

// Newest program first, so the Progress picker leads with exercises you still do.
export function allExerciseNames() {
  const names = [];
  for (const version of [...PROGRAM_VERSIONS].reverse()) {
    for (const day of [...ACTIVE_DAYS, 3]) {
      for (const e of version.days[day] || []) {
        if (!names.includes(e.name)) names.push(e.name);
      }
    }
  }
  return names;
}

// "8-10" -> { min: 8, max: 10 }; "To failure" -> null.
export function parseRepRange(repTarget) {
  const match = /^(\d+)-(\d+)$/.exec(repTarget);
  return match ? { min: Number(match[1]), max: Number(match[2]) } : null;
}
