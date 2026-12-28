import * as THREE from 'three';

const COR_IMOVEL_DESTAQUE = new THREE.Color(0xfacc15); // amarelo forte

export async function configurarImoveis({
  camera,
  controls,
  predios,
  project,
  labelsContainer,
  cardEl,
  filtroSelect
}) {
  const res = await fetch('./assets/imoveis.json');
  if (!res.ok) throw new Error(`Erro ao carregar imóveis: ${res.status}`);
  const imoveis = await res.json();

  // Animação de voo da câmera até o imóvel
  let vooAtivo = false;
  let vooTempo = 0;
  const VOO_DURACAO = 1.4;
  const camInicio = new THREE.Vector3();
  const camFim = new THREE.Vector3();
  const alvoInicio = new THREE.Vector3();
  const alvoFim = new THREE.Vector3();

  function voarPara(centro, altura) {
    camInicio.copy(camera.position);
    alvoInicio.copy(controls.target);

    alvoFim.set(centro.x, Math.max(altura * 0.5, 6), centro.z);
    camFim.set(centro.x + 85, Math.max(altura + 55, 65), centro.z + 110);

    vooTempo = 0;
    vooAtivo = true;
  }

  function abrirCard(imovel) {
    const precoFormatado = imovel.preco.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0
    });

    cardEl.innerHTML = `
      <button class="imovel-card-fechar" aria-label="Fechar">&times;</button>
      <div class="imovel-card-badge">Disponível</div>
      <h3 class="imovel-card-titulo">${imovel.titulo}</h3>
      <div class="imovel-card-preco">${precoFormatado}</div>
      <div class="imovel-card-meta">
        <div><strong>Endereço:</strong> ${imovel.endereco}</div>
        <div><strong>Quartos:</strong> ${imovel.quartos}</div>
      </div>
      <p class="imovel-card-desc">${imovel.descricao}</p>
      <button class="imovel-card-btn" id="btn-agendar-visita">Agendar visita</button>
      <div class="imovel-card-feedback" id="visita-feedback"></div>
    `;

    cardEl.classList.add('visivel');

    cardEl.querySelector('.imovel-card-fechar').addEventListener('click', () => {
      cardEl.classList.remove('visivel');
    });

    cardEl.querySelector('#btn-agendar-visita').addEventListener('click', () => {
      const fb = cardEl.querySelector('#visita-feedback');
      fb.textContent = `Solicitação iniciada para "${imovel.titulo}". Entraremos em contato para confirmar o horário.`;
      fb.classList.add('visivel');
    });
  }

  // Encontra o prédio mais próximo de cada imóvel e pinta de amarelo forte
  const itens = imoveis.map((imovel) => {
    const [x, y] = project([imovel.lng, imovel.lat]);
    const targetZ = -y;

    let maisProximo = null;
    let menorDist = Infinity;
    for (const mesh of predios) {
      const c = mesh.userData.centro;
      const d = Math.hypot(c.x - x, c.z - targetZ);
      if (d < menorDist) {
        menorDist = d;
        maisProximo = mesh;
      }
    }

    let posAncora;
    let altura;
    if (maisProximo) {
      maisProximo.userData.imovelDestacado = true;
      maisProximo.material.color.copy(COR_IMOVEL_DESTAQUE);
      if (maisProximo.material.emissive) {
        maisProximo.material.emissive.setHex(0xca8a04);
        maisProximo.material.emissiveIntensity = 0.25;
      }
      posAncora = maisProximo.userData.centro.clone();
      altura = maisProximo.userData.altura;
      posAncora.y = altura + 6;
    } else {
      posAncora = new THREE.Vector3(x, 12, targetZ);
      altura = 10;
    }

    // Etiqueta pequena flutuando em cima do prédio
    const label = document.createElement('button');
    label.className = 'imovel-label';
    label.textContent = imovel.preco_label;
    label.addEventListener('click', (e) => {
      e.stopPropagation();
      voarPara(posAncora, altura);
      abrirCard(imovel);
    });
    labelsContainer.appendChild(label);

    return {
      imovel,
      mesh: maisProximo,
      posAncora,
      label,
      visivel: true
    };
  });

  // Filtro de preço
  filtroSelect.addEventListener('change', () => {
    const val = filtroSelect.value;
    itens.forEach((item) => {
      const p = item.imovel.preco;
      let mostrar = true;
      if (val === 'ate-500') mostrar = p <= 500000;
      else if (val === '500-1000') mostrar = p > 500000 && p <= 1000000;
      else if (val === 'acima-1000') mostrar = p > 1000000;

      item.visivel = mostrar;
      item.label.style.display = mostrar ? '' : 'none';

      if (item.mesh) {
        item.mesh.material.color.set(mostrar ? 0xfacc15 : 0xd9dde2);
        item.mesh.userData.imovelDestacado = mostrar;
        if (item.mesh.material.emissive) {
          item.mesh.material.emissiveIntensity = mostrar ? 0.25 : 0;
        }
      }
    });
  });

  const projTmp = new THREE.Vector3();

  function atualizar(delta) {
    // 1. Atualiza o voo da câmera se estiver ativo
    if (vooAtivo) {
      vooTempo += delta;
      const t = Math.min(vooTempo / VOO_DURACAO, 1);
      const ease = 1 - Math.pow(1 - t, 3);

      camera.position.lerpVectors(camInicio, camFim, ease);
      controls.target.lerpVectors(alvoInicio, alvoFim, ease);

      if (t >= 1) vooAtivo = false;
    }

    // 2. Projeta as etiquetas 3D na tela
    const w = window.innerWidth;
    const h = window.innerHeight;
    itens.forEach((item) => {
      if (!item.visivel) return;
      if (item.mesh && !item.mesh.visible) {
        item.label.style.display = 'none';
        return;
      }

      projTmp.copy(item.posAncora).project(camera);
      const naFrente = projTmp.z < 1 && projTmp.z > -1;
      if (!naFrente) {
        item.label.style.display = 'none';
        return;
      }

      const sx = (projTmp.x * 0.5 + 0.5) * w;
      const sy = (-projTmp.y * 0.5 + 0.5) * h;

      item.label.style.display = '';
      item.label.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
    });
  }

  return { atualizar };
}