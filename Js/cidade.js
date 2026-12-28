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
  return 2 * 3.2; // casa padrão: 2 andares
}

export async function carregarCidade(scene) {
  const res = await fetch('./assets/doisirmaos.geojson');
  if (!res.ok) throw new Error(`Erro ao carregar GeoJSON: ${res.status}`);
  const data = await res.json();

  // Calcula o centro geográfico para projetar em metros sem distorção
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
    (lat - centerLat) * metersPerDegLat // ao rotacionar -90° no X, +Y vira Norte (-Z)
  ];

  // Materiais base
  const matPredio = new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.85, metalness: 0.05 });
  const matVerde = new THREE.MeshStandardMaterial({ color: 0x74c69d, roughness: 1, side: THREE.DoubleSide });
  const matAgua = new THREE.MeshStandardMaterial({ color: 0x4fa3d1, roughness: 0.25, metalness: 0.1, side: THREE.DoubleSide });
  const matRua = new THREE.LineBasicMaterial({ color: 0x64748b });

  const grupoPredios = new THREE.Group();
  const grupoVerdes = new THREE.Group();
  const grupoAgua = new THREE.Group();
  const grupoRuas = new THREE.Group();

  const predios = [];

  data.features.forEach((feature) => {
    const p = feature.properties || {};
    const geom = feature.geometry;
    if (!geom) return;

    // Ruas (se existirem LineStrings no seu GeoJSON)
    if (geom.type === 'LineString' || geom.type === 'MultiLineString') {
      const lines = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
      lines.forEach((line) => {
        const pts = line.map((c) => {
          const [x, y] = project(c);
          return new THREE.Vector3(x, 0.25, -y);
        });
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineObj = new THREE.Line(lineGeo, matRua);
        lineObj.userData = { props: p };
        grupoRuas.add(lineObj);
      });
      return;
    }

    const polygons = extrairAneis(geom);
    if (!polygons.length) return;

    const isWater = p.natural === 'water';
    const isGreen =
      p.natural === 'wood' ||
      p.landuse === 'forest' ||
      p.leisure === 'park' ||
      p.landuse === 'grass' ||
      p.landuse === 'recreation_ground';
    const isBuilding = Boolean(p.building);

    polygons.forEach((rings) => {
      const outer = rings[0];
      if (!outer || outer.length < 3) return;

      const shape = new THREE.Shape();
      outer.forEach((coord, i) => {
        const [x, y] = project(coord);
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });

      if (isWater) {
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, matAgua);
        mesh.position.y = 0.08;
        grupoAgua.add(mesh);
      } else if (isGreen) {
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, matVerde);
        mesh.position.y = 0.04;
        grupoVerdes.add(mesh);
      } else if (isBuilding) {
        const altura = estimarAltura(p);
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: altura,
          bevelEnabled: false
        });
        geo.rotateX(-Math.PI / 2);

        const mesh = new THREE.Mesh(geo, matPredio.clone());
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        // Calcula distância ao centro para a animação do Prompt 3
        const box = new THREE.Box3().setFromObject(mesh);
        const centro = new THREE.Vector3();
        box.getCenter(centro);
        const distCentro = Math.hypot(centro.x, centro.z);

        mesh.userData = { props: p, altura, distCentro, centro };
        grupoPredios.add(mesh);
        predios.push(mesh);
      }
    });
  });

  // Chão claro
  const sizeX = (maxLon - minLon) * metersPerDegLon * 1.4;
  const sizeZ = (maxLat - minLat) * metersPerDegLat * 1.4;
  const floorGeo = new THREE.PlaneGeometry(Math.max(sizeX, 4000), Math.max(sizeZ, 4000));
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(
    floorGeo,
    new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 1 })
  );
  floor.receiveShadow = true;
  scene.add(floor);

  scene.add(grupoVerdes, grupoAgua, grupoRuas, grupoPredios);

  return {
    predios,
    totalPredios: predios.length,
    grupoPredios,
    grupoRuas,
    project,
    center: { lon: centerLon, lat: centerLat }
  };
}