// Must match backend api/body_areas.py
export const BODY_AREAS = [
  { value: 'chest', label: 'Chest' },
  { value: 'upper_back', label: 'Upper back' },
  { value: 'shoulders', label: 'Shoulders' },
  { value: 'arms', label: 'Arms' },
  { value: 'core', label: 'Core' },
  { value: 'lower_back', label: 'Lower back' },
  { value: 'hips', label: 'Hips' },
  { value: 'glutes', label: 'Glutes' },
  { value: 'quads', label: 'Quads' },
  { value: 'hamstrings', label: 'Hamstrings' },
  { value: 'calves', label: 'Calves' },
]
const LABELS = Object.fromEntries(BODY_AREAS.map(({ value, label }) => [value, label]))
export const areaLabel = (value) => LABELS[value] ?? value

// "Chest, upper back and core"
export function areaList(values) {
  const names = values.map((value, i) => (i ? areaLabel(value).toLowerCase() : areaLabel(value)))
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '')
}

// Starting points for the form; the user can change the areas.
export const ACTIVITIES = [
  { name: 'Running', modality: 'cardio', primary: ['quads', 'hamstrings', 'calves'], secondary: ['glutes', 'hips'] },
  { name: 'Walking', modality: 'cardio', primary: ['calves'], secondary: ['quads', 'glutes'] },
  { name: 'Cycling', modality: 'cardio', primary: ['quads'], secondary: ['glutes', 'calves', 'hamstrings'] },
  { name: 'Swimming', modality: 'cardio', primary: ['upper_back', 'shoulders'], secondary: ['chest', 'arms', 'core'] },
  { name: 'Gym', modality: 'weights', primary: [], secondary: [] },
  { name: 'Yoga', modality: 'yoga', primary: [], secondary: [] },
  { name: 'Stretching', modality: 'mobility', primary: [], secondary: [] },
  { name: 'Other', modality: 'cardio', primary: [], secondary: [] },
]

export function localDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Today means now; an earlier day means its local noon, which keeps it on that day.
export function performedAt(day, now = new Date()) {
  return (day === localDate(now) ? now : new Date(`${day}T12:00:00`)).toISOString()
}

export function daysAgo(days) {
  if (days === null || days === undefined) return 'Not yet'
  if (days < 1) return 'Today'
  return days === 1 ? '1 day ago' : `${days} days ago`
}

const SECONDS_PER_REP = 3

// A routine with one exercise, so it runs, saves and is tracked exactly like any other flow.
export function singleExerciseRoutine({ name, modality, unit, amount, sets, rest, areas }) {
  const seconds = unit === 'reps' ? amount * SECONDS_PER_REP : amount
  return {
    flow_name: name.trim(),
    target_focus: areaList(areas),
    estimated_total_minutes: 1, // the server works out the real length
    message: '',
    diagnostic_needed: false,
    blocks: [{
      block_name: 'Primary Skill / Strength',
      structure: 'linear',
      exercises: [{
        name: name.trim(),
        modality,
        target_pattern: '',
        primary_areas: areas,
        secondary_areas: [],
        sets,
        reps_or_duration: unit === 'reps' ? `${amount} reps` : `${amount}s`,
        allocated_seconds: seconds,
        rest_seconds: rest,
      }],
    }],
  }
}
