const MAX_ALIAS_DEPTH = 8

export function normalizeToken(value) {
  return String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

const hasWord = (text, word) => new RegExp(`(^|_)${word}(_|$)`).test(text)

// `text` must already be normalized.
export function matchesRule(text, rule, notes = '') {
  if (rule.requireNotes && !rule.requireNotes.test(String(notes ?? ''))) return false
  if (rule.onlyWords && !text.split('_').every((word) => rule.onlyWords.includes(word))) return false
  const found = rule.keywords.some((kw) => {
    const word = normalizeToken(kw)
    return rule.requireWordBoundary ? hasWord(text, word) : text.includes(word)
  })
  const required = (rule.requireAllOf ?? []).every((group) =>
    group.some((word) => hasWord(text, normalizeToken(word))),
  )
  return found && required && !(rule.excludeIfAny ?? []).some((word) => hasWord(text, normalizeToken(word)))
}

// Follows `alias_of` links; a missing target or a cycle yields undefined.
export function dereference(library, key) {
  const get = (k) => (Object.hasOwn(library, k) ? library[k] : undefined)
  let entry = get(key)
  for (let depth = 0; entry?.alias_of; depth++) {
    if (depth >= MAX_ALIAS_DEPTH) return undefined
    entry = get(entry.alias_of)
  }
  return entry
}

const POSTURES = [
  ['supine', /\b(?:lie|lying|lay|rest|recline)\b[^,.;]{0,30}\b(?:on|onto) your back\b|\bsupine\b|\bface[\s-]up\b/i],
  ['prone', /\b(?:lie|lying|lay|rest)\b[^,.;]{0,30}\b(?:on|onto) your (?:stomach|belly|front|chest)\b|\bprone\b|\bface[\s-]down\b/i],
  ['side_lying', /\b(?:lie|lying|lay|rest)\b[^,.;]{0,30}\b(?:on|onto) (?:your|one) (?:left |right )?side\b|\bside[\s-]lying\b/i],
  ['quadruped', /\ball[\s-]fours\b|\bhands and knees\b|\btabletop\b|\bquadruped\b/i],
  ['plank', /\bplank\b|\bpush[\s-]?up position\b/i],
  ['kneeling', /\bkneel(?:ing)?\b/i],
  ['seated', /\b(?:sit|sitting|seated)\b|\blong[\s-]sit\b/i],
  ['hanging', /\bhang(?:ing)? from\b|\bdead hang\b/i],
  ['standing', /\bstand(?:ing)?\b/i],
]

// The starting position: the first one mentioned, or null when the text does not say.
export function detectPosture(text) {
  const found = POSTURES
    .map(([posture, pattern]) => ({ posture, index: String(text ?? '').search(pattern) }))
    .filter(({ index }) => index >= 0)
    .sort((a, b) => a.index - b.index)
  // "Kneel on all fours" is a quadruped position.
  if (found[0]?.posture === 'kneeling' && found.some(({ posture }) => posture === 'quadruped')) return 'quadruped'
  return found[0]?.posture ?? null
}

// Form cues start with the setup, so only their first sentence describes the starting position.
export const setupCue = (notes) => String(notes ?? '').trim().match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? String(notes ?? '').trim()

// These movements have materially different positions from the available generic poses.
// Do not let a broad pattern or an incorrect model slug turn them into a misleading demo.
const UNSUPPORTED_MOVEMENTS = [
  'bench_press', 'chest_press', 'floor_press', 'handstand', 'pike_push',
  'side_plank', 'wall_sit', 'sit_up', 'cobra', 'warrior_two', 'warrior_2', 'thruster',
  'hollow_body', 'seated_row', 'forward_fold', 'l_sit',
]

function explicitCatCowArmReach(notes) {
  const action = /\b(?:reach(?:es|ing)?|extend(?:s|ed|ing)?|lift(?:s|ed|ing)?|rais(?:e|es|ed|ing))\s+(?:(?:one|an?|the|your|right|left|opposite|same|both)\s+){0,3}(?:arms?|hands?)\b|\breach(?:es|ing)?\s+forward\s+with\s+(?:(?:one|an?|the|your|right|left|opposite|both)\s+){0,3}(?:arms?|hands?)\b/gi
  for (const sentence of String(notes ?? '').split(/[.!?;\n]/)) {
    for (const match of sentence.matchAll(action)) {
      const before = sentence.slice(Math.max(0, match.index - 30), match.index)
      if (/\b(?:do not|don't|avoid|never|without)\s*$/i.test(before)) continue
      if (/\bboth\b/i.test(match[0])) return 'unsupported'
      return /\b(?:forward|ahead|in front)\b/i.test(sentence) ? 'forward' : 'unsupported'
    }
  }
  return null
}

export function createPoseMatchResolver(library, rules) {
  const lookup = (value, source) => {
    const key = normalizeToken(value)
    const pose = dereference(library, key)
    return pose ? { pose, slug: key, source } : null
  }
  const byRules = (value, source, notes) => {
    const text = normalizeToken(value)
    if (!text) return null
    for (const rule of rules) {
      if (matchesRule(text, rule, notes)) {
        const match = lookup(rule.slug, source)
        if (match) return match
      }
    }
    return null
  }

  const findPose = (slug, exerciseName, exerciseNotes) => {
    const name = normalizeToken(exerciseName)
    if (UNSUPPORTED_MOVEMENTS.some((movement) => name.includes(movement)) ||
        (hasWord(name, 'scapular_cars') && !hasWord(name, 'plank'))) {
      return null
    }

    // Some generated cat-cow variations lift an arm; others mean reaching through
    // the shoulder blades with both palms down. Use the cues only when explicit.
    if (/cat_cow|cat_and_cow|cat_camel|catcamel/.test(name)) {
      const armAction = explicitCatCowArmReach(exerciseNotes)
      if (armAction) {
        return armAction === 'forward'
          ? lookup('cat_cow_arm_reach', 'notes')
          : null
      }
      const planted = /\b(?:both hands|palms)\b[^.!?;]{0,40}\b(?:floor|ground|planted)\b/i.test(String(exerciseNotes ?? ''))
      if (!planted && normalizeToken(slug) === 'cat_cow_arm_reach') return lookup(slug, 'slug')
    }
    // A specific movement name wins over the coach's slug, which is optional.
    // The movement pattern is too broad to choose an illustration, so it is not used.
    return (
      lookup(exerciseName, 'name') ??
      byRules(exerciseName, 'name-rule', exerciseNotes) ??
      lookup(slug, 'slug') ??
      byRules(slug, 'slug-rule', exerciseNotes)
    )
  }

  // Returns null when no illustration fits; callers show the form cues instead of an unrelated figure.
  return function resolvePose(slug, exerciseName, exerciseNotes = '') {
    const match = findPose(slug, exerciseName, exerciseNotes)
    if (!match) return null
    const stated = [detectPosture(exerciseName), detectPosture(setupCue(exerciseNotes))].filter(Boolean)
    return stated.every((posture) => match.pose.postures.includes(posture)) ? match : null
  }
}
