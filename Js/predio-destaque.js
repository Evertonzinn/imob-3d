import * as THREE from 'three';

export function criarPredioDaFoto() {
  const grupo = new THREE.Group();

  // Paleta fiel à foto
  const matCreme = new THREE.MeshStandardMaterial({ color: 0xebe4d4, roughness: 0.78 });
  const matTaupe = new THREE.MeshStandardMaterial({ color: 0x7d6d5f, roughness: 0.82 });
  const matMadeira = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
  const matVidro = new THREE.MeshStandardMaterial({
    color: 0x2f4352,
    roughness: 0.18,
    metalness: 0.65,
    transparent: true,
    opacity: 0.85
  });
  const matVidroCentral = new THREE.MeshStandardMaterial({
    color: 0x9ec0cf,
    roughness: 0.12,
    metalness: 0.5,
    transparent: true,
    opacity: 0.72
  });
  const matJanela = new THREE.MeshStandardMaterial({ color: 0x4b2f1b, roughness: 0.6 });

  const andares = 6;
  const alturaAndar = 3.1;
  const alturaBase = 4.2;

  // ---------------------------------------------------
  // 1. EMBASAMENTO / GARAGEM (térreo largo creme)
  // ---------------------------------------------------
  const base = new THREE.Mesh(new THREE.BoxGeometry(34, alturaBase, 14), matCreme);
  base.position.set(0, alturaBase / 2, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  grupo.add(base);

  // Recuo central com 2 portões de garagem escuros
  const garagemL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.4), matMadeira);
  garagemL.position.set(-1.5, 1.4, 7.05);
  grupo.add(garagemL);

  const garagemR = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 0.4), matMadeira);
  garagemR.position.set(1.5, 1.4, 7.05);
  grupo.add(garagemR);

  // Painéis horizontais de madeira ripada na fachada do embasamento
  const paineisX = [-12.5, -7.2, 7.2, 12.5];
  paineisX.forEach((px) => {
    const painel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.25, 0.25), matMadeira);
    painel.position.set(px, 2.35, 7.02);
    grupo.add(painel);
  });

  // ---------------------------------------------------
  // 2. CORPO CENTRAL CREME (atrás das torres laterais)
  // ---------------------------------------------------
  const alturaTorre = andares * alturaAndar;
  const centroY = alturaBase + alturaTorre / 2;

  const corpoCentral = new THREE.Mesh(
    new THREE.BoxGeometry(20, alturaTorre, 11.5),
    matCreme
  );
  corpoCentral.position.set(0, centroY, -0.5);
  corpoCentral.castShadow = true;
  corpoCentral.receiveShadow = true;
  grupo.add(corpoCentral);

  // ---------------------------------------------------
  // 3. TORRES LATERAIS (marrom-acinzentado / taupe)
  // ---------------------------------------------------
  const asaGeo = new THREE.BoxGeometry(7.2, alturaTorre + 1.0, 13.0);

  const asaEsq = new THREE.Mesh(asaGeo, matTaupe);
  asaEsq.position.set(-12.8, centroY + 0.5, 0.5);
  asaEsq.castShadow = true;
  asaEsq.receiveShadow = true;
  grupo.add(asaEsq);

  // Asa direita levemente elevada sobre pilotis
  const asaDir = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, alturaTorre - 0.8, 13.0),
    matTaupe
  );
  asaDir.position.set(12.8, centroY + 1.4, 0.5);
  asaDir.castShadow = true;
  asaDir.receiveShadow = true;
  grupo.add(asaDir);

  // Pilotis cilíndricos sob o lado direito (como na foto)
  const pilotisGeo = new THREE.CylinderGeometry(0.32, 0.32, alturaBase + 1.8, 12);
  [10.8, 12.8, 14.8, 15.8].forEach((px, i) => {
    const col = new THREE.Mesh(pilotisGeo, matCreme);
    col.position.set(px, (alturaBase + 1.8) / 2, i === 3 ? 3.5 : 6.2);
    col.castShadow = true;
    grupo.add(col);
  });

  // ---------------------------------------------------
  // 4. COLUNA CENTRAL PANORÂMICA (escada/elevador de vidro)
  // ---------------------------------------------------
  const torreVidro = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.55, alturaTorre + 1.2, 20),
    matVidroCentral
  );
  torreVidro.position.set(0, centroY + 0.6, 5.5);
  torreVidro.castShadow = true;
  grupo.add(torreVidro);

  // Topo arredondado creme do eixo central
  const coroamentoCentral = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 1.7, 0.8, 20),
    matCreme
  );
  coroamentoCentral.position.set(0, alturaBase + alturaTorre + 1.2, 5.5);
  grupo.add(coroamentoCentral);

  // ---------------------------------------------------
  // 5. SACADAS SEMICIRCULARES, CURVAS, ANÉIS E JANELAS
  // ---------------------------------------------------
  const sacadaSemiGeo = new THREE.CylinderGeometry(3.2, 3.2, 0.72, 24, 1, false, 0, Math.PI);
  const vidroSemiGeo = new THREE.CylinderGeometry(3.05, 3.05, 1.95, 24, 1, true, 0, Math.PI);
  const sacadaCurvaGeo = new THREE.CylinderGeometry(2.5, 2.5, 0.65, 18, 1, false, 0, Math.PI);
  const vidroCurvoGeo = new THREE.CylinderGeometry(2.35, 2.35, 1.4, 18, 1, true, 0, Math.PI);
  const janelaGeo = new THREE.BoxGeometry(1.5, 1.35, 0.18);
  const anelCentralGeo = new THREE.CylinderGeometry(1.72, 1.72, 0.32, 20);

  for (let i = 0; i < andares; i++) {
    const yBase = alturaBase + i * alturaAndar;

    // Anel horizontal no tubo de vidro central
    const anel = new THREE.Mesh(anelCentralGeo, matCreme);
    anel.position.set(0, yBase + 0.4, 5.5);
    grupo.add(anel);

    // Sacadas semicirculares nas asas esquerda e direita
    [-12.8, 12.8].forEach((xAsa) => {
      const ySac = xAsa > 0 ? yBase + 1.4 : yBase + 0.6;
      const laje = new THREE.Mesh(sacadaSemiGeo, matCreme);
      laje.position.set(xAsa, ySac, 6.9);
      laje.rotation.y = Math.PI / 2;
      laje.castShadow = true;
      grupo.add(laje);

      // Envidraçamento (presente em vários andares, alternando como na foto)
      if (i % 2 === 0 || xAsa > 0) {
        const vidro = new THREE.Mesh(vidroSemiGeo, matVidro);
        vidro.position.set(xAsa, ySac + 1.25, 6.9);
        vidro.rotation.y = Math.PI / 2;
        grupo.add(vidro);
      }
    });

    // Sacadas curvas internas (ladeando o eixo central)
    [-5.0, 5.0].forEach((xInner) => {
      const laje = new THREE.Mesh(sacadaCurvaGeo, matCreme);
      laje.position.set(xInner, yBase + 0.6, 5.2);
      laje.rotation.y = Math.PI / 2;
      grupo.add(laje);

      const vidro = new THREE.Mesh(vidroCurvoGeo, matVidro);
      vidro.position.set(xInner, yBase + 1.45, 5.2);
      vidro.rotation.y = Math.PI / 2;
      grupo.add(vidro);
    });

    // Janelas distribuídas no corpo central e nas asas
    [-10.2, -7.8, -2.5, 2.5, 7.8, 10.2].forEach((xJan) => {
      const jan = new THREE.Mesh(janelaGeo, matJanela);
      jan.position.set(xJan, yBase + 1.65, Math.abs(xJan) > 9 ? 7.02 : 5.3);
      grupo.add(jan);
    });
  }

  // Coroamento superior nas duas asas
  const coroaGeo = new THREE.BoxGeometry(7.6, 0.7, 13.4);
  const coroaEsq = new THREE.Mesh(coroaGeo, matCreme);
  coroaEsq.position.set(-12.8, alturaBase + alturaTorre + 1.2, 0.5);
  grupo.add(coroaEsq);

  const coroaDir = new THREE.Mesh(coroaGeo, matCreme);
  coroaDir.position.set(12.8, alturaBase + alturaTorre + 1.2, 0.5);
  grupo.add(coroaDir);

  return grupo;
}