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

const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function projected(model: CarModel, width: number, height: number) {
  const eye: Vec3 = [4, 3, -6];
  const target: Vec3 = [0, 0.55, 0];
  const forward = normalize(subtract(target, eye));
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = normalize(cross(right, forward));
  const count = model.positions.length / 3;
  const coordinates: { x: number; y: number; depth: number }[] = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minDepth = Infinity, maxDepth = -Infinity;
  for (let i = 0; i < count; i++) {
    const p: Vec3 = [model.positions[i * 3]!, model.positions[i * 3 + 1]!, model.positions[i * 3 + 2]!];
    const relative = subtract(p, target);
    const x = dot(relative, right);
    const y = dot(relative, up);
    const depth = dot(subtract(p, eye), forward);
    coordinates.push({ x, y, depth });
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    minDepth = Math.min(minDepth, depth); maxDepth = Math.max(maxDepth, depth);
  }
  const scale = Math.min(width / Math.max(maxX - minX, .001), height / Math.max(maxY - minY, .001)) * .82;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const clip = new Float32Array(count * 4);
  const normals = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const c = coordinates[i]!;
    clip[i * 4] = ((c.x - centerX) * scale) / (width / 2);
    clip[i * 4 + 1] = ((c.y - centerY) * scale) / (height / 2);
    clip[i * 4 + 2] = maxDepth === minDepth ? 0 : 2 * (c.depth - minDepth) / (maxDepth - minDepth) - 1;
    clip[i * 4 + 3] = 1;
    const n: Vec3 = [model.normals[i * 3]!, model.normals[i * 3 + 1]!, model.normals[i * 3 + 2]!];
    normals[i * 3] = dot(n, right);
    normals[i * 3 + 1] = dot(n, up);
    normals[i * 3 + 2] = dot(n, forward);
  }
  return { clip, normals };
}

function shader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const result = gl.createShader(type);
  if (!result) throw new Error('Shader WebGL indisponible');
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result) ?? 'Shader WebGL invalide');
  return result;
}

function program(gl: WebGLRenderingContext): WebGLProgram {
  const result = gl.createProgram();
  if (!result) throw new Error('Programme WebGL indisponible');
  const vertex = shader(gl, gl.VERTEX_SHADER, 'attribute vec4 aClip;attribute vec3 aNormal;attribute vec2 aUv;varying vec3 vNormal;varying vec2 vUv;void main(){gl_Position=aClip;vNormal=aNormal;vUv=aUv;}');
  const fragment = shader(gl, gl.FRAGMENT_SHADER, 'precision mediump float;varying vec3 vNormal;varying vec2 vUv;uniform sampler2D uTexture;uniform float uHasTexture;void main(){vec4 color=texture2D(uTexture,vUv);if(uHasTexture<0.5){color=vec4(0.92,0.95,1.0,1.0);}float diffuse=max(dot(normalize(vNormal),normalize(vec3(-0.35,0.8,0.45))),0.0);gl_FragColor=vec4(color.rgb*(0.58+0.42*diffuse),color.a);}');
  gl.attachShader(result, vertex);
  gl.attachShader(result, fragment);
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result) ?? 'Programme WebGL invalide');
  return result;
}

async function texture(gl: WebGLRenderingContext, bytes: Uint8Array): Promise<WebGLTexture | null> {
  const url = URL.createObjectURL(new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'image/png' }));
  try {
    const image = new Image();
    image.src = url;
    if (image.decode) await image.decode();
    else await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Texture illisible'));
    });
    const result = gl.createTexture();
    if (!result) return null;
    gl.bindTexture(gl.TEXTURE_2D, result);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function attribute(gl: WebGLRenderingContext, program: WebGLProgram, name: string, buffer: WebGLBuffer, size: number) {
  const location = gl.getAttribLocation(program, name);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
}

export async function renderCar(canvas: HTMLCanvasElement, model: CarModel, gl: WebGLRenderingContext) {
  const prog = program(gl);
  const { clip, normals } = projected(model, canvas.width, canvas.height);
  const clipBuffer = gl.createBuffer();
  const normalBuffer = gl.createBuffer();
  const uvBuffer = gl.createBuffer();
  const indexBuffer = gl.createBuffer();
  if (!clipBuffer || !normalBuffer || !uvBuffer || !indexBuffer) throw new Error('Tampons WebGL indisponibles');
  gl.useProgram(prog);
  attribute(gl, prog, 'aClip', clipBuffer, 4);
  gl.bindBuffer(gl.ARRAY_BUFFER, clipBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, clip, gl.STATIC_DRAW);
  attribute(gl, prog, 'aNormal', normalBuffer, 3);
  gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, normals, gl.STATIC_DRAW);
  attribute(gl, prog, 'aUv', uvBuffer, 2);
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, model.uvs, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.STATIC_DRAW);
  let carTexture: WebGLTexture | null = null;
  if (model.image) {
    try { carTexture = await texture(gl, model.image); } catch { carTexture = null; }
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, carTexture);
  gl.uniform1i(gl.getUniformLocation(prog, 'uTexture'), 0);
  gl.uniform1f(gl.getUniformLocation(prog, 'uHasTexture'), carTexture ? 1 : 0);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.drawElements(gl.TRIANGLES, model.indices.length, gl.UNSIGNED_SHORT, 0);
}
