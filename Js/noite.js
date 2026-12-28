import * as THREE from 'three';

const DURACAO_TRANSICAO = 3.0; // segundos (azul-claro → rosa → azul-escuro)

const COR_CEU_DIA = new THREE.Color(0xdbeafe);
const COR_CEU_ROSA = new THREE.Color(0xf472b6);
const COR_CEU_NOITE = new THREE.Color(0x0b1120);

const COR_PREDIO_DIA = new THREE.Color(0xd9dde2);
const COR_PREDIO_NOITE = new THREE.Color(0x1e293b);

const COR_SOL_DIA = new THREE.Color(0xfff7ed);
const COR_SOL_ROSA = new THREE.Color(0xfb923c);
const COR_SOL_NOITE = new THREE.Color(0x38bdf8);

// Gera textura simples para os 5 telões do centro
function criarTexturaTelao(texto, corFundo, corTexto) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = corFundo;
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = corTexto;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = corTexto;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, 128, 64);

  return new THREE.CanvasTexture(canvas);
}

export function configurarNoite({
  scene,
  predios,
  grupoRuas,
  hemiLight,
  sunLight,
  btnNoite
}) {
  const grupoNoite = new THREE.Group();
  grupoNoite.visible = false;
  scene.add(grupoNoite);

  // 1. Janelas quentes aleatórias (InstancedMesh = super leve)
  const posicoesJanelas = [];
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();

  // Limite de ~1800 janelas para manter 60fps liso
  const MAX_JANELAS = 1800;
  const prediosOrdenados = [...predios].sort(
    (a, b) => b.userData.altura - a.userData.altura
  );

  for (const mesh of prediosOrdenados) {
    if (posicoesJanelas.length >= MAX_JANELAS) break;
    const altura = mesh.userData.altura || 6.4;
    if (altura < 5) continue;

    box.setFromObject(mesh);
    box.getSize(size);
    box.getCenter(center);

    const qtdAndares = Math.min(Math.floor(altura / 3.5), 12);
    const janelasPorPredio = Math.min(qtdAndares * 2, 16);

    for (let i = 0; i < janelasPorPredio; i++) {
      if (posicoesJanelas.length >= MAX_JANELAS) break;
      if (Math.random() > 0.68) continue;

      const lado = Math.floor(Math.random() * 4);
      const y = 2.2 + Math.random() * Math.max(altura - 3.2, 1);
      let x = center.x;
      let z = center.z;
      let rotY = 0;

      if (lado === 0) {
        x += (Math.random() - 0.5) * size.x * 0.7;
        z += size.z * 0.5 + 0.15;
      } else if (lado === 1) {
        x += (Math.random() - 0.5) * size.x * 0.7;
        z -= size.z * 0.5 + 0.15;
        rotY = Math.PI;
      } else if (lado === 2) {
        z += (Math.random() - 0.5) * size.z * 0.7;
        x += size.x * 0.5 + 0.15;
        rotY = Math.PI / 2;
      } else {
        z += (Math.random() - 0.5) * size.z * 0.7;
        x -= size.x * 0.5 + 0.15;
        rotY = -Math.PI / 2;
      }

      posicoesJanelas.push({ x, y, z, rotY });
    }
  }

  const janelaGeo = new THREE.PlaneGeometry(1.6, 1.3);
  const janelaMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    side: THREE.DoubleSide
  });
  const instJanelas = new THREE.InstancedMesh(
    janelaGeo,
    janelaMat,
    posicoesJanelas.length
  );
  instJanelas.count = 0;

  const dummy = new THREE.Object3D();
  posicoesJanelas.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.updateMatrix();
    instJanelas.setMatrixAt(idx, dummy.matrix);
  });
  instJanelas.instanceMatrix.needsUpdate = true;
  grupoNoite.add(instJanelas);

  // 2. Postes nas ruas principais (prioriza Irineu Becker e São Miguel)
  const pontosPostes = [];
  const linhasRuas = [];
  grupoRuas.traverse((obj) => {
    if (obj.isLine && obj.geometry?.attributes?.position) {
      const nome = (obj.userData?.props?.name || '').toLowerCase();
      const principal =
        nome.includes('irineu becker') ||
        nome.includes('são miguel') ||
        nome.includes('sao miguel');
      linhasRuas.push({ obj, principal });
    }
  });

  // Se não houver nomes nas linhas, usa todas
  const temPrincipais = linhasRuas.some((l) => l.principal);
  const alvoRuas = temPrincipais
    ? linhasRuas.filter((l) => l.principal)
    : linhasRuas;

  const MAX_POSTES = 220;
  for (const { obj } of alvoRuas) {
    if (pontosPostes.length >= MAX_POSTES) break;
    const pos = obj.geometry.attributes.position;
    const passo = Math.max(1, Math.floor(pos.count / 10));
    for (let i = 0; i < pos.count; i += passo) {
      if (pontosPostes.length >= MAX_POSTES) break;
      pontosPostes.push(new THREE.Vector3(pos.getX(i), 5.5, pos.getZ(i)));
    }
  }

  const posteGeo = new THREE.SphereGeometry(0.9, 6, 6);
  const posteMat = new THREE.MeshBasicMaterial({ color: 0xffedd5 });
  const instPostes = new THREE.InstancedMesh(
    posteGeo,
    posteMat,
    Math.max(pontosPostes.length, 1)
  );
  pontosPostes.forEach((pt, idx) => {
    dummy.position.copy(pt);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    instPostes.setMatrixAt(idx, dummy.matrix);
  });
  instPostes.instanceMatrix.needsUpdate = true;
  grupoNoite.add(instPostes);

  // 3. Luz vermelha no topo das 15 torres mais altas
  const torresAltas = prediosOrdenados.slice(0, 15);
  const farolGeo = new THREE.SphereGeometry(1.4, 8, 8);
  const farolMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const instFarois = new THREE.InstancedMesh(
    farolGeo,
    farolMat,
    torresAltas.length
  );
  torresAltas.forEach((mesh, idx) => {
    const c = mesh.userData.centro;
    const h = mesh.userData.altura;
    dummy.position.set(c.x, h + 1.8, c.z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    instFarois.setMatrixAt(idx, dummy.matrix);
  });
  instFarois.instanceMatrix.needsUpdate = true;
  grupoNoite.add(instFarois);

  // 4. Brilho suave sobre o centro
  const brilhoCentro = new THREE.PointLight(0xffb703, 0, 1600, 1.5);
  brilhoCentro.position.set(0, 120, 0);
  grupoNoite.add(brilhoCentro);

  // 5. Cinco telões nos maiores prédios do centro
  const prediosCentro = [...predios]
    .sort((a, b) => a.userData.distCentro - b.userData.distCentro)
    .slice(0, 40)
    .sort((a, b) => b.userData.altura - a.userData.altura)
    .slice(0, 5);

  const configsTeloes = [
    { txt: 'DOIS IRMÃOS', bg: '#0f172a', fg: '#38bdf8' },
    { txt: 'IMOB 3D', bg: '#1e1b4b', fg: '#facc15' },
    { txt: 'SERRA GAÚCHA', bg: '#064e3b', fg: '#6ee7b7' },
    { txt: 'OPORTUNIDADE', bg: '#7f1d1d', fg: '#fca5a5' },
    { txt: 'VISITE JÁ', bg: '#1e293b', fg: '#f472b6' }
  ];

  prediosCentro.forEach((mesh, i) => {
    const cfg = configsTeloes[i];
    const tex = criarTexturaTelao(cfg.txt, cfg.bg, cfg.fg);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(14, 7);
    const telao = new THREE.Mesh(geo, mat);

    box.setFromObject(mesh);
    box.getCenter(center);
    box.getSize(size);

    telao.position.set(center.x, mesh.userData.altura * 0.72, center.z + size.z * 0.5 + 1.2);
    grupoNoite.add(telao);
  });

  // Estado da transição
  let alvoNoite = false;
  let progresso = 0; // 0 = dia, 1 = noite
  let tempoPulso = 0;

  btnNoite.addEventListener('click', () => {
    alvoNoite = !alvoNoite;
    btnNoite.textContent = alvoNoite ? '☀ Dia' : '🌙 Noite';
    btnNoite.classList.toggle('active-noite', alvoNoite);
  });

  function atualizar(delta) {
    tempoPulso += delta;
    const direcao = alvoNoite ? 1 : -1;
    const passo = delta / DURACAO_TRANSICAO;
    progresso = THREE.MathUtils.clamp(progresso + direcao * passo, 0, 1);

    // Transição de céu: azul-claro -> rosa (t=0.45) -> azul-escuro
    const corCeu = new THREE.Color();
    if (progresso < 0.45) {
      corCeu.lerpColors(COR_CEU_DIA, COR_CEU_ROSA, progresso / 0.45);
    } else {
      corCeu.lerpColors(COR_CEU_ROSA, COR_CEU_NOITE, (progresso - 0.45) / 0.55);
    }
    scene.background.copy(corCeu);
    if (scene.fog) scene.fog.color.copy(corCeu);

    // Luzes principais
    hemiLight.intensity = THREE.MathUtils.lerp(0.9, 0.22, progresso);
    sunLight.intensity = THREE.MathUtils.lerp(1.1, 0.28, progresso);
    const corSol = new THREE.Color();
    if (progresso < 0.5) {
      corSol.lerpColors(COR_SOL_DIA, COR_SOL_ROSA, progresso * 2);
    } else {
      corSol.lerpColors(COR_SOL_ROSA, COR_SOL_NOITE, (progresso - 0.5) * 2);
    }
    sunLight.color.copy(corSol);

    // Escurece os prédios suavemente
    const corPredio = new THREE.Color().lerpColors(COR_PREDIO_DIA, COR_PREDIO_NOITE, progresso);
    predios.forEach((m) => {
      if (!m.userData.imovelDestacado) {
        m.material.color.copy(corPredio);
      }
    });

    // Acende camada noturna progressivamente (centenas → milhares de janelas)
    grupoNoite.visible = progresso > 0.05;
    if (grupoNoite.visible) {
      const fatorJanelas = Math.max(0, (progresso - 0.1) / 0.9);
      instJanelas.count = Math.floor(fatorJanelas * posicoesJanelas.length);
      brilhoCentro.intensity = fatorJanelas * 28;

      // Pisca suave nos faróis vermelhos das torres
      const pulso = 0.65 + 0.35 * Math.sin(tempoPulso * 3.5);
      farolMat.color.setRGB(pulso, 0.1, 0.1);
    }
  }

  return { atualizar, isNoite: () => alvoNoite };
}