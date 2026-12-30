import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { ROAD_Y } from '../data/campusLayout'
import type { SharedShuttleTelemetry } from './CrowdPassengers'

interface BikeLane {
  x1: number
  z1: number
  x2: number
  z2: number
  offsetX: number
  offsetZ: number
  isScooter: boolean
  color: string
  u: number
  dir: 1 | -1
  speed: number
  maxSpeed: number
}

interface AmbientCampusTrafficProps {
  shuttleTelemetryRef: React.RefObject<SharedShuttleTelemetry[]>
  paused?: boolean
}

export const AmbientCampusTraffic: React.FC<AmbientCampusTrafficProps> = React.memo(
  ({ shuttleTelemetryRef, paused = false }) => {
    const bikeRefs = useRef<(THREE.Group | null)[]>([])
    const carRefs = useRef<(THREE.Group | null)[]>([])
    const pausedRef = useRef(paused)
    pausedRef.current = paused

    // 8 campus bicycles / e-scooters moving cleanly on straight outer road shoulders
    const bikesRef = useRef<BikeLane[]>([
      { x1: -22, z1: -20, x2: 22, z2: -20, offsetX: 0, offsetZ: -1.6, isScooter: false, color: '#0284C7', u: 0.15, dir: 1, speed: 2.0, maxSpeed: 2.1 },
      { x1: -22, z1: -20, x2: 22, z2: -20, offsetX: 0, offsetZ: 1.6, isScooter: true, color: '#059669', u: 0.72, dir: -1, speed: 2.2, maxSpeed: 2.3 },
      { x1: -22, z1: 20, x2: 22, z2: 20, offsetX: 0, offsetZ: -1.6, isScooter: true, color: '#EA580C', u: 0.35, dir: 1, speed: 2.1, maxSpeed: 2.2 },
      { x1: -26, z1: -16, x2: -26, z2: 16, offsetX: -1.6, offsetZ: 0, isScooter: false, color: '#6366F1', u: 0.25, dir: 1, speed: 1.9, maxSpeed: 2.0 },
      { x1: 26, z1: -16, x2: 26, z2: 16, offsetX: 1.6, offsetZ: 0, isScooter: true, color: '#D97706', u: 0.65, dir: -1, speed: 2.0, maxSpeed: 2.1 },
      { x1: -22, z1: 0, x2: 22, z2: 0, offsetX: 0, offsetZ: -1.6, isScooter: false, color: '#0F766E', u: 0.42, dir: 1, speed: 2.3, maxSpeed: 2.4 },
      { x1: 0, z1: -16, x2: 0, z2: 16, offsetX: -1.6, offsetZ: 0, isScooter: true, color: '#475569', u: 0.2, dir: 1, speed: 1.9, maxSpeed: 2.0 },
      { x1: -22, z1: 20, x2: 22, z2: 20, offsetX: 0, offsetZ: 1.6, isScooter: false, color: '#BE123C', u: 0.8, dir: -1, speed: 1.8, maxSpeed: 1.9 },
    ])

    // 4 campus electric buggies/sedans cruising on the straight outer South Avenue (z = +26.8 & +29.0 clear of gate stops!)
    const carsRef = useRef([
      { id: 'CAR-1', x: -28, z: 27.5, dir: 1 as const, speed: 4.6, maxSpeed: 5.0, color: '#E2E8F0', isBuggy: false },
      { id: 'CAR-2', x: 12, z: 27.5, dir: 1 as const, speed: 4.0, maxSpeed: 4.4, color: '#0D9488', isBuggy: true },
      { id: 'CAR-3', x: 26, z: 29.6, dir: -1 as const, speed: 4.8, maxSpeed: 5.2, color: '#CBD5E1', isBuggy: false },
      { id: 'CAR-4', x: -14, z: 29.6, dir: -1 as const, speed: 3.9, maxSpeed: 4.2, color: '#0284C7', isBuggy: true },
    ])

    const glassMat = useMemo(
      () => new THREE.MeshPhysicalMaterial({ color: '#1E3A5F', roughness: 0.08, metalness: 0.2, clearcoat: 1, transparent: true, opacity: 0.65 }),
      [],
    )
    useEffect(() => () => { glassMat.dispose() }, [glassMat])

    useFrame((state, rawDelta) => {
      if (pausedRef.current) return
      const dt = Math.min(rawDelta, 0.05)
      const elapsed = state.clock.getElapsedTime()
      const shuttles = shuttleTelemetryRef.current ?? []

      const bikes = bikesRef.current
      for (let i = 0; i < bikes.length; i++) {
        const b = bikes[i]
        const grp = bikeRefs.current[i]
        if (!grp) continue
        const len = Math.hypot(b.x2 - b.x1, b.z2 - b.z1)
        const px = THREE.MathUtils.lerp(b.x1, b.x2, b.u) + b.offsetX
        const pz = THREE.MathUtils.lerp(b.z1, b.z2, b.u) + b.offsetZ

        let yieldFactor = 1
        for (const s of shuttles) {
          if (Math.hypot(s.worldX - px, s.worldZ - pz) < 4.0) {
            yieldFactor = 0.12
            break
          }
        }
        b.speed = THREE.MathUtils.lerp(b.speed, b.maxSpeed * yieldFactor, 1 - Math.exp(-dt * 4))
        b.u += (b.dir * b.speed * dt) / Math.max(1, len)
        if (b.u > 0.96) { b.u = 0.96; b.dir = -1 }
        if (b.u < 0.04) { b.u = 0.04; b.dir = 1 }

        const dx = (b.x2 - b.x1) * b.dir
        const dz = (b.z2 - b.z1) * b.dir
        const yaw = Math.atan2(dx, dz)
        grp.position.set(px, ROAD_Y, pz)
        grp.rotation.set(0, yaw, b.speed > 0.2 ? Math.sin(elapsed * 7 + i * 2.1) * 0.03 : 0)
      }

      const shuttleNearGate = shuttles.some((s) => s.stopId === 'main-gate')
      const cars = carsRef.current
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i]
        const grp = carRefs.current[i]
        if (!grp) continue

        let target = c.maxSpeed
        if (shuttleNearGate) {
          const distToGate = c.dir > 0 ? -4.5 - c.x : c.x - 4.5
          if (distToGate > 0 && distToGate < 8.5) target = 0
        }
        for (let j = 0; j < cars.length; j++) {
          if (i === j || cars[j].dir !== c.dir) continue
          const ahead = c.dir > 0 ? cars[j].x - c.x : c.x - cars[j].x
          if (ahead > 0 && ahead < 10.5) target = Math.min(target, ahead < 5.5 ? 0 : cars[j].speed * 0.7)
        }

        c.speed = THREE.MathUtils.lerp(c.speed, target, 1 - Math.exp(-dt * 4.2))
        c.x += c.dir * c.speed * dt
        if (c.dir > 0 && c.x > 52) c.x = -52
        if (c.dir < 0 && c.x < -52) c.x = 52

        grp.position.set(c.x, 0.025, c.z)
        grp.rotation.set(0, c.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0)
      }
    })

    return (
      <group>
        {bikesRef.current.map((bike, i) => (
          <group key={`bike-${i}`} ref={(el) => { bikeRefs.current[i] = el }}>
            <mesh position={[0, 0.14, 0.24]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.14, 0.14, 0.05, 10]} />
              <meshStandardMaterial color="#1E293B" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.14, -0.24]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.14, 0.14, 0.05, 10]} />
              <meshStandardMaterial color="#1E293B" roughness={0.9} />
            </mesh>
            <mesh position={[0, bike.isScooter ? 0.16 : 0.28, 0]} castShadow>
              <boxGeometry args={[0.07, 0.08, 0.48]} />
              <meshStandardMaterial color={bike.isScooter ? '#059669' : '#64748B'} roughness={0.45} metalness={0.5} />
            </mesh>
            <mesh position={[0, 0.42, 0.22]}>
              <cylinderGeometry args={[0.025, 0.025, 0.36, 6]} />
              <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.6} />
            </mesh>
            <mesh position={[0, bike.isScooter ? 0.56 : 0.52, -0.02]} castShadow>
              <cylinderGeometry args={[0.09, 0.08, 0.34, 7]} />
              <meshStandardMaterial color={bike.color} roughness={0.82} />
            </mesh>
            <mesh position={[0, bike.isScooter ? 0.8 : 0.75, 0.01]} castShadow>
              <sphereGeometry args={[0.085, 8, 7]} />
              <meshStandardMaterial color="#E0AC69" roughness={0.7} />
            </mesh>
          </group>
        ))}

        {carsRef.current.map((car, i) => (
          <group key={car.id} ref={(el) => { carRefs.current[i] = el }}>
            {[[-0.46, 0.15, -0.58], [0.46, 0.15, -0.58], [-0.46, 0.15, 0.58], [0.46, 0.15, 0.58]].map(([wx, wy, wz], wi) => (
              <mesh key={wi} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.15, 0.15, 0.1, 10]} />
                <meshStandardMaterial color="#1E293B" roughness={0.9} />
              </mesh>
            ))}
            {car.isBuggy ? (
              <>
                <RoundedBox args={[0.92, 0.28, 1.72]} radius={0.07} position={[0, 0.32, 0]} castShadow receiveShadow>
                  <meshStandardMaterial color={car.color} roughness={0.35} metalness={0.2} />
                </RoundedBox>
                <mesh position={[0, 0.88, -0.05]} castShadow>
                  <boxGeometry args={[0.92, 0.06, 1.48]} />
                  <meshStandardMaterial color="#F8FAFC" roughness={0.4} />
                </mesh>
                {[-0.4, 0.4].map((px) => [-0.64, 0.52].map((pz) => (
                  <mesh key={`${px}-${pz}`} position={[px, 0.62, pz]}>
                    <cylinderGeometry args={[0.025, 0.025, 0.52, 6]} />
                    <meshStandardMaterial color="#334155" roughness={0.5} />
                  </mesh>
                )))}
              </>
            ) : (
              <>
                <RoundedBox args={[0.96, 0.34, 1.98]} radius={0.08} position={[0, 0.34, 0]} castShadow receiveShadow>
                  <meshPhysicalMaterial color={car.color} roughness={0.24} metalness={0.3} clearcoat={0.85} />
                </RoundedBox>
                <RoundedBox args={[0.84, 0.28, 1.04]} radius={0.06} position={[0, 0.6, -0.05]} material={glassMat} castShadow />
              </>
            )}
            <mesh position={[0, 0.34, 0.99]}>
              <boxGeometry args={[0.68, 0.06, 0.03]} />
              <meshStandardMaterial color="#FFFFFF" emissive="#FFF7ED" emissiveIntensity={1.2} />
            </mesh>
            <mesh position={[0, 0.34, -0.99]}>
              <boxGeometry args={[0.68, 0.06, 0.03]} />
              <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={1.1} />
            </mesh>
          </group>
        ))}
      </group>
    )
  },
)
AmbientCampusTraffic.displayName = 'AmbientCampusTraffic'
