/** Voiture réellement en 3D : couche WebGL dans la scène MapLibre (suit inclinaison, rotation, zoom). */
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MlMap } from 'maplibre-gl';
import { loadCarModel, type CarModel } from './gltf';

export interface CarState { lon: number; lat: number; heading: number; pixels: number; tint: [number, number, number] | null }

const VS = `attribute vec3 aPos;attribute vec3 aNormal;attribute vec2 aUv;uniform mat4 uMatrix;uniform mat3 uNormal;
varying vec3 vNormal;varying vec2 vUv;
void main(){vNormal=uNormal*aNormal;vUv=aUv;gl_Position=uMatrix*vec4(aPos,1.0);}`;
const FS = `precision mediump float;varying vec3 vNormal;varying vec2 vUv;uniform sampler2D uTexture;uniform float uHasTexture;uniform vec4 uTint;
void main(){vec3 c=uHasTexture>0.5?texture2D(uTexture,vUv).rgb:vec3(0.9);
float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
if(uTint.a>0.5&&sat>0.25){c=uTint.rgb*(0.55+0.45*max(c.r,max(c.g,c.b)));}
float light=max(dot(normalize(vNormal),normalize(vec3(-0.4,-0.3,0.85))),0.0);
gl_FragColor=vec4(c*(0.55+0.55*light),1.0);}`;

/** Matrice colonne-major : modèle (Y haut, Z avant) → Mercator, cap en degrés depuis le nord. */
export function modelMatrix(x: number, y: number, z: number, scale: number, headingDeg: number): number[] {
  const h = (headingDeg * Math.PI) / 180;
  const s = Math.sin(h), c = Math.cos(h);
  // Mercator : x vers l'est, y vers le SUD, z vers le haut.
  return [
    -c * scale, -s * scale, 0, 0, // axe X du modèle (gauche de la voiture)
    0, 0, scale, 0,               // axe Y (haut)
    s * scale, -c * scale, 0, 0,  // axe Z (avant)
    x, y, z, 1,
  ];
}

export function multiply(a: ArrayLike<number>, b: ArrayLike<number>): number[] {
  const out = new Array<number>(16);
  for (let col = 0; col < 4; col++)
    for (let row = 0; row < 4; row++)
      out[col * 4 + row] = a[row]! * b[col * 4]! + a[4 + row]! * b[col * 4 + 1]! + a[8 + row]! * b[col * 4 + 2]! + a[12 + row]! * b[col * 4 + 3]!;
  return out;
}

/** Pixels à l'écran par unité Mercator autour d'un point ; null s'il est derrière la caméra. */
export function pixelsPerUnit(m: ArrayLike<number>, [x, y, z]: [number, number, number], width: number, height: number, probe: number) {
  const screen = (px: number, py: number) => {
    const w = m[3]! * px + m[7]! * py + m[11]! * z + m[15]!;
    return w > 0 ? [((m[0]! * px + m[4]! * py + m[8]! * z + m[12]!) / w) * (width / 2), ((m[1]! * px + m[5]! * py + m[9]! * z + m[13]!) / w) * (height / 2)] : null;
  };
  const o = screen(x, y), east = screen(x + probe, y), north = screen(x, y - probe);
  if (!o || !east || !north) return null;
  return Math.max(Math.hypot(east[0]! - o[0]!, east[1]! - o[1]!), Math.hypot(north[0]! - o[0]!, north[1]! - o[1]!)) / probe;
}

export function createCarLayer(getState: () => CarState | null): CustomLayerInterface {
  let map: MlMap;
  let model: CarModel | null = null;
  let program: WebGLProgram | null = null;
  let buffers: WebGLBuffer[] = [];
  let texture: WebGLTexture | null = null;
  let length = 1, floor = 0;

  const shader = (gl: WebGL2RenderingContext, type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };

  async function load(gl: WebGL2RenderingContext) {
    model = await loadCarModel(new URL('./models/car/sedan.glb', document.baseURI).href);
    let minZ = Infinity, maxZ = -Infinity;
    floor = Infinity;
    for (let i = 0; i < model.positions.length; i += 3) {
      floor = Math.min(floor, model.positions[i + 1]!);
      minZ = Math.min(minZ, model.positions[i + 2]!);
      maxZ = Math.max(maxZ, model.positions[i + 2]!);
    }
    length = maxZ - minZ || 1;
    if (model.image) {
      const bitmap = await createImageBitmap(new Blob([model.image.slice().buffer as ArrayBuffer], { type: 'image/png' }));
      texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      // MapLibre laisse ces réglages dans l'état de son dernier envoi.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    map.triggerRepaint();
  }

  return {
    id: 'car-3d',
    type: 'custom',
    renderingMode: '3d',
    onAdd(m: MlMap, context: WebGLRenderingContext | WebGL2RenderingContext) {
      map = m;
      const gl = context as WebGL2RenderingContext;
      program = gl.createProgram()!;
      gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, VS));
      gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(program);
      buffers = [];
      texture = null;
      void load(gl).catch((e) => console.warn('Modèle de voiture indisponible', e));
    },
    render(context: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
      const state = getState();
      if (!state || !model || !program) return;
      const gl = context as WebGL2RenderingContext;
      gl.bindVertexArray?.(null);
      gl.useProgram(program);
      if (!buffers.length) {
        for (const [target, data] of [[gl.ARRAY_BUFFER, model.positions], [gl.ARRAY_BUFFER, model.normals],
          [gl.ARRAY_BUFFER, model.uvs], [gl.ELEMENT_ARRAY_BUFFER, model.indices]] as const) {
          const b = gl.createBuffer()!;
          gl.bindBuffer(target, b);
          gl.bufferData(target, data, gl.STATIC_DRAW);
          buffers.push(b);
        }
      }
      (['aPos', 'aNormal', 'aUv'] as const).forEach((name, i) => {
        const at = gl.getAttribLocation(program!, name);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]!);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[3]!);

      const elevation = map.queryTerrainElevation([state.lon, state.lat]) ?? 0;
      const origin = MercatorCoordinate.fromLngLat([state.lon, state.lat], elevation);
      // La taille est mesurée à l'écran : ni le zoom, ni l'inclinaison, ni le relief ne la font grossir.
      const projection = args.defaultProjectionData.mainMatrix as unknown as number[];
      const canvas = map.getCanvas();
      const perUnit = pixelsPerUnit(projection, [origin.x, origin.y, origin.z ?? 0], canvas.clientWidth, canvas.clientHeight,
        10 * origin.meterInMercatorCoordinateUnits());
      if (!perUnit) return;
      const scale = state.pixels / (perUnit * length);
      const local = modelMatrix(origin.x, origin.y, (origin.z ?? 0) - floor * scale, scale, state.heading);
      gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uMatrix'), false,
        new Float32Array(multiply(projection, local)));
      const n = modelMatrix(0, 0, 0, 1, state.heading);
      gl.uniformMatrix3fv(gl.getUniformLocation(program, 'uNormal'), false,
        new Float32Array([n[0]!, n[1]!, n[2]!, n[4]!, n[5]!, n[6]!, n[8]!, n[9]!, n[10]!]));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(gl.getUniformLocation(program, 'uTexture'), 0);
      gl.uniform1f(gl.getUniformLocation(program, 'uHasTexture'), texture ? 1 : 0);
      gl.uniform4f(gl.getUniformLocation(program, 'uTint'), ...(state.tint ?? [0, 0, 0]), state.tint ? 1 : 0);
      // La voiture reste visible : elle ne doit pas disparaître sous un bâtiment ou le relief.
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.STENCIL_TEST);
      gl.drawElements(gl.TRIANGLES, model.indices.length, gl.UNSIGNED_SHORT, 0);
    },
    onRemove(_: MlMap, context: WebGLRenderingContext | WebGL2RenderingContext) {
      buffers.forEach((b) => context.deleteBuffer(b));
      buffers = [];
      if (texture) context.deleteTexture(texture);
      if (program) context.deleteProgram(program);
      program = null;
    },
  };
}
