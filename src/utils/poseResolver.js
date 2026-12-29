const FALLBACK_SLUG = 'neutral_standing'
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
export function matchesRule(text, rule) {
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

// The slug is optional: the model leaves it out when unsure, and exercises entered by hand have none.
// A specific movement name wins over a generic or incorrect model-provided slug.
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
    return pose ? { pose, slug: key, source, fallback: key === FALLBACK_SLUG } : null
  }
  const byRules = (value, source) => {
    const text = normalizeToken(value)
    if (!text) return null
    for (const rule of rules) {
      if (matchesRule(text, rule)) {
        const match = lookup(rule.slug, source)
        if (match) return match
      }
    }
    return null
  }

  return function resolvePose(slug, targetPattern, exerciseName, exerciseNotes = '') {
    const name = normalizeToken(exerciseName)
    if (UNSUPPORTED_MOVEMENTS.some((movement) => name.includes(movement)) ||
        (hasWord(name, 'scapular_cars') && !hasWord(name, 'plank'))) {
      return lookup(FALLBACK_SLUG, 'fallback')
    }

    // Some generated cat-cow variations lift an arm; others mean reaching through
    // the shoulder blades with both palms down. Use the cues only when explicit.
    if (/cat_cow|cat_and_cow|cat_camel|catcamel/.test(name)) {
      const armAction = explicitCatCowArmReach(exerciseNotes)
      if (armAction) {
        return armAction === 'forward'
          ? lookup('cat_cow_arm_reach', 'notes')
          : lookup(FALLBACK_SLUG, 'fallback')
      }
      const planted = /\b(?:both hands|palms)\b[^.!?;]{0,40}\b(?:floor|ground|planted)\b/i.test(String(exerciseNotes ?? ''))
      if (!planted && normalizeToken(slug) === 'cat_cow_arm_reach') return lookup(slug, 'slug')
    }
    return (
      lookup(exerciseName, 'name') ??
      byRules(exerciseName, 'name-rule') ??
      lookup(slug, 'slug') ??
      byRules(slug, 'slug-rule') ??
      lookup(targetPattern, 'pattern') ??
      byRules(targetPattern, 'pattern-rule') ??
      lookup(FALLBACK_SLUG, 'fallback')
    )
  }
}

export function createPoseResolver(library, rules) {
  const resolve = createPoseMatchResolver(library, rules)
  return (slug, targetPattern, exerciseName, exerciseNotes) => resolve(slug, targetPattern, exerciseName, exerciseNotes)?.pose
}
