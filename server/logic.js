// Pure business logic: dates, review status, six-month rule, validation schemas.
const { z } = require('zod');

const CATEGORIES = ['Education', 'Career', 'Business', 'Finance', 'Personal', 'Other'];
const MOODS = ['calm', 'excited', 'stressed', 'rushed', 'tired', 'pressured'];

const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function isRealDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}
function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addMonths(s, n) {            // Aug 31 + 6 months => Feb 28/29 (clamped)
  const [y, m, d] = s.split('-').map(Number);
  const target = new Date(y, m - 1 + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, last));
  return fmt(target);
}
function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d); }
function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
function today(offsetDays = 0) { return addDays(fmt(new Date()), offsetDays); }

// Status is calculated (never stored), so it can never go out of sync (FR-14).
function reviewStatus(reviewDate, reviewCount, todayStr) {
  if (reviewCount > 0) return 'Completed';
  if (reviewDate > todayStr) return 'Not Yet Due';
  return reviewDate === todayStr ? 'Due' : 'Overdue';
}

const dateStr = z.string().refine(isRealDate, 'Enter a valid date (YYYY-MM-DD).');
const text = (label, max, required) => {
  const base = z.string({ error: `${label} is required.` }).trim().max(max, `${label} is too long (max ${max} characters).`);
  return required ? base.min(1, `${label} is required.`) : base.default('');
};
const rating = (label) => z.number({ error: `${label} must be a number from 1 to 5.` }).int().min(1, `${label} must be from 1 to 5.`).max(5, `${label} must be from 1 to 5.`).nullable().optional();
const reflections = z.array(z.object({ prompt_key: z.string().max(40), answer: z.string().trim().max(2000) })).max(20).optional();

const BIAS_KEYS = require('./prompts').biases.map((b) => b.key);
// 0-100% confidence is also stored on the older 1-5 scale so existing analysis keeps working.
const pctToFive = (p) => (p == null ? null : Math.min(5, Math.max(1, Math.round(p / 25) + 1)));
const decisionSchema = z.object({
  title: text('Title', 150, true),
  description: text('Description', 2000, true),
  category: z.enum(CATEGORIES, { error: 'Choose a category.' }),
  decision_date: dateStr,
  selected_option: text('Selected option', 500, true),
  reasons: text('Reasons', 3000, true),
  expected_outcome: text('Expected outcome', 2000, true),
  alternatives: text('Alternatives', 3000, false),
  evidence: text('Evidence', 3000, false),
  assumptions: text('Assumptions', 3000, false),
  notes: text('Notes', 3000, false),
  premortem: text('Pre-mortem', 2000, false),
  confidence: rating('Confidence'),
  confidence_pct: z.number({ error: 'Confidence must be a number from 0 to 100.' }).int().min(0, 'Confidence must be from 0 to 100%.').max(100, 'Confidence must be from 0 to 100%.').nullable().optional(),
  risk: rating('Perceived risk'),
  rejected_reasons: text('Why you rejected other options', 3000, false),
  timeframe: text('Expected timeframe', 200, false),
  mood: z.enum(MOODS).nullable().optional(),
  review_date: dateStr.optional(),
  reflections,
});
const reviewSchema = z.object({
  review_date: dateStr.optional(),
  actual_outcome: text('Actual outcome', 3000, true),
  match: z.enum(['matched', 'partial', 'not_matched'], { error: 'Say whether the outcome matched your expectation.' }),
  lessons: text('Lessons learned', 3000, true),
  assumptions_correct: z.enum(['yes', 'partly', 'no']).nullable().optional(),
  factors: text('Factors', 3000, false),
  observations: text('Observations', 3000, false),
  recalled_reasoning: text('Recalled reasoning', 3000, false),
  process_rating: rating('Process rating'),
  wrong_assumptions: text('Incorrect assumptions', 3000, false),
  biases: z.array(z.enum(BIAS_KEYS)).max(20).default([]).transform((a) => [...new Set(a)].join(',')).optional(),
  reflections,
});
const registerSchema = z.object({
  name: text('Name', 80, true),
  email: z.string({ error: 'Email is required.' }).trim().toLowerCase().max(254).email('Enter a valid email address.'),
  password: z.string({ error: 'Password is required.' }).min(8, 'Password must be at least 8 characters.').max(72, 'Password is too long (max 72).')
    .regex(/[A-Za-z]/, 'Password needs at least one letter.').regex(/\d/, 'Password needs at least one number.'),
});

module.exports = { pctToFive, CATEGORIES, MOODS, fmt, isRealDate, addMonths, addDays, daysBetween, today, reviewStatus,
  decisionSchema, reviewSchema, registerSchema, z };
