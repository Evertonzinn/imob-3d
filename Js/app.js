import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { carregarCidade } from './cidade.js';

const container = document.getElementById('canvas-container');
const contadorEl = document.getElementById('contador-predios');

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

// Carrega a cidade (Prompt 2/7)
carregarCidade(scene)
  .then(({ totalPredios }) => {
    contadorEl.textContent = `${totalPredios.toLocaleString('pt-BR')} prédios em 3D`;
  })
  .catch((err) => {
    console.error(err);
    contadorEl.textContent = 'Erro ao carregar GeoJSON';
  });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();