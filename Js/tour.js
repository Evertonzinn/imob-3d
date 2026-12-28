import * as THREE from 'three';

const DURACAO_TOUR = 20; // segundos

function encontrarPontoRua(grupoRuas, termos) {
  let melhorLinha = null;
  let maiorQtd = 0;

  grupoRuas.traverse((obj) => {
    if (!obj.isLine || !obj.geometry?.attributes?.position) return;
    const nome = (obj.userData?.props?.name || '').toLowerCase();
    const bateu = termos.some((t) => nome.includes(t));
    if (bateu && obj.geometry.attributes.position.count > maiorQtd) {
      melhorLinha = obj;
      maiorQtd = obj.geometry.attributes.position.count;
    }
  });

  if (!melhorLinha) return null;

  const pos = melhorLinha.geometry.attributes.position;
  const inicio = new THREE.Vector3(pos.getX(0), 0, pos.getZ(0));
  const meioIdx = Math.floor(pos.count / 2);
  const meio = new THREE.Vector3(pos.getX(meioIdx), 0, pos.getZ(meioIdx));
  const fim = new THREE.Vector3(pos.getX(pos.count - 1), 0, pos.getZ(pos.count - 1));

  return { inicio, meio, fim };
}

export function configurarTour({
  camera,
  controls,
  renderer,
  grupoRuas,
  btnTour,
  btnGravar,
  legendaEl
}) {
  // Tenta localizar as avenidas reais no GeoJSON; se não houver nomes, usa pontos centrais
  const irineu = encontrarPontoRua(grupoRuas, ['irineu becker']);
  const saoMiguel = encontrarPontoRua(grupoRuas, ['são miguel', 'sao miguel']);

  const pIrineuA = irineu ? irineu.inicio : new THREE.Vector3(-180, 0, 120);
  const pIrineuB = irineu ? irineu.meio : new THREE.Vector3(-40, 0, 40);
  const pSaoMiguelA = saoMiguel ? saoMiguel.meio : new THREE.Vector3(60, 0, -20);
  const pSaoMiguelB = saoMiguel ? saoMiguel.fim : new THREE.Vector3(210, 0, -110);

  // Caminho da câmera (alto → centro → nível da rua → quarteirões → vista aberta)
  const curvaPos = new THREE.CatmullRomCurve3([
    new THREE.Vector3(760, 560, 900),                                 // 0: visão alta inicial
    new THREE.Vector3(260, 220, 320),                                 // 1: aproximação do centro
    new THREE.Vector3(pIrineuA.x, 42, pIrineuA.z + 90),               // 2: descendo na Av. Irineu Becker
    new THREE.Vector3(pIrineuB.x, 26, pIrineuB.z + 55),               // 3: seguindo a Av. Irineu Becker
    new THREE.Vector3(pSaoMiguelA.x, 24, pSaoMiguelA.z + 60),         // 4: transição para Av. São Miguel
    new THREE.Vector3(pSaoMiguelB.x, 38, pSaoMiguelB.z + 85),         // 5: seguindo a Av. São Miguel
    new THREE.Vector3(-480, 380, -460),                               // 6: subindo
    new THREE.Vector3(-720, 520, 740)                                 // 7: vista aberta final
  ]);

  // Para onde a câmera aponta ao longo do voo
  const curvaAlvo = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 10, 0),
    new THREE.Vector3(pIrineuA.x, 8, pIrineuA.z),
    new THREE.Vector3(pIrineuB.x, 8, pIrineuB.z),
    new THREE.Vector3(pSaoMiguelA.x, 8, pSaoMiguelA.z),
    new THREE.Vector3(pSaoMiguelB.x, 8, pSaoMiguelB.z),
    new THREE.Vector3(0, 15, 0),
    new THREE.Vector3(0, 0, 0)
  ]);

  // Legendas por faixa de progresso (0 a 1)
  const legendas = [
    { ate: 0.16, texto: 'Dois Irmãos · Vista Panorâmica' },
    { ate: 0.30, texto: 'Centro da Cidade' },
    { ate: 0.52, texto: 'Avenida Irineu Becker' },
    { ate: 0.74, texto: 'Avenida São Miguel' },
    { ate: 1.0, texto: 'Dois Irmãos · Vista Aérea Final' }
  ];

  let voando = false;
  let tempo = 0;

  let mediaRecorder = null;
  let chunks = [];
  let gravando = false;

  const posTmp = new THREE.Vector3();
  const alvoTmp = new THREE.Vector3();

  function mostrarLegenda(t) {
    const item = legendas.find((l) => t <= l.ate) || legendas[legendas.length - 1];
    if (legendaEl.textContent !== item.texto) {
      legendaEl.textContent = item.texto;
    }
    legendaEl.classList.add('visivel');
  }

  function encerrarTour() {
    voando = false;
    controls.enabled = true;
    btnTour.textContent = '🎬 Tour';
    legendaEl.classList.remove('visivel');

    if (gravando && mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
  }

  function iniciarTour() {
    tempo = 0;
    voando = true;
    controls.enabled = false;
    btnTour.textContent = '⏹ Parar';
    mostrarLegenda(0);
  }

  function iniciarGravacao() {
    if (!renderer.domElement.captureStream || typeof MediaRecorder === 'undefined') {
      alert('Seu navegador não suporta gravação de vídeo do canvas.');
      return;
    }

    chunks = [];
    const stream = renderer.domElement.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    mediaRecorder = new MediaRecorder(stream, { mimeType });

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dois-irmaos-3d-tour.webm';
      a.click();
      URL.revokeObjectURL(url);

      gravando = false;
      btnGravar.textContent = '⏺ Gravar';
      btnGravar.classList.remove('gravando');
    };

    mediaRecorder.start();
    gravando = true;
    btnGravar.textContent = '⏹ Gravando...';
    btnGravar.classList.add('gravando');

    iniciarTour();
  }

  btnTour.addEventListener('click', () => {
    if (voando) encerrarTour();
    else iniciarTour();
  });

  btnGravar.addEventListener('click', () => {
    if (gravando) {
      encerrarTour();
    } else {
      iniciarGravacao();
    }
  });

  function atualizar(delta) {
    if (!voando) return;

    tempo += delta;
    const t = Math.min(tempo / DURACAO_TOUR, 1);

    // Suavização leve no início e no fim
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    curvaPos.getPointAt(ease, posTmp);
    curvaAlvo.getPointAt(ease, alvoTmp);

    camera.position.copy(posTmp);
    camera.lookAt(alvoTmp);
    controls.target.copy(alvoTmp);

    mostrarLegenda(t);

    if (t >= 1) {
      encerrarTour();
    }
  }

  return { atualizar, iniciarTour, encerrarTour };
}