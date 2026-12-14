import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import useReducedMotion from '../hooks/useReducedMotion';

import './LiquidWater.css';

const clamp = (v, bound) => Math.max(-bound, Math.min(bound, v));
const still = 'M0 0H160V110H0Z';
const screenAngle = () => (window.screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;

// WebKit shares accelerometer and gyroscope access across both events.
// Remember one decision per document, including denial, across dashboard visits.
let permission;
function listenForMotion(onMotion, onOrientation) {
  if (!window.isSecureContext) return;
  const gate = [window.DeviceMotionEvent, window.DeviceOrientationEvent]
    .find(api => typeof api?.requestPermission === 'function');
  let active = true;
  function connect(result) {
    if (!active || result !== 'granted') return;
    window.addEventListener('devicemotion', onMotion, { passive: true });
    window.addEventListener('deviceorientation', onOrientation, { passive: true });
  }
  function clearGesture() {
    window.removeEventListener('pointerup', activate, true);
    window.removeEventListener('click', activate, true);
  }
  function activate(event) {
    if (!event.isTrusted) return;
    clearGesture();
    // Call synchronously while the browser still recognizes the tap.
    try {
      permission = Promise.resolve(gate.requestPermission()).catch(() => 'denied');
    } catch { permission = Promise.resolve('denied'); }
    permission.then(connect);
  }
  if (!gate) connect('granted');
  else if (permission) permission.then(connect);
  else {
    window.addEventListener('pointerup', activate, { capture: true, passive: true });
    window.addEventListener('click', activate, { capture: true, passive: true });
  }
  return () => {
    active = false;
    clearGesture();
    window.removeEventListener('devicemotion', onMotion);
    window.removeEventListener('deviceorientation', onOrientation);
  };
}

// One short path per layer. Opposite edges move around the measured fill line.
function wave(phase, tilt, amplitude) {
  let path = '';
  for (let i = 0; i <= 32; i++) {
    const x = i / 32;
    const angle = 2 * Math.PI * x;
    const y = tilt * (2 * x - 1) + amplitude * (Math.sin(angle + phase) + .34 * Math.sin(2 * angle - phase * 1.3));
    path += (i ? 'L' : 'M') + i * 5 + ' ' + y.toFixed(2);
  }
  return path + 'V150H0Z';
}

export default function LiquidWater({ progress, rippleRef, sensors = true }) {
  const reduced = useReducedMotion();
  const svg = useRef(null);
  const water = useRef(null);
  const rear = useRef(null);
  const front = useRef(null);
  const gradient = useId();
  const level = useRef(0);
  const target = useRef(0);
  const wake = useRef(null);
  const fill = Math.max(0, Math.min(1, progress));

  useLayoutEffect(() => {
    target.current = fill;
    wake.current?.();
  }, [fill]);

  useEffect(() => {
    const surface = water.current;
    const frame = svg.current;
    const card = frame.parentElement;
    if (reduced) {
      level.current = target.current;
      front.current.setAttribute('d', still);
      rear.current.setAttribute('d', still);
      return;
    }
    let active = true, visible = true, running = false, animation = 0, previousTime = 0;
    let phase = 0, lift = 0, tilt = 0, velocity = 0, ripple = 0;
    let pointer = 0, gravity = 0, lastSample = null;

    function move(event) {
      const bounds = card.getBoundingClientRect();
      pointer = clamp(((event.clientX - bounds.left) / bounds.width - .5) * 16, 8);
    }
    function release() { pointer = 0; }
    function splash() { pulse(0, 5); }
    function pulse(direction, strength) {
      ripple = Math.max(ripple, strength);
      velocity = clamp(velocity + direction * strength * 7, 155);
      start();
    }

    // Use orientation for tilt when recent accelerometer readings lack gravity.
    let lastGravity = -Infinity;
    function orient({ beta, gamma }) {
      if (!running || performance.now() - lastGravity < 350) return;
      if (!Number.isFinite(beta) && !Number.isFinite(gamma)) return;
      const pitch = (beta || 0) * Math.PI / 180;
      const roll = (gamma || 0) * Math.PI / 180;
      const angle = screenAngle();
      const across = -Math.sin(roll) * Math.cos(pitch) * Math.cos(angle) - Math.sin(pitch) * Math.sin(angle);
      gravity = clamp(across * 22.5, 21);
    }

    function sense(event) {
      if (!running) return;
      const sample = event.accelerationIncludingGravity;
      const acceleration = event.acceleration;
      if (!sample && !acceleration) return;
      const angle = screenAngle();
      const lateral = v => (v?.x || 0) * Math.cos(angle) - (v?.y || 0) * Math.sin(angle);
      const across = lateral(sample);
      // Prefer gravity-free acceleration. Older devices only supply the combined vector.
      const hasLinear = acceleration && [acceleration.x, acceleration.y, acceleration.z].some(Number.isFinite);
      const ax = hasLinear ? lateral(acceleration) : lastSample ? across - lateral(lastSample) : 0;
      const strength = hasLinear ? Math.hypot(acceleration.x || 0, acceleration.y || 0, acceleration.z || 0)
        : lastSample && sample ? Math.hypot((sample.x || 0) - (lastSample.x || 0), (sample.y || 0) - (lastSample.y || 0),
          (sample.z || 0) - (lastSample.z || 0)) : 0;
      lastSample = sample;
      if (Number.isFinite(sample?.x) || Number.isFinite(sample?.y)) {
        lastGravity = performance.now();
        gravity = clamp((across - lateral(acceleration)) * 2.3, 21);
      }
      if (strength > .6) {
        ripple = Math.min(9, Math.max(ripple, strength * .7));
        velocity = clamp(velocity + clamp(ax * 2.7, 45), 155);
      }
    }

    function draw(now) {
      // React can detach the SVG one frame before passive effect cleanup.
      if (!active || !front.current || !rear.current) return;
      const dt = Math.min(.033, (now - previousTime) / 1000 || .016);
      previousTime = now;
      // Damped springs for the water level and the lateral slosh. No React renders per frame.
      lift += ((target.current - level.current) * 130 - 20 * lift) * dt;
      level.current += lift * dt;
      if (Math.abs(level.current - target.current) < .0005 && Math.abs(lift) < .005) {
        level.current = target.current;
        lift = 0;
      }
      velocity += ((gravity + pointer - tilt) * 78 - velocity * 5.8) * dt;
      tilt += velocity * dt;
      ripple = ripple > .05 ? ripple * Math.exp(-3.1 * dt) : 0;
      phase += dt * (1.8 + ripple * .7);
      const height = Math.min(100, Math.max(0, level.current * 100));
      const edge = Math.min(1, height / 10, (100 - height) / 10);
      // Even an empty or full card can show a transient ripple along its edge.
      const amplitude = (2.8 + Math.min(3, Math.abs(lift) * 4)) * edge + ripple * (.48 + .52 * edge);
      const slope = clamp(tilt, Math.min(28, height * .82, (100 - height) * .82));
      surface.setAttribute('transform', 'translate(0 ' + (100 - height).toFixed(2) + ')');
      rear.current.setAttribute('d', wave(phase * -.8 + 2, slope, amplitude * 1.15));
      front.current.setAttribute('d', wave(phase, slope, amplitude));
      if (height || target.current || ripple) animation = requestAnimationFrame(draw);
      else stop();
    }

    function stop() {
      cancelAnimationFrame(animation);
      lastGravity = -Infinity;
      running = false;
      lastSample = null;
      gravity = 0;
      frame.classList.remove('water-moving');
    }
    function start() {
      if (!active || !visible || document.hidden) { stop(); return; }
      if (running || (!target.current && !level.current && !ripple)) return;
      running = true;
      previousTime = performance.now();
      frame.classList.add('water-moving');
      animation = requestAnimationFrame(draw);
    }
    const unsubscribe = sensors ? listenForMotion(sense, orient) : null;
    rippleRef.current = pulse;
    wake.current = () => pulse(0, 4);
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      start();
    }) : null;
    observer?.observe(frame);
    document.addEventListener('visibilitychange', start);
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerleave', release);
    card.addEventListener('pointerdown', splash);
    start();
    return () => {
      active = false;
      stop();
      unsubscribe?.();
      rippleRef.current = null;
      wake.current = null;
      observer?.disconnect();
      document.removeEventListener('visibilitychange', start);
      card.removeEventListener('pointermove', move);
      card.removeEventListener('pointerleave', release);
      card.removeEventListener('pointerdown', splash);
    };
  }, [reduced, rippleRef, sensors]);

  return <svg ref={svg} viewBox="0 0 160 100" preserveAspectRatio="none" aria-hidden="true" className="water-glass">
    <defs>
      <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#9ce7ff" /><stop offset=".65" stopColor="#53bcf5" /><stop offset="1" stopColor="#319de3" />
      </linearGradient>
    </defs>
    <g ref={water} transform={'translate(0 ' + (reduced ? 100 - 100 * fill : 100) + ')'}>
      <path ref={rear} d={still} fill="#52c4fd" opacity=".72" />
      <path ref={front} d={still} fill={'url(#' + gradient + ')'} stroke="#ffffffb5" strokeWidth="1.25" />
      {!reduced && [13, 122, 46, 146, 95, 70].map((x, i) =>
        <circle key={x} cx={x} cy="0" r={1.55 + i % 3 * .83} className="water-bubble"
          style={{ animationDelay: -i * 1.3 + 's', animationDuration: 4 + i % 3 + 's' }} />)}
    </g>
  </svg>;
}
