import { useEffect, useRef } from 'react'
import {
  AmbientLight,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'

export const MEDAL_SIZE = 160

// Timeline in seconds: drop and spin settle together, hold, then fade. Total stays under 2.4s.
const SPIN_END = 1.0
const DROP_END = 0.6
const FADE_START = 2.0
const TOTAL = 2.3
const TURNS = 1.5

const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

/** Face artwork: ring and number. Drawn rotated -90deg because the cylinder cap UVs are turned. */
function faceTexture(label: string): CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#e8aa3c'
    ctx.fillRect(0, 0, size, size)
    ctx.translate(size / 2, size / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.strokeStyle = '#fff1c4'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.arc(0, 0, size * 0.4, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#6b3d00'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `800 ${label.length > 2 ? 84 : 104}px system-ui, sans-serif`
    ctx.fillText(label, 0, 6)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/**
 * A gold coin that drops in, spins 1.5 turns, settles facing the camera, holds, then fades.
 * Throws from its effect only through `onUnavailable`: if WebGL cannot start, the parent drops
 * the medal and the Burst stays as the whole celebration.
 */
export default function StreakMedal({
  label,
  onDone,
  onUnavailable,
}: {
  label: string
  onDone: () => void
  onUnavailable: () => void
}) {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      onUnavailable()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(MEDAL_SIZE, MEDAL_SIZE)
    renderer.setClearColor(0x000000, 0)
    const canvas = renderer.domElement
    canvas.style.opacity = '0'
    canvas.style.display = 'block'
    el.appendChild(canvas)

    const scene = new Scene()
    const camera = new PerspectiveCamera(35, 1, 0.1, 20)
    camera.position.set(0, 0, 5)

    const key = new DirectionalLight(0xfff0d0, 3.2)
    key.position.set(-2, 3, 4)
    scene.add(key, new AmbientLight(0xffffff, 1.1))

    const geometry = new CylinderGeometry(1, 1, 0.18, 64)
    const faceMap = faceTexture(label)
    const rim = new MeshStandardMaterial({ color: 0xd9962a, metalness: 0.75, roughness: 0.3 })
    const face = new MeshStandardMaterial({ map: faceMap, metalness: 0.55, roughness: 0.38 })
    // Cylinder groups: side, top cap, bottom cap. The top cap faces +z after the x turn below.
    const coin = new Mesh(geometry, [rim, face, face])
    coin.rotation.x = Math.PI / 2
    const pivot = new Group()
    pivot.add(coin)
    scene.add(pivot)

    const start = performance.now()
    let finished = false
    const frame = () => {
      const t = (performance.now() - start) / 1000
      const spin = easeOutCubic(t / SPIN_END)
      pivot.rotation.y = (1 - spin) * TURNS * Math.PI * 2
      pivot.position.y = (1 - easeOutCubic(t / DROP_END)) * 1.7
      pivot.scale.setScalar(0.8 + 0.2 * easeOutCubic(t / DROP_END))
      const fadeIn = Math.min(1, t / 0.15)
      const fadeOut = t < FADE_START ? 1 : 1 - (t - FADE_START) / (TOTAL - FADE_START)
      canvas.style.opacity = String(Math.max(0, Math.min(fadeIn, fadeOut)))
      renderer.render(scene, camera)
      if (t >= TOTAL && !finished) {
        finished = true
        renderer.setAnimationLoop(null)
        onDone()
      }
    }
    renderer.setAnimationLoop(frame)

    return () => {
      renderer.setAnimationLoop(null)
      scene.remove(pivot)
      geometry.dispose()
      rim.dispose()
      face.dispose()
      faceMap.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }, [label, onDone, onUnavailable])

  return <div ref={host} className="size-40" />
}
