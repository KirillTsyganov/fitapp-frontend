# Movement animations

Workout previews and the runner use `src/assets/poses/poseLibrary.json` and the matching rules in `src/utils/poseRules.js`. Each canonical movement has a tempo, ground line and at least two keyframes using the 17 joints in `src/constants/skeleton.js`. Poses that need spinal flexion may also provide a `spine` joint in every frame; older poses retain the straight torso. Aliases point to a canonical key. Optional `guidance` is shown alongside the illustration in the library and workout views.

## Adding coverage safely

1. Start with a representative exercise and check its starting position, anchors and movement path. Add a dedicated animation if no existing one is a reasonable illustration; don't map an exercise to a different movement merely to avoid a fallback.
2. Add name variants or a rule. Prefer rules that require position, joint and movement together when a keyword alone is ambiguous. Check existing flows with missing or incorrect model slugs as well as newly generated flows. Some ambiguous cat-cow reach variations also use explicit exercise notes; an unsupported reach must not be portrayed as a different movement.
3. Add positive and negative matching tests, and where useful check that support joints remain stationary. Run `npm test` and preview the animation in Movement Library and the workout runner.
4. Add the supported slug to the backend coach prompt. Unsupported movements must remain clearly labelled as unmatched rather than implying neutral standing demonstrates them.

## Potential future composition

The existing shared skeleton and keyframe interpolation are building blocks, but arbitrary limb-track blending is not yet a safe animation generator. A future compositional system could combine reviewed starting positions, anchored support limbs, joint-specific motion tracks and left/right variants. It needs joint-length and ground-contact constraints, depth/orientation handling, and visual review: movements such as hip CARs are three-dimensional, so a side-view track cannot fully demonstrate rotation. Keep the specific exercise instructions alongside any illustration and retain a labelled fallback when a valid composition is unavailable.
