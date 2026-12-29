import { WEEKLY_TARGET, QUICK_LIFT_COUNT, INCREMENTS, programFor, parseRepRange } from './program.js';
import { formatNumber, weekStartStr } from './utils.js';

// ============================================================
// DERIVED STATS
// ============================================================
// Everything here is derived from the sessions + sets tables on every change,
// never stored, so the schema stays unchanged.

// A set counts once it has reps or weight. Old rows logged with both empty don't.
function isCounted(set) {
  return set.reps != null || set.weight != null;
}

// Epley estimated one-rep max. Only meaningful for loaded sets.
export function e1rm(weight, reps) {
  if (weight == null || reps == null || weight <= 0 || reps < 1) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

export function setVolume(set) {
  return set.weight > 0 && set.reps > 0 ? set.weight * set.reps : 0;
}

// ============================================================
// INDEX
// ============================================================
// Sessions without any sets (e.g. every set was removed) don't count anywhere.
export function buildIndex(sessions, sets) {
  const setsBySession = {};
  for (const s of sets) {
    (setsBySession[s.session_id] ||= []).push(s);
  }
  const sessionsAsc = sessions
    .filter((s) => setsBySession[s.id] && setsBySession[s.id].length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const sessionById = Object.fromEntries(sessionsAsc.map((s) => [s.id, s]));
  return { sessionsAsc, sessionById, setsBySession };
}

export function setsFor(index, sessionId, exerciseName) {
  return (index.setsBySession[sessionId] || [])
    .filter((s) => s.exercise_name === exerciseName)
    .sort((a, b) => a.set_number - b.set_number);
}

export function sessionVolume(index, sessionId) {
  return (index.setsBySession[sessionId] || []).reduce((sum, s) => sum + setVolume(s), 0);
}

// ============================================================
// SESSION COMPLETION
// ============================================================
// Judged against the program in effect on the session's date.
export function sessionCompletion(index, session) {
  const program = programFor(session.day_number, session.date);
  const sets = (session.id && index.setsBySession[session.id]) || [];
  const isDone = (ex) => sets.filter((s) => s.exercise_name === ex.name && isCounted(s)).length >= ex.sets;
  const main = program.filter((e) => !e.optional);
  const mainDone = main.map(isDone);
  const full = main.length > 0 && mainDone.every(Boolean);
  const quick = mainDone.slice(0, QUICK_LIFT_COUNT).every(Boolean);
  return { full, quick, tier: full ? 'full' : quick ? 'quick' : 'partial' };
}

// ============================================================
// PERSONAL RECORDS
// ============================================================
// Walks sessions oldest-first and flags a session whose best set for an exercise
// beats every earlier session. Loaded sets compare by estimated 1RM; unloaded
// (bodyweight) sets compare by reps. An exercise's first session only sets the
// baseline, so it's never a PR. At most one PR per exercise per session.
export function computePRs(index) {
  const best = {};
  const bySession = {};
  for (const sess of index.sessionsAsc) {
    const sessionBest = {};
    for (const s of index.setsBySession[sess.id]) {
      const b = (sessionBest[s.exercise_name] ||= { e1rm: null, reps: null });
      const est = e1rm(s.weight, s.reps);
      if (est != null) b.e1rm = Math.max(b.e1rm ?? 0, est);
      else if (!(s.weight > 0) && s.reps != null) b.reps = Math.max(b.reps ?? 0, s.reps);
    }
    const prs = [];
    for (const [name, b] of Object.entries(sessionBest)) {
      const prev = best[name];
      if (prev) {
        if (b.e1rm != null && prev.e1rm != null && b.e1rm > prev.e1rm) {
          prs.push({ exercise: name, kind: 'e1rm', value: b.e1rm, previous: prev.e1rm });
        } else if (b.reps != null && prev.reps != null && b.reps > prev.reps) {
          prs.push({ exercise: name, kind: 'reps', value: b.reps, previous: prev.reps });
        }
      }
      const next = (best[name] ||= { e1rm: null, reps: null });
      if (b.e1rm != null) next.e1rm = Math.max(next.e1rm ?? 0, b.e1rm);
      if (b.reps != null) next.reps = Math.max(next.reps ?? 0, b.reps);
    }
    if (prs.length) bySession[sess.id] = prs;
  }
  return { bySession, best };
}

// ============================================================
// WEEKS
// ============================================================
// Sessions per week (Mon-Sun), and which weeks reached WEEKLY_TARGET. Used for
// the "this week" count and the consistency heatmap.
export function computeWeeks(index, today) {
  const counts = {};
  for (const sess of index.sessionsAsc) {
    const wk = weekStartStr(sess.date);
    counts[wk] = (counts[wk] || 0) + 1;
  }
  const currentWeek = weekStartStr(today);
  const metWeeks = new Set(Object.keys(counts).filter((wk) => counts[wk] >= WEEKLY_TARGET));
  const firstWeek = index.sessionsAsc.length ? weekStartStr(index.sessionsAsc[0].date) : null;
  return { counts, currentWeek, currentCount: counts[currentWeek] || 0, metWeeks, firstWeek };
}

// ============================================================
// PROGRESSION (double progression)
// ============================================================
// Once every working set reaches the top of the rep range, add weight and drop
// back to the bottom of the range. Otherwise keep the weight and add a rep.
// "To failure" work just tries to beat last time.
export function suggestProgression(ex, priorSets, unit) {
  if (!priorSets || priorSets.length === 0) return null;
  const range = parseRepRange(ex.repTarget);
  const working = priorSets.filter((s) => s.set_number <= ex.sets);
  const loaded = working.some((s) => s.weight > 0);
  const toppedOut = !!range && working.length >= ex.sets && working.every((s) => s.reps != null && s.reps >= range.max);
  const increment = (INCREMENTS[unit] || INCREMENTS.kg)[ex.equipment];
  const bump = toppedOut && loaded && increment ? increment : 0;

  function forSet(setNumber) {
    const prior = priorSets.find((s) => s.set_number === setNumber) || priorSets[priorSets.length - 1];
    const weight = prior.weight == null ? null : prior.weight + (prior.weight > 0 ? bump : 0);
    let reps = null;
    if (prior.reps != null) {
      if (!range) reps = prior.reps + 1;
      else if (bump) reps = range.min;
      else reps = Math.min(range.max, Math.max(range.min, prior.reps + 1));
    }
    return { weight, reps, prior: priorSets.find((s) => s.set_number === setNumber) || null };
  }

  let tip;
  if (!range) tip = 'Beat last time by a rep';
  else if (bump) tip = `Top of range on every set last time: +${formatNumber(bump)} ${unit}`;
  else if (toppedOut) tip = 'Top of range on every set: add load or slow the lowering';
  else tip = `Same weight, chase ${range.max} reps on every set`;
  return { tip, bumped: bump > 0, forSet };
}

// ============================================================
// ENTRY POINT
// ============================================================
export function computeAll(sessions, sets, today) {
  const index = buildIndex(sessions, sets);
  return {
    index,
    prs: computePRs(index),
    weeks: computeWeeks(index, today),
  };
}

