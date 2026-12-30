import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { StopData } from '../data/campusData'
import type { RouteId } from '../data/campusLayout'

export interface SharedShuttleTelemetry {
  id: string
  stopId: string
  t: number
  normSpeed: number
  isDwelling: boolean
  activeRouteId: RouteId
  worldX: number
  worldZ: number
  doorX: number
  doorZ: number
}

const MAX_PER_STOP = 16
const MAX_PASSENGERS = 8 * MAX_PER_STOP

const SHIRT_COLORS = ['#2563EB', '#EA580C', '#059669', '#F1F5F9', '#475569', '#D97706', '#0284C7', '#BE123C', '#0F766E', '#6366F1']
const PANTS_COLORS = ['#1E293B', '#334155', '#475569', '#57534E', '#3F3F46']
const SKIN_COLORS = ['#E0AC69', '#C68642', '#8D5524', '#F1C27D', '#A66D42']
const BAG_COLORS = ['#1E3A5F', '#3F6212', '#7C2D12', '#334155', '#0F766E']

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

interface PassengerSlot {
  stopIndex: number
  slotIndex: number
  stopId: string
  baseX: number
  baseZ: number
  facingYaw: number
  phase: number
  shirtColor: string
  pantsColor: string
  skinColor: string
  bagColor: string
  heightScale: number
  hasBag: boolean
  boardProgress: number
}

interface CrowdPassengersProps {
  stops: StopData[]
  shuttleTelemetryRef: React.RefObject<SharedShuttleTelemetry[]>
  paused?: boolean
}

export const CrowdPassengers: React.FC<CrowdPassengersProps> = React.memo(
  ({ stops, shuttleTelemetryRef, paused = false }) => {
    const legsRef = useRef<THREE.InstancedMesh>(null)
    const torsoRef = useRef<THREE.InstancedMesh>(null)
    const headRef = useRef<THREE.InstancedMesh>(null)
    const bagRef = useRef<THREE.InstancedMesh>(null)

    const stopsRef = useRef(stops)
    stopsRef.current = stops
    const pausedRef = useRef(paused)
    pausedRef.current = paused

    const slots = useMemo<PassengerSlot[]>(() => {
      const list: PassengerSlot[] = []

      stops.forEach((stop, stopIdx) => {
        const [faceX, faceZ] = stop.faceDir
        const [alongX, alongZ] = stop.alongDir
        const facingYaw = Math.atan2(faceX, faceZ)

        // Stand STRICTLY on the outer sidewalk inside/beside each shelter (never in road, never in pond!)
        for (let i = 0; i < MAX_PER_STOP; i++) {
          const seed = stopIdx * 100 + i
          const row = Math.floor(i / 8)
          const col = i % 8
          const along = (col - 3.5) * 0.42 + (hash(seed + 1) - 0.5) * 0.1
          // row 0 = inside/beside shelter facing curb (+0.32 toward road from shelter center = 2.88 from road center, safely behind curb at 2.1!)
          // row 1 = flanking behind shelter (-0.42 away from road)
          const forwardOffset = row === 0 ? 0.34 : -0.45

          const baseX = stop.barPosition[0] + alongX * along + faceX * forwardOffset
          const baseZ = stop.barPosition[2] + alongZ * along + faceZ * forwardOffset

          list.push({
            stopIndex: stopIdx,
            slotIndex: i,
            stopId: stop.id,
            baseX,
            baseZ,
            facingYaw: facingYaw + (hash(seed + 3) - 0.5) * 0.45,
            phase: hash(seed + 4) * Math.PI * 2,
            shirtColor: SHIRT_COLORS[Math.floor(hash(seed + 5) * SHIRT_COLORS.length)],
            pantsColor: PANTS_COLORS[Math.floor(hash(seed + 6) * PANTS_COLORS.length)],
            skinColor: SKIN_COLORS[Math.floor(hash(seed + 7) * SKIN_COLORS.length)],
            bagColor: BAG_COLORS[Math.floor(hash(seed + 8) * BAG_COLORS.length)],
            heightScale: 0.9 + hash(seed + 9) * 0.2,
            hasBag: hash(seed + 10) > 0.35,
            boardProgress: 0,
          })
        }
      })

      return list
    }, [stops.length])

    const geometries = useMemo(
      () => ({
        legs: new THREE.CylinderGeometry(0.068, 0.056, 0.34, 7),
        torso: new THREE.CylinderGeometry(0.088, 0.082, 0.34, 8),
        head: new THREE.SphereGeometry(0.086, 8, 7),
        bag: new THREE.BoxGeometry(0.14, 0.22, 0.09),
      }),
      [],
    )
    const dummy = useMemo(() => new THREE.Object3D(), [])

    useEffect(() => {
      const color = new THREE.Color()
      slots.forEach((p, idx) => {
        if (legsRef.current) { color.set(p.pantsColor); legsRef.current.setColorAt(idx, color) }
        if (torsoRef.current) { color.set(p.shirtColor); torsoRef.current.setColorAt(idx, color) }
        if (headRef.current) { color.set(p.skinColor); headRef.current.setColorAt(idx, color) }
        if (bagRef.current) { color.set(p.bagColor); bagRef.current.setColorAt(idx, color) }
      })
      ;[legsRef, torsoRef, headRef, bagRef].forEach((r) => {
        if (r.current?.instanceColor) r.current.instanceColor.needsUpdate = true
      })
    }, [slots])

    useEffect(() => () => {
      geometries.legs.dispose()
      geometries.torso.dispose()
      geometries.head.dispose()
      geometries.bag.dispose()
    }, [geometries])

    useFrame((state, rawDelta) => {
      if (pausedRef.current) return
      const dt = Math.min(rawDelta, 0.05)
      const t = state.clock.getElapsedTime()
      const currentStops = stopsRef.current
      const telemetry = shuttleTelemetryRef.current ?? []
      const legs = legsRef.current
      const torso = torsoRef.current
      const head = headRef.current
      const bag = bagRef.current
      if (!legs || !torso || !head || !bag) return

      const dwellingByStop = new Map<string, SharedShuttleTelemetry>()
      for (const s of telemetry) {
        if (s.isDwelling) dwellingByStop.set(s.stopId, s)
      }

      for (let idx = 0; idx < slots.length; idx++) {
        const p = slots[idx]
        const stop = currentStops[p.stopIndex]
        const visibleCount = Math.min(
          MAX_PER_STOP,
          stop ? Math.max(1, Math.round(stop.passengersWaiting * 0.28)) : 0,
        )
        if (p.slotIndex >= visibleCount) {
          dummy.scale.set(0, 0, 0)
          dummy.position.set(0, -10, 0)
          dummy.updateMatrix()
          legs.setMatrixAt(idx, dummy.matrix)
          torso.setMatrixAt(idx, dummy.matrix)
          head.setMatrixAt(idx, dummy.matrix)
          bag.setMatrixAt(idx, dummy.matrix)
          p.boardProgress = 0
          continue
        }

        const dwellingBus = dwellingByStop.get(p.stopId)
        if (dwellingBus && p.slotIndex < 3) {
          p.boardProgress = Math.min(1, p.boardProgress + dt * (0.48 + p.slotIndex * 0.06))
        } else {
          p.boardProgress = Math.max(0, p.boardProgress - dt * 1.4)
        }

        let x = p.baseX
        let z = p.baseZ
        let yaw = p.facingYaw
        let scaleFactor = p.heightScale
        let walkBob = 0

        if (p.boardProgress > 0 && dwellingBus) {
          const prog = p.boardProgress
          x = THREE.MathUtils.lerp(p.baseX, dwellingBus.doorX, prog)
          z = THREE.MathUtils.lerp(p.baseZ, dwellingBus.doorZ, prog)
          yaw = Math.atan2(dwellingBus.doorX - p.baseX, dwellingBus.doorZ - p.baseZ)
          walkBob = Math.abs(Math.sin(t * 11 + p.phase)) * 0.05
          if (prog > 0.72) scaleFactor *= Math.max(0, 1 - (prog - 0.72) / 0.28)
        }

        const breathe = 1 + Math.sin(t * 2.1 + p.phase) * 0.028
        const sway = Math.sin(t * 1.4 + p.phase * 1.7) * 0.06
        const groundY = 0.09 + walkBob

        dummy.position.set(x, groundY + 0.17 * scaleFactor, z)
        dummy.rotation.set(0, yaw, 0)
        dummy.scale.set(scaleFactor, scaleFactor, scaleFactor)
        dummy.updateMatrix()
        legs.setMatrixAt(idx, dummy.matrix)

        dummy.position.set(x, groundY + 0.49 * scaleFactor, z)
        dummy.rotation.set(0, yaw + sway * 0.4, sway * 0.45)
        dummy.scale.set(scaleFactor * breathe, scaleFactor, scaleFactor * breathe)
        dummy.updateMatrix()
        torso.setMatrixAt(idx, dummy.matrix)

        dummy.position.set(x, groundY + 0.76 * scaleFactor, z)
        dummy.rotation.set(0, yaw + sway, 0)
        dummy.scale.set(scaleFactor, scaleFactor, scaleFactor)
        dummy.updateMatrix()
        head.setMatrixAt(idx, dummy.matrix)

        if (p.hasBag) {
          dummy.position.set(
            x - Math.sin(yaw) * 0.11 * scaleFactor,
            groundY + 0.51 * scaleFactor,
            z - Math.cos(yaw) * 0.11 * scaleFactor,
          )
          dummy.rotation.set(0, yaw, 0)
          dummy.scale.set(scaleFactor, scaleFactor, scaleFactor)
        } else {
          dummy.scale.set(0, 0, 0)
          dummy.position.set(0, -10, 0)
        }
        dummy.updateMatrix()
        bag.setMatrixAt(idx, dummy.matrix)
      }

      legs.instanceMatrix.needsUpdate = true
      torso.instanceMatrix.needsUpdate = true
      head.instanceMatrix.needsUpdate = true
      bag.instanceMatrix.needsUpdate = true
    })

    return (
      <group>
        <instancedMesh ref={legsRef} args={[geometries.legs, undefined, MAX_PASSENGERS]} castShadow frustumCulled={false}>
          <meshStandardMaterial color="#FFFFFF" roughness={0.88} />
        </instancedMesh>
        <instancedMesh ref={torsoRef} args={[geometries.torso, undefined, MAX_PASSENGERS]} castShadow frustumCulled={false}>
          <meshStandardMaterial color="#FFFFFF" roughness={0.82} />
        </instancedMesh>
        <instancedMesh ref={headRef} args={[geometries.head, undefined, MAX_PASSENGERS]} castShadow frustumCulled={false}>
          <meshStandardMaterial color="#FFFFFF" roughness={0.72} />
        </instancedMesh>
        <instancedMesh ref={bagRef} args={[geometries.bag, undefined, MAX_PASSENGERS]} castShadow frustumCulled={false}>
          <meshStandardMaterial color="#FFFFFF" roughness={0.86} />
        </instancedMesh>
      </group>
    )
  },
)
CrowdPassengers.displayName = 'CrowdPassengers'
