import React, { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Float } from '@react-three/drei'
import * as THREE from 'three'
import { CAMPUS_STOPS, PALETTE, SHUTTLES, getCrowdMeta } from '../data/campusData'
import { CAMPUS_POND, GRID_ROAD_SEGMENTS } from '../data/campusLayout'

// Scale the exact rectangular grid (x: -26..+26, z: -20..+20) neatly inside the disc (r = 4.65)
const SCALE = 0.112
const DISC_RADIUS = 4.65

const MINI_LOOP_POINTS: [number, number, number][] = [
  [-26 * SCALE, 0.08, -20 * SCALE],
  [26 * SCALE, 0.08, -20 * SCALE],
  [26 * SCALE, 0.08, 20 * SCALE],
  [-26 * SCALE, 0.08, 20 * SCALE],
]

function MiniatureCampusGrid() {
  const groupRef = useRef<THREE.Group>(null)
  const shuttleRefs = useRef<(THREE.Group | null)[]>([])
  const barRefs = useRef<(THREE.Group | null)[]>([])

  const curve = useMemo(() => {
    const pts = MINI_LOOP_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.16)
  }, [])

  const miniPos = useMemo(() => new THREE.Vector3(), [])
  const miniTan = useMemo(() => new THREE.Vector3(), [])
  const lookVec = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const mat = useMemo(() => new THREE.Matrix4(), [])

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const elapsed = state.clock.getElapsedTime()

    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.12
    }

    SHUTTLES.forEach((shuttle, i) => {
      const ref = shuttleRefs.current[i]
      if (!ref) return
      const t = (shuttle.initialT + elapsed * shuttle.speed * 1.6) % 1
      curve.getPointAt(t, miniPos)
      curve.getTangentAt(t, miniTan)
      ref.position.set(miniPos.x, 0.13, miniPos.z)
      lookVec.copy(ref.position).add(miniTan)
      mat.lookAt(ref.position, lookVec, up)
      ref.quaternion.setFromRotationMatrix(mat)
    })

    CAMPUS_STOPS.forEach((_stop, i) => {
      const bar = barRefs.current[i]
      if (!bar) return
      bar.scale.y = 1 + Math.sin(elapsed * 2 + i * 1.1) * 0.05
    })
  })

  return (
    <Float speed={1.2} rotationIntensity={0.05} floatIntensity={0.18}>
      <group ref={groupRef} rotation={[0.06, -0.52, 0]} position={[0, 0.22, 0]}>
        {/* Sculpted daylight miniature campus disc */}
        <mesh position={[0, -0.14, 0]}>
          <cylinderGeometry args={[DISC_RADIUS, DISC_RADIUS + 0.22, 0.28, 64]} />
          <meshStandardMaterial color="#679355" roughness={0.92} metalness={0} />
        </mesh>

        {/* Subtle outer rim ring */}
        <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[DISC_RADIUS - 0.08, DISC_RADIUS, 64]} />
          <meshBasicMaterial color={PALETTE.mint} transparent opacity={0.45} />
        </mesh>

        {/* Straight scaled miniature rectangular campus road grid */}
        {GRID_ROAD_SEGMENTS.map((seg) => {
          const isNS = Math.abs(seg.x1 - seg.x2) < 0.01
          const len = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1) * SCALE
          const mx = ((seg.x1 + seg.x2) / 2) * SCALE
          const mz = ((seg.z1 + seg.z2) / 2) * SCALE
          const color =
            seg.primaryRoute === 'A'
              ? '#059669'
              : seg.primaryRoute === 'B'
                ? '#0284C7'
                : seg.primaryRoute === 'C'
                  ? '#EA580C'
                  : seg.primaryRoute === 'D'
                    ? '#7C3AED'
                    : '#D97706'
          return (
            <group key={seg.id} position={[mx, 0.018, mz]} rotation={[0, isNS ? 0 : Math.PI / 2, 0]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.42, len + 0.2]} />
                <meshStandardMaterial color="#3B434D" roughness={0.88} />
              </mesh>
              <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[0.05, len + 0.1]} />
                <meshBasicMaterial color={color} />
              </mesh>
            </group>
          )
        })}

        {/* Miniature locked SW campus pond strictly inside SW quad */}
        <mesh position={[CAMPUS_POND.x * SCALE, 0.024, CAMPUS_POND.z * SCALE]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[CAMPUS_POND.radius * SCALE, 28]} />
          <meshStandardMaterial color="#2B93B5" roughness={0.12} metalness={0.25} />
        </mesh>

        {/* Miniature buildings neatly inside NW, NE, SE quads */}
        {[
          { x: -16, z: -10, w: 6.4, d: 7.4, h: 3.2, c: '#E6E1D5' },
          { x: -9.2, z: -10.5, w: 5.2, d: 6.2, h: 2.6, c: '#DDD7CB' },
          { x: 9.8, z: -10.2, w: 5.8, d: 7.2, h: 3.8, c: '#E2CEBC' },
          { x: 16.8, z: -10, w: 5.4, d: 6.2, h: 2.2, c: '#ECE6D8' },
          { x: 16.2, z: 10, w: 6.2, d: 7.2, h: 3.4, c: '#DCE5ED' },
          { x: 9.6, z: 10.2, w: 5.2, d: 5.6, h: 2.4, c: '#DFE7EE' },
        ].map((b, idx) => (
          <mesh
            key={idx}
            position={[b.x * SCALE, (b.h * SCALE) / 2 + 0.015, b.z * SCALE]}
          >
            <boxGeometry args={[b.w * SCALE, b.h * SCALE, b.d * SCALE]} />
            <meshStandardMaterial color={b.c} roughness={0.72} metalness={0.08} />
          </mesh>
        ))}

        {/* ALL 8 Stop Pins snapped STRICTLY onto the campus road/disc surface (y = 0.018)! */}
        {CAMPUS_STOPS.map((stop, idx) => {
          const meta = getCrowdMeta(stop.crowdLevel)
          const h = 0.28 + (Math.min(72, stop.passengersWaiting) / 64) * 0.85
          const sx = stop.position[0] * SCALE
          const sz = stop.position[2] * SCALE
          return (
            <group key={stop.id} position={[sx, 0.018, sz]}>
              {/* Flush ground halo ring resting on asphalt/grass */}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
                <ringGeometry args={[0.13, 0.23, 24]} />
                <meshBasicMaterial color={meta.color} transparent opacity={0.62} />
              </mesh>
              {/* Pivot anchored at ground y=0 so height pulse never detaches from the surface */}
              <group
                ref={(el) => {
                  barRefs.current[idx] = el
                }}
              >
                <mesh position={[0, h / 2, 0]}>
                  <cylinderGeometry args={[0.044, 0.064, h, 14]} />
                  <meshStandardMaterial
                    color={meta.color}
                    emissive={meta.color}
                    emissiveIntensity={0.45}
                    transparent
                    opacity={0.9}
                    roughness={0.22}
                  />
                </mesh>
              </group>
            </group>
          )
        })}

        {/* 3 Miniature electric shuttles cruising smoothly on the scaled outer loop */}
        {SHUTTLES.map((shuttle, i) => (
          <group key={shuttle.id} ref={(el) => { shuttleRefs.current[i] = el }}>
            <mesh>
              <boxGeometry args={[0.18, 0.12, 0.34]} />
              <meshStandardMaterial color="#F8FAFC" roughness={0.28} metalness={0.3} />
            </mesh>
            <mesh position={[0, 0.07, 0]}>
              <boxGeometry args={[0.14, 0.025, 0.26]} />
              <meshBasicMaterial color={i === 0 ? '#059669' : i === 1 ? '#0284C7' : '#EA580C'} />
            </mesh>
          </group>
        ))}
      </group>
    </Float>
  )
}

export const LoginPreviewScene: React.FC = () => {
  return (
    <div className="h-full w-full">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 6.8, 12.6], fov: 34 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <hemisphereLight args={['#B8DCFF', '#6B8E5E', 1.1]} />
        <directionalLight position={[6, 10, 5]} intensity={1.9} color="#FFF5E4" />
        <directionalLight position={[-6, 4, -6]} intensity={0.45} color="#B8DCFF" />
        <MiniatureCampusGrid />
      </Canvas>
    </div>
  )
}
