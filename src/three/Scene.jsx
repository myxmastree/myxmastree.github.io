import { useMemo, useRef, useEffect, useState, Suspense } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Stars } from '@react-three/drei'
import * as THREE from 'three'
import Tree from './Tree'
import GiftBox from './GiftBox'
import { FallingGift, HangingLetter, LetterPreview } from './Gifts'
import { SceneBoundary } from '../components/ErrorBoundary'
import { SCENES, TREE_COLORS } from '../lib/options'
import { snowTexture } from './textures'
import { mulberry32 } from './geometry'

function Sky({ top, bottom }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) } },
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
        fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
          void main(){ float h = smoothstep(-0.15, 0.7, vP.y); gl_FragColor = vec4(mix(bottom, top, h), 1.0);
          #include <colorspace_fragment>
          }`,
      }),
    []
  )
  useEffect(() => {
    mat.uniforms.top.value.set(top)
    mat.uniforms.bottom.value.set(bottom)
  }, [top, bottom, mat])
  return (
    <mesh material={mat} renderOrder={-10}>
      <sphereGeometry args={[60, 32, 16]} />
    </mesh>
  )
}

function Aurora() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { t: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
        fragmentShader: `uniform float t; varying vec2 vUv;
          void main(){
            float w = sin(vUv.x*9.0 + t*0.6)*0.08 + sin(vUv.x*23.0 - t*0.9)*0.04;
            float band = smoothstep(0.0, 0.35, vUv.y + w) * (1.0 - smoothstep(0.35, 1.0, vUv.y + w));
            float flick = 0.6 + 0.4*sin(vUv.x*40.0 + t*1.5);
            vec3 col = mix(vec3(0.1,1.0,0.6), vec3(0.6,0.3,1.0), vUv.y);
            gl_FragColor = vec4(col * band * flick * 0.55, 1.0);
          }`,
      }),
    []
  )
  useFrame(({ clock }) => (mat.uniforms.t.value = clock.elapsedTime))
  return (
    <group>
      <mesh material={mat} position={[0, 14, -30]} rotation={[0.25, 0, 0]}>
        <planeGeometry args={[70, 12, 1, 1]} />
      </mesh>
      <mesh material={mat} position={[-12, 12, -25]} rotation={[0.2, 0.6, 0]}>
        <planeGeometry args={[40, 9, 1, 1]} />
      </mesh>
    </group>
  )
}

function Ground({ color }) {
  const mounds = useMemo(() => {
    const r = mulberry32(7)
    return Array.from({ length: 14 }, () => {
      const a = r() * Math.PI * 2
      const d = 6.8 + r() * 6.5
      return { p: [Math.cos(a) * d, -0.05, Math.sin(a) * d], s: [0.8 + r() * 1.8, 0.25 + r() * 0.4, 0.8 + r() * 1.5] }
    })
  }, [])
  const trees = useMemo(() => {
    const r = mulberry32(11)
    return Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2 + r() * 0.3
      const d = 13 + r() * 6
      return { p: [Math.cos(a) * d, 0, Math.sin(a) * d], s: 1.2 + r() * 1.4 }
    })
  }, [])
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[40, 48]} />
        <meshStandardMaterial color={color} roughness={1} />
      </mesh>
      {mounds.map((m, i) => (
        <mesh key={i} position={m.p} scale={m.s}>
          <sphereGeometry args={[1, 12, 8]} />
          <meshStandardMaterial color={color} roughness={1} />
        </mesh>
      ))}
      {trees.map((t, i) => (
        <group key={'t' + i} position={t.p} scale={t.s}>
          <mesh position={[0, 1.1, 0]}>
            <coneGeometry args={[0.7, 2.2, 7]} />
            <meshStandardMaterial color="#1c4a3a" roughness={1} flatShading />
          </mesh>
          <mesh position={[0, 1.75, 0]}>
            <coneGeometry args={[0.42, 1, 7]} />
            <meshStandardMaterial color="#f4f8ff" roughness={1} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Snow({ count = 700 }) {
  const ref = useRef()
  const { geo, speeds } = useMemo(() => {
    const r = mulberry32(3)
    const pos = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (r() - 0.5) * 22
      pos[i * 3 + 1] = r() * 14
      pos[i * 3 + 2] = (r() - 0.5) * 22
      speeds[i] = 0.35 + r() * 0.6
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return { geo, speeds }
  }, [count])
  useFrame(({ clock }, dt) => {
    const p = geo.attributes.position
    const t = clock.elapsedTime
    const d = Math.min(dt, 0.05)
    for (let i = 0; i < count; i++) {
      let y = p.getY(i) - speeds[i] * d
      if (y < 0) y = 14
      p.setY(i, y)
      p.setX(i, p.getX(i) + Math.sin(t * 0.7 + i) * 0.003)
    }
    p.needsUpdate = true
  })
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial size={0.09} map={snowTexture()} transparent depthWrite={false} color="#ffffff" opacity={0.9} />
    </points>
  )
}

/** Camera framing + safe pan clamping so users can inspect gifts freely without getting lost. */
function CameraRig({ focus, autoRotate }) {
  const { camera, size, controls } = useThree()
  useEffect(() => {
    const aspect = size.width / size.height
    let dist = aspect < 0.62 ? 12.2 : aspect < 0.9 ? 10.8 : aspect < 1.4 ? 9.4 : 8.6
    if (focus) dist *= 0.92
    const dir = new THREE.Vector3(camera.position.x, 0, camera.position.z)
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1)
    dir.normalize()
    camera.position.set(dir.x * dist, 3.0, dir.z * dist)
    if (controls) {
      controls.target.set(0, 2.05, 0)
      controls.update()
    } else camera.lookAt(0, 2.05, 0)
  }, [size.width, size.height, focus, controls, camera])

  useFrame(() => {
    if (!controls) return
    const t = controls.target
    // Keep pan target within a 5.5-unit radius around the tree and above the snow
    const r = Math.hypot(t.x, t.z)
    if (r > 5.5) {
      const k = 5.5 / r
      const dx = t.x * (k - 1)
      const dz = t.z * (k - 1)
      t.x += dx
      t.z += dz
      camera.position.x += dx
      camera.position.z += dz
    }
    if (t.y < 0.25) {
      const dy = 0.25 - t.y
      t.y = 0.25
      camera.position.y += dy
    } else if (t.y > 3.8) {
      const dy = 3.8 - t.y
      t.y = 3.8
      camera.position.y += dy
    }
    // Pause auto-rotate when zoomed in or panned away to inspect a gift
    const dist = camera.position.distanceTo(t)
    controls.autoRotate = !!(autoRotate && !focus && dist > 6.5 && r < 1.2)
  })
  return null
}

/** Keeps the item being designed floating in front of the camera. */
function PreviewFollower({ children }) {
  const ref = useRef()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, clock }) => {
    const g = ref.current
    if (!g) return
    camera.getWorldDirection(v)
    const target = camera.position.clone().add(v.multiplyScalar(3.2))
    target.y -= 0.15
    g.position.lerp(target, 0.2)
    g.lookAt(camera.position.x, g.position.y, camera.position.z)
    g.children[0].rotation.y = clock.elapsedTime * 0.8
    g.children[0].position.y = Math.sin(clock.elapsedTime * 2) * 0.05
  })
  return (
    <group ref={ref}>
      <group>{children}</group>
    </group>
  )
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

function FallbackScene({ config }) {
  const sc = SCENES[config.scene] || SCENES.night
  const tc = TREE_COLORS[config.treeColor] || TREE_COLORS.classic
  return (
    <div
      className="fallback-scene"
      style={{ background: `linear-gradient(180deg, ${sc.top}, ${sc.bottom} 72%, ${sc.ground} 100%)` }}
    >
      <svg viewBox="0 0 220 300" className="fallback-tree" aria-hidden="true">
        <polygon points="110,18 117,36 136,36 121,47 127,65 110,54 93,65 99,47 84,36 103,36" fill="#ffd23f" />
        <polygon points="110,56 76,112 144,112" fill={tc.tiers[4]} />
        <polygon points="110,92 60,162 160,162" fill={tc.tiers[2]} />
        <polygon points="110,136 42,226 178,226" fill={tc.tiers[0]} />
        <rect x="96" y="226" width="28" height="38" rx="4" fill={tc.trunk} />
      </svg>
    </div>
  )
}

/**
 * The whole 3D world.
 * props: config, gifts [{id, kind, look, delay}], onItemTap, highlight,
 *        preview {kind, look} | null, autoRotate
 */
export default function Scene({ config, gifts = [], onItemTap, highlight, preview, autoRotate = true }) {
  const [webglOk, setWebglOk] = useState(hasWebGL)
  const sc = SCENES[config.scene]
  const boxes = gifts.filter((g) => g.kind === 'gift')
  const letters = gifts.filter((g) => g.kind === 'letter')
  const fallback = <FallbackScene config={config} />

  if (!webglOk) return fallback

  return (
    <SceneBoundary fallback={fallback}>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 3, 12], fov: 42, near: 0.1, far: 200 }}
        gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: 'default' }}
        onCreated={({ gl }) => {
          gl.setClearColor(sc.top)
          gl.domElement.addEventListener(
            'webglcontextlost',
            (e) => {
              e.preventDefault()
              setWebglOk(false)
            },
            false
          )
        }}
      >
      <fog attach="fog" args={[sc.fog, 14, 45]} />
      <Sky top={sc.top} bottom={sc.bottom} />
      {sc.stars && <Stars radius={35} depth={15} count={1400} factor={3} saturation={0} fade speed={0.6} />}
      {sc.aurora && <Aurora />}

      <hemisphereLight args={['#bcd4ff', '#2a2a40', 0.9]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[4, 8, 6]} intensity={1.1} color="#fff4e0" />
      <pointLight position={[0, 2.2, 3]} intensity={3} distance={8} color="#ffcf8a" />

      <Suspense fallback={null}>
        <Ground color={sc.ground} />
        <Tree config={config} />
        {boxes.map((g, i) => (
          <FallingGift key={g.id} gift={g} index={i} delay={g.delay ?? -1} onTap={onItemTap} highlight={highlight} />
        ))}
        {letters.map((g, i) => (
          <HangingLetter key={g.id} letter={g} index={i} delay={g.delay ?? -1} onTap={onItemTap} highlight={highlight} />
        ))}
        {preview && (
          <PreviewFollower>
            {preview.kind === 'letter' ? (
              <LetterPreview look={preview.look} />
            ) : (
              <group position={[0, -0.45, 0]} scale={1.5}>
                <GiftBox look={preview.look} />
              </group>
            )}
          </PreviewFollower>
        )}
      </Suspense>
      {config.snow && <Snow />}

      <OrbitControls
        makeDefault
        enablePan
        screenSpacePanning={false}
        zoomToCursor
        panSpeed={0.9}
        enableDamping
        dampingFactor={0.08}
        minDistance={2.2}
        maxDistance={18}
        minPolarAngle={0.35}
        maxPolarAngle={1.52}
        autoRotate={autoRotate && !preview}
        autoRotateSpeed={0.6}
        target={[0, 2.05, 0]}
      />
      <CameraRig focus={!!preview} autoRotate={autoRotate} />
      </Canvas>
    </SceneBoundary>
  )
}
