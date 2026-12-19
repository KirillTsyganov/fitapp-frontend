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

// Resolve both old flows (which may not have a slug) and newly generated flows.
// A specific movement name wins over a generic or incorrect model-provided slug.
// These movements have materially different positions from the available generic poses.
// Do not let a broad pattern or an incorrect model slug turn them into a misleading demo.
const UNSUPPORTED_MOVEMENTS = [
  'bench_press', 'chest_press', 'floor_press', 'handstand', 'pike_push',
  'side_plank', 'wall_sit', 'sit_up', 'cobra', 'warrior_two', 'warrior_2', 'thruster',
]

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

  return function resolvePose(slug, targetPattern, exerciseName) {
    const name = normalizeToken(exerciseName)
    if (UNSUPPORTED_MOVEMENTS.some((movement) => name.includes(movement))) {
      return lookup(FALLBACK_SLUG, 'fallback')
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
  return (slug, targetPattern, exerciseName) => resolve(slug, targetPattern, exerciseName)?.pose
}
