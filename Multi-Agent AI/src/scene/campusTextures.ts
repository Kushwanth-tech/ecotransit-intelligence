import * as THREE from 'three'

export interface CampusTextureSet {
  skyMap: THREE.CanvasTexture
  grassMap: THREE.CanvasTexture
  grassRoughnessMap: THREE.CanvasTexture
  asphaltMap: THREE.CanvasTexture
  asphaltRoughnessMap: THREE.CanvasTexture
  asphaltBumpMap: THREE.CanvasTexture
  plazaMap: THREE.CanvasTexture
  plazaBumpMap: THREE.CanvasTexture
  academicFacadeMap: THREE.CanvasTexture
  academicFacadeBumpMap: THREE.CanvasTexture
  academicFacadeRoughnessMap: THREE.CanvasTexture
  hostelFacadeMap: THREE.CanvasTexture
  hostelFacadeBumpMap: THREE.CanvasTexture
  hostelFacadeRoughnessMap: THREE.CanvasTexture
  waterBumpMap: THREE.CanvasTexture
  dispose: () => void
}

function hash2D(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function configureRepeat(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
) {
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 4
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace
  }
  tex.needsUpdate = true
  return tex
}

function createCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  return { canvas, ctx }
}

/** Bright crisp afternoon-daylight sky gradient (#D9ECFA zenith -> #F7FAFC warm horizon) */
function makeSkyTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(32, 256)
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0.0, '#CBE4F7')
  grad.addColorStop(0.28, '#D9ECFA')
  grad.addColorStop(0.5, '#EBF4FA')
  grad.addColorStop(0.6, '#F7FAFC')
  grad.addColorStop(1.0, '#EBF1F5')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 32, 256)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** Richer satellite-style varied grass terrain with olive/meadow patches & subtle mowing grid */
function makeGrassTextures() {
  const size = 512
  const albedo = createCanvas(size, size)
  const rough = createCanvas(size, size)

  // Muted realistic southern-India turf base (never neon plastic green)
  albedo.ctx.fillStyle = '#6A8357'
  albedo.ctx.fillRect(0, 0, size, size)

  // Subtle architectural / satellite mowing & drainage grid hint
  albedo.ctx.fillStyle = 'rgba(255, 255, 255, 0.035)'
  for (let i = 0; i < size; i += 64) {
    albedo.ctx.fillRect(i, 0, 32, size)
  }

  // Soft organic turf, dry earth, and shade patches wrapped tileably
  for (let i = 0; i < 88; i++) {
    const x = hash2D(i, 1.3) * size
    const y = hash2D(i, 5.7) * size
    const r = 24 + hash2D(i, 9.1) * 76
    const shade = hash2D(i, 13.4)
    const color =
      shade < 0.3
        ? 'rgba(78, 104, 62, 0.28)'
        : shade < 0.62
          ? 'rgba(118, 138, 86, 0.24)'
          : shade < 0.84
            ? 'rgba(138, 134, 96, 0.14)' // subtle dry grass patch
            : 'rgba(66, 88, 54, 0.26)'
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        albedo.ctx.fillStyle = color
        albedo.ctx.beginPath()
        albedo.ctx.arc(x + ox * size, y + oy * size, r, 0, Math.PI * 2)
        albedo.ctx.fill()
      }
    }
  }

  // Fine organic blade noise
  for (let i = 0; i < 12000; i++) {
    const x = Math.floor(hash2D(i, 2.1) * size)
    const y = Math.floor(hash2D(i, 7.9) * size)
    const n = hash2D(i, 17.3)
    albedo.ctx.fillStyle =
      n > 0.66
        ? 'rgba(148, 166, 106, 0.22)'
        : n < 0.33
          ? 'rgba(54, 76, 46, 0.22)'
          : 'rgba(104, 122, 78, 0.18)'
    albedo.ctx.fillRect(x, y, 2, 2 + Math.floor(n * 2))
  }

  rough.ctx.fillStyle = 'rgb(245, 245, 245)' // matte 0.96
  rough.ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 3600; i++) {
    const x = Math.floor(hash2D(i, 4.4) * size)
    const y = Math.floor(hash2D(i, 8.8) * size)
    const v = 230 + Math.floor(hash2D(i, 15.2) * 24)
    rough.ctx.fillStyle = `rgb(${v},${v},${v})`
    rough.ctx.fillRect(x, y, 4, 4)
  }

  return {
    grassMap: configureRepeat(new THREE.CanvasTexture(albedo.canvas), 20, 20, true),
    grassRoughnessMap: configureRepeat(new THREE.CanvasTexture(rough.canvas), 20, 20, false),
  }
}

/** Grainy weathered asphalt PBR maps (roughness 0.82-0.92) */
function makeAsphaltTextures() {
  const size = 256
  const albedo = createCanvas(size, size)
  const rough = createCanvas(size, size)
  const bump = createCanvas(size, size)

  albedo.ctx.fillStyle = '#3B434D'
  albedo.ctx.fillRect(0, 0, size, size)

  // Roughness base (~0.87 => 222)
  rough.ctx.fillStyle = 'rgb(222, 222, 222)'
  rough.ctx.fillRect(0, 0, size, size)

  bump.ctx.fillStyle = 'rgb(128, 128, 128)'
  bump.ctx.fillRect(0, 0, size, size)

  // Mineral aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(hash2D(i, 3.3) * size)
    const y = Math.floor(hash2D(i, 6.1) * size)
    const n = hash2D(i, 11.9)
    const c = 48 + Math.floor(n * 38)
    albedo.ctx.fillStyle = `rgba(${c}, ${c + 4}, ${c + 9}, 0.55)`
    albedo.ctx.fillRect(x, y, 2, 2)

    const rv = 208 + Math.floor(n * 28) // 0.82 - 0.93
    rough.ctx.fillStyle = `rgb(${rv},${rv},${rv})`
    rough.ctx.fillRect(x, y, 2, 2)

    const bv = 96 + Math.floor(n * 64)
    bump.ctx.fillStyle = `rgb(${bv},${bv},${bv})`
    bump.ctx.fillRect(x, y, 2, 2)
  }

  // Subtle edge wear darkening near road shoulders (v near 0 and 1)
  const shoulderTop = albedo.ctx.createLinearGradient(0, 0, 0, 44)
  shoulderTop.addColorStop(0, 'rgba(28, 30, 32, 0.42)')
  shoulderTop.addColorStop(1, 'rgba(28, 30, 32, 0)')
  albedo.ctx.fillStyle = shoulderTop
  albedo.ctx.fillRect(0, 0, size, 44)
  const shoulderBot = albedo.ctx.createLinearGradient(0, size - 44, 0, size)
  shoulderBot.addColorStop(0, 'rgba(28, 30, 32, 0)')
  shoulderBot.addColorStop(1, 'rgba(28, 30, 32, 0.42)')
  albedo.ctx.fillStyle = shoulderBot
  albedo.ctx.fillRect(0, size - 44, size, 44)

  // Rougher edge dirt along gutters
  rough.ctx.fillStyle = 'rgba(246, 246, 246, 0.65)'
  rough.ctx.fillRect(0, 0, size, 26)
  rough.ctx.fillRect(0, size - 26, size, 26)

  return {
    asphaltMap: configureRepeat(new THREE.CanvasTexture(albedo.canvas), 16, 1, true),
    asphaltRoughnessMap: configureRepeat(new THREE.CanvasTexture(rough.canvas), 16, 1, false),
    asphaltBumpMap: configureRepeat(new THREE.CanvasTexture(bump.canvas), 16, 1, false),
  }
}

/** Warm architectural stone/concrete pavers for plazas & walkways */
function makePlazaTextures() {
  const size = 256
  const albedo = createCanvas(size, size)
  const bump = createCanvas(size, size)

  albedo.ctx.fillStyle = '#D5D2CA'
  albedo.ctx.fillRect(0, 0, size, size)
  bump.ctx.fillStyle = 'rgb(150, 150, 150)'
  bump.ctx.fillRect(0, 0, size, size)

  const tiles = 8
  const step = size / tiles
  for (let gx = 0; gx < tiles; gx++) {
    for (let gy = 0; gy < tiles; gy++) {
      const n = hash2D(gx + 1, gy + 2)
      const base = 206 + Math.floor((n - 0.5) * 18)
      albedo.ctx.fillStyle = `rgb(${base + 4}, ${base + 2}, ${base - 4})`
      albedo.ctx.fillRect(gx * step + 1, gy * step + 1, step - 2, step - 2)
    }
  }

  // Crisp subtle expansion joints
  albedo.ctx.strokeStyle = 'rgba(100, 108, 118, 0.34)'
  albedo.ctx.lineWidth = 2
  bump.ctx.strokeStyle = 'rgb(70, 70, 70)'
  bump.ctx.lineWidth = 2
  for (let g = 0; g <= tiles; g++) {
    const pos = g * step
    albedo.ctx.beginPath()
    albedo.ctx.moveTo(pos, 0)
    albedo.ctx.lineTo(pos, size)
    albedo.ctx.moveTo(0, pos)
    albedo.ctx.lineTo(size, pos)
    albedo.ctx.stroke()

    bump.ctx.beginPath()
    bump.ctx.moveTo(pos, 0)
    bump.ctx.lineTo(pos, size)
    bump.ctx.moveTo(0, pos)
    bump.ctx.lineTo(size, pos)
    bump.ctx.stroke()
  }

  // Fine stone grain
  for (let i = 0; i < 1600; i++) {
    const x = Math.floor(hash2D(i, 12.2) * size)
    const y = Math.floor(hash2D(i, 19.7) * size)
    albedo.ctx.fillStyle =
      hash2D(i, 2.5) > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(80,85,90,0.10)'
    albedo.ctx.fillRect(x, y, 2, 2)
  }

  return {
    plazaMap: configureRepeat(new THREE.CanvasTexture(albedo.canvas), 3, 3, true),
    plazaBumpMap: configureRepeat(new THREE.CanvasTexture(bump.canvas), 3, 3, false),
  }
}

/** Architectural stucco/concrete facade with recessed reflective window grid */
function makeFacadeTextures(
  wallBase: string,
  bandColor: string,
  glassTint: string,
  cols: number,
  rows: number,
  repeatX: number,
  repeatY: number,
) {
  const size = 256
  const albedo = createCanvas(size, size)
  const bump = createCanvas(size, size)
  const rough = createCanvas(size, size)

  // Matte wall base
  albedo.ctx.fillStyle = wallBase
  albedo.ctx.fillRect(0, 0, size, size)
  bump.ctx.fillStyle = 'rgb(205, 205, 205)'
  bump.ctx.fillRect(0, 0, size, size)
  rough.ctx.fillStyle = 'rgb(218, 218, 218)' // ~0.85 stucco
  rough.ctx.fillRect(0, 0, size, size)

  // Subtle stucco grain
  for (let i = 0; i < 2000; i++) {
    const x = Math.floor(hash2D(i, 5.1) * size)
    const y = Math.floor(hash2D(i, 9.8) * size)
    albedo.ctx.fillStyle =
      hash2D(i, 14.2) > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.05)'
    albedo.ctx.fillRect(x, y, 2, 2)
  }

  const cw = size / cols
  const rh = size / rows

  for (let r = 0; r < rows; r++) {
    // Architectural floor slab / spandrel band
    albedo.ctx.fillStyle = bandColor
    albedo.ctx.fillRect(0, r * rh, size, 5)
    bump.ctx.fillStyle = 'rgb(235, 235, 235)'
    bump.ctx.fillRect(0, r * rh, size, 5)

    for (let c = 0; c < cols; c++) {
      const wx = c * cw + cw * 0.16
      const wy = r * rh + rh * 0.22
      const ww = cw * 0.68
      const wh = rh * 0.56

      // Subtle window frame recess
      albedo.ctx.fillStyle = '#556372'
      albedo.ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4)

      // Glass pane with slight vertical sky reflection gradient
      const wg = albedo.ctx.createLinearGradient(0, wy, 0, wy + wh)
      wg.addColorStop(0, glassTint)
      wg.addColorStop(0.55, '#5E88A6')
      wg.addColorStop(1, '#31516B')
      albedo.ctx.fillStyle = wg
      albedo.ctx.fillRect(wx, wy, ww, wh)

      // Center vertical mullion
      albedo.ctx.fillStyle = '#D6DCE3'
      albedo.ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh)

      // Bump recess (darker = deeper)
      bump.ctx.fillStyle = 'rgb(55, 55, 55)'
      bump.ctx.fillRect(wx, wy, ww, wh)

      // Low roughness (~0.10 => 26) for reflective architectural glass
      rough.ctx.fillStyle = 'rgb(26, 26, 26)'
      rough.ctx.fillRect(wx, wy, ww, wh)
    }
  }

  return {
    map: configureRepeat(new THREE.CanvasTexture(albedo.canvas), repeatX, repeatY, true),
    bumpMap: configureRepeat(new THREE.CanvasTexture(bump.canvas), repeatX, repeatY, false),
    roughnessMap: configureRepeat(new THREE.CanvasTexture(rough.canvas), repeatX, repeatY, false),
  }
}

/** Subtle concentric water ripple bump map for Gajendra Circle fountain */
function makeWaterBumpTexture(): THREE.CanvasTexture {
  const size = 256
  const { canvas, ctx } = createCanvas(size, size)
  ctx.fillStyle = 'rgb(128,128,128)'
  ctx.fillRect(0, 0, size, size)
  const cx = size / 2
  const cy = size / 2
  for (let r = 8; r < size / 2; r += 9) {
    ctx.strokeStyle = 'rgba(205, 205, 205, 0.42)'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()

    ctx.strokeStyle = 'rgba(70, 70, 70, 0.32)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, r + 3, 0, Math.PI * 2)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

export function createCampusTextures(): CampusTextureSet {
  const skyMap = makeSkyTexture()
  const { grassMap, grassRoughnessMap } = makeGrassTextures()
  const { asphaltMap, asphaltRoughnessMap, asphaltBumpMap } = makeAsphaltTextures()
  const { plazaMap, plazaBumpMap } = makePlazaTextures()
  const academic = makeFacadeTextures('#E9E4D9', '#D6D0C2', '#8FC1DF', 4, 3, 2, 1)
  const hostel = makeFacadeTextures('#DEC8B5', '#CBB09A', '#7FB1D3', 4, 4, 1.5, 1)
  const waterBumpMap = makeWaterBumpTexture()

  const all: THREE.Texture[] = [
    skyMap,
    grassMap,
    grassRoughnessMap,
    asphaltMap,
    asphaltRoughnessMap,
    asphaltBumpMap,
    plazaMap,
    plazaBumpMap,
    academic.map,
    academic.bumpMap,
    academic.roughnessMap,
    hostel.map,
    hostel.bumpMap,
    hostel.roughnessMap,
    waterBumpMap,
  ]

  return {
    skyMap,
    grassMap,
    grassRoughnessMap,
    asphaltMap,
    asphaltRoughnessMap,
    asphaltBumpMap,
    plazaMap,
    plazaBumpMap,
    academicFacadeMap: academic.map,
    academicFacadeBumpMap: academic.bumpMap,
    academicFacadeRoughnessMap: academic.roughnessMap,
    hostelFacadeMap: hostel.map,
    hostelFacadeBumpMap: hostel.bumpMap,
    hostelFacadeRoughnessMap: hostel.roughnessMap,
    waterBumpMap,
    dispose: () => {
      all.forEach((t) => t.dispose())
    },
  }
}
