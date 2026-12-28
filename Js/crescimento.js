const DURACAO_TOTAL = 18; // segundos
const DURACAO_RUAS = 2.6; // primeiros 2,6s desenham as ruas
const DURACAO_SUBIDA = 1.4; // cada prédio sobe rápido e assenta devagar

// Easing: sobe rápido e assenta devagar
function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

export function configurarCrescimento({ predios, grupoRuas, contadorEl, btnPlay, btnRepetir }) {
  const totalPredios = predios.length;

  // Calcula os máximos para normalizar distância ao centro e altura
  let maxDist = 1;
  let maxAltura = 1;
  predios.forEach((m) => {
    if (m.userData.distCentro > maxDist) maxDist = m.userData.distCentro;
    if (m.userData.altura > maxAltura) maxAltura = m.userData.altura;
  });

  // Prepara o atraso (tInicio) de cada prédio:
  // peso 60% distância do centro (onda do centro → bordas) + 40% altura (baixos → altos)
  const janelaInicio = DURACAO_TOTAL - DURACAO_RUAS - DURACAO_SUBIDA;
  const agendamentos = predios.map((mesh) => {
    const distNorm = mesh.userData.distCentro / maxDist;
    const alturaNorm = mesh.userData.altura / maxAltura;
    const fator = distNorm * 0.6 + alturaNorm * 0.4;
    const tInicio = DURACAO_RUAS + fator * Math.max(janelaInicio, 1);

    return { mesh, tInicio, contado: false };
  });

  // Prepara as linhas das ruas para desenhar progressivamente
  const linhasRuas = [];
  grupoRuas.traverse((obj) => {
    if (obj.isLine && obj.geometry?.attributes?.position) {
      const totalPts = obj.geometry.attributes.position.count;
      linhasRuas.push({ line: obj, totalPts });
    }
  });

  let animando = false;
  let tempo = 0;
  let prediosVisiveis = 0;

  function resetar() {
    animando = false;
    tempo = 0;
    prediosVisiveis = 0;

    agendamentos.forEach((item) => {
      item.mesh.visible = false;
      item.mesh.scale.y = 0.001;
      item.contado = false;
    });

    linhasRuas.forEach(({ line }) => {
      line.geometry.setDrawRange(0, 0);
    });

    contadorEl.textContent = `0 / ${totalPredios.toLocaleString('pt-BR')} prédios`;
    btnPlay.disabled = false;
    btnPlay.textContent = '▶ Play';
  }

  function iniciar() {
    if (tempo >= DURACAO_TOTAL) resetar();
    animando = true;
    btnPlay.disabled = true;
    btnPlay.textContent = 'Construindo...';
  }

  function repetir() {
    resetar();
    iniciar();
  }

  btnPlay.addEventListener('click', iniciar);
  btnRepetir.addEventListener('click', repetir);

  // Começa pronto para o Play (mapa plano e vazio)
  resetar();

  // Chamada a cada frame no loop animate()
  function atualizar(delta) {
    if (!animando) return;

    tempo += delta;

    // 1. Desenho progressivo das ruas
    const progressoRuas = Math.min(tempo / DURACAO_RUAS, 1);
    linhasRuas.forEach(({ line, totalPts }) => {
      const qtd = Math.floor(progressoRuas * totalPts);
      line.geometry.setDrawRange(0, qtd);
    });

    // 2. Prédios subindo do chão
    let houveMudanca = false;
    agendamentos.forEach((item) => {
      if (tempo < item.tInicio) return;

      if (!item.contado) {
        item.contado = true;
        item.mesh.visible = true;
        prediosVisiveis++;
        houveMudanca = true;
      }

      const localT = Math.min((tempo - item.tInicio) / DURACAO_SUBIDA, 1);
      item.mesh.scale.y = Math.max(0.001, easeOutQuart(localT));
    });

    if (houveMudanca) {
      contadorEl.textContent = `${prediosVisiveis.toLocaleString('pt-BR')} / ${totalPredios.toLocaleString('pt-BR')} prédios`;
    }

    // 3. Finalização
    if (tempo >= DURACAO_TOTAL) {
      animando = false;
      btnPlay.textContent = 'Concluído';
      contadorEl.textContent = `${totalPredios.toLocaleString('pt-BR')} prédios em 3D`;
    }
  }

  return { atualizar, iniciar, repetir, resetar };
}