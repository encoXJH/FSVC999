import * as THREE from 'three';
import { ux, uz } from '../layout.js';
import { TERM_CONSEQUENCE_RULES, TERM_SITE_ADDITIONS } from './data/term-consequences.js';

export function createTermGardenView(scene) {
  const { x, z } = TERM_SITE_ADDITIONS.gardenAnchor;
  const root = new THREE.Group();
  root.name = 'term-garden';
  root.position.set(ux(x), 0.42, uz(z));
  root.visible = false;
  scene.add(root);
  const soil = new THREE.MeshStandardMaterial({ color: 0x795139 });
  const bark = new THREE.MeshStandardMaterial({ color: 0x654021 });
  const healthy = new THREE.Color(0x66a83a);
  const dry = new THREE.Color(0xa18b42);
  const trees = [];
  for (let i = 0; i < 4; i++) {
    const plot = new THREE.Group();
    plot.position.set(i * 4.5 - 6.75, 0, 0);
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.22, 12), soil);
    plot.add(bed);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 3, 8), bark);
    stem.position.y = 1.5;
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), new THREE.MeshStandardMaterial({ color: healthy, flatShading: true }));
    leaves.position.y = 3.15;
    plot.add(stem, leaves);
    root.add(plot);
    trees.push({ stem, leaves });
  }
  let enabled = true;
  return {
    center: root.position.clone().add(new THREE.Vector3(0, 1.8, 0)),
    setEnabled(on) { enabled = on; if (!enabled) root.visible = false; },
    update(entry, day) {
      root.visible = enabled && !!entry?.plantedDay;
      if (!root.visible) return;
      const recovering = entry.correct || entry.rescue;
      const elapsed = day - (entry.rescueDay || entry.plantedDay);
      const fraction = Math.min(1, Math.max(0, elapsed / TERM_CONSEQUENCE_RULES.planting.establishDays));
      const strength = entry.outcome === 'ok' || entry.outcome === 'rescued' ? 1 : recovering ? fraction : 0;
      trees.forEach(({ stem, leaves }, i) => {
        stem.visible = leaves.visible = !(entry.outcome === 'miss' && i === 2);
        leaves.scale.setScalar(0.49 + strength * 0.51);
        leaves.material.color.copy(recovering ? healthy : dry);
      });
    },
  };
}
