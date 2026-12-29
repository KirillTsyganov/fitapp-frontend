import library from '@/assets/poses/poseLibrary.json'
import { POSE_RULES } from '@/utils/poseRules.js'
import { createPoseMatchResolver, dereference } from '@/utils/poseResolver.js'

export const getPoseData = (slug) => dereference(library, slug)
export const getWorkoutPose = createPoseMatchResolver(library, POSE_RULES)

export const poseSlugs = Object.keys(library).filter((slug) => !library[slug].alias_of)
