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
  return found && !(rule.excludeIfAny ?? []).some((word) => hasWord(text, normalizeToken(word)))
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

// Only exact, reviewed exercise names are used for workout illustrations. A model-provided
// slug or a broad movement pattern alone is not proof that the pose matches the exercise.
const EXERCISE_POSES = {
  squat: 'squat',
  bodyweight_squat: 'squat',
  push_up: 'horizontal_push',
  push_ups: 'horizontal_push',
  pushup: 'horizontal_push',
  pushups: 'horizontal_push',
  plank: 'plank',
  glute_bridge: 'glute_bridge',
  dead_bug: 'dead_bug',
  good_morning: 'good_morning',
}

export function getExercisePose(library, exerciseName) {
  const name = normalizeToken(exerciseName)
  const slug = Object.hasOwn(EXERCISE_POSES, name) ? EXERCISE_POSES[name] : null
  return slug ? dereference(library, slug) ?? null : null
}

export function createPoseResolver(library, rules) {
  const lookup = (value) => dereference(library, normalizeToken(value))
  const byRules = (...values) => {
    const text = values.map(normalizeToken).filter(Boolean).join('_')
    for (const rule of rules) {
      if (matchesRule(text, rule)) {
        const pose = dereference(library, rule.slug)
        if (pose) return pose
      }
    }
    return null
  }

  // The exercise name is the most specific evidence, so its keywords outrank a generic exact pattern
  // (a "Hip Hinge" pattern must not hide a "Bridge" in the name).
  return function getPoseData(slug, targetPattern, exerciseName) {
    return (
      lookup(slug) ??
      lookup(exerciseName) ??
      byRules(exerciseName) ??
      lookup(targetPattern) ??
      byRules(slug, targetPattern, exerciseName) ??
      dereference(library, FALLBACK_SLUG)
    )
  }
}
