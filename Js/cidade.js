import * as THREE from 'three';

function extrairAneis(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function estimarAltura(props = {}) {
  const height = parseFloat(props.height);
  if (!isNaN(height) && height > 0) return height;

  const levels = parseFloat(props['building:levels']);
  if (!isNaN(levels) && levels > 0) return levels * 3.2;

  const b = props.building;
  if (b === 'tower' || b === 'skyscraper') return 30 * 3.2;
  if (b === 'office' || b === 'commercial' || b === 'apartments') return 10 * 3.2;
  if (b === 'industrial') return 9;
  if (b === 'school') return 10;
  return 2 * 3.2;
}

// Conversão de lat/lon para índice de tile Web Mercator
function lonLatToTile(lon, lat, zoom) {
  const n = Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

function carregarImagem(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// Cria textura de satélite + ruas/nomes e grade de elevação (relevo real AWS Terrarium)
async function criarTerrenoReal(minLon, maxLon, minLat, maxLat, project, exagero = 1.35) {
  const zoom = 16; // 16 = satélite e nomes bem nítidos (pode baixar para 15 se quiser carregar mais rápido)
  const tMin = lonLatToTile(minLon, maxLat, zoom);
  const tMax = lonLatToTile(maxLon, minLat, zoom);

  const tx0 = Math.floor(tMin.x);
  const ty0 = Math.floor(tMin.y);
  const tx1 = Math.floor(tMax.x);
  const ty1 = Math.floor(tMax.y);

  const cols = tx1 - tx0 + 1;
  const rows = ty1 - ty0 + 1;
  const tileSize = 256;

  // 1. Canvas do mapa (satélite + camada de ruas/nomes por cima)
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = cols * tileSize;
  mapCanvas.height = rows * tileSize;
  const mapCtx = mapCanvas.getContext('2d');
  mapCtx.fillStyle = '#e5e7eb';
  mapCtx.fillRect(0, 0, mapCanvas.width, mapCanvas.height);

  // 2. Canvas do relevo (AWS Terrarium)
  const demCanvas = document.createElement('canvas');
  demCanvas.width = cols * tileSize;
  demCanvas.height = rows * tileSize;
  const demCtx = demCanvas.getContext('2d');

  const promessas = [];
  const tilesBase = [];
  const tilesLabels = [];

  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const dx = (tx - tx0) * tileSize;
      const dy = (ty - ty0) * tileSize;

      // 1. Satélite realista (Esri World Imagery — ordem é {z}/{y}/{x})
      const satUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
      promessas.push(
        carregarImagem(satUrl).then((img) => {
          if (img) tilesBase.push({ img, dx, dy });
        })
      );

      // 2. Ruas e nomes com fundo transparente (Esri Reference Overlay)
      const labelUrl = `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/${zoom}/${ty}/${tx}`;
      promessas.push(
        carregarImagem(labelUrl).then((img) => {
          if (img) tilesLabels.push({ img, dx, dy });
        })
      );

      // 3. Relevo real (AWS Terrarium)
      const demUrl = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${tx}/${ty}.png`;
      promessas.push(
        carregarImagem(demUrl).then((img) => {
          if (img) demCtx.drawImage(img, dx, dy, tileSize, tileSize);
        })
      );
    }
  }

  await Promise.all(promessas);

  // Desenha satélite primeiro e nomes das ruas por cima
  tilesBase.forEach(({ img, dx, dy }) => mapCtx.drawImage(img, dx, dy, tileSize, tileSize));
  tilesLabels.forEach(({ img, dx, dy }) => mapCtx.drawImage(img, dx, dy, tileSize, tileSize));

  // Converte tiles extremos em coordenadas de mundo (metros)
  const n = Math.pow(2, zoom);
  const tileToLonLat = (tx, ty) => {
    const lon = (tx / n) * 360 - 180;
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n)));
    const lat = (latRad * 180) / Math.PI;
    return [lon, lat];
  };

  const [westLon, northLat] = tileToLonLat(tx0, ty0);
  const [eastLon, southLat] = tileToLonLat(tx1 + 1, ty1 + 1);

  const [xMin, yNorth] = project([westLon, northLat]);
  const [xMax, ySouth] = project([eastLon, southLat]);
  const largura = xMax - xMin;
  const profundidade = yNorth - ySouth;
  const centroX = (xMin + xMax) / 2;
  const centroZ = -(yNorth + ySouth) / 2;

  const demData = demCtx.getImageData(0, 0, demCanvas.width, demCanvas.height).data;
  const demW = demCanvas.width;
  const demH = demCanvas.height;

  // Amostra a elevação em metros em qualquer (x, z) do mundo
  let minElev = Infinity;
  const amostraElevacaoBruta = (x, z) => {
    const u = THREE.MathUtils.clamp((x - xMin) / largura, 0, 1);
    const v = THREE.MathUtils.clamp((-z - ySouth) / profundidade, 0, 1);
    const px = Math.min(demW - 1, Math.floor(u * (demW - 1)));
    const py = Math.min(demH - 1, Math.floor((1 - v) * (demH - 1)));
    const idx = (py * demW + px) * 4;
    const r = demData[idx];
    const g = demData[idx + 1];
    const b = demData[idx + 2];
    return r * 256 + g + b / 256 - 32768;
  };

  // Cria malha subdividida para o relevo 3D
  const segX = 110;
  const segZ = 110;
  const geo = new THREE.PlaneGeometry(largura, profundidade, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const elevs = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + centroX;
    const wz = pos.getZ(i) + centroZ;
    const e = amostraElevacaoBruta(wx, wz);
    elevs[i] = e;
    if (e < minElev) minElev = e;
  }

  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, (elevs[i] - minElev) * exagero);
  }
  geo.computeVertexNormals();

  const texture = new THREE.CanvasTexture(mapCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.92,
    metalness: 0.02
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(centroX, 0, centroZ);
  mesh.receiveShadow = true;

  const getElevacao = (x, z) => (amostraElevacaoBruta(x, z) - minElev) * exagero;

  return { mesh, getElevacao };
}

export async function carregarCidade(scene) {
  const res = await fetch('./assets/doisirmaos.geojson');
  if (!res.ok) throw new Error(`Erro ao carregar GeoJSON: ${res.status}`);
  const data = await res.json();

  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  const scan = (coords) => {
    if (typeof coords[0] === 'number') {
      const [lon, lat] = coords;
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    } else {
      coords.forEach(scan);
    }
  };
  data.features.forEach((f) => f.geometry && scan(f.geometry.coordinates));

  const centerLon = (minLon + maxLon) / 2;
  const centerLat = (minLat + maxLat) / 2;
  const latRad = (centerLat * Math.PI) / 180;
  const metersPerDegLat = 111320;
  const metersPerDegLon = 111320 * Math.cos(latRad);

  const project = ([lon, lat]) => [
    (lon - centerLon) * metersPerDegLon,
    (lat - centerLat) * metersPerDegLat
  ];

  // Carrega o relevo 3D real com satélite + ruas/nomes colados na superfície
  const { mesh: terrenoMesh, getElevacao } = await criarTerrenoReal(
    minLon,
    maxLon,
    minLat,
    maxLat,
    project,
    1.35
  );
  scene.add(terrenoMesh);

  const matPredio = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.78,
    metalness: 0.08
  });

  const grupoPredios = new THREE.Group();
  const grupoRuas = new THREE.Group();
  const predios = [];

  data.features.forEach((feature) => {
    const p = feature.properties || {};
    const geom = feature.geometry;
    if (!geom) return;

    // Caso o GeoJSON tenha LineStrings de ruas, acompanha o relevo
    if (geom.type === 'LineString' || geom.type === 'MultiLineString') {
      const lines = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
      lines.forEach((line) => {
        const pts = line.map((c) => {
          const [x, y] = project(c);
          const z = -y;
          return new THREE.Vector3(x, getElevacao(x, z) + 0.8, z);
        });
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineObj = new THREE.Line(
          lineGeo,
          new THREE.LineBasicMaterial({ color: 0x334155 })
        );
        lineObj.userData = { props: p };
        grupoRuas.add(lineObj);
      });
      return;
    }

    if (!p.building) return;

    const polygons = extrairAneis(geom);
    polygons.forEach((rings) => {
      const outer = rings[0];
      if (!outer || outer.length < 3) return;

      const shape = new THREE.Shape();
      outer.forEach((coord, i) => {
        const [x, y] = project(coord);
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });

      const altura = estimarAltura(p);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: altura,
        bevelEnabled: false
      });
      geo.rotateX(-Math.PI / 2);

      const mesh = new THREE.Mesh(geo, matPredio.clone());
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      // Calcula centro e encosta a base exatamente no relevo 3D
      const box = new THREE.Box3().setFromObject(mesh);
      const centro = new THREE.Vector3();
      box.getCenter(centro);
      const baseY = getElevacao(centro.x, centro.z);

      mesh.position.y = baseY;
      centro.y = baseY + altura / 2;

      const distCentro = Math.hypot(centro.x, centro.z);
      mesh.userData = { props: p, altura, baseY, distCentro, centro };

      grupoPredios.add(mesh);
      predios.push(mesh);
    });
  });

  scene.add(grupoRuas, grupoPredios);

  return {
    predios,
    totalPredios: predios.length,
    grupoPredios,
    grupoRuas,
    project,
    getElevacao,
    center: { lon: centerLon, lat: centerLat }
  };
}