const config = require('../config');
const Settings = require('../models/Settings');

// Snapshot of the env/boot defaults, so "reset" can restore them.
const DEFAULTS = JSON.parse(JSON.stringify(config.game));

const int = (min, max) => (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || !Number.isInteger(n)) return { error: 'must be a whole number' };
  if (n < min) return { error: `must be >= ${min}` };
  if (max != null && n > max) return { error: `must be <= ${max}` };
  return { value: n };
};
const num = (min) => (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return { error: 'must be a number' };
  if (n < min) return { error: `must be >= ${min}` };
  return { value: n };
};
const bool = (v) => {
  if (typeof v === 'boolean') return { value: v };
  if (v === 'true' || v === 'false') return { value: v === 'true' };
  return { error: 'must be true or false' };
};
const str = (v) => ({ value: String(v ?? '').trim() });
const oneOf = (...opts) => (v) => (opts.includes(v) ? { value: v } : { error: `must be one of ${opts.join(', ')}` });

// Every game setting the admin panel may change, with its validator.
const EDITABLE = {
  intervalMs: int(10 * 1000, 365 * 24 * 60 * 60 * 1000), // 10s .. 1 year
  numberCount: int(1, 100000),
  numberIncrement: int(1, 100000),
  numberPrice: num(0),
  prizeLkr: num(0),
  prizeChipsOverride: num(0),
  prizeMode: oneOf('fixed', 'pool'),
  poolPercent: num(0),
  poolSeedChips: num(0),
  lkrPerChipOverride: num(0),
  maxNumbersPerUser: int(0, 100000),
  purchasesEnabled: bool,
  drawFromSoldOnly: bool,
  endWhenSoldOut: bool,
  winnerRevealDelayMs: int(0, 120000),
  spectatorSessionUuid: str,
};

let announcement = { message: '', type: 'info', active: false, updatedAt: null };

function applyToConfig(overrides) {
  for (const [k, v] of Object.entries(overrides || {})) {
    if (k in EDITABLE) config.game[k] = v;
  }
  // Keep derived/legacy fields consistent.
  config.game.oneNumberPerUser = config.game.maxNumbersPerUser === 1;
  const totalMin = Math.round(config.game.intervalMs / 60000);
  config.game.intervalHours = Math.floor(totalMin / 60);
  config.game.intervalMinutes = totalMin % 60;
}

async function getDoc() {
  let doc = await Settings.findOne({ key: 'global' });
  if (!doc) doc = await Settings.create({ key: 'global', game: {} });
  return doc;
}

/** Load saved overrides from MongoDB into the live config. Call on boot. */
async function load() {
  const doc = await getDoc();
  applyToConfig(doc.game);
  if (doc.announcement) announcement = doc.announcement.toObject ? doc.announcement.toObject() : doc.announcement;
  console.log('[settings] loaded admin overrides:', Object.keys(doc.game || {}).join(', ') || 'none');
}

function validate(patch) {
  const clean = {};
  const errors = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (k === 'poolPercent' && Number(v) > 100) {
      errors[k] = 'must be <= 100';
      continue;
    }
    if (!(k in EDITABLE)) {
      errors[k] = 'unknown setting';
      continue;
    }
    const r = EDITABLE[k](v);
    if (r.error) errors[k] = r.error;
    else clean[k] = r.value;
  }
  return { clean, errors };
}

/** Validate + persist + apply a partial settings update. */
async function update(patch) {
  const { clean, errors } = validate(patch);
  if (Object.keys(errors).length) {
    const err = new Error(
      'Invalid settings: ' + Object.entries(errors).map(([k, e]) => `${k} ${e}`).join('; ')
    );
    err.status = 400;
    err.details = errors;
    throw err;
  }
  const doc = await getDoc();
  doc.game = { ...(doc.game || {}), ...clean };
  doc.markModified('game');
  await doc.save();
  applyToConfig(clean);
  return getEffective();
}

/** Drop overrides (all, or the listed keys) and go back to env defaults. */
async function reset(keys) {
  const doc = await getDoc();
  const list = Array.isArray(keys) && keys.length ? keys : Object.keys(EDITABLE);
  const next = { ...(doc.game || {}) };
  for (const k of list) {
    delete next[k];
    if (k in EDITABLE) config.game[k] = DEFAULTS[k];
  }
  doc.game = next;
  doc.markModified('game');
  await doc.save();
  applyToConfig({});
  return getEffective();
}

function getEffective() {
  const out = {};
  for (const k of Object.keys(EDITABLE)) out[k] = config.game[k];
  return out;
}

// --- Per-session overrides -------------------------------------------------
// A session may override any game setting except the ones that only make
// sense globally. Anything it leaves out follows the global value live.
const SESSION_EXCLUDED = ['spectatorSessionUuid'];
const SESSION_KEYS = Object.keys(EDITABLE).filter((k) => !SESSION_EXCLUDED.includes(k));

function sessionOverrides(session) {
  const raw = session?.settings || {};
  const out = {};
  for (const k of SESSION_KEYS) if (raw[k] !== undefined && raw[k] !== null) out[k] = raw[k];
  return out;
}

/**
 * The game config a session actually runs with: global config.game with the
 * session's overrides on top. Ticket sales are a global kill switch, so a
 * session can turn its own sales off but never on while the global switch is off.
 */
function effectiveFor(session) {
  const own = sessionOverrides(session);
  const cfg = { ...config.game, ...own };
  cfg.purchasesEnabled = config.game.purchasesEnabled && (own.purchasesEnabled ?? true);
  cfg.oneNumberPerUser = cfg.maxNumbersPerUser === 1;
  return cfg;
}

function validateSession(patch) {
  const bad = Object.keys(patch || {}).filter((k) => !SESSION_KEYS.includes(k));
  const { clean, errors } = validate(
    Object.fromEntries(Object.entries(patch || {}).filter(([k]) => SESSION_KEYS.includes(k)))
  );
  for (const k of bad) errors[k] = 'cannot be set per session';
  if (Object.keys(errors).length) {
    const err = new Error(
      'Invalid session settings: ' + Object.entries(errors).map(([k, e]) => `${k} ${e}`).join('; ')
    );
    err.status = 400;
    err.details = errors;
    throw err;
  }
  return clean;
}

async function getOverrides() {
  const doc = await getDoc();
  return doc.game || {};
}

function getAnnouncement() {
  return announcement;
}

async function setAnnouncement({ message, type, active }) {
  const doc = await getDoc();
  const allowed = ['info', 'success', 'warning', 'error'];
  doc.announcement = {
    message: String(message ?? doc.announcement?.message ?? '').slice(0, 500),
    type: allowed.includes(type) ? type : doc.announcement?.type || 'info',
    active: typeof active === 'boolean' ? active : Boolean(message),
    updatedAt: new Date(),
  };
  await doc.save();
  announcement = doc.announcement.toObject ? doc.announcement.toObject() : doc.announcement;
  return announcement;
}

module.exports = {
  EDITABLE_KEYS: Object.keys(EDITABLE),
  SESSION_KEYS,
  DEFAULTS,
  sessionOverrides,
  effectiveFor,
  validateSession,
  load,
  update,
  reset,
  getEffective,
  getOverrides,
  getAnnouncement,
  setAnnouncement,
};
