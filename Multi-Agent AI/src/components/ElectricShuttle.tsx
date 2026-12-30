import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { PALETTE } from '../data/campusData'
import {
  ROAD_Y,
  SHUTTLE_GRID_PATROLS,
  buildRoundedPolylinePath,
  type GridPoint,
  type RouteId,
} from '../data/campusLayout'
import {
  ROUTE_DEFINITIONS,
  findShortestPath,
} from '../data/campusNetwork'
import {
  BATTERY_WARNING_THRESHOLD,
  type LiveShuttleState,
} from '../engine/multiAgentEngine'
import type { SharedShuttleTelemetry } from './CrowdPassengers'

const WHEEL_RADIUS = 0.19
const WHEEL_WIDTH = 0.14
const WHEEL_Y = WHEEL_RADIUS
const FRONT_AXLE_Z = -0.74
const REAR_AXLE_Z = 0.74
const TRACK_HALF_X = 0.54

const BUS_ACCENT: Record<string, string> = {
  'BUS-1': '#059669',
  'BUS-2': '#0284C7',
  'BUS-3': '#EA580C',
}

interface ActiveLeg {
  routeId: RouteId
  fromStopId: string
  toStopId: string
  path: THREE.CurvePath<THREE.Vector3>
  length: number
}

function makeLeg(routeId: RouteId, fromStopId: string, toStopId: string, waypoints: GridPoint[]): ActiveLeg {
  const path = buildRoundedPolylinePath(waypoints, ROAD_Y)
  return {
    routeId,
    fromStopId,
    toStopId,
    path,
    length: Math.max(1, path.getLength()),
  }
}

function createHeadsignTexture(busLabel: string, routeId: RouteId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 48
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#071318'
    ctx.fillRect(0, 0, 256, 48)
    ctx.font = 'bold 24px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#34D399'
    ctx.fillText(`${busLabel} • RTE ${routeId}`, 128, 25)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createLightConeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 118, 4, 64, 60, 74)
    grad.addColorStop(0, 'rgba(255, 250, 224, 0.42)')
    grad.addColorStop(0.55, 'rgba(255, 250, 224, 0.14)')
    grad.addColorStop(1, 'rgba(255, 250, 224, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 128, 128)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

interface WheelAssemblyProps {
  tireGeo: THREE.CylinderGeometry
  rimGeo: THREE.CylinderGeometry
  spokeGeo: THREE.BoxGeometry
  hubGeo: THREE.CylinderGeometry
  tireMat: THREE.MeshStandardMaterial
  alloyMat: THREE.MeshStandardMaterial
  spinRef: React.RefObject<THREE.Group | null>
}

const WheelAssembly: React.FC<WheelAssemblyProps> = React.memo(
  ({ tireGeo, rimGeo, spokeGeo, hubGeo, tireMat, alloyMat, spinRef }) => (
    <group ref={spinRef}>
      <mesh geometry={tireGeo} material={tireMat} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow />
      <mesh geometry={rimGeo} material={alloyMat} rotation={[0, 0, Math.PI / 2]} />
      <mesh geometry={hubGeo} material={alloyMat} rotation={[0, 0, Math.PI / 2]} />
      {[0, Math.PI / 3, (Math.PI * 2) / 3].map((ang, idx) => (
        <mesh key={idx} geometry={spokeGeo} material={alloyMat} rotation={[ang, 0, 0]} />
      ))}
    </group>
  ),
)
WheelAssembly.displayName = 'WheelAssembly'

interface ElectricShuttleProps {
  shuttle: LiveShuttleState
  shuttleIndex: number
  dispatchTargetStopId?: string | null
  shuttleTelemetryRef: React.RefObject<SharedShuttleTelemetry[]>
}

export const ElectricShuttle: React.FC<ElectricShuttleProps> = React.memo(
  ({ shuttle, shuttleIndex, dispatchTargetStopId, shuttleTelemetryRef }) => {
    const rootRef = useRef<THREE.Group>(null)
    const bodyRef = useRef<THREE.Group>(null)
    const doorFrontRef = useRef<THREE.Mesh>(null)
    const doorRearRef = useRef<THREE.Mesh>(null)
    const flSteerRef = useRef<THREE.Group>(null)
    const frSteerRef = useRef<THREE.Group>(null)
    const trailLeftRef = useRef<THREE.Mesh>(null)
    const trailRightRef = useRef<THREE.Mesh>(null)
    const wheelRefs = [
      useRef<THREE.Group>(null),
      useRef<THREE.Group>(null),
      useRef<THREE.Group>(null),
      useRef<THREE.Group>(null),
    ]

    const patrolLegs = useMemo<ActiveLeg[]>(() => {
      const specs = SHUTTLE_GRID_PATROLS[shuttle.id] ?? SHUTTLE_GRID_PATROLS['BUS-1']
      return specs.map((s) => makeLeg(s.routeId, s.fromStopId, s.toStopId, s.waypoints))
    }, [shuttle.id])

    const isLow = shuttle.batteryPct <= BATTERY_WARNING_THRESHOLD
    const batteryRounded = Math.round(shuttle.batteryPct)
    const battColor = isLow ? PALETTE.coral : batteryRounded >= 55 ? PALETTE.mint : PALETTE.sky
    const activeRouteId: RouteId = shuttle.activeRouteId ?? patrolLegs[0].routeId
    const stripeColor = BUS_ACCENT[shuttle.id] ?? ROUTE_DEFINITIONS[activeRouteId].color

    const liveRef = useRef({
      isLow,
      isPriority: shuttle.isPriorityDispatch,
    })
    liveRef.current.isLow = isLow
    liveRef.current.isPriority = shuttle.isPriorityDispatch

    const physRef = useRef<{
      patrolIdx: number
      queue: ActiveLeg[]
      leg: ActiveLeg
      u: number
      speedWorld: number
      dwellTimer: number
      doorOpen: number
      steerAngle: number
      pitch: number
      roll: number
      travelDist: number
      wheelAngle: number
      braking: number
      lastDispatchTarget: string | null
    }>({
      patrolIdx: 0,
      queue: [],
      leg: patrolLegs[0],
      u: shuttleIndex === 0 ? 0.12 : shuttleIndex === 1 ? 0.35 : 0.22,
      speedWorld: 3.5,
      dwellTimer: 0,
      doorOpen: 0,
      steerAngle: 0,
      pitch: 0,
      roll: 0,
      travelDist: 0,
      wheelAngle: 0,
      braking: 0,
      lastDispatchTarget: null,
    })

    // Plan shortest path strictly along grid edges (using Express D when faster!)
    useEffect(() => {
      if (!dispatchTargetStopId) return
      const p = physRef.current
      if (p.lastDispatchTarget === dispatchTargetStopId) return
      p.lastDispatchTarget = dispatchTargetStopId
      const pathRes = findShortestPath(p.leg.toStopId, dispatchTargetStopId)
      if (pathRes.steps.length > 0) {
        p.queue = pathRes.steps.map((st) => makeLeg(st.routeId, st.from, st.to, st.waypoints))
      }
    }, [dispatchTargetStopId])

    const math = useMemo(
      () => ({
        pos: new THREE.Vector3(),
        tanNow: new THREE.Vector3(),
        tanAhead: new THREE.Vector3(),
        lookTarget: new THREE.Vector3(),
        up: new THREE.Vector3(0, 1, 0),
        mat: new THREE.Matrix4(),
      }),
      [],
    )

    const assets = useMemo(() => {
      const tireGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 16)
      const rimGeo = new THREE.CylinderGeometry(0.115, 0.115, WHEEL_WIDTH + 0.012, 14)
      const hubGeo = new THREE.CylinderGeometry(0.042, 0.042, WHEEL_WIDTH + 0.025, 10)
      const spokeGeo = new THREE.BoxGeometry(WHEEL_WIDTH + 0.018, 0.026, 0.21)
      const tireMat = new THREE.MeshStandardMaterial({ color: '#1B2027', roughness: 0.9, metalness: 0.05 })
      const alloyMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.22, metalness: 0.85 })
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#1A344D',
        roughness: 0.08,
        metalness: 0.15,
        transparent: true,
        opacity: 0.44,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      })
      const bodyPaintMat = new THREE.MeshPhysicalMaterial({
        color: '#F8FAFC',
        roughness: 0.22,
        metalness: 0.12,
        clearcoat: 0.9,
        clearcoatRoughness: 0.15,
      })
      const headsignTex = createHeadsignTexture(shuttle.label, activeRouteId)
      const coneTex = createLightConeTexture()
      const brakeMat = new THREE.MeshStandardMaterial({ color: '#EF4444', emissive: '#EF4444', emissiveIntensity: 0.4, toneMapped: false })
      const hazardMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', emissive: '#F59E0B', emissiveIntensity: 0, toneMapped: false })
      const coneMat = new THREE.MeshBasicMaterial({ map: coneTex, transparent: true, opacity: 0.26, depthWrite: false })
      const trailMat = new THREE.MeshBasicMaterial({ color: stripeColor, transparent: true, opacity: 0, depthWrite: false })
      return {
        tireGeo, rimGeo, hubGeo, spokeGeo,
        tireMat, alloyMat, glassMat, bodyPaintMat,
        headsignTex, coneTex, brakeMat, hazardMat, coneMat, trailMat,
      }
    }, [shuttle.label, activeRouteId, stripeColor])

    useEffect(() => () => {
      assets.tireGeo.dispose(); assets.rimGeo.dispose(); assets.hubGeo.dispose(); assets.spokeGeo.dispose()
      assets.tireMat.dispose(); assets.alloyMat.dispose(); assets.glassMat.dispose(); assets.bodyPaintMat.dispose()
      assets.headsignTex.dispose(); assets.coneTex.dispose(); assets.brakeMat.dispose(); assets.hazardMat.dispose()
      assets.coneMat.dispose(); assets.trailMat.dispose()
    }, [assets])

    useFrame((state, rawDelta) => {
      const dt = Math.min(rawDelta, 0.05)
      const p = physRef.current
      const live = liveRef.current
      const root = rootRef.current
      const body = bodyRef.current
      if (!root || !body) return

      const cruiseWorld = live.isLow ? 1.8 : live.isPriority ? 6.0 : 4.6
      const distRemaining = (1 - p.u) * p.leg.length
      const BRAKE_ZONE_M = 4.8

      let desiredSpeed = cruiseWorld
      if (p.dwellTimer > 0) {
        p.dwellTimer = Math.max(0, p.dwellTimer - dt)
        desiredSpeed = 0
        p.braking = THREE.MathUtils.lerp(p.braking, 1, 1 - Math.exp(-dt * 10))
        if (p.dwellTimer === 0) {
          if (p.queue.length > 0) {
            p.leg = p.queue.shift()!
          } else {
            p.patrolIdx = (p.patrolIdx + 1) % patrolLegs.length
            p.leg = patrolLegs[p.patrolIdx]
          }
          p.u = 0
        }
      } else if (distRemaining < BRAKE_ZONE_M) {
        const f = Math.max(0, distRemaining / BRAKE_ZONE_M)
        desiredSpeed = cruiseWorld * Math.sqrt(f) * 0.92
        p.braking = THREE.MathUtils.lerp(p.braking, 1 - f * 0.72, 1 - Math.exp(-dt * 8))
        if (distRemaining < 0.28) {
          p.u = 1
          p.dwellTimer = 2.2
          p.speedWorld = 0
          desiredSpeed = 0
          p.braking = 1
        }
      } else {
        p.braking = THREE.MathUtils.lerp(p.braking, 0, 1 - Math.exp(-dt * 6))
      }

      const prevSpeed = p.speedWorld
      p.speedWorld = THREE.MathUtils.lerp(p.speedWorld, desiredSpeed, 1 - Math.exp(-dt * (desiredSpeed < prevSpeed ? 4.8 : 2.8)))
      if (desiredSpeed === 0 && p.speedWorld < 0.05) p.speedWorld = 0
      const accelHint = (p.speedWorld - prevSpeed) / Math.max(dt, 0.001)

      const deltaDist = p.speedWorld * dt
      p.travelDist += deltaDist
      p.u = Math.min(1, p.u + deltaDist / p.leg.length)

      const tNow = Math.max(0.0001, Math.min(0.9999, p.u))
      const tAhead = Math.min(0.9999, tNow + Math.min(0.06, 2.2 / p.leg.length))
      p.leg.path.getPointAt(tNow, math.pos)
      p.leg.path.getTangentAt(tNow, math.tanNow)
      p.leg.path.getTangentAt(tAhead, math.tanAhead)

      const yawNow = Math.atan2(math.tanNow.x, math.tanNow.z)
      const yawAhead = Math.atan2(math.tanAhead.x, math.tanAhead.z)
      let yawDiff = yawAhead - yawNow
      if (yawDiff > Math.PI) yawDiff -= Math.PI * 2
      if (yawDiff < -Math.PI) yawDiff += Math.PI * 2

      // Right-hand curb lane offset (0.9m off centerline on 4.2m wide straight avenues!)
      const rightX = -math.tanNow.z
      const rightZ = math.tanNow.x
      const laneOffset = 0.85

      root.position.set(math.pos.x + rightX * laneOffset, ROAD_Y, math.pos.z + rightZ * laneOffset)
      math.lookTarget.copy(root.position).add(math.tanNow)
      math.mat.lookAt(root.position, math.lookTarget, math.up)
      root.quaternion.setFromRotationMatrix(matFix(math.mat))

      p.wheelAngle -= deltaDist / WHEEL_RADIUS
      for (let i = 0; i < 4; i++) {
        const w = wheelRefs[i].current
        if (w) w.rotation.x = p.wheelAngle
      }

      const targetSteer = THREE.MathUtils.clamp(yawDiff * 1.4, -0.38, 0.38)
      p.steerAngle = THREE.MathUtils.lerp(p.steerAngle, targetSteer, 1 - Math.exp(-dt * 8))
      if (flSteerRef.current) flSteerRef.current.rotation.y = p.steerAngle
      if (frSteerRef.current) frSteerRef.current.rotation.y = p.steerAngle

      const targetPitch = THREE.MathUtils.clamp(-accelHint * 0.012 + p.braking * 0.02, -0.04, 0.045)
      const targetRoll = THREE.MathUtils.clamp(-yawDiff * (p.speedWorld * 0.05), -0.05, 0.05)
      const suspAlpha = 1 - Math.exp(-dt * 7.5)
      p.pitch = THREE.MathUtils.lerp(p.pitch, targetPitch, suspAlpha)
      p.roll = THREE.MathUtils.lerp(p.roll, targetRoll, suspAlpha)
      body.rotation.x = p.pitch
      body.rotation.z = p.roll
      body.position.y = p.speedWorld > 0.15 ? Math.sin(p.travelDist * 5.6) * 0.01 : 0

      const doorTarget = p.dwellTimer > 0.15 ? 1 : 0
      p.doorOpen = THREE.MathUtils.lerp(p.doorOpen, doorTarget, 1 - Math.exp(-dt * 7))
      if (doorFrontRef.current) doorFrontRef.current.position.z = -0.17 - p.doorOpen * 0.24
      if (doorRearRef.current) doorRearRef.current.position.z = 0.19 + p.doorOpen * 0.24

      assets.brakeMat.emissiveIntensity = 0.36 + p.braking * 2.5
      assets.hazardMat.emissiveIntensity =
        p.dwellTimer > 0 ? 0.25 + ((Math.sin(state.clock.getElapsedTime() * 8.5) + 1) * 0.5) * 1.65 : 0
      assets.coneMat.opacity = THREE.MathUtils.lerp(assets.coneMat.opacity, p.dwellTimer > 0 ? 0.05 : 0.28, 1 - Math.exp(-dt * 5))

      const speedNorm = THREE.MathUtils.clamp(p.speedWorld / 4.6, 0, 1.3)
      const trailScaleY = 0.2 + speedNorm * 1.1
      assets.trailMat.opacity = THREE.MathUtils.lerp(assets.trailMat.opacity, p.dwellTimer > 0 ? 0 : speedNorm * 0.2, 1 - Math.exp(-dt * 7))
      if (trailLeftRef.current) { trailLeftRef.current.scale.y = trailScaleY; trailLeftRef.current.position.z = 1.28 + trailScaleY * 0.5 }
      if (trailRightRef.current) { trailRightRef.current.scale.y = trailScaleY; trailRightRef.current.position.z = 1.28 + trailScaleY * 0.5 }

      const telem = shuttleTelemetryRef.current
      if (telem && telem[shuttleIndex]) {
        telem[shuttleIndex].stopId = p.dwellTimer > 0.1 ? p.leg.toStopId : p.leg.fromStopId
        telem[shuttleIndex].t = p.u
        telem[shuttleIndex].normSpeed = p.speedWorld / 4.6
        telem[shuttleIndex].isDwelling = p.dwellTimer > 0.1
        telem[shuttleIndex].activeRouteId = p.leg.routeId
        telem[shuttleIndex].worldX = root.position.x
        telem[shuttleIndex].worldZ = root.position.z
        telem[shuttleIndex].doorX = root.position.x + rightX * 0.72
        telem[shuttleIndex].doorZ = root.position.z + rightZ * 0.72
      }
    })

    return (
      <group ref={rootRef}>
        <mesh position={[0, 0.025, -2.15]} rotation={[-Math.PI / 2, 0, 0]} material={assets.coneMat}>
          <planeGeometry args={[1.38, 2.0]} />
        </mesh>
        <mesh ref={trailLeftRef} position={[-0.42, 0.44, 1.55]} rotation={[-Math.PI / 2, 0, 0]} material={assets.trailMat}>
          <planeGeometry args={[0.14, 1.0]} />
        </mesh>
        <mesh ref={trailRightRef} position={[0.42, 0.44, 1.55]} rotation={[-Math.PI / 2, 0, 0]} material={assets.trailMat}>
          <planeGeometry args={[0.14, 1.0]} />
        </mesh>

        <group ref={flSteerRef} position={[-TRACK_HALF_X, WHEEL_Y, FRONT_AXLE_Z]}>
          <WheelAssembly {...assets} spinRef={wheelRefs[0]} />
        </group>
        <group ref={frSteerRef} position={[TRACK_HALF_X, WHEEL_Y, FRONT_AXLE_Z]}>
          <WheelAssembly {...assets} spinRef={wheelRefs[1]} />
        </group>
        <group position={[-TRACK_HALF_X, WHEEL_Y, REAR_AXLE_Z]}>
          <WheelAssembly {...assets} spinRef={wheelRefs[2]} />
        </group>
        <group position={[TRACK_HALF_X, WHEEL_Y, REAR_AXLE_Z]}>
          <WheelAssembly {...assets} spinRef={wheelRefs[3]} />
        </group>

        <group ref={bodyRef}>
          <RoundedBox args={[1.08, 0.24, 2.42]} radius={0.07} position={[0, 0.32, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#1E293B" roughness={0.62} metalness={0.3} />
          </RoundedBox>
          <RoundedBox args={[1.14, 0.14, 0.2]} radius={0.05} position={[0, 0.24, -1.2]} castShadow>
            <meshStandardMaterial color="#0F172A" roughness={0.55} metalness={0.35} />
          </RoundedBox>
          <RoundedBox args={[1.14, 0.14, 0.2]} radius={0.05} position={[0, 0.24, 1.2]} castShadow>
            <meshStandardMaterial color="#0F172A" roughness={0.55} metalness={0.35} />
          </RoundedBox>
          <RoundedBox args={[1.1, 0.36, 2.42]} radius={0.1} position={[0, 0.54, 0]} material={assets.bodyPaintMat} castShadow receiveShadow />
          <mesh position={[-0.555, 0.54, 0]}>
            <boxGeometry args={[0.02, 0.11, 2.15]} />
            <meshStandardMaterial color={stripeColor} roughness={0.28} metalness={0.55} />
          </mesh>
          <mesh position={[0.555, 0.54, 0]}>
            <boxGeometry args={[0.02, 0.11, 2.15]} />
            <meshStandardMaterial color={stripeColor} roughness={0.28} metalness={0.55} />
          </mesh>
          <mesh position={[0, 0.44, 0]}>
            <boxGeometry args={[0.96, 0.04, 2.02]} />
            <meshStandardMaterial color="#475569" roughness={0.85} />
          </mesh>
          {[-0.62, -0.22, 0.18, 0.58, 0.92].map((sz) => (
            <React.Fragment key={sz}>
              <mesh position={[-0.31, 0.57, sz]}>
                <boxGeometry args={[0.24, 0.22, 0.22]} />
                <meshStandardMaterial color="#0F766E" roughness={0.85} />
              </mesh>
              <mesh position={[0.31, 0.57, sz]}>
                <boxGeometry args={[0.24, 0.22, 0.22]} />
                <meshStandardMaterial color="#0F766E" roughness={0.85} />
              </mesh>
            </React.Fragment>
          ))}
          <mesh position={[0, 0.96, 0]}>
            <boxGeometry args={[0.34, 0.03, 1.65]} />
            <meshStandardMaterial color="#FFE8B5" emissive="#FFE8B5" emissiveIntensity={0.95} roughness={0.2} />
          </mesh>
          {[[-0.51, 0.84, -1.04], [0.51, 0.84, -1.04], [-0.51, 0.84, 0.42], [0.51, 0.84, 0.42], [-0.51, 0.84, 1.06], [0.51, 0.84, 1.06]].map(([px, py, pz], idx) => (
            <mesh key={idx} position={[px, py, pz]} castShadow>
              <boxGeometry args={[0.07, 0.34, 0.09]} />
              <meshStandardMaterial color="#1E293B" roughness={0.45} />
            </mesh>
          ))}
          <mesh position={[0, 0.83, -0.02]} material={assets.glassMat}>
            <boxGeometry args={[1.04, 0.32, 2.18]} />
          </mesh>
          <mesh ref={doorFrontRef} position={[0.545, 0.64, -0.17]}>
            <boxGeometry args={[0.03, 0.6, 0.32]} />
            <meshPhysicalMaterial color="#224563" roughness={0.12} metalness={0.2} clearcoat={1} transparent opacity={0.72} />
          </mesh>
          <mesh ref={doorRearRef} position={[0.545, 0.64, 0.19]}>
            <boxGeometry args={[0.03, 0.6, 0.32]} />
            <meshPhysicalMaterial color="#224563" roughness={0.12} metalness={0.2} clearcoat={1} transparent opacity={0.72} />
          </mesh>
          <RoundedBox args={[1.1, 0.12, 2.38]} radius={0.05} position={[0, 1.03, 0]} material={assets.bodyPaintMat} castShadow receiveShadow />
          <mesh position={[0, 1.1, 1.14]} rotation={[0.25, 0, 0]} castShadow>
            <boxGeometry args={[1.02, 0.05, 0.18]} />
            <meshStandardMaterial color="#1E293B" roughness={0.4} metalness={0.45} />
          </mesh>
          <RoundedBox args={[0.74, 0.18, 1.38]} radius={0.07} position={[0, 1.16, 0.05]} castShadow>
            <meshStandardMaterial color="#E2E8F0" roughness={0.32} metalness={0.25} />
          </RoundedBox>
          <mesh position={[0, 1.255, 0.05]}>
            <boxGeometry args={[0.54, 0.02, 0.96]} />
            <meshStandardMaterial color={stripeColor} roughness={0.3} metalness={0.4} />
          </mesh>
          {[-0.28, -0.08, 0.12, 0.32].map((vz) => (
            <mesh key={vz} position={[0, 1.268, vz]}>
              <boxGeometry args={[0.42, 0.015, 0.06]} />
              <meshStandardMaterial color="#334155" roughness={0.6} />
            </mesh>
          ))}
          {[-1, 1].map((side) => (
            <group key={side} position={[side * 0.56, 0.78, -0.96]}>
              <mesh position={[side * 0.06, 0, 0]}>
                <boxGeometry args={[0.12, 0.03, 0.04]} />
                <meshStandardMaterial color="#1E293B" roughness={0.5} />
              </mesh>
              <RoundedBox args={[0.07, 0.11, 0.13]} radius={0.02} position={[side * 0.11, 0.02, 0.02]} castShadow>
                <meshStandardMaterial color="#0F172A" roughness={0.35} metalness={0.5} />
              </RoundedBox>
            </group>
          ))}
          <mesh position={[0, 0.99, -1.19]}>
            <planeGeometry args={[0.68, 0.11]} />
            <meshBasicMaterial map={assets.headsignTex} />
          </mesh>
          {[-0.36, 0.36].map((hx) => (
            <mesh key={hx} position={[hx, 0.44, -1.22]}>
              <boxGeometry args={[0.2, 0.08, 0.03]} />
              <meshStandardMaterial color="#FFFFFF" emissive="#F8FAFC" emissiveIntensity={2.0} toneMapped={false} />
            </mesh>
          ))}
          <mesh position={[-0.35, 0.44, 1.22]} material={assets.brakeMat}>
            <boxGeometry args={[0.24, 0.09, 0.03]} />
          </mesh>
          <mesh position={[0.35, 0.44, 1.22]} material={assets.brakeMat}>
            <boxGeometry args={[0.24, 0.09, 0.03]} />
          </mesh>
          {[-0.5, 0.5].map((ix) => (
            <mesh key={ix} position={[ix, 0.98, 0.01]} material={assets.hazardMat}>
              <boxGeometry args={[0.04, 0.045, 0.65]} />
            </mesh>
          ))}
        </group>

        <Html position={[0, 1.72, 0]} center distanceFactor={32} zIndexRange={[10, 0]} occlude={false}>
          <div
            className="pointer-events-none flex items-center gap-1 rounded-full border px-1.5 py-0.5 whitespace-nowrap shadow-[0_3px_10px_rgba(15,23,42,0.16)]"
            style={{
              backgroundColor: isLow ? 'rgba(255, 247, 237, 0.96)' : 'rgba(255, 255, 255, 0.94)',
              borderColor: isLow ? 'rgba(234, 88, 12, 0.5)' : 'rgba(15, 23, 42, 0.14)',
              willChange: 'transform',
            }}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${isLow ? 'animate-pulse-soft' : ''}`} style={{ backgroundColor: battColor }} />
            <span className="font-mono-tech text-[9px] font-semibold text-[#0F172A]">{shuttle.label}</span>
            <span className="font-mono-tech text-[9px] font-bold" style={{ color: battColor }}>{batteryRounded}%</span>
          </div>
        </Html>
      </group>
    )
  },
)
ElectricShuttle.displayName = 'ElectricShuttle'

function matFix(m: THREE.Matrix4) {
  return m
}
