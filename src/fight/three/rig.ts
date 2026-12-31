import {
  Bone,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
  type Material,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mirrorPose, type Pose, type V3 } from '../motion/clips'

/**
 * Original procedural fighter: one skinned mesh on a 17-bone skeleton, driven by two-bone IK
 * for arms and legs. Provisional anatomical practice model (no third-party assets).
 */

export const DIMS = {
  pelvisY: 0.98,
  upperArm: 0.29,
  foreArm: 0.26,
  thigh: 0.44,
  shin: 0.43,
}

type BoneName =
  | 'root'
  | 'pelvis'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'upperArm_L'
  | 'foreArm_L'
  | 'hand_L'
  | 'upperArm_R'
  | 'foreArm_R'
  | 'hand_R'
  | 'thigh_L'
  | 'shin_L'
  | 'foot_L'
  | 'thigh_R'
  | 'shin_R'
  | 'foot_R'

const LAYOUT: [BoneName, BoneName | null, V3][] = [
  ['root', null, [0, 0, 0]],
  ['pelvis', 'root', [0, DIMS.pelvisY, 0]],
  ['spine', 'pelvis', [0, 0.11, 0]],
  ['chest', 'spine', [0, 0.17, 0]],
  ['neck', 'chest', [0, 0.2, 0]],
  ['head', 'neck', [0, 0.09, 0]],
  ['upperArm_L', 'chest', [0.18, 0.15, 0]],
  ['foreArm_L', 'upperArm_L', [0, -DIMS.upperArm, 0]],
  ['hand_L', 'foreArm_L', [0, -DIMS.foreArm, 0]],
  ['upperArm_R', 'chest', [-0.18, 0.15, 0]],
  ['foreArm_R', 'upperArm_R', [0, -DIMS.upperArm, 0]],
  ['hand_R', 'foreArm_R', [0, -DIMS.foreArm, 0]],
  ['thigh_L', 'pelvis', [0.095, -0.05, 0]],
  ['shin_L', 'thigh_L', [0, -DIMS.thigh, 0]],
  ['foot_L', 'shin_L', [0, -DIMS.shin, 0]],
  ['thigh_R', 'pelvis', [-0.095, -0.05, 0]],
  ['shin_R', 'thigh_R', [0, -DIMS.thigh, 0]],
  ['foot_R', 'shin_R', [0, -DIMS.shin, 0]],
]

export interface FighterOptions {
  skin?: number
  shorts?: number
  gloves?: number
  ghost?: boolean
}

export interface Fighter {
  group: Group
  mesh: SkinnedMesh
  bones: Record<BoneName, Bone>
  materials: Material[]
  applyPose: (pose: Pose, stance: 'orthodox' | 'southpaw', bagSurface?: (p: Vector3) => Vector3) => void
  /** World positions useful for overlays and validation. */
  points: () => {
    leadGlove: Vector3
    rearGlove: Vector3
    leadAnkle: Vector3
    rearAnkle: Vector3
    head: Vector3
    leadElbowDeg: number
    rearElbowDeg: number
    leadKneeDeg: number
    rearKneeDeg: number
  }
  stance: () => 'orthodox' | 'southpaw'
  dispose: () => void
}

/* ---------------------------------------------------------------- geometry */

type Weights = (p: Vector3) => [number, number, number, number, number]

/** Adds skin attributes from a weight function returning [i0, i1, w0, w1]. */
function skin(geometry: BufferGeometry, weights: Weights): BufferGeometry {
  const g = geometry
  g.deleteAttribute('uv')
  const pos = g.getAttribute('position')
  const idx: number[] = []
  const wts: number[] = []
  const v = new Vector3()
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i)
    const [i0, i1, w0, w1] = weights(v)
    idx.push(i0, i1, 0, 0)
    wts.push(w0, w1, 0, 0)
  }
  g.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4))
  g.setAttribute('skinWeight', new Float32BufferAttribute(wts, 4))
  return g
}

const UP = new Vector3(0, 1, 0)

function orientCylinder(g: BufferGeometry, from: Vector3, to: Vector3): BufferGeometry {
  const dir = to.clone().sub(from)
  const len = dir.length()
  const q = new Quaternion().setFromUnitVectors(UP, dir.normalize())
  g.applyMatrix4(new Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), q, new Vector3(1, 1, 1)))
  void len
  return g
}

export function createFighter(options: FighterOptions = {}): Fighter {
  const bones = {} as Record<BoneName, Bone>
  const index = {} as Record<BoneName, number>
  const list: Bone[] = []
  for (const [name, parent, offset] of LAYOUT) {
    const bone = new Bone()
    bone.name = name
    bone.position.set(...offset)
    if (parent) bones[parent].add(bone)
    bones[name] = bone
    index[name] = list.length
    list.push(bone)
  }
  bones.root.updateMatrixWorld(true)
  const at = (name: BoneName) => bones[name].getWorldPosition(new Vector3())

  const solid = (bone: BoneName): Weights => () => [index[bone], 0, 1, 0, 0]
  const blendAlong =
    (a: BoneName, b: BoneName, from: Vector3, to: Vector3, start = 0, end = 0.25): Weights =>
    (p) => {
      const axis = to.clone().sub(from)
      const t = p.clone().sub(from).dot(axis) / axis.lengthSq()
      const u = Math.min(1, Math.max(0, (t - start) / (end - start)))
      return [index[a], index[b], 1 - u, u, 0]
    }

  /** Tapered limb from joint to joint; the first 22% blends with the parent bone. */
  const limb = (parent: BoneName, bone: BoneName, from: Vector3, to: Vector3, r0: number, r1: number) => {
    const len = from.distanceTo(to)
    const g = orientCylinder(new CylinderGeometry(r1, r0, len, 18, 8, true), from, to)
    const w = blendAlong(parent, bone, from, to, -0.22, 0.22)
    return skin(g, (p) => {
      const [i0, i1, w0, w1] = w(p)
      // At t=0 half parent / half bone, fading to the bone.
      return [i0, i1, Math.min(0.5, w0), Math.max(0.5, w1), 0]
    })
  }
  const joint = (a: BoneName, b: BoneName, center: Vector3, r: number) =>
    skin(new SphereGeometry(r, 16, 12).translate(center.x, center.y, center.z), () => [index[a], index[b], 0.5, 0.5, 0])
  const ellipsoid = (bone: BoneName, center: Vector3, scale: V3, segments = 18) =>
    skin(new SphereGeometry(1, segments, Math.round(segments * 0.7)).scale(...scale).translate(center.x, center.y, center.z), solid(bone))

  const skinGeo: BufferGeometry[] = []
  const shortsGeo: BufferGeometry[] = []
  const gloveGeo: BufferGeometry[] = []
  const shoeGeo: BufferGeometry[] = []
  const soleGeo: BufferGeometry[] = []
  const hairGeo: BufferGeometry[] = []
  const bandGeo: BufferGeometry[] = []

  // Torso: elliptical lathe, weights blend pelvis → spine → chest by height.
  const profile = [
    [0.0, 0.88],
    [0.13, 0.89],
    [0.158, 0.95],
    [0.15, 1.04],
    [0.135, 1.12],
    [0.15, 1.22],
    [0.172, 1.31],
    [0.168, 1.39],
    [0.12, 1.445],
    [0.055, 1.47],
    [0.0, 1.475],
  ].map(([r, y]) => new Vector2(r, y))
  const torso = new LatheGeometry(profile, 28).scale(1, 1, 0.6)
  const torsoWeights: Weights = (p) => {
    if (p.y < 1.02) return [index.pelvis, 0, 1, 0, 0]
    if (p.y < 1.16) {
      const u = (p.y - 1.02) / 0.14
      return [index.pelvis, index.spine, 1 - u, u, 0]
    }
    if (p.y < 1.3) {
      const u = (p.y - 1.16) / 0.14
      return [index.spine, index.chest, 1 - u, u, 0]
    }
    return [index.chest, 0, 1, 0, 0]
  }
  skinGeo.push(skin(torso, torsoWeights))

  // Shorts: slightly larger lathe over the hips plus upper-thigh sleeves.
  const shortsProfile = [
    [0.0, 0.83],
    [0.15, 0.84],
    [0.168, 0.92],
    [0.163, 1.0],
    [0.152, 1.06],
    [0.0, 1.065],
  ].map(([r, y]) => new Vector2(r, y))
  shortsGeo.push(skin(new LatheGeometry(shortsProfile, 28).scale(1, 1, 0.66), torsoWeights))
  bandGeo.push(
    skin(new TorusGeometry(0.15, 0.012, 8, 32).rotateX(Math.PI / 2).scale(1, 1, 0.66).translate(0, 1.05, 0), solid('pelvis')),
  )

  for (const side of ['L', 'R'] as const) {
    const sh = at(`upperArm_${side}`)
    const el = at(`foreArm_${side}`)
    const wr = at(`hand_${side}`)
    const hip = at(`thigh_${side}`)
    const knee = at(`shin_${side}`)
    const ankle = at(`foot_${side}`)
    // Deltoid, arm, forearm.
    skinGeo.push(skin(new SphereGeometry(0.062, 16, 12).scale(1, 1.05, 0.95).translate(sh.x, sh.y - 0.01, sh.z), () => [index.chest, index[`upperArm_${side}`], 0.35, 0.65, 0]))
    skinGeo.push(limb('chest', `upperArm_${side}`, sh, el, 0.05, 0.041))
    skinGeo.push(joint(`upperArm_${side}`, `foreArm_${side}`, el, 0.041))
    skinGeo.push(limb(`upperArm_${side}`, `foreArm_${side}`, el, wr, 0.041, 0.031))
    // Glove: padded fist past the wrist plus cuff and thumb.
    gloveGeo.push(ellipsoid(`hand_${side}`, wr.clone().add(new Vector3(0, -0.075, 0.005)), [0.056, 0.072, 0.062]))
    gloveGeo.push(ellipsoid(`hand_${side}`, wr.clone().add(new Vector3(side === 'L' ? -0.04 : 0.04, -0.05, 0.035)), [0.022, 0.035, 0.022], 10))
    gloveGeo.push(skin(new CylinderGeometry(0.044, 0.046, 0.07, 16, 1, true).translate(wr.x, wr.y + 0.0, wr.z), solid(`hand_${side}`)))
    // Legs.
    shortsGeo.push(limb('pelvis', `thigh_${side}`, hip.clone().add(new Vector3(side === 'L' ? 0.012 : -0.012, 0.04, 0)), hip.clone().lerp(knee, 0.42), 0.098, 0.088))
    skinGeo.push(limb('pelvis', `thigh_${side}`, hip, knee, 0.085, 0.056))
    skinGeo.push(joint(`thigh_${side}`, `shin_${side}`, knee, 0.056))
    skinGeo.push(limb(`thigh_${side}`, `shin_${side}`, knee, ankle, 0.054, 0.036))
    skinGeo.push(joint(`shin_${side}`, `foot_${side}`, ankle, 0.037))
    // Training shoes: upper and lighter sole, toes pointing +Z.
    shoeGeo.push(ellipsoid(`foot_${side}`, ankle.clone().add(new Vector3(0, -0.028, 0.055)), [0.047, 0.04, 0.125]))
    soleGeo.push(ellipsoid(`foot_${side}`, ankle.clone().add(new Vector3(0, -0.062, 0.055)), [0.05, 0.014, 0.13]))
  }

  // Neck and head with hair cap, nose and ears for orientation.
  const neckBase = at('neck')
  skinGeo.push(skin(orientCylinder(new CylinderGeometry(0.048, 0.055, 0.14, 16, 4, true), neckBase.clone().add(new Vector3(0, -0.03, 0)), neckBase.clone().add(new Vector3(0, 0.11, 0))), blendAlong('chest', 'neck', neckBase, neckBase.clone().add(new Vector3(0, 0.1, 0)), 0, 0.6)))
  const headC = at('head').add(new Vector3(0, 0.1, 0.01))
  skinGeo.push(ellipsoid('head', headC, [0.093, 0.115, 0.104], 24))
  skinGeo.push(ellipsoid('head', headC.clone().add(new Vector3(0, -0.005, 0.1)), [0.016, 0.026, 0.018], 10))
  skinGeo.push(ellipsoid('head', headC.clone().add(new Vector3(0.092, -0.005, -0.005)), [0.012, 0.026, 0.018], 8))
  skinGeo.push(ellipsoid('head', headC.clone().add(new Vector3(-0.092, -0.005, -0.005)), [0.012, 0.026, 0.018], 8))
  skinGeo.push(ellipsoid('head', headC.clone().add(new Vector3(0, -0.09, 0.04)), [0.06, 0.04, 0.06], 14))
  hairGeo.push(
    skin(
      new SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(0.098, 0.12, 0.109).translate(headC.x, headC.y + 0.006, headC.z - 0.004),
      solid('head'),
    ),
  )

  const ghost = options.ghost === true
  const mat = (color: number, roughness: number, metalness = 0) =>
    new MeshStandardMaterial({
      color,
      roughness,
      metalness,
      transparent: ghost,
      opacity: ghost ? 0.5 : 1,
      depthWrite: !ghost,
    })
  const materials = [
    mat(options.skin ?? 0xb7825f, 0.62),
    mat(options.shorts ?? 0x1c2333, 0.85),
    mat(options.gloves ?? 0xc1121f, 0.38, 0.05),
    mat(0x2b2c31, 0.7),
    mat(0xd9d3ca, 0.8),
    mat(0x1a120d, 0.9),
    mat(0xd6ad57, 0.5, 0.2),
  ]
  const parts = [skinGeo, shortsGeo, gloveGeo, shoeGeo, soleGeo, hairGeo, bandGeo].map((g) => mergeGeometries(g, false))
  if (parts.some((g) => !g)) throw new Error('fighter geometry merge failed')
  const geometry = mergeGeometries(parts as BufferGeometry[], true)
  if (!geometry) throw new Error('fighter geometry merge failed')
  for (const g of [...skinGeo, ...shortsGeo, ...gloveGeo, ...shoeGeo, ...soleGeo, ...hairGeo, ...bandGeo, ...(parts as BufferGeometry[])]) g.dispose()

  const mesh = new SkinnedMesh(geometry, materials)
  mesh.castShadow = !ghost
  mesh.frustumCulled = false
  mesh.add(bones.root)
  mesh.bind(new Skeleton(list))
  const group = new Group()
  group.add(mesh)

  /* ------------------------------------------------------------------ IK */

  const BIND_DOWN = new Vector3(0, -1, 0)
  const tmpQ = new Quaternion()
  const tmpE = new Euler()
  const deg = Math.PI / 180
  let current: 'orthodox' | 'southpaw' = 'orthodox'

  const world = (v: V3) => group.localToWorld(new Vector3(...v))

  function aimBone(bone: Bone, dirWorld: Vector3, twistDeg = 0) {
    const parentQ = (bone.parent as Bone).getWorldQuaternion(new Quaternion())
    const local = dirWorld.clone().applyQuaternion(parentQ.invert()).normalize()
    bone.quaternion.setFromUnitVectors(BIND_DOWN, local)
    if (twistDeg) bone.quaternion.multiply(tmpQ.setFromAxisAngle(BIND_DOWN, twistDeg * deg))
    bone.updateMatrixWorld(true)
  }

  function twoBone(upper: Bone, lower: Bone, end: Bone, target: Vector3, pole: Vector3, twistDeg = 0) {
    const a = lower.position.length()
    const b = end.position.length()
    const s = upper.getWorldPosition(new Vector3())
    const toT = target.clone().sub(s)
    const dist = Math.min(Math.max(toT.length(), Math.abs(a - b) + 0.02), (a + b) * 0.995)
    const dir = toT.normalize()
    const along = (a * a + dist * dist - b * b) / (2 * dist)
    const h = Math.sqrt(Math.max(0, a * a - along * along))
    const bend = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)))
    if (bend.lengthSq() < 1e-6) bend.set(0, -1, 0).sub(dir.clone().multiplyScalar(-dir.y))
    bend.normalize()
    const elbow = s.clone().add(dir.clone().multiplyScalar(along)).add(bend.multiplyScalar(h))
    const wrist = s.clone().add(dir.clone().multiplyScalar(dist))
    aimBone(upper, elbow.clone().sub(s))
    aimBone(lower, wrist.sub(elbow), twistDeg)
    end.quaternion.identity()
    end.updateMatrixWorld(true)
  }

  function applyPose(input: Pose, stance: 'orthodox' | 'southpaw', bagSurface?: (p: Vector3) => Vector3) {
    current = stance
    const pose = stance === 'southpaw' ? mirrorPose(input) : input
    const lead = stance === 'southpaw' ? 'R' : 'L'
    const rear = stance === 'southpaw' ? 'L' : 'R'
    bones.pelvis.position.set(...pose.pelvis)
    bones.pelvis.quaternion.setFromEuler(tmpE.set(0, pose.pelvisYaw * deg, 0))
    bones.spine.quaternion.setFromEuler(tmpE.set(pose.lean[0] * 0.5 * deg, 0, -pose.lean[1] * 0.5 * deg))
    bones.chest.quaternion.setFromEuler(tmpE.set(pose.lean[0] * 0.5 * deg, pose.chestYaw * deg, -pose.lean[1] * 0.5 * deg, 'YXZ'))
    bones.neck.quaternion.setFromEuler(tmpE.set(pose.head[0] * 0.4 * deg, pose.head[1] * 0.5 * deg, 0, 'YXZ'))
    bones.head.quaternion.setFromEuler(tmpE.set(pose.head[0] * 0.6 * deg - pose.lean[0] * deg, pose.head[1] * 0.5 * deg, pose.lean[1] * 0.5 * deg, 'YXZ'))
    bones.root.updateMatrixWorld(true)

    const hand = (v: V3) => {
      const w = world(v)
      return bagSurface ? bagSurface(w) : w
    }
    // Fist roll mirrors with the stance so palm orientation stays anatomically consistent.
    const roll = (deg: number, side: 'L' | 'R') => (side === 'L' ? -deg : deg)
    twoBone(bones[`upperArm_${lead}`], bones[`foreArm_${lead}`], bones[`hand_${lead}`], hand(pose.leadHand), world(pose.leadElbow).sub(world([0, 0, 0])), roll(pose.leadFist, lead))
    twoBone(bones[`upperArm_${rear}`], bones[`foreArm_${rear}`], bones[`hand_${rear}`], hand(pose.rearHand), world(pose.rearElbow).sub(world([0, 0, 0])), roll(pose.rearFist, rear))

    const legs: [string, V3, number, number, V3][] = [
      [lead, pose.leadFoot, pose.leadFootYaw, pose.leadHeel, pose.leadKnee],
      [rear, pose.rearFoot, pose.rearFootYaw, pose.rearHeel, pose.rearKnee],
    ]
    const groupQ = group.getWorldQuaternion(new Quaternion())
    for (const [side, foot, yaw, heel, knee] of legs) {
      // Lift the ankle with the heel so the toes stay on the floor.
      const ankle: V3 = [foot[0], foot[1] + 0.1 * Math.sin(heel * deg), foot[2]]
      const s = side as 'L' | 'R'
      const yawDir = new Vector3(Math.sin(yaw * deg), 0, Math.cos(yaw * deg))
      const pole = new Vector3(...knee).add(yawDir).normalize().applyQuaternion(groupQ)
      twoBone(bones[`thigh_${s}`], bones[`shin_${s}`], bones[`foot_${s}`], world(ankle), pole)
      const footBone = bones[`foot_${s}`]
      const desired = groupQ.clone().multiply(new Quaternion().setFromEuler(tmpE.set(heel * deg, yaw * deg, 0, 'YXZ')))
      const shinQ = bones[`shin_${s}`].getWorldQuaternion(new Quaternion())
      footBone.quaternion.copy(shinQ.invert().multiply(desired))
      footBone.updateMatrixWorld(true)
    }
  }

  const gloveOffset = new Vector3(0, -0.075, 0.005)
  const angleAt = (a: Bone, b: Bone, c: Bone) => {
    const pa = a.getWorldPosition(new Vector3())
    const pb = b.getWorldPosition(new Vector3())
    const pc = c.getWorldPosition(new Vector3())
    return pa.sub(pb).angleTo(pc.sub(pb)) / deg
  }
  const points = () => {
    const lead = current === 'southpaw' ? 'R' : 'L'
    const rear = current === 'southpaw' ? 'L' : 'R'
    const glove = (side: 'L' | 'R') => bones[`hand_${side}`].localToWorld(gloveOffset.clone())
    return {
      leadGlove: glove(lead),
      rearGlove: glove(rear),
      leadAnkle: bones[`foot_${lead}`].getWorldPosition(new Vector3()),
      rearAnkle: bones[`foot_${rear}`].getWorldPosition(new Vector3()),
      head: bones.head.localToWorld(new Vector3(0, 0.1, 0.01)),
      leadElbowDeg: angleAt(bones[`upperArm_${lead}`], bones[`foreArm_${lead}`], bones[`hand_${lead}`]),
      rearElbowDeg: angleAt(bones[`upperArm_${rear}`], bones[`foreArm_${rear}`], bones[`hand_${rear}`]),
      leadKneeDeg: angleAt(bones[`thigh_${lead}`], bones[`shin_${lead}`], bones[`foot_${lead}`]),
      rearKneeDeg: angleAt(bones[`thigh_${rear}`], bones[`shin_${rear}`], bones[`foot_${rear}`]),
    }
  }

  return {
    group,
    mesh,
    bones,
    materials,
    applyPose,
    points,
    stance: () => current,
    dispose: () => {
      geometry.dispose()
      for (const m of materials) m.dispose()
      mesh.skeleton.dispose()
    },
  }
}
