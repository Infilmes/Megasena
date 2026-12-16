import * as T from 'three';
import { depthAt, validateDepth, motionAt, type DepthField } from './nakedEyeMath.ts';
import { PresentationClock, PRESENTATION_MS, AUTO_DISSOLVE_MS, TAP_DISSOLVE_MS } from './presentation.ts';

export interface FrameEvidence { elapsedMs: number; dissolve: number; closed: boolean;
  compositorEndMs?: number; compositorOpacity?: number; event?: 'tap' }
export interface SceneOptions {
  image: HTMLImageElement;
  depth: DepthField;
  reducedMotion?: boolean;
  onFrame?: (frame: FrameEvidence) => void;
  onClosed?: () => void;
}

const mask = `
uniform float dissolve; uniform float reducedMotion;
float hash21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x),f.y);}
float keepPixel(vec2 uv){
 if(dissolve<=0.)return 1.; if(dissolve>=1.)return 0.;
 if(reducedMotion>.5)return 1.-dissolve;
 vec2 p=uv*vec2(5.5,8.);
 float cloud=.58*noise(p+vec2(sin(uv.y*9.+dissolve*4.)*.8,-dissolve*2.1))+.27*noise(p*2.07+9.1)+.15*noise(p*4.17-5.3);
 float edge=uv.y+(cloud-.5)*.4;
 return smoothstep(mix(-.35,1.35,dissolve)-.06,mix(-.35,1.35,dissolve)+.16,edge);
}`;

/** Reuses the existing depth-mesh mathematics; consumes an actual neural map.
 * The browser renderer is a component under evaluation, not mobile approval.
 */
export class NakedEyeScene {
  private readonly renderer: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly camera = new T.Camera();
  private readonly texture: T.Texture;
  private readonly materials: T.ShaderMaterial[] = [];
  private readonly geometries: T.BufferGeometry[] = [];
  private readonly observer: ResizeObserver;
  private readonly uniforms;
  private clock: PresentationClock | null = null;
  private frame = 0;
  private deadlineTimer: ReturnType<typeof setTimeout> | null = null;
  private envelope: Animation | null = null;
  private closed = false;
  private revealed = false;
  private pendingReveal = false;

  constructor(private readonly host: HTMLElement, private readonly options: SceneOptions) {
    if (options.depth.origin !== 'neural') throw new Error('Neural depth is required');
    validateDepth(options.depth);
    if (!options.image.complete || options.image.naturalWidth === 0) throw new Error('Image must be decoded');
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setClearColor(0, 0);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.domElement.setAttribute('aria-label', 'Ilustração com profundidade e dissolução');
    host.appendChild(this.renderer.domElement);
    this.texture = new T.Texture(options.image);
    this.texture.colorSpace = T.SRGBColorSpace;
    this.texture.needsUpdate = true;
    this.uniforms = { photo: { value: this.texture }, advance: { value: 0 },
      shift: { value: new T.Vector2() }, dissolve: { value: 0 },
      reducedMotion: { value: options.reducedMotion ? 1 : 0 }, pixels: { value: this.renderer.getPixelRatio() } };
    const geometry = new T.PlaneGeometry(2, 2, 72, 128);
    this.geometries.push(geometry);
    const uv = geometry.getAttribute('uv');
    const depths = new Float32Array(uv.count);
    for (let i = 0; i < uv.count; i++) depths[i] = depthAt(options.depth, uv.getX(i), 1 - uv.getY(i));
    geometry.setAttribute('aDepth', new T.BufferAttribute(depths, 1));
    const material = new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true,
      vertexShader: `attribute float aDepth;uniform float advance;uniform vec2 shift;varying vec2 tex;
      void main(){tex=uv;float d=smoothstep(.1,.96,aDepth);vec2 q=(position.xy*1.035+shift*d)/(1.-d*advance);gl_Position=vec4(q,.65-d*.95,1.);}`,
      fragmentShader: `uniform sampler2D photo;varying vec2 tex;${mask}
      void main(){vec4 color=texture2D(photo,tex);color.a*=keepPixel(vec2(tex.x,1.-tex.y));gl_FragColor=color;\n#include <colorspace_fragment>\n}` });
    this.materials.push(material);
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.addImageDust(options.image, options.depth);
    const resize = () => this.renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
    this.observer = new ResizeObserver(resize);
    this.observer.observe(host);
    resize();
    this.renderer.compile(this.scene, this.camera);
    this.renderer.initTexture(this.texture);
    this.frame = requestAnimationFrame(this.draw);
  }

  private addImageDust(image: HTMLImageElement, depth: DepthField): void {
    const canvas = document.createElement('canvas');
    canvas.width = depth.width; canvas.height = depth.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image sampling unavailable');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const count = canvas.width * canvas.height;
    const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3), delays = new Float32Array(count);
    const color = new T.Color();
    for (let i = 0; i < count; i++) {
      const x = i % canvas.width, y = Math.floor(i / canvas.width);
      positions.set([x / (canvas.width - 1) * 2 - 1, 1 - y / (canvas.height - 1) * 2, depth.data[i] / 255], i * 3);
      color.setRGB(pixels[i * 4] / 255, pixels[i * 4 + 1] / 255, pixels[i * 4 + 2] / 255, T.SRGBColorSpace);
      colors.set([color.r, color.g, color.b], i * 3);
      delays[i] = Math.min(.94, Math.max(.06, y / canvas.height * .85 + .15 * Math.sin(x * 1.7 + y * .3)));
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    geometry.setAttribute('delay', new T.BufferAttribute(delays, 1));
    this.geometries.push(geometry);
    const material = new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 color;attribute float delay;uniform float dissolve;uniform float reducedMotion;uniform float advance;uniform float pixels;varying vec3 tint;varying float alpha;
      void main(){float t=clamp((dissolve-delay)/.28,0.,1.);float band=smoothstep(delay-.04,delay+.02,dissolve)*(1.-smoothstep(delay+.02,delay+.3,dissolve));alpha=band*(1.-dissolve)*(1.-reducedMotion);tint=color;vec2 p=position.xy/(1.-position.z*advance);p+=vec2(sin(position.x*23.+t*5.)*.08,t*.3);gl_Position=vec4(p,-.5,1.);gl_PointSize=(1.+2.*position.z)*pixels;}`,
      fragmentShader: `uniform float dissolve;varying vec3 tint;varying float alpha;void main(){if(dissolve<=0.||dissolve>=1.)discard;float grain=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(tint,alpha*grain);\n#include <colorspace_fragment>\n}` });
    this.materials.push(material);
    const particles = new T.Points(geometry, material);
    particles.frustumCulled = false;
    particles.renderOrder = 2;
    this.scene.add(particles);
  }

  private draw = (now: number): void => {
    if (this.closed) return;
    if (!this.clock) {
      this.clock = new PresentationClock(now);
      // GPU readback or a busy JS frame can delay resource cleanup. A compositor
      // envelope independently makes every image/dust pixel transparent at the
      // absolute deadline, without waiting for another WebGL draw call.
      this.envelope = this.renderer.domElement.animate([
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: AUTO_DISSOLVE_MS / PRESENTATION_MS },
        { opacity: 0, offset: 1 },
      ], { duration: PRESENTATION_MS, fill: 'forwards' });
      this.envelope.startTime = now;
      this.deadlineTimer = setTimeout(() => this.close(), PRESENTATION_MS);
    }
    const elapsedMs = now - this.clock.startedAt;
    const progress = this.clock.progress(now);
    const motion = motionAt(elapsedMs / 1000, this.options.reducedMotion ? 0 : 1);
    this.uniforms.advance.value = motion.advance;
    this.uniforms.shift.value.set(motion.x, motion.y);
    this.uniforms.dissolve.value = progress;
    this.renderer.render(this.scene, this.camera);
    if (this.pendingReveal) {
      this.pendingReveal = false;
      this.reveal();
    }
    this.options.onFrame?.({ elapsedMs, dissolve: progress, closed: progress >= 1 });
    if (progress >= 1) this.close();
    else this.frame = requestAnimationFrame(this.draw);
  };

  reveal(): void {
    if (this.closed || this.revealed) return;
    if (!this.clock) {
      // A tap in the same task that creates the scene must not be lost.
      this.pendingReveal = true;
      return;
    }
    this.revealed = true;
    const now = performance.now();
    const opacity = Number(getComputedStyle(this.renderer.domElement).opacity);
    this.clock.reveal(now);
    this.options.onFrame?.({ elapsedMs: now - this.clock.startedAt,
      dissolve: this.clock.progress(now), closed: false, event: 'tap' });
    this.envelope?.cancel();
    this.envelope = this.renderer.domElement.animate([{ opacity }, { opacity: 0 }],
      { duration: Math.min(TAP_DISSOLVE_MS, Math.max(1, this.clock.deadline - now)), fill: 'forwards', easing: 'ease-in-out' });
    this.envelope.startTime = now;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    const endTime = this.envelope?.effect?.getComputedTiming().endTime;
    this.options.onFrame?.({ elapsedMs: this.clock ? performance.now() - this.clock.startedAt : 0,
      dissolve: 1, closed: true,
      compositorEndMs: typeof endTime === 'number' ? endTime : undefined,
      compositorOpacity: Number(getComputedStyle(this.renderer.domElement).opacity) });
    this.dispose();
    this.options.onClosed?.();
  }

  dispose(): void {
    this.closed = true;
    cancelAnimationFrame(this.frame);
    if (this.deadlineTimer !== null) clearTimeout(this.deadlineTimer);
    this.envelope?.cancel();
    this.observer.disconnect();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.texture.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
