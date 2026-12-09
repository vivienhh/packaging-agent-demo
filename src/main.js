import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import './style.css'

document.querySelector('#app').innerHTML = `
<header>
  <div>
    <small>PACKAGING RESEARCH LAB</small>
    <h1>Packaging Agent</h1>
    <p>Parametric Geometry & Material Intelligence</p>
  </div>
  <span>Research Prototype · V0.2</span>
</header>

<main>
  <aside class="card">
    <small>01 / PARAMETERS</small>
    <h2>Structure Settings</h2>
    <label>Structure Type</label>
    <select id="structure">
      <option value="BOX_001">Straight Tuck End</option>
      <option value="BOX_002" selected>Reverse Tuck End</option>
      <option value="BOX_012">Regular Slotted Container</option>
    </select>
    <p class="muted" id="structureLabel">BOX_002 · 反向插舌盒</p>

    <label>Geometry Sample</label>
    <select id="sample">
      <option value="BOX_002_V001">V001 · 80 × 60 × 120</option>
      <option value="BOX_002_V002">V002 · 80 × 60 × 150</option>
      <option value="BOX_002_V003">V003 · 100 × 70 × 160</option>
    </select>

    <label>Dimensions (mm)</label>
    <div class="dimensions">
      <div>L<strong id="dimL">—</strong></div>
      <div>W<strong id="dimW">—</strong></div>
      <div>H<strong id="dimH">—</strong></div>
    </div>

    <label>Paperboard Color</label>
    <input type="color" id="paperColor" value="#ded0b2">

    <label>Geometry Information</label>
    <div id="geometryInfo"></div>

    <div class="notice">
      Concept geometry only.<br>
      Physical validation pending.
    </div>
  </aside>

  <section class="workspace">
    <div class="views">
      <article class="card">
        <small>02 / DIELINE</small>
        <h2>2D Parametric Dieline</h2>
        <div class="stage">
          <img id="dieline" alt="Packaging dieline">
        </div>
        <p class="legend">
          <span class="red">━ Cutting</span>
          <span class="blue">┄ Creasing</span>
        </p>
      </article>

      <article class="card">
        <small>03 / SIMULATION</small>
        <h2>3D Folding Preview</h2>
        <div id="viewer"></div>
        <p class="legend">Drag to rotate · Scroll to zoom</p>
      </article>
    </div>

    <article class="card">
      <div class="fold-title">
        <h2>Folding Progress</h2>
        <strong id="foldValue">0%</strong>
      </div>
      <input type="range" id="fold" min="0" max="100" value="0">
      <div class="range-labels">
        <span>Flat dieline</span>
        <span>Folding</span>
        <span>Closed target</span>
      </div>
      <div class="buttons">
        <button id="play">Play Folding</button>
        <button id="reset">Reset</button>
      </div>
    </article>

    <article class="card">
      <small>04 / MATERIAL EFFICIENCY</small>
      <h2>Material Optimization</h2>
      <div class="metrics">
        <div><small id="materialLabelA">M001 · 300 gsm</small><strong id="massA">—</strong></div>
        <div><small id="materialLabelB">M004 · 255 gsm</small><strong id="massB">—</strong></div>
        <div><small>Theoretical reduction</small><strong id="reduction">15%</strong></div>
        <div><small>Saving / 10,000 units</small><strong id="saving">—</strong></div>
      </div>
      <p class="muted">
        Net paperboard mass only. Production waste,
        thickness compensation and supplier validation excluded.
      </p>
    </article>
  </section>
</main>
`

const $ = id => document.getElementById(id)
const container = $('viewer')

const catalog = {
  BOX_001: {
    name: 'Straight Tuck End',
    zh: '正向插舌盒',
    sizes: [
      [80,60,120],
      [80,60,150],
      [100,70,160]
    ]
  },
  BOX_002: {
    name: 'Reverse Tuck End',
    zh: '反向插舌盒',
    sizes: [
      [80,60,120],
      [80,60,150],
      [100,70,160]
    ]
  },
  BOX_012: {
    name: 'Regular Slotted Container',
    zh: '标准瓦楞运输箱',
    sizes: [
      [200,150,150],
      [300,200,200],
      [400,300,250]
    ]
  }
}

function updateSamples(boxId) {
  const item = catalog[boxId]

  $('structureLabel').textContent =
    boxId + ' · ' + item.zh

  $('sample').innerHTML = item.sizes.map((size,i) => {
    const version = 'V' + String(i+1).padStart(3,'0')
    return `<option value="${boxId}_${version}">
      ${version} · ${size.join(' × ')}
    </option>`
  }).join('')
}


const scene = new THREE.Scene()
scene.background = new THREE.Color('#edf1ee')

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 5000)
camera.position.set(400, 300, 500)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
container.appendChild(renderer.domElement)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true

scene.add(new THREE.HemisphereLight(0xffffff, 0x77705f, 2.2))

const light = new THREE.DirectionalLight(0xffffff, 2.5)
light.position.set(300, 500, 400)
scene.add(light)

const material = new THREE.MeshStandardMaterial({
  color: '#ded0b2',
  side: THREE.DoubleSide,
  roughness: 0.85
})

const edgeMaterial = new THREE.LineBasicMaterial({
  color: 0x82755e
})

let model = null
let hinges = []
let playing = false
let progress = 0
let loadToken = 0

function toVector(point) {
  return new THREE.Vector3(point[0], -point[1], 0)
}

function createPanel(panel, origin) {
  const shape = new THREE.Shape()

  panel.vertices.forEach((p, i) => {
    const v = toVector(p).sub(origin)
    if (i === 0) shape.moveTo(v.x, v.y)
    else shape.lineTo(v.x, v.y)
  })

  shape.closePath()

  const geometry = new THREE.ShapeGeometry(shape)
  const mesh = new THREE.Mesh(geometry, material)

  mesh.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    edgeMaterial
  ))

  mesh.name = panel.panel_id
  return mesh
}

function buildModel(data) {
  if (model) {
    scene.remove(model)
    model.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose()
    })
  }

  hinges = []
  model = new THREE.Group()
  scene.add(model)

  const panels = new Map(
    data.panels.map(p => [p.panel_id, p])
  )

  const visited = new Set()

  const angles = {
    SIDE_A: 90,
    BACK: 90,
    SIDE_B: 90,
    GLUE_TAB: -90,
    TOP_PANEL: -90,
    TOP_TUCK: -90,
    TOP_DUST_A: -90,
    TOP_DUST_B: -90,
    BOTTOM_PANEL: 90,
    BOTTOM_TUCK: 90,
    BOTTOM_DUST_A: 90,
    BOTTOM_DUST_B: 90
  }

  function stageFor(id) {
    if (id.includes('_FLAP_')) {
      return id.endsWith('SIDE_A') ||
             id.endsWith('SIDE_B')
        ? [0.5, 0.75]
        : [0.75, 1]
    }

    if (['SIDE_A','BACK','SIDE_B','GLUE_TAB'].includes(id))
      return [0, 0.5]

    if (id.includes('DUST'))
      return [0.5, 0.7]

    if (id.includes('PANEL'))
      return [0.7, 0.9]

    return [0.7, 1]
  }

  function visit(id, parent, origin) {
    visited.add(id)
    parent.add(createPanel(panels.get(id), origin))

    for (const edge of data.crease_lines) {
      if (!edge.panel_ids.includes(id)) continue

      const child = edge.panel_ids.find(p => p !== id)
      if (visited.has(child)) continue

      const start = toVector(edge.start)
      const end = toVector(edge.end)
      const axis = end.clone().sub(start).normalize()

      if (Math.abs(axis.y) > Math.abs(axis.x)) {
        if (axis.y < 0) axis.negate()
      } else {
        if (axis.x < 0) axis.negate()
      }

      const pivot = new THREE.Group()
      pivot.position.copy(start.clone().sub(origin))
      parent.add(pivot)

      const [begin, finish] = stageFor(child)

      let foldAngle =
        data.fold_angles?.[child] ?? angles[child] ?? 0

      if (data.box_id === 'BOX_012') {
        if (child.startsWith('TOP_FLAP_')) foldAngle = -90
        if (child.startsWith('BOTTOM_FLAP_')) foldAngle = 90
      }

      hinges.push({
        pivot,
        axis,
        angle: THREE.MathUtils.degToRad(foldAngle),
        begin,
        finish
      })

      visit(child, pivot, start)
    }
  }

  visit(
    'FRONT',
    model,
    toVector(panels.get('FRONT').vertices[0])
  )

  if (visited.size !== panels.size)
    throw new Error('Disconnected panel graph')

  if (hinges.length !== panels.size - 1)
    throw new Error('Unexpected hinge count')

  setFold(0)

  const bounds = new THREE.Box3().setFromObject(model)
  const center = bounds.getCenter(new THREE.Vector3())
  model.position.sub(center)

  const size = bounds.getSize(new THREE.Vector3())
  const scale = Math.max(size.x, size.y, size.z)

  camera.position.set(scale * 0.9, scale * 0.65, scale * 1.8)
  controls.target.set(0, 0, 0)
  controls.update()

  console.log('Geometry loaded:', visited.size, 'panels,', hinges.length, 'hinges')
}

function setFold(value) {
  progress = Number(value)

  for (const hinge of hinges) {
    const t = THREE.MathUtils.clamp(
      (progress / 100 - hinge.begin) /
      (hinge.finish - hinge.begin),
      0, 1
    )

    hinge.pivot.quaternion.setFromAxisAngle(
      hinge.axis,
      hinge.angle * t
    )
  }

  if (model) {
    model.updateMatrixWorld(true)
    const center = new THREE.Box3()
      .setFromObject(model)
      .getCenter(new THREE.Vector3())
    model.position.sub(center)
  }

  if (model) {
    model.updateMatrixWorld(true)

    const sphere = new THREE.Box3()
      .setFromObject(model)
      .getBoundingSphere(new THREE.Sphere())

    const vfov = THREE.MathUtils.degToRad(camera.fov)
    const hfov = 2 * Math.atan(
      Math.tan(vfov / 2) * camera.aspect
    )

    const fov = Math.min(vfov, hfov)
    const distance = sphere.radius /
      Math.sin(fov / 2) * 1.2

    const direction = camera.position.clone()
      .sub(controls.target).normalize()

    camera.position.copy(
      controls.target.clone()
        .addScaledVector(direction, distance)
    )

    controls.update()
  }

  $('fold').value = progress
  $('foldValue').textContent = Math.round(progress) + '%'
}

async function loadSample(id) {
  const token = ++loadToken
  playing = false
  $('play').textContent = 'Play Folding'

  const base = `${import.meta.env.BASE_URL}geometry/${id}`
  const response = await fetch(`${base}/geometry.json`)

  if (!response.ok)
    throw new Error('Geometry file not found')

  const data = await response.json()
  if (token !== loadToken) return

  buildModel(data)

  $('dieline').src = `${base}/dieline.svg`

  const { L, W, H } = data.dimensions
  $('dimL').textContent = L
  $('dimW').textContent = W
  $('dimH').textContent = H

  $('geometryInfo').innerHTML = `
    <div>Panels <b>${data.panels.length}</b></div>
    <div>Cut edges <b>${data.cut_lines.length}</b></div>
    <div>Hinges <b>${data.crease_lines.length}</b></div>
    <div>Net area <b>${data.net_area_cm2} cm²</b></div>
  `

  const isCorrugated = id.startsWith('BOX_012')

  $('materialLabelA').textContent = isCorrugated
    ? 'Corrugated board baseline'
    : 'M001 · 300 gsm'

  $('materialLabelB').textContent = isCorrugated
    ? 'Corrugated board candidate'
    : 'M004 · 255 gsm'

  $('reduction').textContent =
    isCorrugated ? 'N/A' : '15%'

  if (isCorrugated) {
    $('massA').textContent = 'Pending'
    $('massB').textContent = 'Pending'
    $('saving').textContent = 'N/A'
    return
  }

  const area = data.net_area_cm2 / 10000
  const massA = area * 300
  const massB = area * 255

  $('massA').textContent = massA.toFixed(2) + ' g'
  $('massB').textContent = massB.toFixed(2) + ' g'
  $('saving').textContent = ((massA - massB) * 10).toFixed(2) + ' kg'
}

function reportError(error) {
  console.error(error)
  $('geometryInfo').textContent = 'Error: ' + error.message
}

$('structure').addEventListener('change', e => {
  updateSamples(e.target.value)
  loadSample($('sample').value).catch(reportError)
})

$('sample').addEventListener('change', e => {
  loadSample(e.target.value).catch(reportError)
})

$('fold').addEventListener('input', e => {
  playing = false
  $('play').textContent = 'Play Folding'
  setFold(e.target.value)
})

$('paperColor').addEventListener('input', e => {
  material.color.set(e.target.value)
})

$('reset').addEventListener('click', () => {
  playing = false
  $('play').textContent = 'Play Folding'
  setFold(0)
})

$('play').addEventListener('click', () => {
  if (playing) {
    playing = false
    $('play').textContent = 'Play Folding'
    return
  }

  if (progress >= 100) setFold(0)

  playing = true
  $('play').textContent = 'Pause'
})

function resize() {
  const w = container.clientWidth
  const h = container.clientHeight
  if (!w || !h) return

  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h)
}

new ResizeObserver(resize).observe(container)

let previousTime = performance.now()

renderer.setAnimationLoop(time => {
  const delta = Math.min(
    Math.max((time - previousTime) / 1000, 0),
    0.1
  )

  previousTime = time

  if (playing) {
    setFold(Math.min(100, progress + delta * 20))

    if (progress >= 100) {
      playing = false
      $('play').textContent = 'Play Folding'
    }
  }

  controls.update()
  renderer.render(scene, camera)
})

resize()
loadSample('BOX_002_V001').catch(reportError)
