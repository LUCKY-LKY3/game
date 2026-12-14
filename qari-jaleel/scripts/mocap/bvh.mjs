// BVH -> per-frame world joint positions (CMU conversions), using three's math
import * as THREE from '/home/user/game/qari-jaleel/node_modules/three/build/three.module.js';
import fs from 'node:fs';

export function loadBvh(path) {
  const text = fs.readFileSync(path, 'utf8');
  const tok = text.split(/\s+/).filter(Boolean);
  let i = 0;
  const joints = [];
  const parseJoint = (parent) => {
    const kind = tok[i++]; // ROOT/JOINT/End
    let name;
    if (kind === 'End') { i++; name = (parent ? parent.name : '') + '_end'; } else name = tok[i++];
    i++; // {
    const j = { name, parent, offset: [0, 0, 0], channels: [], children: [], end: kind === 'End' };
    i++; // OFFSET
    j.offset = [+tok[i++], +tok[i++], +tok[i++]];
    if (tok[i] === 'CHANNELS') { i++; const n = +tok[i++]; for (let k = 0; k < n; k++) j.channels.push(tok[i++]); }
    joints.push(j);
    while (tok[i] !== '}') j.children.push(parseJoint(j));
    i++;
    return j;
  };
  i++; // HIERARCHY
  const root = parseJoint(null);
  i++; // MOTION
  i++; const frames = +tok[i++]; // Frames:
  i += 2; const dt = +tok[i++]; // Frame Time:
  const nCh = joints.reduce((s, j) => s + j.channels.length, 0);
  const data = [];
  for (let f = 0; f < frames; f++) { const row = new Float32Array(nCh); for (let c = 0; c < nCh; c++) row[c] = +tok[i++]; data.push(row); }
  return { root, joints, frames, dt, data };
}

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4();
/** world positions of every joint at frame f: Map name -> Vector3 (BVH units, Y up) */
export function framePositions(bvh, f) {
  const row = bvh.data[f];
  let c = 0;
  const out = new Map();
  const walk = (j, parentM) => {
    const m = new THREE.Matrix4().makeTranslation(j.offset[0], j.offset[1], j.offset[2]);
    for (const ch of j.channels) {
      const v = row[c++];
      if (ch === 'Xposition') m.multiply(_m.makeTranslation(v, 0, 0));
      else if (ch === 'Yposition') m.multiply(_m.makeTranslation(0, v, 0));
      else if (ch === 'Zposition') m.multiply(_m.makeTranslation(0, 0, v));
      else if (ch === 'Xrotation') m.multiply(_r.makeRotationX(THREE.MathUtils.degToRad(v)));
      else if (ch === 'Yrotation') m.multiply(_r.makeRotationY(THREE.MathUtils.degToRad(v)));
      else if (ch === 'Zrotation') m.multiply(_r.makeRotationZ(THREE.MathUtils.degToRad(v)));
    }
    const w = parentM ? parentM.clone().multiply(m) : m;
    out.set(j.name, new THREE.Vector3().setFromMatrixPosition(w));
    for (const ch of j.children) walk(ch, w);
  };
  walk(bvh.root, null);
  return out;
}
export { THREE };
