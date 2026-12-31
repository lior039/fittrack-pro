import {
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  RingGeometry,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CLIP_BY_ID, GUARD, clipDuration, mirrorPose, samplePose, type Clip } from '../motion/clips'
import { createFighter, type Fighter } from './rig'

export type ViewPreset = 'front' | 'rear' | 'left' | 'right' | 'overhead' | 'three-quarter' | 'opponent'
export type SceneContext = 'shadow' | 'bag' | 'opponent'
export type Region = 'none' | 'core' | 'shoulders' | 'hips' | 'legs'

export interface Overlays {
  markers: boolean
  centerLine: boolean
  range: boolean
  path: boolean
  region: Region
}

export interface ViewerStats {
  fps: number
  frameMs: number
  loadMs: number
  triangles: number
  drawCalls: number
  pixelRatio: number
  shadows: boolean
}

export interface Viewer {
  setClip: (id: string) => void
  setOpponentClip: (id: string | null) => void
  setTime: (t: number) => void
  getTime: () => number
  duration: () => number
  play: () => void
  pause: () => void
  isPlaying: () => boolean
  setSpeed: (speed: number) => void
  setLoop: (range: { from: number; to: number } | null) => void
  setStance: (stance: 'orthodox' | 'southpaw') => void
  setContext: (context: SceneContext) => void
  setView: (preset: ViewPreset) => void
  setOverlays: (overlays: Overlays) => void
  resize: () => void
  stats: () => ViewerStats
  dispose: () => void
}

const TARGET = new Vector3(0, 1.0, 0.12)
const PRESETS: Record<ViewPreset, { pos: [number, number, number]; target?: [number, number, number] }> = {
  front: { pos: [0, 1.35, 3.1] },
  rear: { pos: [0, 1.35, -3.0] },
  left: { pos: [3.1, 1.3, 0.12] },
  right: { pos: [-3.1, 1.3, 0.12] },
  overhead: { pos: [0.01, 4.3, 0.15] },
  'three-quarter': { pos: [2.1, 1.65, 2.4] },
  opponent: { pos: [0, 1.62, 1.35], target: [0, 1.35, 0] },
}

const BAG = { z: 0.97, radius: 0.17, bottom: 0.85, top: 1.8, pivotY: 2.55 }
const OPPONENT_Z = 1.0
/** Defender clip → incoming cue and the defender's key time to align with the cue's extension. */
const CUE_FOR: Record<string, { clip: string; align: number }> = {
  'step-back': { clip: 'jab', align: 0.38 },
  'slip-rear': { clip: 'jab', align: 0.3 },
  'slip-lead': { clip: 'jab', align: 0.3 },
  'pull-back': { clip: 'jab', align: 0.32 },
  parry: { clip: 'jab', align: 0.24 },
  cover: { clip: 'lead-hook', align: 0.18 },
  roll: { clip: 'lead-hook', align: 0.4 },
  'angle-exit': { clip: 'jab', align: 0.42 },
}

export function cueForDefense(clipId: string): { clip: string; align: number } | null {
  return CUE_FOR[clipId] ?? null
}

export function createViewer(
  parent: HTMLElement,
  callbacks: { onTime?: (t: number) => void; onContextLost?: () => void; reducedMotion?: boolean } = {},
): Viewer {
  const started = performance.now()
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const renderer = new WebGLRenderer({ antialias: !coarse || window.devicePixelRatio < 2, powerPreference: 'default' })
  let pixelRatio = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2)
  renderer.setPixelRatio(pixelRatio)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  const canvas = renderer.domElement
  canvas.style.touchAction = 'none'
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.setAttribute('aria-label', 'מודל תלת־ממדי. גרירה באצבע אחת מסובבת, צביטה מקרבת.')
  canvas.setAttribute('role', 'img')
  parent.appendChild(canvas)

  const scene = new Scene()
  scene.background = new Color(0x14100e)
  const camera = new PerspectiveCamera(40, 1, 0.05, 40)
  camera.position.set(...PRESETS['three-quarter'].pos)

  scene.add(new HemisphereLight(0xfff1e6, 0x2a1d18, 1.6))
  const sun = new DirectionalLight(0xffffff, 2.2)
  sun.position.set(2.2, 4.5, 3)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.left = -2
  sun.shadow.camera.right = 2
  sun.shadow.camera.top = 2.5
  sun.shadow.camera.bottom = -1
  scene.add(sun)
  const rim = new DirectionalLight(0xe5484d, 0.8)
  rim.position.set(-3, 2.5, -2)
  scene.add(rim)

  const disposables: { dispose: () => void }[] = []
  const track = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x)
    return x
  }

  const floor = new Mesh(track(new CircleGeometry(4, 48)), track(new MeshStandardMaterial({ color: 0x231b17, roughness: 0.95 })))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  /* ------------------------------------------------------------ overlays */
  const overlayGroup = new Group()
  scene.add(overlayGroup)
  const markerMat = track(new MeshBasicMaterial({ color: 0xd6ad57, transparent: true, opacity: 0.55 }))
  const lineMat = track(new MeshBasicMaterial({ color: 0xf5efe9, transparent: true, opacity: 0.25 }))
  const rangeMat = track(new MeshBasicMaterial({ color: 0xe5484d, transparent: true, opacity: 0.35 }))
  const footGeo = track(new PlaneGeometry(0.11, 0.27))
  const markers = new Group()
  const markerLead = new Mesh(footGeo, markerMat)
  const markerRear = new Mesh(footGeo, markerMat)
  for (const m of [markerLead, markerRear]) {
    m.rotation.x = -Math.PI / 2
    markers.add(m)
  }
  const centerLine = new Mesh(track(new PlaneGeometry(0.012, 3.4)), lineMat)
  centerLine.rotation.x = -Math.PI / 2
  centerLine.position.set(0, 0.002, 0.5)
  const range = new Mesh(track(new RingGeometry(0.74, 0.76, 64)), rangeMat)
  range.rotation.x = -Math.PI / 2
  overlayGroup.add(markers, centerLine, range)

  const pathMat = track(new LineBasicMaterial({ color: 0xd6ad57 }))
  const pathMat2 = track(new LineBasicMaterial({ color: 0xe5484d }))
  let paths: Line[] = []

  /* ------------------------------------------------------------- actors */
  const fighter: Fighter = createFighter()
  disposables.push(fighter)
  scene.add(fighter.group)
  const opponent: Fighter = createFighter({ ghost: true, shorts: 0x2d3a52, gloves: 0x3b5b8c, skin: 0x8a8f99 })
  disposables.push(opponent)
  opponent.group.rotation.y = Math.PI
  opponent.group.position.z = OPPONENT_Z
  opponent.group.visible = false
  scene.add(opponent.group)

  const bag = new Group()
  const bagBody = new Mesh(
    track(new CylinderGeometry(BAG.radius, BAG.radius * 0.97, BAG.top - BAG.bottom, 28, 1)),
    track(new MeshStandardMaterial({ color: 0x3a1314, roughness: 0.55 })),
  )
  bagBody.castShadow = true
  bagBody.position.y = (BAG.top + BAG.bottom) / 2 - BAG.pivotY
  const chain = new Mesh(track(new CylinderGeometry(0.008, 0.008, BAG.pivotY - BAG.top, 6)), track(new MeshStandardMaterial({ color: 0x777777, metalness: 0.8, roughness: 0.3 })))
  chain.position.y = -(BAG.pivotY - BAG.top) / 2
  bag.add(bagBody, chain)
  bag.position.set(0, BAG.pivotY, BAG.z)
  bag.visible = false
  scene.add(bag)

  const regionMat = track(new MeshBasicMaterial({ color: 0xd6ad57, transparent: true, opacity: 0.28, depthWrite: false }))
  const regionGeo = track(new SphereGeometry(1, 20, 14))
  const regionMeshes: Record<Exclude<Region, 'none'>, Object3D[]> = { core: [], shoulders: [], hips: [], legs: [] }
  const addRegion = (region: Exclude<Region, 'none'>, bone: Object3D, scale: [number, number, number], offset: [number, number, number]) => {
    const m = new Mesh(regionGeo, regionMat)
    m.scale.set(...scale)
    m.position.set(...offset)
    m.visible = false
    bone.add(m)
    regionMeshes[region].push(m)
  }
  addRegion('core', fighter.bones.spine, [0.17, 0.16, 0.12], [0, 0.04, 0])
  addRegion('shoulders', fighter.bones.upperArm_L, [0.08, 0.1, 0.08], [0, -0.02, 0])
  addRegion('shoulders', fighter.bones.upperArm_R, [0.08, 0.1, 0.08], [0, -0.02, 0])
  addRegion('hips', fighter.bones.pelvis, [0.19, 0.12, 0.13], [0, -0.02, 0])
  addRegion('legs', fighter.bones.thigh_L, [0.1, 0.24, 0.1], [0, -0.2, 0])
  addRegion('legs', fighter.bones.thigh_R, [0.1, 0.24, 0.1], [0, -0.2, 0])

  const controls = new OrbitControls(camera, canvas)
  controls.target.copy(TARGET)
  controls.enablePan = false
  controls.enableDamping = !callbacks.reducedMotion
  controls.dampingFactor = 0.12
  controls.minDistance = 1.3
  controls.maxDistance = 6
  controls.maxPolarAngle = Math.PI * 0.49
  controls.update()

  /* ------------------------------------------------------------- state */
  let clip: Clip = CLIP_BY_ID.get('jab') as Clip
  let opponentCue: { clip: Clip; align: number } | null = null
  let time = 0
  let playing = false
  let speed = 1
  let loop: { from: number; to: number } | null = null
  let stance: 'orthodox' | 'southpaw' = 'orthodox'
  let context: SceneContext = 'shadow'
  let overlays: Overlays = { markers: true, centerLine: false, range: false, path: false, region: 'none' }
  let raf = 0
  let lastFrame = 0
  let lastTimeCb = 0
  let camAnim: { from: Vector3; to: Vector3; fromT: Vector3; toT: Vector3; start: number } | null = null
  let disposed = false
  const frameTimes: number[] = []
  let firstFrameMs = 0
  let bagAngle = 0
  let bagVel = 0
  let lastLeadGlove: Vector3 | null = null

  const bagSurface = (p: Vector3): Vector3 => {
    if (context !== 'bag') return p
    // Keep wrist far enough that the padded glove stops at the bag surface (no mesh penetration).
    const front = BAG.z - BAG.radius - 0.125
    if (p.y > BAG.bottom - 0.1 && p.y < BAG.top && Math.abs(p.x) < BAG.radius + 0.05 && p.z > front) {
      return new Vector3(p.x, p.y, front)
    }
    return p
  }

  function poseAt(t: number) {
    fighter.applyPose(samplePose(clip, t), stance, bagSurface)
    if (context === 'opponent' && opponentCue) {
      const ot = t - (opponentCue.align - (opponentCue.clip.id === 'jab' ? 0.28 : 0.3))
      opponent.applyPose(ot <= 0 ? GUARD : samplePose(opponentCue.clip, Math.min(ot, clipDuration(opponentCue.clip))), 'orthodox')
    } else if (context === 'opponent') {
      opponent.applyPose(GUARD, 'orthodox')
    }
  }

  function updateMarkers() {
    const g = stance === 'southpaw' ? mirrorPose(GUARD) : GUARD
    markerLead.position.set(g.leadFoot[0], 0.003, g.leadFoot[2] + 0.05)
    markerLead.rotation.z = (g.leadFootYaw * Math.PI) / 180
    markerRear.position.set(g.rearFoot[0], 0.003, g.rearFoot[2] + 0.05)
    markerRear.rotation.z = (g.rearFootYaw * Math.PI) / 180
    range.position.set(g.leadFoot[0] * 0.5, 0.004, g.leadFoot[2] * 0.5)
    markers.visible = overlays.markers
    centerLine.visible = overlays.centerLine
    range.visible = overlays.range
    for (const [key, list] of Object.entries(regionMeshes)) for (const m of list) m.visible = overlays.region === key
  }

  function rebuildPaths() {
    for (const line of paths) {
      overlayGroup.remove(line)
      line.geometry.dispose()
    }
    paths = []
    if (!overlays.path) return
    const lead: Vector3[] = []
    const rear: Vector3[] = []
    const dur = clipDuration(clip)
    for (let i = 0; i <= 48; i += 1) {
      fighter.applyPose(samplePose(clip, (dur * i) / 48), stance, bagSurface)
      const p = fighter.points()
      lead.push(p.leadGlove.clone())
      rear.push(p.rearGlove.clone())
    }
    paths = [new Line(new BufferGeometry().setFromPoints(lead), pathMat), new Line(new BufferGeometry().setFromPoints(rear), pathMat2)]
    overlayGroup.add(...paths)
    poseAt(time)
  }

  function resize() {
    const w = parent.clientWidth || 320
    const h = parent.clientHeight || 360
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    request()
  }

  function render() {
    renderer.render(scene, camera)
    if (!firstFrameMs) firstFrameMs = performance.now() - started
  }

  function frame(now: number) {
    raf = 0
    if (disposed) return
    const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0
    lastFrame = now
    if (playing && !document.hidden) {
      time += dt * speed
      const from = loop?.from ?? 0
      const to = loop?.to ?? clipDuration(clip) + (context === 'opponent' ? 0.25 : 0.35)
      if (time > to) time = from
      if (now - lastTimeCb > 66) {
        lastTimeCb = now
        callbacks.onTime?.(Math.min(time, clipDuration(clip)))
      }
    }
    poseAt(Math.min(time, clipDuration(clip)))
    if (context === 'bag') {
      const glove = fighter.points().leadGlove
      const rearGlove = fighter.points().rearGlove
      for (const g of [glove, rearGlove]) {
        const touching = g.z > BAG.z - BAG.radius - 0.07 && Math.abs(g.x) < BAG.radius && g.y > BAG.bottom && g.y < BAG.top
        if (touching && lastLeadGlove && dt > 0) {
          const v = Math.max(0, (g.z - lastLeadGlove.z) / dt)
          // Visual sway only; no force is estimated or shown.
          bagVel += Math.min(0.6, v * 0.12)
        }
      }
      lastLeadGlove = glove.clone()
      bagVel += (-18 * bagAngle - 2.2 * bagVel) * dt
      bagAngle += bagVel * dt
      bag.rotation.x = -bagAngle * 0.08
    }
    if (camAnim) {
      const u = Math.min(1, (now - camAnim.start) / 450)
      const e = u * u * (3 - 2 * u)
      camera.position.lerpVectors(camAnim.from, camAnim.to, e)
      controls.target.lerpVectors(camAnim.fromT, camAnim.toT, e)
      if (u >= 1) camAnim = null
    }
    const moving = controls.update()
    const t0 = performance.now()
    render()
    const cost = performance.now() - t0
    if (playing) {
      frameTimes.push(dt * 1000)
      if (frameTimes.length > 90) frameTimes.shift()
      // Adaptive quality: drop shadows and pixel ratio when frames are slow.
      if (frameTimes.length >= 60 && renderer.shadowMap.enabled) {
        const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length
        if (avg > 36 || cost > 20) {
          renderer.shadowMap.enabled = false
          sun.castShadow = false
          pixelRatio = Math.min(pixelRatio, 1)
          renderer.setPixelRatio(pixelRatio)
          resize()
        }
      }
    }
    if ((playing || camAnim || moving || Math.abs(bagVel) > 0.001) && !document.hidden) raf = requestAnimationFrame(frame)
    else lastFrame = 0
  }

  function request() {
    if (!raf && !disposed) raf = requestAnimationFrame(frame)
  }

  controls.addEventListener('change', request)
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
  ro?.observe(parent)
  const onLost = (e: Event) => {
    e.preventDefault()
    playing = false
    callbacks.onContextLost?.()
  }
  canvas.addEventListener('webglcontextlost', onLost)
  const onVisible = () => {
    if (!document.hidden) request()
  }
  document.addEventListener('visibilitychange', onVisible)

  updateMarkers()
  resize()
  poseAt(0)
  request()

  return {
    setClip(id) {
      const next = CLIP_BY_ID.get(id)
      if (!next) return
      clip = next
      time = 0
      loop = null
      const cue = cueForDefense(id)
      opponentCue = cue ? { clip: CLIP_BY_ID.get(cue.clip) as Clip, align: cue.align } : null
      rebuildPaths()
      request()
    },
    setOpponentClip(id) {
      const c = id ? CLIP_BY_ID.get(id) : null
      opponentCue = c ? { clip: c, align: 0.28 } : null
      request()
    },
    setTime(t) {
      time = Math.max(0, Math.min(t, clipDuration(clip)))
      request()
    },
    getTime: () => time,
    duration: () => clipDuration(clip),
    play() {
      if (time >= clipDuration(clip)) time = loop?.from ?? 0
      playing = true
      request()
    },
    pause() {
      playing = false
      callbacks.onTime?.(Math.min(time, clipDuration(clip)))
    },
    isPlaying: () => playing,
    setSpeed(s) {
      speed = s
    },
    setLoop(range) {
      loop = range
    },
    setStance(s) {
      stance = s
      updateMarkers()
      rebuildPaths()
      request()
    },
    setContext(c) {
      context = c
      bag.visible = c === 'bag'
      opponent.group.visible = c === 'opponent'
      bagAngle = 0
      bagVel = 0
      rebuildPaths()
      request()
    },
    setView(preset) {
      const p = PRESETS[preset]
      const to = new Vector3(...p.pos)
      const toT = p.target ? new Vector3(...p.target) : TARGET.clone()
      if (callbacks.reducedMotion) {
        camera.position.copy(to)
        controls.target.copy(toT)
      } else {
        camAnim = { from: camera.position.clone(), to, fromT: controls.target.clone(), toT, start: performance.now() }
      }
      request()
    },
    setOverlays(o) {
      const pathChanged = o.path !== overlays.path
      overlays = o
      updateMarkers()
      if (pathChanged) rebuildPaths()
      request()
    },
    resize,
    stats() {
      const avg = frameTimes.length ? frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length : 0
      return {
        fps: avg ? Math.round(1000 / avg) : 0,
        frameMs: Math.round(avg * 10) / 10,
        loadMs: Math.round(firstFrameMs),
        triangles: renderer.info.render.triangles,
        drawCalls: renderer.info.render.calls,
        pixelRatio,
        shadows: renderer.shadowMap.enabled,
      }
    },
    dispose() {
      disposed = true
      if (raf) cancelAnimationFrame(raf)
      controls.removeEventListener('change', request)
      controls.dispose()
      ro?.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      document.removeEventListener('visibilitychange', onVisible)
      for (const line of paths) line.geometry.dispose()
      for (const d of disposables) d.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
