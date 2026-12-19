import { ref } from 'vue'

// Shared with the app shell so navigation can be hidden without remounting the runner.
export const immersiveWorkout = ref(false)
