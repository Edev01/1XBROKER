import {
  Color, DirectionalLight, HemisphereLight, InstancedBufferAttribute, InstancedMesh, Mesh, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, Vector3, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { noise } from './formations'

export const CHAPTERS = 6
export const NIGHT = CHAPTERS - 1
export const PRICES = 3
const CLOCK = 2

/**
 * Scrolling is a day: dawn over the total, night over the newest listings.
 * `sun` is [direction, height] in degrees. `view` is the camera's, with how far it drifts during the chapter.
 */
const DAY = [
  { sky: '#c3dcec', night: '#15243a', light: '#fff1dc', sun: [-48, 34], power: 2.3, fill: 1.75, view: [-13, 9, 20] },
  { sky: '#a6d2ea', night: '#16303f', light: '#fff8ec', sun: [-38, 48], power: 2.5, fill: 1.7, view: [-26, 17, 34] },
  { sky: '#e3ecea', night: '#23323c', light: '#ffffff', sun: [12, 64], power: 2.4, fill: 1.75, view: [10, 40, 40] },
  { sky: '#f3d692', night: '#2a2b34', light: '#ffefcf', sun: [46, 38], power: 2.6, fill: 1.6, view: [18, 13, -32] },
  { sky: '#efb59b', night: '#2b2538', light: '#ffd9bd', sun: [62, 33], power: 2.7, fill: 1.5, view: [-24, 24, 40] },
  { sky: '#13254a', night: '#0a1120', light: '#a9c6f5', sun: [150, 38], power: 2.4, fill: 1.1, view: [0, 30, 0] },
]
const TONES = {
  light: ['#2f74c4', '#d08a1e', '#1a9f98', '#7d68d2', '#8493a7'],
  dark: ['#5b8bc0', '#b5873f', '#459a8e', '#8b7cbf', '#667c9c'],
}
const MARKED = '#e5383b'
const SIZE = 0.93
const FOV = 26
const DROP_MS = 1100
const STAGGER_MS = 1700

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10)
/** Falls, then settles with one small bounce. */
const land = (t) => (t < 0.72 ? (t / 0.72) ** 2 : 1 - 0.035 * Math.sin(((t - 0.72) / 0.28) * Math.PI))
const rad = (degrees) => (degrees * Math.PI) / 180

/** The part of the screen each chapter's blocks may use: [left, top, right, bottom] as shares. */
const frames = (wide, short) => (wide
  ? { first: [0.08, 0.12, 0.92, short ? 0.42 : 0.52], other: [0.4, 0.17, 0.96, 0.84] }
  : { first: [0.05, 0.11, 0.95, 0.4], other: [0.06, 0.2, 0.94, 0.48] })

/**
 * Draws the blocks in `holder`. Nothing here knows about React.
 * measure() gives { at: position between the chapters, 0 to 5, local: how far into each chapter, 0 to 1 }.
 */
export const createStage = ({ holder, measure, onFrame, onHover, onPick, onFail }) => {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  holder.append(canvas)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  let ratio = Math.min(window.devicePixelRatio || 1, 1.75)
  renderer.setPixelRatio(ratio)

  const scene = new Scene()
  scene.background = new Color()
  const camera = new PerspectiveCamera(FOV, 1, 1, 2000)
  const fill = new HemisphereLight('#ffffff', '#ffffff', 1)
  const sun = new DirectionalLight('#ffffff', 2)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.05
  const ground = new Mesh(new PlaneGeometry(4000, 4000), new ShadowMaterial({ opacity: 0.2 }))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  const hand = new Mesh(new RoundedBoxGeometry(1, 1, 1, 1, 0.08), new MeshStandardMaterial({ color: MARKED, roughness: 0.6 }))
  hand.castShadow = true
  scene.add(fill, sun, sun.target, ground, hand)

  const geometry = new RoundedBoxGeometry(1, 1, 1, 1, 0.09)
  const material = new MeshStandardMaterial({ roughness: 0.72 })
  let mesh = null

  let blocks = []
  let formations = null
  let count = 0 // blocks, without the ones on their way out
  let drawn = 0
  let now = new Float32Array(0) // x, y, z, scale, yaw of every block as last drawn
  let from = new Float32Array(0)
  let arrives = new Uint8Array(0) // 1 falls from the sky, 0 moves from where it was, 2 leaves
  let lit = new Float32Array(0)
  let wantLit = new Uint8Array(0)
  let swapAt = -Infinity

  let theme = 'light'
  let tones = []
  let width = 1
  let height = 1
  let cameras = [] // as used now
  let goals = [] // what they move to after the blocks changed
  let starts = []
  let at = null
  let labels = []
  let heroes = [] // { index, slot: element } of the newest listings
  let filters = {}
  let filterKey = null
  let marked = -1
  let hovered = -1
  let pointer = null
  const soft = { x: 0, y: 0, power: 0 }
  let spin = 0
  let spinSpeed = 0
  let drag = null
  let shock = null
  let dirty = true
  let frame = 0
  let last = 0
  let slow = 0
  let closed = false

  const eye = new Vector3()
  const ray = new Vector3()
  const point = new Vector3()
  const colour = new Color()
  const other = new Color()
  const markedColour = new Color(MARKED)

  /** The camera's distance and aim that fill the chapter's part of the screen with its blocks. */
  const fit = () => {
    if (!formations) return
    const wide = width >= 1024
    const { first, other: rest } = frames(wide, height < 700)
    const tan = Math.tan(rad(FOV / 2))
    const across = tan * (width / height)
    goals = formations.map(({ box, p }, c) => {
      const [left, top, right, bottom] = c === 0 ? first : rest
      const [az, el, drift] = DAY[c].view
      const target = [0, 1, 2].map((k) => (box.min[k] + box.max[k]) / 2)
      const reach = Math.hypot(...[0, 1, 2].map((k) => box.max[k] - box.min[k])) / 2
      const place = { az, el, drift, x: target[0], y: target[1], z: target[2], reach }
      // The sea runs out of the picture on both sides
      if (c === NIGHT) return { ...place, far: Math.max(30, (box.max[0] * 0.72) / Math.max(across, 0.2)), ox: 0, oy: -0.2 }

      // Both ends of the drift must fit as well
      const seen = []
      for (const turn of [-0.5, 0, 0.5]) {
        const a = rad(az + drift * turn)
        const e = rad(el)
        for (let i = 0; i < p.length; i += 3) {
          if (p[i] < box.min[0] || p[i] > box.max[0] || p[i + 2] < box.min[2] || p[i + 2] > box.max[2]) continue
          const x = p[i] - target[0]
          const y = p[i + 1] - target[1]
          const z = p[i + 2] - target[2]
          const flat = x * Math.sin(a) + z * Math.cos(a)
          seen.push(x * Math.cos(a) - z * Math.sin(a), y * Math.cos(e) - flat * Math.sin(e), y * Math.sin(e) + flat * Math.cos(e))
        }
      }
      const spread = (far) => {
        const s = [Infinity, -Infinity, Infinity, -Infinity]
        for (let i = 0; i < seen.length; i += 3) {
          const depth = Math.max(0.1, far - seen[i + 2])
          s[0] = Math.min(s[0], (seen[i] - 0.8) / depth); s[1] = Math.max(s[1], (seen[i] + 0.8) / depth)
          s[2] = Math.min(s[2], (seen[i + 1] - 0.8) / depth); s[3] = Math.max(s[3], (seen[i + 1] + 0.8) / depth)
        }
        return [s[0] / across, s[1] / across, s[2] / tan, s[3] / tan]
      }
      let low = reach * 0.6 + 8
      let high = reach * 40 + 60
      for (let k = 0; k < 18; k += 1) {
        const far = (low + high) / 2
        const [x1, x2, y1, y2] = spread(far)
        if (x2 - x1 > (right - left) * 2 || y2 - y1 > (bottom - top) * 2) low = far
        else high = far
      }
      const [x1, x2, y1, y2] = spread(high)
      return { ...place, far: high, ox: left + right - 1 - (x1 + x2) / 2, oy: 1 - top - bottom - (y1 + y2) / 2 }
    })
  }

  const resize = () => {
    width = Math.max(1, holder.clientWidth)
    height = Math.max(1, holder.clientHeight)
    renderer.setSize(width, height)
    camera.aspect = width / height
    fit()
    dirty = true
  }

  const setTheme = (next) => {
    theme = next
    tones = TONES[theme].map((hex) => new Color(hex))
    dirty = true
  }

  const aim = (x, y) => {
    ray.set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).sub(camera.position).normalize()
  }

  /** The block under the pointer. Blocks at rest only turn around the upright axis. */
  const find = (x, y) => {
    aim(x, y)
    const o = camera.position
    let best = -1
    let nearest = Infinity
    for (let i = 0; i < count; i += 1) {
      const k = i * 5
      const half = now[k + 3] / 2
      const c = Math.cos(now[k + 4])
      const s = Math.sin(now[k + 4])
      const dx = o.x - now[k]
      const dz = o.z - now[k + 2]
      const origin = [dx * c - dz * s, o.y - now[k + 1], dx * s + dz * c]
      const way = [ray.x * c - ray.z * s, ray.y, ray.x * s + ray.z * c]
      let near = -Infinity
      let far = Infinity
      for (let axis = 0; axis < 3; axis += 1) {
        const a = (-half - origin[axis]) / way[axis]
        const b = (half - origin[axis]) / way[axis]
        near = Math.max(near, Math.min(a, b))
        far = Math.min(far, Math.max(a, b))
      }
      if (near <= far && near > 0 && near < nearest) { nearest = near; best = i }
    }
    return best
  }

  const setHover = (index) => {
    if (index === hovered) return
    hovered = index
    dirty = true
    onHover(index < 0 ? null : blocks[index])
  }

  const spot = (event) => {
    const box = canvas.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const onMove = (event) => {
    pointer = { ...spot(event), moved: true }
    if (!drag) return
    const by = event.clientX - drag.x
    drag.x = event.clientX
    drag.far += Math.abs(by)
    if (drag.far > 6) {
      spinSpeed = by * 0.35
      spin += spinSpeed
      setHover(-1)
    }
  }
  const onDown = (event) => {
    if (event.button) return
    drag = { x: event.clientX, far: 0 }
    spinSpeed = 0
    canvas.setPointerCapture?.(event.pointerId)
  }
  const onUp = (event) => {
    const click = drag && drag.far <= 6
    drag = null
    if (!click || !count) return
    const { x, y } = spot(event)
    // The block named in the tag may have moved a little under the pointer
    const index = hovered >= 0 ? hovered : find(x, y)
    if (index >= 0) {
      shock = { x: now[index * 5], z: now[index * 5 + 2], since: performance.now() }
      onPick(blocks[index])
    } else {
      aim(x, y)
      const reach = ray.y < -0.01 ? -camera.position.y / ray.y : 0
      if (reach) shock = { x: camera.position.x + ray.x * reach, z: camera.position.z + ray.z * reach, since: performance.now() }
      onPick(null)
    }
  }
  const onLeave = () => { pointer = null; drag = null; setHover(-1) }
  const onLost = (event) => { event.preventDefault(); if (!closed) onFail() }
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onLeave)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('webglcontextlost', onLost)

  /** Blocks that were already here travel to their new place. New ones fall, old ones shrink away. */
  const setBlocks = (nextBlocks, nextFormations) => {
    const present = blocks.slice(0, count)
    const before = new Map(present.map((b, i) => [b.id, i]))
    const old = now
    const ids = new Set(nextBlocks.map((b) => b.id))
    const leaving = present.map((b, i) => (ids.has(b.id) ? -1 : i)).filter((i) => i >= 0)
    count = nextBlocks.length
    drawn = count + leaving.length
    now = new Float32Array(drawn * 5)
    from = new Float32Array(drawn * 5)
    arrives = new Uint8Array(drawn)
    lit = new Float32Array(drawn).fill(1)
    wantLit = new Uint8Array(drawn).fill(1)
    for (let i = 0; i < drawn; i += 1) {
      const source = i < count ? before.get(nextBlocks[i].id) : leaving[i - count]
      if (source == null) arrives[i] = 1
      else {
        for (let k = 0; k < 5; k += 1) from[i * 5 + k] = old[source * 5 + k]
        arrives[i] = i < count ? 0 : 2
      }
    }
    const markedId = blocks[marked]?.id
    const slots = leaving.map((i) => blocks[i])
    blocks = [...nextBlocks, ...slots]
    marked = markedId == null ? -1 : nextBlocks.findIndex((b) => b.id === markedId)
    hovered = -1
    formations = nextFormations
    if (!mesh || mesh.instanceMatrix.count < drawn) {
      if (mesh) { scene.remove(mesh); mesh.dispose() }
      mesh = new InstancedMesh(geometry, material, Math.max(64, Math.ceil(drawn * 1.3)))
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 3), 3)
      mesh.frustumCulled = false
      mesh.castShadow = true
      mesh.receiveShadow = true
      scene.add(mesh)
    }
    swapAt = performance.now()
    filterKey = null
    starts = cameras
    fit()
    dirty = true
  }

  /** 1 where the chapter is on screen, 0 a chapter away. */
  const near = (chapter) => clamp(1 - Math.abs(at - chapter))

  const placeCamera = (time, local) => {
    const moved = smooth(clamp((time - swapAt) / 1300))
    cameras = moved === 1 || !starts.length ? goals
      : goals.map((goal, c) => Object.fromEntries(Object.keys(goal).map((key) => [key, mix(starts[c][key], goal[key], moved)])))
    const a = Math.min(CHAPTERS - 2, Math.floor(at))
    const t = smooth(clamp(at - a))
    const A = cameras[a]
    const B = cameras[a + 1]
    const turn = (c) => cameras[c].az + cameras[c].drift * (clamp(local[c]) - 0.5)
    const az = rad(mix(turn(a), turn(a + 1), t) - spin + soft.x * 3 * soft.power)
    const el = rad(Math.max(4, mix(A.el, B.el, t) + soft.y * 1.5 * soft.power))
    const far = Math.exp(mix(Math.log(A.far), Math.log(B.far), t)) * (1 + 0.14 * Math.sin(Math.PI * t))
    const reach = mix(A.reach, B.reach, t)
    eye.set(mix(A.x, B.x, t), mix(A.y, B.y, t), mix(A.z, B.z, t))
    camera.position.set(eye.x + Math.sin(az) * Math.cos(el) * far, eye.y + Math.sin(el) * far, eye.z + Math.cos(az) * Math.cos(el) * far)
    camera.lookAt(eye)
    camera.near = Math.max(0.5, far * 0.04)
    camera.far = far * 5 + 300
    camera.setViewOffset(width, height, (-mix(A.ox, B.ox, t) * width) / 2, (mix(A.oy, B.oy, t) * height) / 2, width, height)
    camera.updateMatrixWorld()

    const [P, Q] = [DAY[a], DAY[a + 1]]
    const tone = theme === 'dark' ? 'night' : 'sky'
    scene.background.set(P[tone]).lerp(other.set(Q[tone]), t)
    const dim = theme === 'dark' ? 0.72 : 1
    fill.color.set('#ffffff')
    fill.groundColor.copy(scene.background).lerp(other.set('#ffffff'), 0.3)
    fill.intensity = mix(P.fill, Q.fill, t) * dim
    sun.color.set(P.light).lerp(other.set(Q.light), t)
    sun.intensity = mix(P.power, Q.power, t) * dim
    const sunAz = rad(mix(P.sun[0], Q.sun[0], t))
    const sunEl = rad(mix(P.sun[1], Q.sun[1], t))
    const away = reach * 3 + 40
    sun.target.position.copy(eye)
    sun.position.set(eye.x + Math.sin(sunAz) * Math.cos(sunEl) * away, eye.y + Math.sin(sunEl) * away, eye.z + Math.cos(sunAz) * Math.cos(sunEl) * away)
    const half = reach * 1.15 + 4
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: away * 2 + half })
    sun.shadow.camera.updateProjectionMatrix()
    ground.material.opacity = theme === 'dark' ? 0.4 : mix(0.2, 0.34, near(NIGHT))
    return { a, t: clamp(at - a) }
  }

  /** Puts the newest listings on top of their cards, wherever the page laid those out. */
  const heroSpots = () => {
    const power = smooth(clamp((at - NIGHT + 0.65) / 0.65))
    if (!power) return new Map()
    const box = canvas.getBoundingClientRect()
    const depth = cameras[NIGHT].far * 0.3
    return new Map(heroes.map(({ index, slot }, k) => {
      const place = slot.getBoundingClientRect()
      if (!place.width) return [index, null]
      const pixel = (2 * depth * Math.tan(rad(FOV / 2))) / height
      aim(place.left + place.width / 2 - box.left, place.top + place.height / 2 - box.top)
      const straight = ray.dot(point.copy(eye).sub(camera.position).normalize())
      return [index, { x: camera.position.x + (ray.x * depth) / straight, y: camera.position.y + (ray.y * depth) / straight, z: camera.position.z + (ray.z * depth) / straight, size: place.height * 0.56 * pixel, power, k }]
    }).filter(([, spotted]) => spotted))
  }

  const placeBlocks = (time, { a, t }) => {
    const A = formations[a]
    const B = formations[a + 1]
    const matrix = mesh.instanceMatrix.array
    const colours = mesh.instanceColor.array
    const since = time - swapAt
    const high = Math.min(30, cameras[a].far * 0.16)
    const wave = near(NIGHT)
    const spots = heroSpots()
    const age = shock ? (time - shock.since) / 1000 : 0
    const shockReach = cameras[Math.round(at)].far * 0.55
    const pushReach = cameras[Math.round(at)].far * 0.035
    const push = soft.power * (1 - wave)
    if (push > 0.01) aim(((soft.x + 1) / 2) * width, ((1 - soft.y) / 2) * height)
    const o = camera.position

    for (let i = 0; i < drawn; i += 1) {
      const k = i * 5
      const r1 = noise(i, 4)
      const r2 = noise(i, 5)
      let x
      let y
      let z
      let size = SIZE
      let yaw
      let tilt = 0

      if (i < count) {
        // Scroll decides how far along every block is, so scrolling back plays it in reverse
        const order = 0.6 * clamp(B.p[i * 3 + 1] / B.box.max[1]) + 0.4 * r1
        const u = t <= 0 ? 0 : smooth(clamp(t * 1.75 - order * 0.75))
        const lift = Math.sin(Math.PI * u)
        x = mix(A.p[i * 3], B.p[i * 3], u) + lift * (r2 - 0.5) * high * 0.8
        y = mix(A.p[i * 3 + 1], B.p[i * 3 + 1], u) + lift * high * (0.25 + r1)
        z = mix(A.p[i * 3 + 2], B.p[i * 3 + 2], u) + lift * (r1 - 0.5) * high * 0.8
        yaw = mix(A.yaw[i], B.yaw[i], u)
        tilt = u * 2 * Math.PI * (r2 < 0.33 ? -1 : r2 < 0.66 ? 1 : 2)
        if (wave) y += wave * (Math.sin(x * 0.16 + time * 0.0007) + Math.cos(z * 0.2 - time * 0.0009)) * 0.75
      } else {
        x = from[k]; y = from[k + 1]; z = from[k + 2]; yaw = from[k + 4]
      }

      if (since < DROP_MS + STAGGER_MS) {
        const kind = arrives[i]
        const v = clamp((since - (kind === 1 ? clamp(y / (formations[Math.round(at)].box.max[1] || 1)) * 0.6 + r1 * 0.4 : r1 * 0.5) * STAGGER_MS) / DROP_MS)
        if (kind === 1) {
          y += (1 - land(v)) * (cameras[a].far * 0.45 + r2 * 12)
          tilt += (1 - v) * (r1 - 0.5) * 9
        } else if (kind === 2) size *= 1 - smooth(v)
        else {
          const u = smooth(v)
          x = mix(from[k], x, u); z = mix(from[k + 2], z, u)
          y = mix(from[k + 1], y, u) + Math.sin(Math.PI * u) * high * 0.4 * r1
          size = mix(from[k + 3] || size, size, u); yaw = mix(from[k + 4], yaw, u)
        }
      } else if (i >= count) size = 0

      if (lit[i] < 1) size *= 0.45 + 0.55 * lit[i]

      if (shock) {
        const ring = Math.hypot(x - shock.x, z - shock.z) - age * shockReach
        y += Math.exp(-(ring * ring) / (shockReach * 0.6)) * Math.exp(-age * 2.2) * shockReach * 0.09
      }
      if (push > 0.01) {
        const dx = x - o.x
        const dy = y - o.y
        const dz = z - o.z
        const along = dx * ray.x + dy * ray.y + dz * ray.z
        const px = dx - ray.x * along
        const py = dy - ray.y * along
        const pz = dz - ray.z * along
        const far2 = px * px + py * py + pz * pz
        const force = push * 0.5 * Math.exp(-far2 / (pushReach * pushReach))
        // Towards the viewer, like a fingertip pulling them out
        x -= ray.x * force * 1.6; y -= ray.y * force * 1.6; z -= ray.z * force * 1.6
      }

      const hero = spots.get(i)
      if (hero) {
        x = mix(x, hero.x, hero.power); y = mix(y, hero.y, hero.power) + Math.sin(hero.power * Math.PI) * 4; z = mix(z, hero.z, hero.power)
        size = mix(size, hero.size, hero.power)
        yaw += hero.power * (time * 0.0006 + hero.k * 0.5)
        tilt = mix(tilt, rad(18), hero.power)
      }
      if (i === marked || i === hovered) size *= 1.22

      now[k] = x; now[k + 1] = y; now[k + 2] = z; now[k + 3] = size; now[k + 4] = yaw

      const c = Math.cos(yaw)
      const s = Math.sin(yaw)
      const ct = Math.cos(tilt)
      const st = Math.sin(tilt)
      const m = i * 16
      matrix[m] = c * size; matrix[m + 1] = 0; matrix[m + 2] = -s * size; matrix[m + 3] = 0
      matrix[m + 4] = s * st * size; matrix[m + 5] = ct * size; matrix[m + 6] = c * st * size; matrix[m + 7] = 0
      matrix[m + 8] = s * ct * size; matrix[m + 9] = -st * size; matrix[m + 10] = c * ct * size; matrix[m + 11] = 0
      matrix[m + 12] = x; matrix[m + 13] = y; matrix[m + 14] = z; matrix[m + 15] = 1

      const shade = (0.92 + 0.16 * r2) * (hero ? 1 + 0.9 * hero.power : 1)
      colour.copy(i === marked ? markedColour : tones[blocks[i].slot])
      if (lit[i] < 1) colour.lerp(scene.background, (1 - lit[i]) * 0.72)
      colours[i * 3] = colour.r * shade; colours[i * 3 + 1] = colour.g * shade; colours[i * 3 + 2] = colour.b * shade
    }
    mesh.count = drawn
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true

    const clock = smooth(clamp(near(CLOCK) * 2 - 1))
    hand.visible = clock > 0.01
    if (hand.visible) {
      const length = formations[CLOCK].hand * clock
      const date = new Date(time + performance.timeOrigin + 5 * 36e5)
      const angle = ((date.getUTCHours() + date.getUTCMinutes() / 60) / 24) * 2 * Math.PI
      hand.scale.set(0.5, 0.5, length)
      hand.position.set((Math.sin(angle) * length) / 2, 0.3, (-Math.cos(angle) * length) / 2)
      hand.rotation.y = -angle
    }
  }

  const project = (x, y, z) => {
    point.set(x, y, z).project(camera)
    return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, behind: point.z > 1 }
  }

  /** More important labels first. One that would cover another is left out. */
  const placeLabels = () => {
    const taken = []
    labels.forEach((label) => {
      const power = clamp(near(label.chapter) * 6 - 5) * clamp((performance.now() - swapAt - DROP_MS) / 500)
      const { el } = label
      if (power <= 0) { if (label.shown !== 0) { el.style.visibility = 'hidden'; label.shown = 0 } return }
      const spotted = project(...label.at)
      const w = label.w / 2 + 4
      const within = (x) => clamp(x, w, Math.max(w, width - w))
      let left = within(spotted.x)
      const bottom = label.small ? spotted.y + label.h / 2 : spotted.y
      const covered = () => taken.find((b) => left - w < b[2] && left + w > b[0] && bottom - label.h < b[3] && bottom > b[1])
      // A crowded label moves aside while it still touches its own blocks, then gives way
      for (let tries = 0; tries < 3 && !label.small && covered(); tries += 1) {
        const [x1, , x2] = covered()
        left = within(left + (spotted.x > (x1 + x2) / 2 ? 1 : -1) * w * 0.28)
      }
      const area = [left - w, bottom - label.h, left + w, bottom]
      const hidden = spotted.behind || area[1] < 56 || Boolean(covered())
      if (!hidden) taken.push(area)
      el.style.visibility = hidden ? 'hidden' : 'visible'
      el.style.opacity = power
      el.style.transform = `translate(${left}px, ${bottom}px) translate(-50%, -100%)`
      label.shown = 1
    })
  }

  const tick = (time) => {
    frame = requestAnimationFrame(tick)
    const gap = Math.min(60, time - last)
    last = time
    if (!formations || !count || document.hidden) return
    const { at: wanted, local, visible } = measure()
    if (!visible) return
    if (at == null) at = wanted
    const moving = Math.abs(wanted - at) > 0.0004
    at = moving ? mix(at, wanted, 1 - Math.exp(-gap / 130)) : wanted

    const chapter = Math.round(at)
    if (filterKey !== chapter) {
      const test = filters[chapter]
      for (let i = 0; i < count; i += 1) wantLit[i] = !test || test(blocks[i]) ? 1 : 0
      filterKey = chapter
    }
    let fading = false
    const step = gap / 260
    for (let i = 0; i < count; i += 1) {
      if (lit[i] === wantLit[i]) continue
      lit[i] = clamp(lit[i] + (wantLit[i] ? step : -step))
      fading = true
    }

    const power = pointer && !moving ? 1 : 0
    soft.power = Math.abs(power - soft.power) < 0.005 ? power : mix(soft.power, power, 1 - Math.exp(-gap / 180))
    let chasing = soft.power !== power
    if (pointer) {
      const x = (pointer.x / width) * 2 - 1
      const y = 1 - (pointer.y / height) * 2
      chasing ||= Math.abs(x - soft.x) + Math.abs(y - soft.y) > 0.002
      soft.x = mix(soft.x, x, 1 - Math.exp(-gap / 90))
      soft.y = mix(soft.y, y, 1 - Math.exp(-gap / 90))
    }
    // A shape that was turned by hand swings back once the page moves on
    if (!drag) {
      spin += spinSpeed
      spinSpeed = Math.abs(spinSpeed) < 0.01 ? 0 : spinSpeed * 0.94
      if (moving || at === NIGHT || at === 0) {
        spin = ((spin + 180) % 360 + 360) % 360 - 180
        spin = Math.abs(spin) < 0.02 ? 0 : spin * Math.exp(-gap / 260)
      }
    }
    if (shock && time - shock.since > 2400) shock = null
    const swapping = time - swapAt < DROP_MS + STAGGER_MS + 600
    const busy = dirty || moving || fading || chasing || drag || spinSpeed || shock || swapping || near(NIGHT) > 0 || ((at === 0 || at === NIGHT) && spin)
    if (!busy) return
    dirty = false

    const stretch = placeCamera(time, local)
    placeBlocks(time, stretch)
    if (pointer?.moved && !drag && !moving) { pointer.moved = false; setHover(find(pointer.x, pointer.y)) }
    else if (moving) setHover(-1)
    placeLabels()
    const tagged = hovered >= 0 ? hovered : marked
    const k = tagged * 5
    onFrame({ tag: tagged < 0 ? null : project(now[k], now[k + 1] + now[k + 3] * 0.7, now[k + 2]) })
    renderer.render(scene, camera)

    // Slow computers first lose sharpness, then the shadows
    slow = gap > 45 ? slow + 1 : Math.max(0, slow - 0.5)
    if (slow > 30) {
      slow = 0
      if (ratio > 1) { ratio = 1; renderer.setPixelRatio(1); resize() } else if (sun.castShadow) sun.castShadow = false
    }
  }

  setTheme(theme)
  resize()
  const watcher = new ResizeObserver(resize)
  watcher.observe(holder)
  frame = requestAnimationFrame(tick)

  return {
    setBlocks,
    setTheme,
    /** list: [{ el, chapter, at }], most important first. */
    setLabels: (list) => { labels = list.map((l) => ({ ...l, w: l.el.offsetWidth, h: l.el.offsetHeight })); dirty = true },
    /** Newest listings and the elements they float in. */
    setHeroes: (list) => {
      heroes = list.map(({ id, slot }) => ({ slot, index: blocks.findIndex((b, i) => i < count && b.id === id) })).filter((h) => h.index >= 0 && h.slot)
      dirty = true
    },
    /** While `chapter` is on screen, only blocks that pass `test` keep their colour. */
    setFilter: (chapter, test) => { filters = { ...filters, [chapter]: test }; filterKey = null; dirty = true },
    mark: (id) => { marked = id == null ? -1 : blocks.findIndex((b, i) => i < count && b.id === id); dirty = true },
    wake: () => { dirty = true },
    dispose: () => {
      closed = true
      cancelAnimationFrame(frame)
      watcher.disconnect()
      mesh?.dispose()
      for (const thing of [geometry, material, ground.geometry, ground.material, hand.geometry, hand.material, sun]) thing.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
