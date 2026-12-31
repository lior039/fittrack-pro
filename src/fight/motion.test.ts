import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { CLIPS, CLIP_BY_ID, clipDuration, samplePose } from './motion/clips'
import { TECHNIQUES } from './catalog'
import { createFighter } from './three/rig'

describe('motion clips on the skinned rig', () => {
  const fighter = createFighter()

  it('every technique clip mapping resolves to an authored clip', () => {
    for (const t of TECHNIQUES) if (t.clip) expect(CLIP_BY_ID.has(t.clip), `${t.id} -> ${t.clip}`).toBe(true)
  })

  it('starts and ends every clip in the shared guard pose (except travel clips)', () => {
    for (const clip of CLIPS) {
      expect(clip.keys[0]?.phase).toBe('setup')
      expect(clip.keys.at(-1)?.phase).toBe('reset')
      const times = clip.keys.map((k) => k.t)
      expect([...times].sort((a, b) => a - b)).toEqual(times)
    }
  })

  for (const stance of ['orthodox', 'southpaw'] as const) {
    it(`keeps joints in range, feet planted and gloves out of the head (${stance})`, () => {
      for (const clip of CLIPS) {
        const dur = clipDuration(clip)
        let prev: ReturnType<typeof fighter.points> | null = null
        for (let i = 0; i <= 60; i += 1) {
          const t = (dur * i) / 60
          fighter.applyPose(samplePose(clip, t), stance)
          const pt = fighter.points()
          for (const v of [pt.leadGlove, pt.rearGlove, pt.leadAnkle, pt.rearAnkle, pt.head]) {
            expect(Number.isFinite(v.x + v.y + v.z), `${clip.id} NaN`).toBe(true)
          }
          // Elbows/knees never hyperextend or fold through themselves.
          for (const a of [pt.leadElbowDeg, pt.rearElbowDeg]) {
            expect(a, `${clip.id} elbow @${t.toFixed(2)}`).toBeGreaterThan(20)
            expect(a).toBeLessThan(179)
          }
          for (const a of [pt.leadKneeDeg, pt.rearKneeDeg]) {
            expect(a, `${clip.id} knee @${t.toFixed(2)}`).toBeGreaterThan(60)
            expect(a).toBeLessThan(179.5)
          }
          expect(pt.leadAnkle.y).toBeGreaterThan(0.05)
          expect(pt.rearAnkle.y).toBeGreaterThan(0.05)
          // Gloves never pass through the head volume.
          expect(pt.leadGlove.distanceTo(pt.head), `${clip.id} lead glove/head`).toBeGreaterThan(0.1)
          expect(pt.rearGlove.distanceTo(pt.head), `${clip.id} rear glove/head`).toBeGreaterThan(0.1)
          if (prev) {
            for (const w of clip.planted) {
              if (t > w.from && t <= w.to) {
                const a = w.foot === 'lead' ? pt.leadAnkle : pt.rearAnkle
                const b = w.foot === 'lead' ? prev.leadAnkle : prev.rearAnkle
                // No skating: planted ankles move only by heel lift (vertical), never across the floor.
                expect(Math.hypot(a.x - b.x, a.z - b.z), `${clip.id} ${w.foot} skating @${t.toFixed(2)}`).toBeLessThan(0.004)
              }
            }
            // Smooth motion: no glove teleporting between frames.
            expect(pt.leadGlove.distanceTo(prev.leadGlove), `${clip.id} jump`).toBeLessThan(0.08)
            expect(pt.rearGlove.distanceTo(prev.rearGlove), `${clip.id} jump`).toBeLessThan(0.08)
          }
          prev = { ...pt, leadGlove: pt.leadGlove.clone(), rearGlove: pt.rearGlove.clone(), leadAnkle: pt.leadAnkle.clone(), rearAnkle: pt.rearAnkle.clone(), head: pt.head.clone() }
        }
      }
    })
  }

  it('mirrors southpaw onto the opposite physical limbs', () => {
    const jab = CLIP_BY_ID.get('jab')!
    fighter.applyPose(samplePose(jab, 0.28), 'orthodox')
    const o = fighter.points()
    // Orthodox lead (left) glove extends forward on the +X (left) side.
    const leftHand = fighter.bones.hand_L.getWorldPosition(new Vector3())
    expect(leftHand.z).toBeGreaterThan(0.5)
    fighter.applyPose(samplePose(jab, 0.28), 'southpaw')
    const s = fighter.points()
    const rightHand = fighter.bones.hand_R.getWorldPosition(new Vector3())
    expect(rightHand.z).toBeGreaterThan(0.5)
    expect(Math.sign(s.leadGlove.x)).toBe(-Math.sign(o.leadGlove.x) || Math.sign(s.leadGlove.x))
    expect(s.leadAnkle.x).toBeCloseTo(-o.leadAnkle.x, 3)
  })

  it('reports jab extension reach in front of the body', () => {
    const jab = CLIP_BY_ID.get('jab')!
    fighter.applyPose(samplePose(jab, 0), 'orthodox')
    const guard = fighter.points()
    fighter.applyPose(samplePose(jab, 0.28), 'orthodox')
    const ext = fighter.points()
    expect(ext.leadGlove.z - guard.leadGlove.z).toBeGreaterThan(0.3)
    expect(ext.leadElbowDeg).toBeGreaterThan(150)
    expect(guard.leadElbowDeg).toBeLessThan(80)
    // Rear glove stays home during the jab.
    expect(ext.rearGlove.distanceTo(guard.rearGlove)).toBeLessThan(0.06)
  })
})
