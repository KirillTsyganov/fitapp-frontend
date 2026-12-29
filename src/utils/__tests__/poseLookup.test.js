import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { SKELETON_BONES, bonesForPose } from '../../constants/skeleton.js'
import { POSE_RULES } from '../poseRules.js'
import { createPoseMatchResolver, dereference, detectPosture, matchesRule, normalizeToken } from '../poseResolver.js'

const library = JSON.parse(
  readFileSync(new URL('../../assets/poses/poseLibrary.json', import.meta.url), 'utf8'),
)
const resolvePose = createPoseMatchResolver(library, POSE_RULES)
const getPoseData = (...args) => resolvePose(...args)?.pose
const keyOf = (pose) => Object.keys(library).find((k) => library[k] === pose)

describe('getPoseData', () => {
  const cases = [
    ['Supported Puppy Pose with Slow Nasal Breathing', [undefined, 'Supported Puppy Pose with Slow Nasal Breathing'], 'puppy_pose'],
    ['Long-Sit Hamstring Hover Lift-Offs', [undefined, 'Long-Sit Hamstring Hover Lift-Offs with Nasal Breathing'], 'seated_long_sit'],
    ['Walkout Hamstring Bridge Eccentric', [undefined, 'Walkout Hamstring Bridge Eccentric'], 'hamstring_walkout'],
    ['Glute Bridge', [undefined, 'Glute Bridge'], 'glute_bridge'],
    ['Scapular CARs in Tall Plank', [undefined, 'Scapular CARs in Tall Plank'], 'scapular_plank'],
    ['Single-Leg Romanian Deadlift', [undefined, 'Single-Leg Romanian Deadlift'], 'hip_hinge'],
    ['Single-Leg RDL', [undefined, 'Single-Leg RDL'], 'hip_hinge'],
    ['Standard Push-Up', [undefined, 'Standard Push-Up'], 'horizontal_push'],
    ['Overhead Press (vertical_push)', [undefined, 'Overhead Press'], 'overhead_press'],
    ['Wall Sit', [undefined, 'Wall Sit'], undefined],
    ['Sit-Up', [undefined, 'Sit-Up'], undefined],
    ['Opposite Arm Reach (no "sit" substring match)', [undefined, 'Opposite Arm Reach'], undefined],
    ['Bulgarian Split Squat', [undefined, 'Bulgarian Split Squat'], 'lunge'],
    ['Box Breathing', [undefined, 'Box Breathing'], undefined],
    ['Dead Bug with Exhale', [undefined, 'Dead Bug with Exhale'], 'dead_bug'],
    ['Supported Single-Leg Hip Airplane Iso', [undefined, 'Supported Single-Leg Hip Airplane Iso'], 'hip_airplane'],
    ['Prone Swimmer Pulls', [undefined, 'Prone Swimmer Pulls'], 'prone_swimmer'],
    ['Tempo Kickstand Good Morning', [undefined, 'Tempo Kickstand Good Morning'], 'good_morning'],
    ['Kickstand RDL', [undefined, 'Kickstand RDL'], 'hip_hinge'],
    ['alias b_stance_hinge', ['b_stance_hinge'], 'hip_hinge'],
    ['Pronated Grip Row (no "prone" substring match)', [undefined, 'Pronated Grip Row'], undefined],
    ['alias warrior_three', ['warrior_three'], 'hip_airplane'],
    ['alias deadbug', ['deadbug'], 'dead_bug'],
    ['alias prone_pull', ['prone_pull'], 'prone_swimmer'],
    ['All-Fours Cat Cow', [undefined, 'All-Fours Cat Cow'], 'cat_cow'],
    ['Quadruped Cat-Cow with Scapular Reach', ['cat_cow', 'Quadruped Cat-Cow with Scapular Reach'], 'cat_cow_scapular_reach'],
    ['Quadruped Hip CARs', [undefined, 'Quadruped Hip CARs'], 'quadruped_hip_car'],
    ['All-fours hip circles', [undefined, 'All-Fours Hip Circles'], 'quadruped_hip_car'],
    ['Hip controlled articular rotations in tabletop', [undefined, 'Hip Controlled Articular Rotations in Tabletop'], 'quadruped_hip_car'],
    ['Quadruped Hip C.A.R.s', [undefined, 'Quadruped Hip C.A.R.s'], 'quadruped_hip_car'],
    ['Quadruped Shoulder CARs', [undefined, 'Quadruped Shoulder CARs'], undefined],
    ['Standing Hip CARs', [undefined, 'Standing Hip CARs'], undefined],
    ['empty inputs', [undefined, undefined], undefined],
    ['null/blank inputs', [null, '  '], undefined],
    ['prototype key', ['constructor', 'toString'], undefined],
    ['exact slug', ['plank', 'y'], 'plank'],
    ['alias slug', ['childs_pose', undefined], 'child_pose'],
    ['Child’s Pose is not Puppy Pose', [undefined, 'Restful Child’s Pose'], 'child_pose'],
  ]
  for (const [label, args, expected] of cases) {
    it(`${label} -> ${expected}`, () => assert.equal(keyOf(getPoseData(...args)), expected))
  }
})

describe('workout illustrations', () => {
  it('maps a representative exercise to every non-fallback movement', () => {
    const examples = [
      ['Romanian Deadlift', 'hip_hinge'], ['Bodyweight Squat', 'squat'],
      ['Standard Push-Up', 'horizontal_push'], ['High Plank', 'plank'],
      ['Scapular CARs in Tall Plank', 'scapular_plank'], ['Weighted Glute Bridge', 'glute_bridge'],
      ['Hamstring Bridge Walkout', 'hamstring_walkout'], ['Standing Active Hamstring Sweep', 'hamstring_sweep'],
      ['Long Sit Hamstring Hover', 'seated_long_sit'], ['Supported Puppy Pose', 'puppy_pose'],
      ['Dead Bug with Exhale', 'dead_bug'], ['Supported Hip Airplane', 'hip_airplane'],
      ['Prone Swimmer Pulls', 'prone_swimmer'], ['Tempo Good Morning', 'good_morning'],
      ['Quadruped Hip CARs', 'quadruped_hip_car'], ['Reverse Lunge', 'lunge'],
      ['All Fours Cat Cow', 'cat_cow'], ['Cat Cow with Scapular Reach', 'cat_cow_scapular_reach'],
      ['Overhead Press', 'overhead_press'],
    ]
    for (const [name, slug] of examples) assert.equal(resolvePose(null, name).pose, library[slug], name)
    const represented = new Set([...examples.map(([, slug]) => slug), 'cat_cow_arm_reach', 'supine_breathing', 'child_pose'])
    const canonical = Object.entries(library).filter(([, value]) => !value.alias_of).map(([key]) => key)
    assert.deepEqual([...represented].sort(), canonical.sort())
  })
  it('resolves old generated names and prioritizes specific movements over wrong slugs', () => {
    assert.equal(resolvePose(null, 'Push-up').pose, library.horizontal_push)
    assert.equal(resolvePose('hip_hinge', 'Walkout Hamstring Bridge Eccentric').pose, library.hamstring_walkout)
    assert.equal(resolvePose('squat', 'Reverse Lunge').pose, library.lunge)
    assert.equal(resolvePose('puppy_pose', 'Cat Cow').pose, library.cat_cow)
    assert.equal(resolvePose('hip_hinge', 'Quadruped Hip CARs').pose, library.quadruped_hip_car)
    assert.equal(resolvePose('quadruped_hip_cars', null).pose, library.quadruped_hip_car)
    assert.equal(resolvePose(null, 'Overhead Press').pose, library.overhead_press)
  })
  it('distinguishes scapular reach with planted hands from an explicit forward arm reach', () => {
    const name = 'Quadruped Cat-Cow with Scapular Reach'
    assert.equal(resolvePose('cat_cow', name, 'Press the floor away and spread your shoulder blades.').pose, library.cat_cow_scapular_reach)
    assert.equal(resolvePose('cat_cow', name, 'Reach one arm forward while keeping the other hand down.').pose, library.cat_cow_arm_reach)
    assert.equal(resolvePose('cat_cow', name, 'Lift your right arm toward the ceiling.'), null)
    assert.equal(resolvePose('cat_cow', name, 'Reach both arms forward.'), null)
    assert.equal(resolvePose('cat_cow', name, 'Do not lift one arm forward. Keep both hands on the floor.').pose, library.cat_cow_scapular_reach)
    assert.equal(resolvePose('cat_cow_arm_reach', name, 'Keep both hands on the floor.').pose, library.cat_cow_scapular_reach)
    assert.equal(resolvePose('cat_cow_arm_reach', name, '').pose, library.cat_cow_arm_reach)
  })
  it('uses a model slug for an unknown name and shows nothing for unmatched exercises', () => {
    assert.equal(resolvePose('plank', 'Mystery exercise').pose, library.plank)
    assert.equal(resolvePose('missing', 'Mystery exercise'), null)
    assert.equal(resolvePose('__proto__', 'constructor'), null)
    assert.equal(resolvePose(null, 'Dumbbell Thruster'), null)
    assert.equal(resolvePose(null, 'Cobra Stretch'), null)
    assert.equal(resolvePose(null, 'Warrior Two'), null)
    assert.equal(resolvePose(null, 'Kneeling Shoulder Rotation'), null)
    assert.equal(resolvePose('horizontal_push', 'Dumbbell Bench Press'), null)
    assert.equal(resolvePose('plank', 'Side Plank'), null)
    assert.equal(resolvePose('overhead_press', 'Handstand Push-Up'), null)
    assert.equal(resolvePose('seated_long_sit', 'L-sit'), null)
    assert.equal(resolvePose('dead_bug', 'Hollow Body Hold'), null)
    assert.equal(resolvePose('scapular_plank', 'Standing Scapular CARs'), null)
    assert.equal(resolvePose('seated_long_sit', 'Seated Forward Fold'), null)
  })
})

describe('starting position', () => {
  const supine = 'Lie flat on your back with knees bent, feet on the floor and hands resting comfortably on your abdomen. Breathe gently.'
  it('shows lying breathing only when the cues describe it', () => {
    assert.equal(resolvePose(null, 'Relaxed breathing', supine).pose, library.supine_breathing)
    assert.equal(resolvePose(null, 'Relaxed breathing', 'Sit tall with knees bent. Breathe gently.'), null)
    assert.equal(resolvePose(null, 'Relaxed breathing', 'Lie on your back with both legs straight.'), null)
    assert.equal(resolvePose(null, 'Relaxed breathing', 'Lie on your back with knees bent and feet on a wall.'), null)
    assert.equal(resolvePose(null, 'Supine Twist with Breathing', supine), null)
    assert.equal(resolvePose(null, 'Relaxed breathing'), null)
  })
  it('hides an illustration that contradicts the name or the cues', () => {
    assert.equal(resolvePose('squat', 'Mystery exercise', supine), null)
    assert.equal(resolvePose('overhead_press', 'Seated Overhead Press'), null)
    assert.equal(resolvePose(null, 'Incline Push-Up', 'Stand facing a wall with your hands on it. Bend your elbows.'), null)
    assert.equal(resolvePose(null, 'High Plank', 'Kneel on all fours with hands under shoulders. Step both feet back.').pose, library.plank)
    assert.equal(resolvePose(null, 'Bodyweight Squat', 'Stand tall with feet apart. Sit back.').pose, library.squat)
  })
  it('reads the first position mentioned', () => {
    for (const [text, posture] of [
      ['Lie flat on your stomach (prone) with arms back', 'prone'], ['Kneel on all fours', 'quadruped'],
      ['Lie on your left side', 'side_lying'], ['Sit tall on the floor with legs outstretched', 'seated'],
      ['Stand tall with a barbell on your back', 'standing'], ['Breathe slowly', null], [null, null],
    ]) assert.equal(detectPosture(text), posture, text)
  })
})

describe('helpers', () => {
  it('normalizeToken', () => {
    assert.equal(normalizeToken("Child's Pose"), 'child_s_pose')
    assert.equal(normalizeToken(null), '')
  })
  it('matchesRule honours word boundaries and exclusions', () => {
    const rule = { slug: 's', keywords: ['sit'], requireWordBoundary: true, excludeIfAny: ['wall'] }
    assert.equal(matchesRule('long_sit', rule), true)
    assert.equal(matchesRule('position', rule), false)
    assert.equal(matchesRule('wall_sit', rule), false)
  })
  it('adds a flexible torso only when the pose includes a spine', () => {
    assert.ok(bonesForPose({}).some((bone) => bone.from === 'neck' && bone.to === 'pelvis'))
    const bones = bonesForPose({ spine: [50, 50] })
    assert.ok(!bones.some((bone) => bone.from === 'neck' && bone.to === 'pelvis'))
    assert.ok(bones.some((bone) => bone.from === 'neck' && bone.to === 'spine'))
    assert.ok(bones.some((bone) => bone.from === 'spine' && bone.to === 'pelvis'))
  })
  it('dereference follows chains and rejects cycles', () => {
    const lib = { a: { alias_of: 'b' }, b: { alias_of: 'c' }, c: { frames: [] }, x: { alias_of: 'y' }, y: { alias_of: 'x' } }
    assert.equal(dereference(lib, 'a'), lib.c)
    assert.equal(dereference(lib, 'x'), undefined)
    assert.equal(dereference(lib, 'missing'), undefined)
  })
})

describe('poseLibrary.json schema', () => {
  const joints = [...new Set(SKELETON_BONES.flatMap((b) => [b.from, b.to]))].sort()

  it('has 17 canonical joints', () => assert.equal(joints.length, 17))
  it('has no generic figure to fall back on', () => assert.equal(library.neutral_standing, undefined))

  for (const [key, entry] of Object.entries(library)) {
    if (entry.alias_of) {
      it(`${key}: alias resolves to a canonical pose`, () => {
        assert.deepEqual(Object.keys(entry), ['alias_of'])
        assert.ok(dereference(library, key)?.frames)
      })
      continue
    }
    it(`${key}: canonical pose is well-formed`, () => {
      assert.ok(Number.isFinite(entry.tempo_seconds) && entry.tempo_seconds > 0, 'tempo_seconds')
      assert.ok(Number.isFinite(entry.ground_y), 'ground_y')
      assert.ok(entry.postures?.length, 'postures')
      assert.ok(Array.isArray(entry.frames) && entry.frames.length >= 2, 'frames')
      const expectedJoints = entry.frames[0].spine ? [...joints, 'spine'].sort() : joints
      entry.frames.forEach((frame, i) => {
        assert.deepEqual(Object.keys(frame).sort(), expectedJoints, `frame ${i} joints`)
        for (const [joint, point] of Object.entries(frame)) {
          assert.ok(
            Array.isArray(point) && point.length === 2 && point.every((n) => Number.isFinite(n) && n >= 0 && n <= 100),
            `frame ${i} ${joint} ${JSON.stringify(point)}`,
          )
        }
      })
    })
  }

  it('cat-cow variations bend the spine with the supporting limbs grounded', () => {
    for (const name of ['cat_cow', 'cat_cow_arm_reach']) {
      const frames = library[name].frames
      assert.notEqual(frames[0].spine[1], frames[1].spine[1], name)
      for (const joint of ['right_wrist', 'right_knee']) {
        assert.equal(new Set(frames.map((frame) => JSON.stringify(frame[joint]))).size, 1, `${name}: ${joint}`)
      }
    }
    assert.notEqual(library.cat_cow_arm_reach.frames[0].left_wrist[1], library.cat_cow_arm_reach.frames[2].left_wrist[1])
    assert.equal(library.cat_cow_scapular_reach.frames[0].left_wrist[1], library.cat_cow_scapular_reach.frames[1].left_wrist[1])
  })

  it('glute bridge keeps the feet planted; walkout moves the heels separately', () => {
    const bridge = library.glute_bridge.frames
    for (const joint of ['left_ankle', 'left_foot', 'right_foot']) {
      assert.deepEqual(bridge[0][joint], bridge[1][joint], joint)
    }
    assert.notEqual(bridge[0].pelvis[1], bridge[1].pelvis[1])
    const walkout = library.hamstring_walkout.frames
    assert.notDeepEqual(walkout[0].left_ankle, walkout[1].left_ankle)
    assert.deepEqual(walkout[0].right_ankle, walkout[1].right_ankle)
  })

  it('hip CAR keeps its supports and torso stable while the working leg moves', () => {
    const frames = library.quadruped_hip_car.frames
    assert.ok(new Set(frames.map((frame) => JSON.stringify(frame.left_knee))).size >= 4)
    for (const joint of ['pelvis', 'left_wrist', 'right_wrist', 'right_knee', 'right_ankle']) {
      assert.equal(new Set(frames.map((frame) => JSON.stringify(frame[joint]))).size, 1, joint)
    }
    assert.match(library.quadruped_hip_car.guidance, /both sides/)
  })

  it('every rule targets an existing pose', () => {
    for (const rule of POSE_RULES) assert.ok(dereference(library, rule.slug), rule.slug)
  })
})
