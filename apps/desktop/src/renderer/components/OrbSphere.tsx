import React, { useEffect, useRef, useState } from 'react';
import { approach, CALM_FRAME_MS, orbAtRest, orbTargets, type OrbMotionState } from '../lib/orbMotion';

/**
 * The Apollo orb: a smooth glass sphere with a slow, soft color flow. One fragment
 * shader draws it (domain warped noise on a sphere, a rim light, a specular
 * highlight that follows the pointer, and a ripple on click). The voice level
 * speeds up and brightens the flow. If WebGL is not available it falls back to
 * the plain CSS orb, so the app never shows a blank spot.
 */
const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';

const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform float u_time, u_energy, u_swirl, u_err, u_hover, u_click;
uniform vec2 u_ptr;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 2; i++) { v += a * noise(p); p = p * 2.02 + vec2(1.7, 9.2); a *= 0.5; }
  return v / 0.75; // two soft octaves: broad, calm shapes with no fine speckle
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / (0.5 * min(u_res.x, u_res.y));
  float R = 0.74;
  vec2 p = uv / R;
  float r = length(p);

  // The glow must reach zero before the canvas edge, or the square shows against the desktop.
  float edge = 1.0 - smoothstep(0.62, 0.98, length(uv));
  float glow = exp(-max(r - 1.0, 0.0) * 5.0) * (0.3 + 0.55 * u_energy) * edge;
  vec3 gcol = mix(vec3(0.25, 0.42, 1.0), vec3(0.62, 0.35, 1.0), 0.5 + 0.5 * sin(u_time * 0.5));

  vec3 col = vec3(0.0);
  float a = 0.0;
  if (r < 1.0) {
    float z = sqrt(1.0 - r * r);
    vec3 n = normalize(vec3(p, z));
    vec3 L = normalize(vec3(-0.45 + u_ptr.x * 0.7 * u_hover, 0.6 + u_ptr.y * 0.7 * u_hover, 0.8));
    float t = u_time * (0.1 + 0.2 * u_swirl);

    vec2 q = n.xy * 0.9;
    vec2 w = vec2(fbm(q + vec2(t * 0.9, -t * 0.6)), fbm(q + vec2(-t * 0.7, t * 0.8) + 4.2));
    float f = fbm(q + 1.9 * (w - 0.5) + vec2(0.0, t * 0.5) + u_ptr * 0.35 * u_hover);

    vec3 c1 = vec3(0.10, 0.45, 1.00);
    vec3 c2 = vec3(0.46, 0.26, 1.00);
    vec3 c3 = vec3(0.78, 0.42, 1.00);
    vec3 c4 = vec3(0.30, 0.74, 1.00);
    vec3 base = mix(c1, c2, smoothstep(0.15, 0.85, f));
    base = mix(base, c4, smoothstep(0.2, 1.0, w.x) * (0.25 + 0.25 * u_energy));
    base = mix(base, c3, smoothstep(0.2, 1.0, w.y) * (0.2 + 0.3 * u_energy));
    base = mix(base, vec3(1.0, 0.3, 0.28), u_err);

    float diff = clamp(dot(n, L), 0.0, 1.0);
    col = base * (0.5 + 0.7 * diff);
    col += base * 0.35 * pow(z, 2.0);
    float fres = pow(1.0 - z, 2.6);
    col += vec3(0.7, 0.86, 1.0) * fres * (0.3 + 0.2 * u_hover);
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    col += vec3(1.0) * pow(max(dot(n, H), 0.0), 20.0) * 0.16;
    col += vec3(1.0) * smoothstep(1.1, 0.3, length(p - vec2(-0.36, 0.5))) * 0.05;

    if (u_click >= 0.0) {
      float d = abs(r - u_click);
      col += vec3(0.8, 0.9, 1.0) * smoothstep(0.14, 0.0, d) * (1.0 - u_click) * 0.7;
    }
    a = smoothstep(1.0, 0.975, r);
  }

  float ga = glow * 0.9;
  vec3 rgb = col * a + gcol * ga * (1.0 - a);
  float alpha = a + ga * (1.0 - a);
  gl_FragColor = vec4(rgb, alpha);
}`;

export interface OrbSphereProps {
  /** Diameter of the sphere in CSS pixels. */
  size: number;
  state: OrbMotionState;
  /** Microphone level, 0 to 1. */
  level: number;
  onActivate?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  ariaLabel: string;
}

const BACKING = 76; // canvas size for a 56px sphere (sphere radius is 74% of the canvas)
const BASE_SPHERE = 56;

export function OrbSphere(p: OrbSphereProps): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const live = useRef({ state: p.state, level: p.level });
  const pointer = useRef({ x: 0, y: 0, over: false });
  const clickAt = useRef<number | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    live.current = { state: p.state, level: p.level };
  }, [p.state, p.level]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = Math.round(BACKING * dpr);
    el.height = Math.round(BACKING * dpr);
    const gl = el.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!gl) {
      console.warn('orb: WebGL is not available, using the plain orb');
      setFallback(true);
      return;
    }
    const compile = (type: number, src: string): WebGLShader | null => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s;
      console.warn(`orb shader did not compile: ${gl.getShaderInfoLog(s) ?? ''}`);
      return null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) {
      setFallback(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn(`orb shader did not link: ${gl.getProgramInfoLog(prog) ?? ''}`);
      setFallback(true);
      return;
    }
    el.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      setFallback(true);
    });
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0, 0, el.width, el.height);
    const u = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, n);
    const uRes = u('u_res');
    const uTime = u('u_time');
    const uEnergy = u('u_energy');
    const uSwirl = u('u_swirl');
    const uErr = u('u_err');
    const uHover = u('u_hover');
    const uClick = u('u_click');
    const uPtr = u('u_ptr');

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sm = { swirl: 0.35, energy: 0.15, error: 0, hover: 0, level: 0, px: 0, py: 0 };
    let time = Math.random() * 100;
    let last = performance.now();
    // When the last drawing was made, so a resting orb can skip screen refreshes.
    let drawnAt = 0;
    let raf = 0;
    let stopped = false;

    const frame = (now: number): void => {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { state, level } = live.current;
      sm.level = approach(sm.level, level, 14, dt);
      const tg = orbTargets(state, sm.level, time);
      sm.swirl = approach(sm.swirl, tg.swirl, 3, dt);
      sm.energy = approach(sm.energy, tg.energy, 5, dt);
      sm.error = approach(sm.error, tg.error, 6, dt);
      sm.hover = approach(sm.hover, pointer.current.over ? 1 : 0, 8, dt);
      sm.px = approach(sm.px, pointer.current.x, 12, dt);
      sm.py = approach(sm.py, pointer.current.y, 12, dt);
      time += dt * (reduced ? 0.15 : 1) * (0.6 + sm.swirl * 0.4);
      let click = -1;
      if (clickAt.current !== null) {
        click = (now - clickAt.current) / 700;
        if (click > 1) {
          clickAt.current = null;
          click = -1;
        }
      }
      const rest = orbAtRest(state, sm, tg, pointer.current.over, click >= 0);
      if (rest && now - drawnAt < CALM_FRAME_MS) return;
      drawnAt = now;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, el.width, el.height);
      gl.uniform1f(uTime, time);
      gl.uniform1f(uEnergy, sm.energy);
      gl.uniform1f(uSwirl, sm.swirl);
      gl.uniform1f(uErr, sm.error);
      gl.uniform1f(uHover, sm.hover);
      gl.uniform1f(uClick, click);
      gl.uniform2f(uPtr, sm.px, sm.py);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }, []);

  const onMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    pointer.current = {
      x: Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)),
      y: Math.max(-1, Math.min(1, -(((e.clientY - r.top) / r.height) * 2 - 1))),
      over: true,
    };
  };

  const scale = p.size / BASE_SPHERE;
  return (
    <div
      role="button"
      className="apollo-nowash"
      tabIndex={0}
      aria-label={p.ariaLabel}
      onPointerMove={onMove}
      onPointerEnter={onMove}
      onPointerLeave={() => {
        pointer.current = { x: 0, y: 0, over: false };
      }}
      onClick={() => {
        clickAt.current = performance.now();
        p.onActivate?.();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          clickAt.current = performance.now();
          p.onActivate?.();
        }
      }}
      onContextMenu={p.onContextMenu}
      style={{ position: 'relative', width: p.size, height: p.size, transition: 'all var(--dur) var(--ease)', cursor: 'pointer', outline: 'none' }}
    >
      {fallback ? (
        <div className={`apollo-orb apollo-orb-${p.state}`} style={{ width: '100%', height: '100%' }} />
      ) : (
        <canvas
          ref={canvas}
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: BACKING,
            height: BACKING,
            transform: `translate(-50%, -50%) scale(${scale})`,
            transition: 'transform var(--dur) var(--ease)',
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}
