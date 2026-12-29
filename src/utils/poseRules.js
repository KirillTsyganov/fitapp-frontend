// Evaluated top to bottom; the first match wins, so order encodes specificity (floor planes before upper-body patterns).
// slug: target key in poseLibrary.json
// keywords: normalized snake_case tokens; substring match unless requireWordBoundary
// requireAllOf: each group needs a whole-word match; excludeIfAny: whole-word vetoes
// onlyWords: every word must be listed; requireNotes: the form cues must match this pattern
export const POSE_RULES = [
  // Supine ground: walkouts and stationary bridges are distinct movements.
  {
    slug: 'hamstring_walkout', keywords: ['walkout', 'walk_out'], requireWordBoundary: true,
    requireAllOf: [['hamstring', 'bridge', 'glute']],
  },
  { slug: 'glute_bridge', keywords: ['glute_bridge', 'hip_bridge', 'hamstring_bridge', 'hip_thrust'], requireWordBoundary: true },
  { slug: 'dead_bug', keywords: ['dead_bug', 'deadbug'] },

  // Require the position, joint and motion so a shoulder CAR or standing hip CAR does not match.
  {
    slug: 'quadruped_hip_car', keywords: ['hip', 'hips'], requireWordBoundary: true,
    requireAllOf: [
      ['quadruped', 'all_fours', 'all_four', 'tabletop', 'four_point'],
      ['car', 'cars', 'c_a_r', 'c_a_r_s', 'controlled_articular_rotation', 'controlled_articular_rotations', 'circle', 'circles'],
    ],
  },
  // Kneeling / quadruped: a generic kneeling position is not necessarily puppy pose.
  {
    slug: 'cat_cow_scapular_reach', keywords: ['cat_cow', 'cat_and_cow', 'catcamel', 'cat_camel'],
    requireAllOf: [['scapular', 'scapula', 'shoulder_blade', 'shoulder_blades'], ['reach', 'reaches', 'reaching', 'protraction', 'protract']],
  },
  { slug: 'cat_cow', keywords: ['cat_cow', 'cat_and_cow', 'catcamel', 'cat_camel'] },
  { slug: 'puppy_pose', keywords: ['puppy'] },
  { slug: 'child_pose', keywords: ['child_pose', 'childs_pose', 'child_s_pose'] },

  // Prone / planks
  { slug: 'scapular_plank', keywords: ['scapular_plank', 'scapular_cars_in_tall_plank', 'plank_scapular'] },
  { slug: 'plank', keywords: ['plank'] },
  { slug: 'prone_swimmer', keywords: ['swimmer', 'prone_pull'] },

  // Seated / compression
  { slug: 'seated_long_sit', keywords: ['long_sit'], requireWordBoundary: true },

  // Upper-body push
  { slug: 'overhead_press', keywords: ['overhead_press', 'shoulder_press', 'military_press'] },
  { slug: 'horizontal_push', keywords: ['push_up', 'pushup', 'horizontal_push'] },

  // Lower-body dynamics
  { slug: 'hamstring_sweep', keywords: ['hamstring_sweep'] },
  { slug: 'hip_airplane', keywords: ['hip_airplane', 'single_leg_airplane', 'warrior_three', 'warrior_3'] },
  { slug: 'good_morning', keywords: ['good_morning'] },
  { slug: 'hip_hinge', keywords: ['hinge', 'deadlift'] },
  { slug: 'hip_hinge', keywords: ['rdl'], requireWordBoundary: true },
  { slug: 'lunge', keywords: ['lunge', 'split_squat'] },
  { slug: 'squat', keywords: ['squat'] },

  // "Breathing" says nothing about position, so the form cues must describe the one in the illustration.
  {
    slug: 'supine_breathing', keywords: ['breathing', 'breath', 'breaths'], requireWordBoundary: true,
    onlyWords: [
      'breathing', 'breath', 'breaths', 'relaxed', 'relaxing', 'supine', 'lying', 'diaphragmatic', 'diaphragm', 'belly',
      'abdominal', 'deep', 'slow', 'gentle', 'easy', 'calm', 'calming', 'nasal', 'box', 'recovery', 'restorative',
      'down', 'regulation', 'long', 'extended', 'exhale', 'and', 'with', 'crook',
    ],
    requireNotes: /^(?!.*\b(?:wall|chair|bench|sofa|bolster)\b).*(?:\bknees? (?:\w+ )?bent\b|\bbent knees\b|\bbend (?:your|both) knees\b)/is,
  },
]
