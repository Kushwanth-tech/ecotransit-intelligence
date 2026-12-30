import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  Environment,
  Html,
  Lightformer,
  OrbitControls,
  RoundedBox,
} from '@react-three/drei'
import {
  Bloom,
  EffectComposer,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import {
  CAMPUS_STOPS,
  PALETTE,
  getCrowdMeta,
  type StopData,
} from '../data/campusData'
import {
  CAMPUS_POND,
  CAMPUS_QUADS,
  GRID_INTERSECTIONS,
  GRID_ROAD_SEGMENTS,
  QUAD_BUILDINGS,
  ROAD_HALF_WIDTH,
  ROAD_WIDTH,
  ROAD_Y,
  pointToSegmentDist,
  type RouteId,
} from '../data/campusLayout'
import { ROUTE_DEFINITIONS } from '../data/campusNetwork'
import {
  type ActiveDispatchLink,
  type LiveShuttleState,
} from '../engine/multiAgentEngine'
import {
  createCampusTextures,
  type CampusTextureSet,
} from '../scene/campusTextures'
import { ElectricShuttle } from './ElectricShuttle'
import {
  CrowdPassengers,
  type SharedShuttleTelemetry,
} from './CrowdPassengers'
import { AmbientCampusTraffic } from './AmbientCampusTraffic'
import {
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_TARGET,
  type CameraGoal,
} from '../scene/cameraDefaults'

export { DEFAULT_CAMERA_POSITION, DEFAULT_CAMERA_TARGET, type CameraGoal }

const SceneReadyNotifier: React.FC<{ onReady?: () => void }> = React.memo(({ onReady }) => {
  const firedRef = useRef(false)
  useEffect(() => {
    if (!onReady || firedRef.current) return
    let raf2 = 0
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (!firedRef.current) {
          firedRef.current = true
          onReady()
        }
      })
    })
    return () => {
      window.cancelAnimationFrame(raf1)
      if (raf2) window.cancelAnimationFrame(raf2)
    }
  }, [onReady])
  return null
})
SceneReadyNotifier.displayName = 'SceneReadyNotifier'

const PIN_BEAM_GEO = new THREE.CylinderGeometry(0.036, 0.072, 1, 12, 1, true)
PIN_BEAM_GEO.translate(0, 0.5, 0)
const PIN_TIP_GEO = new THREE.OctahedronGeometry(0.13, 0)
const BAR_HIT_GEO = new THREE.CylinderGeometry(1.1, 1.1, 1, 10)
BAR_HIT_GEO.translate(0, 0.5, 0)
const BAR_BASE_RING_GEO = new THREE.RingGeometry(0.72, 0.9, 32)
const BAR_PULSE_RING_GEO = new THREE.RingGeometry(0.94, 1.18, 32)
const BAR_PEDESTAL_GEO = new THREE.CylinderGeometry(0.82, 0.96, 0.1, 24)

function seededRandom(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

function createCrossedTreeGeometry(height: number, aspect: number): THREE.BufferGeometry {
  const halfW = (height * aspect) / 2
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const angles = [0, Math.PI / 3, (Math.PI * 2) / 3]
  angles.forEach((ang, i) => {
    const c = Math.cos(ang)
    const s = Math.sin(ang)
    positions.push(
      -halfW * c, 0, -halfW * s,
      halfW * c, 0, halfW * s,
      halfW * c, height, halfW * s,
      -halfW * c, height, -halfW * s,
    )
    const nbl = new THREE.Vector3(-c * 0.35, 0.85, -s * 0.35).normalize()
    const nbr = new THREE.Vector3(c * 0.35, 0.85, s * 0.35).normalize()
    const ntr = new THREE.Vector3(c * 0.25, 0.94, s * 0.25).normalize()
    const ntl = new THREE.Vector3(-c * 0.25, 0.94, -s * 0.25).normalize()
    normals.push(nbl.x, nbl.y, nbl.z, nbr.x, nbr.y, nbr.z, ntr.x, ntr.y, ntr.z, ntl.x, ntl.y, ntl.z)
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1)
    const base = i * 4
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return geo
}

function createTreeShadowTexture(): THREE.CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30)
    grad.addColorStop(0, 'rgba(20, 32, 18, 0.4)')
    grad.addColorStop(0.55, 'rgba(20, 32, 18, 0.16)')
    grad.addColorStop(1, 'rgba(20, 32, 18, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function createPinShaderMaterial(hexColor: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: 0.45 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float fade = pow(1.0 - vUv.y, 1.45);
        float baseGlow = smoothstep(0.0, 0.14, vUv.y);
        float alpha = fade * (0.28 + 0.72 * baseGlow) * uOpacity;
        gl_FragColor = vec4(uColor * 1.15, alpha);
      }
    `,
  })
}

const SkyDome: React.FC<{ map: THREE.CanvasTexture }> = React.memo(({ map }) => (
  <mesh>
    <sphereGeometry args={[150, 24, 16]} />
    <meshBasicMaterial map={map} side={THREE.BackSide} depthWrite={false} fog={false} />
  </mesh>
))
SkyDome.displayName = 'SkyDome'

/* -------------------------------------------------------------------------- */
/*     Photorealistic Crossed Alpha-Cutout Trees (Strict Grid Clearance)      */
/* -------------------------------------------------------------------------- */

const CampusTrees: React.FC = React.memo(() => {
  const shadowRef = useRef<THREE.InstancedMesh>(null)
  const treeMeshRef = useRef<THREE.InstancedMesh>(null)
  const [treeTex, setTreeTex] = useState<THREE.Texture | null>(null)

  useEffect(() => {
    const loader = new THREE.TextureLoader()
    let mounted = true
    loader.load(
      '/models/tree.png',
      (loaded) => {
        if (!mounted) { loaded.dispose(); return }
        loaded.colorSpace = THREE.SRGBColorSpace
        loaded.anisotropy = 4
        loaded.needsUpdate = true
        setTreeTex(loaded)
      },
      undefined,
      () => {},
    )
    return () => { mounted = false }
  }, [])

  useEffect(() => () => { treeTex?.dispose() }, [treeTex])

  const trees = useMemo(() => {
    const items: { pos: [number, number, number]; scale: number; rot: number; shade: number }[] = []

    for (let i = 0; i < 1200 && items.length < 165; i++) {
      const x = (seededRandom(i * 3.17 + 1) - 0.5) * 116
      const z = (seededRandom(i * 7.31 + 2) - 0.5) * 96

      // Keep clear of outer arterial street (z in [25.5..31.5])
      if (z > 25.4 && z < 32.2) continue

      // Keep clear of ALL straight grid road segments & sidewalks (+3.8 clearance from road center)
      let blocked = false
      for (const seg of GRID_ROAD_SEGMENTS) {
        if (pointToSegmentDist(x, z, seg.x1, seg.z1, seg.x2, seg.z2) < ROAD_HALF_WIDTH + 2.2) {
          blocked = true
          break
        }
      }
      if (blocked) continue

      // Keep clear of ALL 8 bus shelters & crowd areas
      for (const stop of CAMPUS_STOPS) {
        if (
          Math.hypot(x - stop.barPosition[0], z - stop.barPosition[2]) < 3.4 ||
          Math.hypot(x - stop.position[0], z - stop.position[2]) < 3.4
        ) {
          blocked = true
          break
        }
      }
      if (blocked) continue

      // Keep clear of decorative SW pond (+2.2 margin beyond stone rim)
      if (Math.hypot(x - CAMPUS_POND.x, z - CAMPUS_POND.z) < CAMPUS_POND.radius + 2.2) continue

      // Keep clear of ALL quad buildings
      for (const b of QUAD_BUILDINGS) {
        if (
          x > b.x - b.w / 2 - 1.8 && x < b.x + b.w / 2 + 1.8 &&
          z > b.z - b.d / 2 - 1.8 && z < b.z + b.d / 2 + 1.8
        ) {
          blocked = true
          break
        }
      }
      if (blocked) continue

      // Keep clear of SW Gazebo (-7.8, 13.0) and Main Gate arch (0, 23.6)
      if (Math.hypot(x - -7.8, z - 13.0) < 2.8) continue
      if (Math.hypot(x - 0, z - 23.6) < 4.5) continue

      for (const t of items) {
        if (Math.hypot(x - t.pos[0], z - t.pos[2]) < 3.2) {
          blocked = true
          break
        }
      }
      if (blocked) continue

      items.push({
        pos: [x, 0, z],
        scale: 0.85 + seededRandom(i * 11.7 + 4) * 0.52,
        rot: seededRandom(i * 5.9 + 3) * Math.PI * 2,
        shade: i % 4,
      })
    }
    return items
  }, [])

  const geometries = useMemo(() => ({
    shadow: new THREE.CircleGeometry(1.75, 14),
    tree: createCrossedTreeGeometry(3.8, 398 / 427),
  }), [])
  const shadowTex = useMemo(() => createTreeShadowTexture(), [])

  const treeMat = useMemo(() => {
    if (!treeTex) return null
    return new THREE.MeshStandardMaterial({
      map: treeTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.9,
      metalness: 0,
    })
  }, [treeTex])

  const treeDepthMat = useMemo(() => {
    if (!treeTex) return null
    return new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: treeTex,
      alphaTest: 0.42,
    })
  }, [treeTex])

  useEffect(() => () => { treeMat?.dispose(); treeDepthMat?.dispose() }, [treeMat, treeDepthMat])
  useEffect(() => () => { geometries.shadow.dispose(); geometries.tree.dispose(); shadowTex.dispose() }, [geometries, shadowTex])

  useEffect(() => {
    const dummy = new THREE.Object3D()
    const color = new THREE.Color()
    const tints = ['#FFFFFF', '#F2F7E8', '#E4F0DF', '#EFF4E3']

    trees.forEach((t, i) => {
      const s = t.scale
      if (shadowRef.current) {
        dummy.position.set(t.pos[0], 0.012, t.pos[2])
        dummy.rotation.set(-Math.PI / 2, 0, 0)
        dummy.scale.set(s, s, 1)
        dummy.updateMatrix()
        shadowRef.current.setMatrixAt(i, dummy.matrix)
      }
      if (treeMeshRef.current) {
        dummy.position.set(t.pos[0], 0, t.pos[2])
        dummy.rotation.set(0, t.rot, 0)
        dummy.scale.set(s, s, s)
        dummy.updateMatrix()
        treeMeshRef.current.setMatrixAt(i, dummy.matrix)
        color.set(tints[t.shade])
        treeMeshRef.current.setColorAt(i, color)
      }
    })
    if (shadowRef.current) { shadowRef.current.instanceMatrix.needsUpdate = true; shadowRef.current.computeBoundingSphere() }
    if (treeMeshRef.current) {
      treeMeshRef.current.instanceMatrix.needsUpdate = true
      if (treeMeshRef.current.instanceColor) treeMeshRef.current.instanceColor.needsUpdate = true
      treeMeshRef.current.computeBoundingSphere()
    }
  }, [trees, treeMat])

  if (!treeMat || !treeDepthMat) return null

  return (
    <group>
      <instancedMesh ref={shadowRef} args={[geometries.shadow, undefined, trees.length]} frustumCulled={false}>
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
      </instancedMesh>
      <instancedMesh
        ref={treeMeshRef}
        args={[geometries.tree, treeMat, trees.length]}
        customDepthMaterial={treeDepthMat}
        castShadow
        receiveShadow
      />
    </group>
  )
})
CampusTrees.displayName = 'CampusTrees'

/* -------------------------------------------------------------------------- */
/*            Grounded Campus Terrain & 4 Clean Rectangular Quads             */
/* -------------------------------------------------------------------------- */

const CampusGround: React.FC<{
  textures: CampusTextureSet
  onBackgroundClick: () => void
}> = React.memo(({ textures, onBackgroundClick }) => {
  const handleClick = useCallback(
    (e: { stopPropagation: () => void }) => {
      e.stopPropagation()
      onBackgroundClick()
    },
    [onBackgroundClick],
  )

  return (
    <group>
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[360, 360]} />
        <meshStandardMaterial map={textures.grassMap} roughnessMap={textures.grassRoughnessMap} roughness={0.96} metalness={0} />
      </mesh>

      {/* Subtle architectural plaza bases strictly inside NW, NE, SE grass quads */}
      {(['NW', 'NE', 'SE'] as const).map((qKey) => {
        const q = CAMPUS_QUADS[qKey]
        const w = q.maxX - q.minX
        const d = q.maxZ - q.minZ
        return (
          <mesh key={qKey} position={[(q.minX + q.maxX) / 2, 0.015, (q.minZ + q.maxZ) / 2]} receiveShadow>
            <boxGeometry args={[w, 0.03, d]} />
            <meshStandardMaterial
              map={textures.plazaMap}
              bumpMap={textures.plazaBumpMap}
              bumpScale={0.012}
              color={qKey === 'NW' ? '#D6CFC4' : qKey === 'NE' ? '#D8D1C7' : '#CFD6DC'}
              roughness={0.86}
            />
          </mesh>
        )
      })}

      {/* Outer South Arterial Boulevard (z = +28.5, clear of Main Gate stops!) */}
      <group position={[0, 0.02, 28.5]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[140, 4.4]} />
          <meshStandardMaterial map={textures.asphaltMap} roughnessMap={textures.asphaltRoughnessMap} roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.04, -2.55]} receiveShadow>
          <boxGeometry args={[140, 0.12, 0.8]} />
          <meshStandardMaterial color="#D6D3CB" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.04, 2.55]} receiveShadow>
          <boxGeometry args={[140, 0.12, 0.8]} />
          <meshStandardMaterial color="#D6D3CB" roughness={0.88} />
        </mesh>
        {Array.from({ length: 34 }).map((_, i) => (
          <mesh key={i} position={[-49.5 + i * 3, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.45, 0.14]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.6} />
          </mesh>
        ))}
        {/* Connector from Main Gate z=24 to South Blvd z=28.5 */}
        <mesh position={[0, 0.002, -3.1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[ROAD_WIDTH, 3.8]} />
          <meshStandardMaterial map={textures.asphaltMap} roughnessMap={textures.asphaltRoughnessMap} roughness={0.88} />
        </mesh>
      </group>
    </group>
  )
})
CampusGround.displayName = 'CampusGround'

/* -------------------------------------------------------------------------- */
/*     Strict Rectangular Grid Roads, Rounded Corners, Curbs & Shelters       */
/* -------------------------------------------------------------------------- */

const CampusRoadNetwork: React.FC<{
  textures: CampusTextureSet
  highlightedRouteId: RouteId | null
  shuttleTelemetryRef: React.RefObject<SharedShuttleTelemetry[]>
}> = React.memo(({ textures, highlightedRouteId, shuttleTelemetryRef }) => {
  const stripMatRefs = useRef<Record<string, THREE.MeshStandardMaterial | null>>({})

  const glassMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#D4ECFA',
        metalness: 0.1,
        roughness: 0.08,
        transparent: true,
        opacity: 0.62,
        clearcoat: 1.0,
      }),
    [],
  )
  useEffect(() => () => { glassMat.dispose() }, [glassMat])

  useFrame(() => {
    const activeByShuttles = new Set<RouteId>(
      (shuttleTelemetryRef.current ?? []).map((s) => s.activeRouteId),
    )
    GRID_ROAD_SEGMENTS.forEach((seg) => {
      const mat = stripMatRefs.current[seg.id]
      if (!mat) return
      const matchesHighlight = highlightedRouteId ? seg.routes.includes(highlightedRouteId) : false
      const matchesShuttle = seg.routes.some((r) => activeByShuttles.has(r))
      if (highlightedRouteId) {
        if (matchesHighlight) {
          mat.color.set(ROUTE_DEFINITIONS[highlightedRouteId].color)
          mat.emissive.set(ROUTE_DEFINITIONS[highlightedRouteId].color)
          mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, 2.2, 0.12)
        } else {
          mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, 0.1, 0.12)
        }
      } else {
        mat.color.set(ROUTE_DEFINITIONS[seg.primaryRoute].color)
        mat.emissive.set(ROUTE_DEFINITIONS[seg.primaryRoute].color)
        mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, matchesShuttle ? 1.05 : 0.45, 0.1)
      }
    })
  })

  return (
    <group>
      {/* Straight Orthogonal Asphalt Road Segments (flat y = 0.02, width = 4.2) */}
      {GRID_ROAD_SEGMENTS.map((seg) => {
        const isNS = Math.abs(seg.x1 - seg.x2) < 0.01
        const len = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1)
        const mx = (seg.x1 + seg.x2) / 2
        const mz = (seg.z1 + seg.z2) / 2
        const rotY = isNS ? 0 : Math.PI / 2
        const routeColor = ROUTE_DEFINITIONS[seg.primaryRoute].color
        const dashCount = Math.max(2, Math.floor((len - 4.4) / 2.6))

        return (
          <group key={seg.id} position={[mx, 0, mz]} rotation={[0, rotY, 0]}>
            {/* Flat paved asphalt strip */}
            <mesh position={[0, ROAD_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[ROAD_WIDTH, len]} />
              <meshStandardMaterial
                map={textures.asphaltMap}
                roughnessMap={textures.asphaltRoughnessMap}
                bumpMap={textures.asphaltBumpMap}
                bumpScale={0.02}
                roughness={0.88}
                metalness={0.04}
              />
            </mesh>

            {/* Left & right concrete stone curbs */}
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * (ROAD_HALF_WIDTH + 0.12), ROAD_Y + 0.055, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.24, 0.11, Math.max(0.5, len - 4.4)]} />
                <meshStandardMaterial color="#DCD8CE" roughness={0.88} />
              </mesh>
            ))}

            {/* Painted crisp white lane dashes */}
            {Array.from({ length: dashCount }).map((_, di) => {
              const offset = -((dashCount - 1) * 2.6) / 2 + di * 2.6
              return (
                <mesh key={di} position={[0, ROAD_Y + 0.01, offset]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[0.12, 1.15]} />
                  <meshStandardMaterial color="#F8FAFC" roughness={0.55} />
                </mesh>
              )
            })}

            {/* Crisp Route Highlight Strip embedded along the road shoulder */}
            <mesh position={[0, ROAD_Y + 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.26, len]} />
              <meshStandardMaterial
                ref={(el) => { stripMatRefs.current[seg.id] = el }}
                color={routeColor}
                emissive={routeColor}
                emissiveIntensity={0.55}
                roughness={0.25}
                toneMapped={false}
              />
            </mesh>
          </group>
        )
      })}

      {/* 9 Clean Chamfered/Rounded Intersection Pads + Crosswalks */}
      {GRID_INTERSECTIONS.map((pt, idx) => (
        <group key={idx} position={[pt.x, 0, pt.z]}>
          {/* Square intersection asphalt pad seamlessly linking orthogonal streets */}
          <mesh position={[0, ROAD_Y + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[ROAD_WIDTH + 0.1, ROAD_WIDTH + 0.1]} />
            <meshStandardMaterial map={textures.asphaltMap} roughnessMap={textures.asphaltRoughnessMap} roughness={0.88} />
          </mesh>
          {/* Central subtle hub badge at Central Plaza (0,0) */}
          {pt.x === 0 && pt.z === 0 && (
            <mesh position={[0, ROAD_Y + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[1.05, 1.4, 32]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.5} />
            </mesh>
          )}
          {/* Zebra crosswalks on approach sides */}
          {[
            { px: 0, pz: -ROAD_HALF_WIDTH - 0.65, rot: 0, show: pt.z > -20 },
            { px: 0, pz: ROAD_HALF_WIDTH + 0.65, rot: 0, show: pt.z < 20 },
            { px: -ROAD_HALF_WIDTH - 0.65, pz: 0, rot: Math.PI / 2, show: pt.x > -26 },
            { px: ROAD_HALF_WIDTH + 0.65, pz: 0, rot: Math.PI / 2, show: pt.x < 26 },
          ].filter((c) => c.show).map((c, ci) => (
            <group key={ci} position={[c.px, ROAD_Y + 0.012, c.pz]} rotation={[0, c.rot, 0]}>
              {[-1.3, -0.65, 0, 0.65, 1.3].map((sx) => (
                <mesh key={sx} position={[sx, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[0.32, 0.95]} />
                  <meshStandardMaterial color="#F8FAFC" roughness={0.55} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      ))}

      {/* 8 Sidewalk Bus Stop Shelters strictly OFF road centerline (+-3.2), facing road! */}
      {CAMPUS_STOPS.map((stop) => {
        const [fx, fz] = stop.faceDir
        const yaw = Math.atan2(fx, fz)
        const routeColor = ROUTE_DEFINITIONS[stop.routeId].color
        return (
          <group key={stop.id} position={[stop.barPosition[0], 0.04, stop.barPosition[2]]} rotation={[0, yaw, 0]}>
            {/* Paved sidewalk boarding bay apron */}
            <mesh position={[0, 0.03, 0.05]} receiveShadow>
              <boxGeometry args={[2.8, 0.07, 1.55]} />
              <meshStandardMaterial map={textures.plazaMap} bumpMap={textures.plazaBumpMap} bumpScale={0.012} roughness={0.85} />
            </mesh>
            {/* Dark steel frame posts */}
            {[-1.05, 1.05].map((px) => (
              <mesh key={px} position={[px, 0.72, -0.4]} castShadow>
                <boxGeometry args={[0.08, 1.38, 0.08]} />
                <meshStandardMaterial color="#334155" roughness={0.35} metalness={0.72} />
              </mesh>
            ))}
            {/* Reflective glass wind screen & canopy roof */}
            <mesh position={[0, 0.74, -0.42]} material={glassMat}>
              <boxGeometry args={[2.06, 1.06, 0.04]} />
            </mesh>
            <mesh position={[0, 1.44, 0.0]} rotation={[0.12, 0, 0]} material={glassMat} castShadow>
              <boxGeometry args={[2.6, 0.06, 1.2]} />
            </mesh>
            <mesh position={[0, 1.38, 0.57]}>
              <boxGeometry args={[2.62, 0.06, 0.06]} />
              <meshStandardMaterial color={routeColor} roughness={0.32} />
            </mesh>
            {/* Warm wood-slat bench */}
            <mesh position={[0, 0.34, -0.18]} castShadow receiveShadow>
              <boxGeometry args={[1.56, 0.08, 0.32]} />
              <meshStandardMaterial color="#9C6F44" roughness={0.75} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
})
CampusRoadNetwork.displayName = 'CampusRoadNetwork'

/* -------------------------------------------------------------------------- */
/*          4 Rectangular Campus Quads, Locked SW Pond & Distant Skyline      */
/* -------------------------------------------------------------------------- */

const CampusLandmarks: React.FC<{ textures: CampusTextureSet }> = React.memo(
  ({ textures }) => {
    const fountainRippleRef = useRef<THREE.Mesh>(null)

    const glassMaterial = useMemo(
      () => new THREE.MeshPhysicalMaterial({ color: '#A9D6F0', metalness: 0.1, roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.78 }),
      [],
    )
    const waterMaterial = useMemo(
      () => new THREE.MeshPhysicalMaterial({ color: '#2B93B5', roughness: 0.08, metalness: 0.12, clearcoat: 1.0, bumpMap: textures.waterBumpMap, bumpScale: 0.03 }),
      [textures.waterBumpMap],
    )
    useEffect(() => () => { glassMaterial.dispose(); waterMaterial.dispose() }, [glassMaterial, waterMaterial])

    useFrame((state) => {
      if (fountainRippleRef.current) {
        const c = (state.clock.getElapsedTime() * 0.42) % 1
        const s = 1 + c * 1.15
        fountainRippleRef.current.scale.set(s, s, 1)
        ;(fountainRippleRef.current.material as THREE.MeshBasicMaterial).opacity = 0.52 * (1 - c)
      }
    })

    return (
      <group>
        {/* Main Gate Monumental Arch at (0, +23.6) */}
        <group position={[0, 0, 23.6]}>
          {[-3.0, 3.0].map((px) => (
            <RoundedBox key={px} args={[0.92, 3.35, 1.15]} radius={0.08} position={[px, 1.68, 0]} castShadow receiveShadow>
              <meshStandardMaterial color="#E5DFD3" roughness={0.78} />
            </RoundedBox>
          ))}
          <RoundedBox args={[7.6, 0.58, 1.85]} radius={0.1} position={[0, 3.35, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#2C3E50" roughness={0.42} metalness={0.35} />
          </RoundedBox>
          <mesh position={[0, 3.05, 0.94]}>
            <boxGeometry args={[5.2, 0.13, 0.04]} />
            <meshStandardMaterial color={PALETTE.mint} roughness={0.32} />
          </mesh>
          <mesh position={[0, 3.05, -0.94]}>
            <boxGeometry args={[5.2, 0.13, 0.04]} />
            <meshStandardMaterial color={PALETTE.mint} roughness={0.32} />
          </mesh>
        </group>

        {/* All Quad Buildings strictly inside NW, NE, SE rectangular quads */}
        {QUAD_BUILDINGS.map((b) => {
          const isHostel = b.kind === 'hostel'
          const isMess = b.kind === 'mess'
          const isResearch = b.kind === 'research' || b.kind === 'innovation'
          return (
            <group key={b.id} position={[b.x, 0, b.z]}>
              <mesh position={[0, b.h / 2 + 0.03, 0]} castShadow receiveShadow>
                <boxGeometry args={[b.w, b.h, b.d]} />
                <meshStandardMaterial
                  map={isHostel ? textures.hostelFacadeMap : isMess ? undefined : textures.academicFacadeMap}
                  bumpMap={isHostel ? textures.hostelFacadeBumpMap : isMess ? undefined : textures.academicFacadeBumpMap}
                  bumpScale={0.045}
                  roughnessMap={isHostel ? textures.hostelFacadeRoughnessMap : isMess ? undefined : textures.academicFacadeRoughnessMap}
                  color={isMess ? '#ECE6D8' : isResearch ? '#E2E9F0' : '#FFFFFF'}
                  roughness={0.86}
                />
              </mesh>
              {/* Crisp roof parapet */}
              <mesh position={[0, b.h + 0.1, 0]} castShadow>
                <boxGeometry args={[b.w + 0.25, 0.16, b.d + 0.25]} />
                <meshStandardMaterial color={isMess ? '#334155' : isResearch ? '#CBD5E1' : '#D5CFC1'} roughness={0.78} />
              </mesh>
              {/* Hostel balcony bands */}
              {isHostel && [1.1, 2.1, 3.1, 4.1].map((by) => (
                <mesh key={by} position={[0, by, 0]} castShadow>
                  <boxGeometry args={[b.w + 0.28, 0.1, b.d + 0.28]} />
                  <meshStandardMaterial color="#EAE4D7" roughness={0.82} />
                </mesh>
              ))}
              {/* Glazed atrium skylights / solar arrays */}
              {(b.kind === 'academic' || b.kind === 'library' || b.kind === 'research') && (
                <mesh position={[0, b.h + 0.24, 0]} material={glassMaterial} castShadow>
                  <boxGeometry args={[b.w * 0.52, 0.18, b.d * 0.42]} />
                </mesh>
              )}
              {(b.kind === 'academic' || b.kind === 'hostel') && (
                <mesh position={[0, b.h + 0.24, b.d * 0.32]} rotation={[-0.2, 0, 0]} castShadow>
                  <boxGeometry args={[b.w * 0.45, 0.06, 1.4]} />
                  <meshStandardMaterial color="#1E3A5F" roughness={0.2} metalness={0.72} />
                </mesh>
              )}
              {b.kind === 'mess' && (
                <mesh position={[0, 1.0, b.d / 2 + 0.02]} material={glassMaterial}>
                  <boxGeometry args={[b.w * 0.78, 1.35, 0.05]} />
                </mesh>
              )}
            </group>
          )
        })}

        {/* SW QUAD: STRICTLY LOCKED DECORATIVE CAMPUS POND (-13, +10, radius = 4.0) + Quiet Gazebo */}
        <group position={[CAMPUS_POND.x, 0, CAMPUS_POND.z]}>
          {/* Stone coping rim wall */}
          <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[CAMPUS_POND.radius + 0.3, CAMPUS_POND.radius + 0.45, 0.24, 40]} />
            <meshStandardMaterial color="#D5D0C5" roughness={0.82} />
          </mesh>
          {/* Reflective water basin */}
          <mesh position={[0, 0.245, 0]} rotation={[-Math.PI / 2, 0, 0]} material={waterMaterial}>
            <circleGeometry args={[CAMPUS_POND.radius, 40]} />
          </mesh>
          {/* Gentle animated ripple */}
          <mesh ref={fountainRippleRef} position={[0, 0.26, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.9, 1.04, 36]} />
            <meshBasicMaterial color="#E0F2FE" transparent opacity={0.48} />
          </mesh>
          {/* Central subtle stone fountain spire */}
          <mesh position={[0, 0.62, 0]} castShadow>
            <cylinderGeometry args={[0.36, 0.64, 0.76, 16]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.45} metalness={0.22} />
          </mesh>
          <mesh position={[0, 1.25, 0]} castShadow>
            <torusGeometry args={[0.58, 0.09, 12, 32]} />
            <meshStandardMaterial color={PALETTE.sky} roughness={0.22} metalness={0.58} />
          </mesh>
        </group>

        {/* Quiet Courtyard Gazebo inside SW Quad corner (-7.8, +13.0) */}
        <group position={[-7.8, 0, 13.0]}>
          <mesh position={[0, 0.08, 0]} receiveShadow>
            <cylinderGeometry args={[1.55, 1.7, 0.16, 8]} />
            <meshStandardMaterial color="#D6D2C9" roughness={0.84} />
          </mesh>
          {[0, 1, 2, 3].map((pi) => {
            const ang = (pi * Math.PI) / 2 + Math.PI / 4
            return (
              <mesh key={pi} position={[Math.cos(ang) * 1.1, 0.9, Math.sin(ang) * 1.1]} castShadow>
                <cylinderGeometry args={[0.06, 0.07, 1.6, 6]} />
                <meshStandardMaterial color="#5C4634" roughness={0.85} />
              </mesh>
            )
          })}
          <mesh position={[0, 1.9, 0]} castShadow>
            <coneGeometry args={[1.85, 0.8, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.55} />
          </mesh>
        </group>
      </group>
    )
  },
)
CampusLandmarks.displayName = 'CampusLandmarks'

/* -------------------------------------------------------------------------- */
/*          Distant Chennai / IITM City Context Blocks (Outer Horizon)        */
/* -------------------------------------------------------------------------- */

const CampusCityContext: React.FC<{ textures: CampusTextureSet }> = React.memo(({ textures }) => {
  const blocks = useMemo(() => {
    const items: { x: number; z: number; w: number; h: number; d: number; color: string; hasPenthouse: boolean }[] = []
    const tones = ['#CFD6DC', '#C9CFD4', '#D8D4CA', '#C4CDD6', '#D5CBBF']
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2 + seededRandom(i * 4.3) * 0.14
      const rx = 50 + seededRandom(i * 9.1 + 2) * 20
      const rz = 40 + seededRandom(i * 6.3 + 1) * 18
      const x = Math.cos(angle) * rx
      const z = Math.sin(angle) * rz
      if (z > 24.5 && z < 32.5) continue
      items.push({
        x, z,
        w: 6 + seededRandom(i * 2.7 + 1) * 7,
        h: 3.8 + seededRandom(i * 5.3 + 4) * 7.2,
        d: 5.5 + seededRandom(i * 6.9 + 3) * 6.5,
        color: tones[i % tones.length],
        hasPenthouse: i % 2 === 0,
      })
    }
    return items
  }, [])

  return (
    <group>
      {blocks.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          <mesh position={[0, 0.05, 0]} receiveShadow>
            <boxGeometry args={[b.w + 2.2, 0.1, b.d + 2.2]} />
            <meshStandardMaterial color="#C8CDD1" roughness={0.92} />
          </mesh>
          <mesh position={[0, b.h / 2 + 0.08, 0]} castShadow receiveShadow>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial
              color={b.color}
              map={i % 2 === 0 ? textures.academicFacadeMap : textures.hostelFacadeMap}
              bumpMap={i % 2 === 0 ? textures.academicFacadeBumpMap : textures.hostelFacadeBumpMap}
              bumpScale={0.03}
              roughness={0.88}
            />
          </mesh>
          <mesh position={[0, b.h + 0.16, 0]}>
            <boxGeometry args={[b.w + 0.3, 0.18, b.d + 0.3]} />
            <meshStandardMaterial color="#BFC6CC" roughness={0.88} />
          </mesh>
          {b.hasPenthouse && (
            <mesh position={[b.w * 0.16, b.h + 0.65, -b.d * 0.14]}>
              <boxGeometry args={[b.w * 0.28, 0.85, b.d * 0.26]} />
              <meshStandardMaterial color="#B4BCC4" roughness={0.85} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  )
})
CampusCityContext.displayName = 'CampusCityContext'

/* -------------------------------------------------------------------------- */
/*                  Razor-Thin Laser Telemetry Stop Pins (8)                  */
/* -------------------------------------------------------------------------- */

const StopCrowdBar: React.FC<{
  stop: StopData
  isSelected: boolean
  isHovered: boolean
  onHover: (id: string | null) => void
  onSelect: (stop: StopData) => void
}> = React.memo(({ stop, isSelected, isHovered, onHover, onSelect }) => {
  const ringRef = useRef<THREE.Mesh>(null)
  const pinScaleRef = useRef<THREE.Group>(null)
  const tipRef = useRef<THREE.Mesh>(null)
  const labelGroupRef = useRef<THREE.Group>(null)
  const hitRef = useRef<THREE.Mesh>(null)

  const meta = getCrowdMeta(stop.crowdLevel)
  const stagger = stop.pinHeightOffset ?? 0
  const targetHeight = 1.65 + (Math.min(90, stop.passengersWaiting) / 64) * 1.1 + stagger
  const initialHeightRef = useRef(targetHeight)
  const heightTargetRef = useRef(targetHeight)
  heightTargetRef.current = targetHeight
  const smoothHeightRef = useRef(targetHeight)
  const crowdLevelRef = useRef(stop.crowdLevel)
  crowdLevelRef.current = stop.crowdLevel
  const selectedRef = useRef(isSelected)
  selectedRef.current = isSelected
  const hoveredRef = useRef(isHovered)
  hoveredRef.current = isHovered

  const pinMat = useMemo(() => createPinShaderMaterial(meta.color), [meta.color])
  useEffect(() => () => { pinMat.dispose() }, [pinMat])

  useFrame((state, rawDelta) => {
    const t = state.clock.getElapsedTime()
    const dt = Math.min(rawDelta, 0.05)
    const alpha = 1 - Math.exp(-dt * 7)
    const isHigh = crowdLevelRef.current === 'high'
    const goalH = heightTargetRef.current + (selectedRef.current ? 0.45 : 0)
    smoothHeightRef.current = THREE.MathUtils.lerp(smoothHeightRef.current, goalH, alpha)
    const h = smoothHeightRef.current
    if (pinScaleRef.current) pinScaleRef.current.scale.y = h
    if (tipRef.current) { tipRef.current.position.y = h + 0.14 + Math.sin(t * 2.8 + stop.loopT * 6) * 0.05; tipRef.current.rotation.y = t * 1.4 }
    if (labelGroupRef.current) labelGroupRef.current.position.y = h + 0.52
    if (hitRef.current) hitRef.current.scale.y = h + 0.7
    if (ringRef.current) {
      const cycle = (t * (isHigh ? 2.4 : 1.5) * 0.35 + stop.loopT) % 1
      ringRef.current.scale.set(1 + cycle * 0.72, 1 + cycle * 0.72, 1)
      ;(ringRef.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - cycle)
    }
    pinMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
      pinMat.uniforms.uOpacity.value,
      selectedRef.current ? 0.78 : hoveredRef.current ? 0.62 : 0.44,
      alpha,
    )
  })

  return (
    <group position={stop.barPosition}>
      <mesh geometry={BAR_PEDESTAL_GEO} position={[0, 0.05, 0]} receiveShadow>
        <meshStandardMaterial color="#DCE1E6" roughness={0.72} metalness={0.12} />
      </mesh>
      <mesh geometry={BAR_BASE_RING_GEO} position={[0, 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial color={meta.color} transparent opacity={isSelected ? 0.92 : isHovered ? 0.78 : 0.56} />
      </mesh>
      <mesh ref={ringRef} geometry={BAR_PULSE_RING_GEO} position={[0, 0.105, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial color={meta.color} transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <group ref={pinScaleRef} position={[0, 0.11, 0]} scale={[1, initialHeightRef.current, 1]}>
        <mesh geometry={PIN_BEAM_GEO} material={pinMat} />
      </group>
      <mesh ref={tipRef} geometry={PIN_TIP_GEO} position={[0, initialHeightRef.current + 0.14, 0]}>
        <meshBasicMaterial color={meta.color} transparent opacity={0.92} toneMapped={false} />
      </mesh>
      <mesh
        ref={hitRef}
        geometry={BAR_HIT_GEO}
        position={[0, 0.1, 0]}
        scale={[1, initialHeightRef.current + 0.7, 1]}
        onClick={(e) => { e.stopPropagation(); onSelect(stop) }}
        onPointerOver={(e) => { e.stopPropagation(); onHover(stop.id); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = 'auto' }}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <group ref={labelGroupRef} position={[0, initialHeightRef.current + 0.52, 0]}>
        <Html center distanceFactor={36} zIndexRange={[20, 0]} occlude={false}>
          <button
            type="button"
            onClick={() => onSelect(stop)}
            onMouseEnter={() => onHover(stop.id)}
            onMouseLeave={() => onHover(null)}
            className="group flex cursor-pointer items-center gap-1 rounded-full border bg-white/92 px-2 py-0.5 whitespace-nowrap shadow-[0_3px_10px_rgba(15,23,42,0.16)] transition-colors duration-150"
            style={{ borderColor: isSelected || isHovered ? meta.color : 'rgba(15,23,42,0.14)', willChange: 'transform' }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
            <span className="font-display text-[10px] font-semibold tracking-tight text-[#0F172A]">{stop.shortName}</span>
            <span className="font-mono-tech rounded-full px-1 py-0.2 text-[9px] font-bold tabular-nums" style={{ backgroundColor: meta.badgeBg, color: meta.textColor }}>
              {stop.passengersWaiting}
            </span>
          </button>
        </Html>
      </group>
    </group>
  )
})
StopCrowdBar.displayName = 'StopCrowdBar'

/* -------------------------------------------------------------------------- */
/*                         Camera Transition Controller                       */
/* -------------------------------------------------------------------------- */

const CameraRig: React.FC<{ cameraGoal: CameraGoal | null; hasSelectedStop: boolean }> = React.memo(({ cameraGoal, hasSelectedStop }) => {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera } = useThree()
  const activeGoalRef = useRef({
    pos: new THREE.Vector3(...DEFAULT_CAMERA_POSITION),
    target: new THREE.Vector3(...DEFAULT_CAMERA_TARGET),
    active: false,
  })
  const lastGoalIdRef = useRef(-1)
  const pausedByUserRef = useRef(false)
  const hasSelectedRef = useRef(hasSelectedStop)
  hasSelectedRef.current = hasSelectedStop

  useEffect(() => {
    if (controlsRef.current && !hasSelectedRef.current && !pausedByUserRef.current) {
      controlsRef.current.autoRotate = true
    }
  }, [])
  useEffect(() => {
    if (hasSelectedStop && controlsRef.current) { pausedByUserRef.current = true; controlsRef.current.autoRotate = false }
  }, [hasSelectedStop])
  useEffect(() => {
    if (!cameraGoal || cameraGoal.id === lastGoalIdRef.current) return
    lastGoalIdRef.current = cameraGoal.id
    activeGoalRef.current.pos.set(...cameraGoal.position)
    activeGoalRef.current.target.set(...cameraGoal.target)
    activeGoalRef.current.active = true
    if (controlsRef.current) {
      const isReset = cameraGoal.position[0] === DEFAULT_CAMERA_POSITION[0] && cameraGoal.position[1] === DEFAULT_CAMERA_POSITION[1] && cameraGoal.position[2] === DEFAULT_CAMERA_POSITION[2]
      pausedByUserRef.current = !isReset
      controlsRef.current.autoRotate = false
    }
  }, [cameraGoal])

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current
    const goal = activeGoalRef.current
    if (!controls || !goal.active) return
    const alpha = 1 - Math.exp(-Math.min(rawDelta, 0.05) * 4.5)
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, goal.pos.x, alpha)
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, goal.pos.y, alpha)
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, goal.pos.z, alpha)
    controls.target.x = THREE.MathUtils.lerp(controls.target.x, goal.target.x, alpha)
    controls.target.y = THREE.MathUtils.lerp(controls.target.y, goal.target.y, alpha)
    controls.target.z = THREE.MathUtils.lerp(controls.target.z, goal.target.z, alpha)
    controls.update()
    if (camera.position.distanceTo(goal.pos) < 0.12 && controls.target.distanceTo(goal.target) < 0.08) {
      camera.position.copy(goal.pos); controls.target.copy(goal.target); controls.update(); goal.active = false
      if (!pausedByUserRef.current && !hasSelectedRef.current) controls.autoRotate = true
    }
  })

  return (
      <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      autoRotateSpeed={0.18}
      minDistance={12}
      maxDistance={78}
      minPolarAngle={0.2}
      maxPolarAngle={Math.PI / 2 - 0.12}
      target={DEFAULT_CAMERA_TARGET}
      onStart={() => {
        activeGoalRef.current.active = false
        pausedByUserRef.current = true
        if (controlsRef.current) controlsRef.current.autoRotate = false
      }}
    />
  )
})
CameraRig.displayName = 'CameraRig'

/* -------------------------------------------------------------------------- */
/*                               Exported Canvas                              */
/* -------------------------------------------------------------------------- */

interface CampusMapSceneProps {
  stops: StopData[]
  shuttles: LiveShuttleState[]
  activeDispatch: ActiveDispatchLink | null
  selectedStopId: string | null
  onSelectStop: (stop: StopData | null) => void
  cameraGoal: CameraGoal | null
  graphicsQuality?: 'balanced' | 'high'
  highlightedRouteId?: RouteId | null
  isActive?: boolean
  onReady?: () => void
}

export const CampusMapScene: React.FC<CampusMapSceneProps> = ({
  stops,
  shuttles,
  activeDispatch,
  selectedStopId,
  onSelectStop,
  cameraGoal,
  graphicsQuality = 'balanced',
  highlightedRouteId = null,
  isActive = true,
  onReady,
}) => {
  const [hoveredStopId, setHoveredStopId] = useState<string | null>(null)
  const textures = useMemo(() => createCampusTextures(), [])

  const shuttleTelemetryRef = useRef<SharedShuttleTelemetry[]>(
    shuttles.map((s) => ({
      id: s.id,
      stopId: s.currentStopId,
      t: s.t,
      normSpeed: 0,
      isDwelling: false,
      activeRouteId: s.activeRouteId ?? 'A',
      worldX: 0,
      worldZ: 0,
      doorX: 0,
      doorZ: 0,
    })),
  )

  const handleBackgroundClick = useCallback(() => onSelectStop(null), [onSelectStop])
  const handleSelectStop = useCallback((stop: StopData) => onSelectStop(stop), [onSelectStop])

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto'
      textures.dispose()
    }
  }, [textures])

  return (
    <div className="h-full w-full">
      <Canvas
        shadows="soft"
        frameloop={isActive ? 'always' : 'demand'}
        dpr={[1, 1.25]}
        camera={{ position: DEFAULT_CAMERA_POSITION, fov: 42, near: 0.5, far: 260 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault()
          })
        }}
      >
        <color attach="background" args={['#EAF2F8']} />
        <fog attach="fog" args={['#EAF2F8', 76, 170]} />
        <SkyDome map={textures.skyMap} />

        <Environment resolution={128} frames={1} environmentIntensity={0.68}>
          <Lightformer form="ring" intensity={1.5} color="#D9ECFA" scale={28} position={[0, 14, 0]} rotation={[Math.PI / 2, 0, 0]} />
          <Lightformer form="circle" intensity={2.6} color="#FFEBD0" scale={10} position={[28, 16, 12]} />
          <Lightformer form="rect" intensity={0.9} color="#B8DCFF" scale={[40, 14, 1]} position={[-20, 8, -16]} rotation={[0, Math.PI / 4, 0]} />
          <Lightformer form="rect" intensity={0.6} color="#5E7250" scale={[40, 40, 1]} position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} />
        </Environment>

        <hemisphereLight args={['#B9DCF8', '#5E7250', 0.78]} />
        <directionalLight
          position={[42, 24, 18]}
          intensity={2.5}
          color="#FFEBD0"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-36}
          shadow-camera-right={36}
          shadow-camera-top={36}
          shadow-camera-bottom={-36}
          shadow-camera-near={8}
          shadow-camera-far={120}
          shadow-bias={-0.0004}
          shadow-normalBias={0.045}
          shadow-radius={2.4}
        />
        <directionalLight position={[-28, 14, -24]} intensity={0.42} color="#C4E1FC" />

        <CampusGround textures={textures} onBackgroundClick={handleBackgroundClick} />
        <CampusCityContext textures={textures} />
        <CampusLandmarks textures={textures} />
        <CampusRoadNetwork
          textures={textures}
          highlightedRouteId={highlightedRouteId}
          shuttleTelemetryRef={shuttleTelemetryRef}
        />
        <CampusTrees />
        <CrowdPassengers
          stops={stops}
          shuttleTelemetryRef={shuttleTelemetryRef}
          paused={!isActive}
        />
        <AmbientCampusTraffic
          shuttleTelemetryRef={shuttleTelemetryRef}
          paused={!isActive}
        />

        {shuttles.map((shuttle, idx) => (
          <ElectricShuttle
            key={shuttle.id}
            shuttle={shuttle}
            shuttleIndex={idx}
            dispatchTargetStopId={
              activeDispatch?.shuttleId === shuttle.id ? activeDispatch.targetStopId : null
            }
            shuttleTelemetryRef={shuttleTelemetryRef}
          />
        ))}

        {stops.map((stop) => (
          <StopCrowdBar
            key={stop.id}
            stop={stop}
            isSelected={selectedStopId === stop.id}
            isHovered={hoveredStopId === stop.id}
            onHover={setHoveredStopId}
            onSelect={handleSelectStop}
          />
        ))}

        <CameraRig cameraGoal={cameraGoal} hasSelectedStop={selectedStopId !== null} />
        <SceneReadyNotifier onReady={onReady} />

        {graphicsQuality === 'high' && (
          <EffectComposer multisampling={0}>
            <Bloom mipmapBlur luminanceThreshold={1.05} intensity={0.35} />
            <Vignette eskil={false} offset={0.25} darkness={0.22} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  )
}
