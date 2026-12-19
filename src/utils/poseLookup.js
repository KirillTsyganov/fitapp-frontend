import library from '@/assets/poses/poseLibrary.json'
import { POSE_RULES } from '@/utils/poseRules.js'
import { createPoseResolver, getExercisePose } from '@/utils/poseResolver.js'

// Fuzzy resolver is for the pose sandbox; workout views use reviewed names only.
export const getPoseData = createPoseResolver(library, POSE_RULES)
export const getWorkoutPose = (name) => getExercisePose(library, name)

export const poseSlugs = Object.keys(library).filter((slug) => !library[slug].alias_of)
