interface GltfNode {
  mesh?: number;
  translation?: number[];
  rotation?: number[];
  scale?: number[];
  matrix?: number[];
}

interface GltfPrimitive {
  attributes: Record<string, number>;
  indices?: number;
}

interface GltfMesh { primitives: GltfPrimitive[] }
interface GltfAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
}
interface GltfBufferView {
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}
interface GltfImage { bufferView?: number; uri?: string }
interface Gltf {
  nodes?: GltfNode[];
  meshes?: GltfMesh[];
  accessors?: GltfAccessor[];
  bufferViews?: GltfBufferView[];
  images?: GltfImage[];
}

export interface CarModel {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
  image: Uint8Array | null;
}

type Vec3 = [number, number, number];

const componentInfo = (type: number): [number, (view: DataView, offset: number) => number] => {
  switch (type) {
    case 5120: return [1, (v, o) => v.getInt8(o)];
    case 5121: return [1, (v, o) => v.getUint8(o)];
    case 5122: return [2, (v, o) => v.getInt16(o, true)];
    case 5123: return [2, (v, o) => v.getUint16(o, true)];
    case 5125: return [4, (v, o) => v.getUint32(o, true)];
    case 5126: return [4, (v, o) => v.getFloat32(o, true)];
    default: throw new Error('Format d’accesseur glTF non pris en charge');
  }
};

const componentCount = (type: string): number => {
  if (type === 'SCALAR') return 1;
  if (type === 'VEC2') return 2;
  if (type === 'VEC3') return 3;
  if (type === 'VEC4') return 4;
  if (type === 'MAT4') return 16;
  throw new Error(`Type d’accesseur glTF non pris en charge : ${type}`);
};

function readAccessor(gltf: Gltf, bin: Uint8Array, index: number) {
  const accessor = gltf.accessors?.[index];
  if (!accessor || accessor.bufferView === undefined) throw new Error('Accessor glTF incomplet');
  const view = gltf.bufferViews?.[accessor.bufferView];
  if (!view) throw new Error('Vue de tampon glTF introuvable');
  const [bytes, read] = componentInfo(accessor.componentType);
  const components = componentCount(accessor.type);
  const stride = view.byteStride ?? bytes * components;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const data = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const values: number[] = [];
  for (let i = 0; i < accessor.count; i++) {
    for (let j = 0; j < components; j++) values.push(read(data, start + i * stride + j * bytes));
  }
  return { values, components, count: accessor.count };
}

function nodeMatrix(node: GltfNode): number[] {
  if (node.matrix) return node.matrix;
  const t = node.translation ?? [0, 0, 0];
  const s = node.scale ?? [1, 1, 1];
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const xw = x * w, yw = y * w, zw = z * w;
  return [
    (1 - (yy + zz)) * s[0]!, (xy + zw) * s[0]!, (xz - yw) * s[0]!, 0,
    (xy - zw) * s[1]!, (1 - (xx + zz)) * s[1]!, (yz + xw) * s[1]!, 0,
    (xz + yw) * s[2]!, (yz - xw) * s[2]!, (1 - (xx + yy)) * s[2]!, 0,
    t[0]!, t[1]!, t[2]!, 1,
  ];
}

const point = (m: number[], v: number[]): Vec3 => [
  m[0]! * v[0]! + m[4]! * v[1]! + m[8]! * v[2]! + m[12]!,
  m[1]! * v[0]! + m[5]! * v[1]! + m[9]! * v[2]! + m[13]!,
  m[2]! * v[0]! + m[6]! * v[1]! + m[10]! * v[2]! + m[14]!,
];

const direction = (m: number[], v: number[]): Vec3 => [
  m[0]! * v[0]! + m[4]! * v[1]! + m[8]! * v[2]!,
  m[1]! * v[0]! + m[5]! * v[1]! + m[9]! * v[2]!,
  m[2]! * v[0]! + m[6]! * v[1]! + m[10]! * v[2]!,
];

const normalize = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

function parseModel(gltf: Gltf, bin: Uint8Array): CarModel {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const node of gltf.nodes ?? []) {
    if (node.mesh === undefined) continue;
    const mesh = gltf.meshes?.[node.mesh];
    if (!mesh) continue;
    const matrix = nodeMatrix(node);
    for (const primitive of mesh.primitives) {
      const positionIndex = primitive.attributes.POSITION;
      if (positionIndex === undefined) continue;
      const p = readAccessor(gltf, bin, positionIndex);
      const n = primitive.attributes.NORMAL === undefined ? null : readAccessor(gltf, bin, primitive.attributes.NORMAL);
      const uv = primitive.attributes.TEXCOORD_0 === undefined ? null : readAccessor(gltf, bin, primitive.attributes.TEXCOORD_0);
      const base = positions.length / 3;
      for (let i = 0; i < p.count; i++) {
        const offset = i * p.components;
        positions.push(...point(matrix, p.values.slice(offset, offset + 3)));
        const normal: Vec3 = n ? direction(matrix, n.values.slice(i * n.components, i * n.components + 3)) : [0, 1, 0];
        normals.push(...normalize(normal));
        uvs.push(...(uv ? uv.values.slice(i * uv.components, i * uv.components + 2) : [0, 0]));
      }
      if (primitive.indices === undefined) {
        for (let i = 0; i < p.count; i++) indices.push(base + i);
      } else {
        const indexData = readAccessor(gltf, bin, primitive.indices);
        for (const value of indexData.values) indices.push(base + value);
      }
    }
  }
  if (!positions.length || positions.length / 3 > 65_535) throw new Error('Modèle de voiture incompatibles');
  const imageView = gltf.images?.[0]?.bufferView;
  let image: Uint8Array | null = null;
  if (imageView !== undefined) {
    const view = gltf.bufferViews?.[imageView];
    if (view) image = bin.slice(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
    image,
  };
}

function parseGlb(buffer: ArrayBuffer): { gltf: Gltf; bin: Uint8Array } {
  const data = new DataView(buffer);
  if (data.getUint32(0, true) !== 0x46546c67) throw new Error('Le modèle n’est pas un GLB valide');
  const jsonLength = data.getUint32(12, true);
  if (data.getUint32(16, true) !== 0x4e4f534a) throw new Error('Chunk JSON glTF absent');
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength))) as Gltf;
  const binHeader = 20 + jsonLength;
  const binLength = data.getUint32(binHeader, true);
  if (data.getUint32(binHeader + 4, true) !== 0x004e4942) throw new Error('Chunk binaire glTF absent');
  return { gltf, bin: new Uint8Array(buffer, binHeader + 8, binLength) };
}

export async function loadCarModel(url: string): Promise<CarModel> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Modèle de voiture indisponible');
  const { gltf, bin } = parseGlb(await response.arrayBuffer());
  const model = parseModel(gltf, bin);
  if (!model.image && gltf.images?.[0]?.uri) {
    const imageResponse = await fetch(new URL(gltf.images[0].uri, url));
    if (imageResponse.ok) model.image = new Uint8Array(await imageResponse.arrayBuffer());
  }
  return model;
}

