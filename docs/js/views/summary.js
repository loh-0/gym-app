import { state } from '../state.js';
import { DAY_LABELS } from '../program.js';
import { escapeHtml, formatDateLong, formatNumber, ICONS } from '../utils.js';
import { sessionCompletion, sessionVolume } from '../stats.js';

// ============================================================
// WORKOUT SUMMARY — shown after "Finish workout" or from History
// ============================================================
const TIER_LABELS = { full: 'Full workout', quick: 'Short version', partial: 'Partial workout' };

// Minutes from first to last logged set, when that's plausible (back-logged
// sessions have all their sets entered in a burst, or days later).
function durationMinutes(sets) {
  if (sets.length < 2) return null;
  const times = sets.map((s) => new Date(s.created_at).getTime());
  const minutes = Math.round((Math.max(...times) - Math.min(...times)) / 60000);
  return minutes >= 5 && minutes <= 240 ? minutes : null;
}

export function formatPr(pr, unit) {
  return pr.kind === 'e1rm'
    ? `${pr.exercise}: est. 1RM ${formatNumber(pr.value, 1)} ${unit} (was ${formatNumber(pr.previous, 1)})`
    : `${pr.exercise}: ${pr.value} reps (was ${pr.previous})`;
}

export function openSummary(sessionId, { fresh = false } = {}) {
  const d = state.derived;
  const sess = d.index.sessionById[sessionId];
  if (!sess) return;
  const completion = sessionCompletion(d.index, sess);
  const prs = d.prs.bySession[sessionId] || [];
  const sets = d.index.setsBySession[sessionId];
  const volume = sessionVolume(d.index, sessionId);
  const prevSameDay = [...d.index.sessionsAsc].reverse().find((s) => s.date < sess.date && s.day_number === sess.day_number);
  const prevVolume = prevSameDay ? sessionVolume(d.index, prevSameDay.id) : 0;
  const volumeDelta = prevVolume > 0 ? Math.round((volume / prevVolume - 1) * 100) : null;
  const minutes = durationMinutes(sets);

  const deltaHtml = volumeDelta == null
    ? '<span class="s"></span>'
    : `<span class="s ${volumeDelta >= 0 ? 'up' : ''}">${volumeDelta >= 0 ? '+' : ''}${volumeDelta}% vs last</span>`;

  document.getElementById('summary-sheet').innerHTML = `
    <span class="summary-eyebrow">${escapeHtml(formatDateLong(sess.date))} · Day ${sess.day_number} · ${escapeHtml(DAY_LABELS[sess.day_number])}</span>
    <h2 class="summary-title" id="summary-title">${fresh ? 'Workout done' : 'Workout summary'}</h2>
    <span class="summary-tier ${completion.tier}">${TIER_LABELS[completion.tier]}</span>
    <div class="tiles">
      <div class="tile lavender"><span class="k">Sets</span><span class="v">${sets.length}</span><span class="s"></span></div>
      <div class="tile peach"><span class="k">Volume (${state.unit})</span><span class="v">${formatNumber(volume, 0)}</span>${deltaHtml}</div>
      <div class="tile blue"><span class="k">Time</span><span class="v">${minutes ? `${minutes}m` : '—'}</span><span class="s"></span></div>
    </div>
    ${prs.length ? `
    <div class="summary-section">
      <h4>Personal records</h4>
      ${prs.map((pr) => `<div class="summary-item"><span class="icon">${ICONS.trophy}</span><span>${escapeHtml(formatPr(pr, state.unit))}</span></div>`).join('')}
    </div>` : ''}
    <button class="btn btn-primary btn-block" data-action="close-summary">Done</button>`;

  document.getElementById('summary-modal').classList.remove('hidden');
}

export function closeSummary() {
  document.getElementById('summary-modal').classList.add('hidden');
}

export function wireSummary() {
  const modal = document.getElementById('summary-modal');
  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.closest('[data-action="close-summary"]')) closeSummary();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSummary();
  });
}
