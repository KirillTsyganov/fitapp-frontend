/**
 * Exercise Registry - Centralized exercise metadata with SVG representations
 * Maps exercise names to form cues, muscle groups, and visual representations
 */

/**
 * Stickman SVG components for exercise visualization
 */
const STICKMAN_SVGS = {
  pushups: `
    <svg viewBox="0 0 100 100" class="stickman">
      <!-- Head -->
      <circle cx="50" cy="15" r="8" fill="currentColor"/>
      <!-- Body -->
      <line x1="50" y1="23" x2="50" y2="45" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Arms (down position) -->
      <line x1="50" y1="30" x2="30" y2="50" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="50" y1="30" x2="70" y2="50" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Legs -->
      <line x1="50" y1="45" x2="40" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="50" y1="45" x2="60" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Feet -->
      <line x1="40" y1="70" x2="30" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="60" y1="70" x2="70" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `,
  
  lunges: `
    <svg viewBox="0 0 100 100" class="stickman">
      <!-- Head -->
      <circle cx="50" cy="15" r="8" fill="currentColor"/>
      <!-- Body -->
      <line x1="50" y1="23" x2="50" y2="45" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Arms (up) -->
      <line x1="50" y1="30" x2="30" y2="10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="50" y1="30" x2="70" y2="10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Legs (lunging position) -->
      <line x1="50" y1="45" x2="35" y2="75" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="50" y1="45" x2="65" y2="60" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Feet -->
      <line x1="35" y1="75" x2="20" y2="75" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="65" y1="60" x2="75" y2="60" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `,
  
  plank: `
    <svg viewBox="0 0 100 100" class="stickman">
      <!-- Head -->
      <circle cx="20" cy="30" r="6" fill="currentColor"/>
      <!-- Body (horizontal) -->
      <line x1="26" y1="30" x2="80" y2="30" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Arms (down) -->
      <line x1="30" y1="30" x2="25" y2="50" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="75" y1="30" x2="80" y2="50" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Legs (horizontal) -->
      <line x1="80" y1="30" x2="85" y2="15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="80" y1="30" x2="85" y2="45" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `,
  
  squats: `
    <svg viewBox="0 0 100 100" class="stickman">
      <!-- Head -->
      <circle cx="50" cy="15" r="8" fill="currentColor"/>
      <!-- Body (bent) -->
      <line x1="50" y1="23" x2="45" y2="45" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Arms (forward) -->
      <line x1="45" y1="30" x2="25" y2="25" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="45" y1="30" x2="65" y2="25" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Legs (squatting) -->
      <line x1="45" y1="45" x2="35" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="45" y1="45" x2="55" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Feet -->
      <line x1="35" y1="70" x2="20" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="55" y1="70" x2="70" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `,
  
  stretch: `
    <svg viewBox="0 0 100 100" class="stickman">
      <!-- Head -->
      <circle cx="50" cy="15" r="8" fill="currentColor"/>
      <!-- Body (vertical, relaxed) -->
      <line x1="50" y1="23" x2="50" y2="50" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Arms (up and stretched) -->
      <line x1="50" y1="28" x2="25" y2="5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="50" y1="28" x2="75" y2="5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Legs (standing) -->
      <line x1="50" y1="50" x2="40" y2="75" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="50" y1="50" x2="60" y2="75" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Feet -->
      <line x1="40" y1="75" x2="30" y2="75" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="60" y1="75" x2="70" y2="75" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `,

  default: `
    <svg viewBox="0 0 100 100" class="stickman">
      <!-- Head -->
      <circle cx="50" cy="15" r="8" fill="currentColor"/>
      <!-- Body -->
      <line x1="50" y1="23" x2="50" y2="45" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Arms -->
      <line x1="50" y1="30" x2="30" y2="45" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="50" y1="30" x2="70" y2="45" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Legs -->
      <line x1="50" y1="45" x2="40" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <line x1="50" y1="45" x2="60" y2="70" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `,
}

/**
 * Exercise library with metadata
 */
export const EXERCISE_REGISTRY = {
  pushups: {
    name: 'Pushups',
    muscleGroups: ['Chest', 'Shoulders', 'Triceps'],
    movement: 'horizontal_push',
    icon: '💪',
    svg: STICKMAN_SVGS.pushups,
    formCues: [
      'Keep body in a straight line',
      'Lower until chest nearly touches floor',
      'Push through full range of motion',
      'Engage core throughout',
    ],
  },
  lunges: {
    name: 'Lunges',
    muscleGroups: ['Quadriceps', 'Glutes', 'Hamstrings'],
    movement: 'knee_dominant',
    icon: '🦵',
    svg: STICKMAN_SVGS.lunges,
    formCues: [
      'Step forward with one leg',
      'Lower until back knee nearly touches ground',
      'Keep torso upright',
      'Push through front heel to return',
    ],
  },
  plank: {
    name: 'Plank Hold',
    muscleGroups: ['Core', 'Shoulders', 'Back'],
    movement: 'core_stability',
    icon: '📏',
    svg: STICKMAN_SVGS.plank,
    formCues: [
      'Keep body perfectly straight',
      'Engage core and glutes',
      'Shoulders over wrists',
      'Don\'t let hips sag',
    ],
  },
  squats: {
    name: 'Squats',
    muscleGroups: ['Quadriceps', 'Glutes', 'Hamstrings'],
    movement: 'knee_dominant',
    icon: '🏋️',
    svg: STICKMAN_SVGS.squats,
    formCues: [
      'Feet shoulder-width apart',
      'Lower hips as if sitting into a chair',
      'Knees track over toes',
      'Drive through heels to stand',
    ],
  },
}

/**
 * Get exercise info by name (case-insensitive)
 */
export function getExercise(name) {
  if (!name) return EXERCISE_REGISTRY.pushups
  const key = name.toLowerCase().replace(/\s+/g, '_')
  return EXERCISE_REGISTRY[key] || {
    name: name.charAt(0).toUpperCase() + name.slice(1),
    muscleGroups: [],
    movement: 'unknown',
    icon: '💪',
    svg: STICKMAN_SVGS.default,
    formCues: ['Proper form is essential for safety and results.'],
  }
}

/**
 * Get all exercise names
 */
export function getExerciseNames() {
  return Object.values(EXERCISE_REGISTRY).map(e => e.name)
}

/**
 * Get all exercises
 */
export function getAllExercises() {
  return Object.values(EXERCISE_REGISTRY)
}
