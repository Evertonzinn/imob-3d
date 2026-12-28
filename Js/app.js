import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { carregarCidade } from './cidade.js';
import { configurarCrescimento } from './crescimento.js';
import { configurarNoite } from './noite.js';
import { configurarTour } from './tour.js';
import { configurarImoveis } from './imoveis.js';
import { criarPredioDaFoto } from './predio-destaque.js'; // <--- NOVO

const container = document.getElementById('canvas-container');
const contadorEl = document.getElementById('contador-predios');
const btnPlay = document.getElementById('btn-play');
const btnRepetir = document.getElementById('btn-repetir');
const btnNoite = document.getElementById('btn-noite');
const btnTour = document.getElementById('btn-tour');
const btnGravar = document.getElementById('btn-gravar');
const legendaEl = document.getElementById('tour-legenda');
const labelsContainer = document.getElementById('imoveis-labels');
const cardEl = document.getElementById('imovel-card');
const filtroSelect = document.getElementById('filtro-preco');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdbeafe);
scene.fog = new THREE.Fog(0xdbeafe, 1200, 4200);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, 10000);
camera.position.set(700, 520, 850);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI / 2.05;
controls.minDistance = 40;
controls.maxDistance = 3500;

// Luz de dia suave
const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.9);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff7ed, 1.1);
sunLight.position.set(600, 900, 400);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 100;
sunLight.shadow.camera.far = 3500;
const d = 1500;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

let crescimento = null;
let noite = null;
let tour = null;
let imoveis = null;
const clock = new THREE.Clock();

carregarCidade(scene)
  .then(async ({ predios, grupoRuas, project, getElevacao }) => { // <--- getElevacao adicionado aqui
    btnRepetir.disabled = false;
    crescimento = configurarCrescimento({
      predios,
      grupoRuas,
      contadorEl,
      btnPlay,
      btnRepetir
    });

    btnNoite.disabled = false;
    noite = configurarNoite({
      scene,
      predios,
      grupoRuas,
      hemiLight,
      sunLight,
      btnNoite
    });

    btnTour.disabled = false;
    btnGravar.disabled = false;
    tour = configurarTour({
      camera,
      controls,
      renderer,
      grupoRuas,
      btnTour,
      btnGravar,
      legendaEl
    });

    filtroSelect.disabled = false;
    imoveis = await configurarImoveis({
      camera,
      controls,
      predios,
      project,
      labelsContainer,
      cardEl,
      filtroSelect
    });

    // <--- NOVO: Prédio 3D montado a partir da foto
    const [px, py] = project([-51.0875, -29.5835]); // ajuste para o lng/lat exato do prédio
    const pz = -py;
    const baseY = getElevacao ? getElevacao(px, pz) : 0;

    const predioReal = criarPredioDaFoto();
    predioReal.position.set(px, baseY, pz);
    predioReal.rotation.y = 0.35; // ajuste o ângulo para alinhar com a rua
    scene.add(predioReal);
  })
  .catch((err) => {
    console.error(err);
    contadorEl.textContent = 'Erro ao carregar dados';
  });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  if (crescimento) crescimento.atualizar(delta);
  if (noite) noite.atualizar(delta);
  if (tour) tour.atualizar(delta);
  if (imoveis) imoveis.atualizar(delta);
  controls.update();
  renderer.render(scene, camera);
}
animate();