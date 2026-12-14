import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Camera, Check, RotateCcw, RotateCw, Upload, X, ZoomIn } from 'lucide-react';
import { acceptedPhotos, optimizePhoto, openPhoto } from '../utils/photo';
import { spring, Tech } from './TabKit';
import { CloudWaves } from './ProfileSky';
import FoodAvatar from './FoodAvatar';
import { ProfileAvatar } from './ProfileIdentity';
import avatarNames from '../utils/avatarNames';
import useReducedMotion from '../hooks/useReducedMotion';
import './AvatarEditor.css';

const center = { x: 0, y: 0, zoom: 1, turn: 0 };
const clamp = (n, bound) => Math.min(bound, Math.max(-bound, n));

// All offsets are relative to the square viewport. The same transform is used at export.
function geometry(image, view) {
  const scale = view.zoom / Math.min(image.naturalWidth, image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  const odd = view.turn % 2 !== 0;
  return { w, h, x: clamp(view.x, ((odd ? h : w) - 1) / 2), y: clamp(view.y, ((odd ? w : h) - 1) / 2) };
}

function draw(canvas, image, view) {
  const ctx = canvas.getContext('2d');
  const { x, y, w, h } = geometry(image, view);
  const size = canvas.width;
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.translate((.5 + x) * size, (.5 + y) * size);
  ctx.rotate(view.turn * Math.PI / 2);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, -w * size / 2, -h * size / 2, w * size, h * size);
  ctx.restore();
}

function exportPhoto(image, view) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  draw(canvas, image, view);
  for (const quality of [.88, .78, .65, .5]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= 48000) return data;
  }
  throw new Error('Choose a less detailed photo.');
}

function Crop({ image, view, update }) {
  const canvas = useRef(null);
  const drag = useRef(null);
  useLayoutEffect(() => { draw(canvas.current, image, view); }, [image, view]);

  function move(patch) {
    const next = { ...view, ...patch };
    const { x, y } = geometry(image, next);
    update({ ...next, x, y });
  }
  function rotate(step) {
    move({ turn: view.turn + step, x: -step * view.y, y: step * view.x });
  }
  return <>
    <canvas className="crop-circle" width="576" height="576" ref={canvas} tabIndex={0}
      aria-label="Photo preview. Drag or use the arrow keys to reposition."
      onPointerDown={e => {
        if (!e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, left: e.clientX, top: e.clientY, size: e.currentTarget.clientWidth, ...view };
      }}
      onLostPointerCapture={() => { drag.current = null; }}
      onPointerMove={e => {
        const d = drag.current;
        if (d?.id === e.pointerId) move({ x: d.x + (e.clientX - d.left) / d.size, y: d.y + (e.clientY - d.top) / d.size });
      }}
      onKeyDown={e => {
        const delta = { ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0] }[e.key];
        if (!delta) return;
        e.preventDefault();
        move({ x: view.x + delta[0] * .03, y: view.y + delta[1] * .03 });
      }} />
    <p>Drag to reposition</p>
    <label className="avatar-scale"><ZoomIn size={20} />Zoom
      <input type="range" min="1" max="4" step=".01" value={view.zoom}
        onChange={e => move({ zoom: Number(e.target.value) })} />
    </label>
    <div className="avatar-tools">
      <button type="button" onClick={() => rotate(-1)} aria-label="Rotate left"><RotateCcw size={19} /></button>
      <button type="button" onClick={() => update(center)}>Reset</button>
      <button type="button" onClick={() => rotate(1)} aria-label="Rotate right"><RotateCw size={19} /></button>
    </div>
  </>;
}

export default function AvatarEditor({ user, onClose, onApply }) {
  const dialog = useRef(null);
  const fileInput = useRef(null);
  const reduced = useReducedMotion();
  const [view, setView] = useState(center);
  const [image, setImage] = useState(null);
  const [optimizing, setOptimizing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (image) dialog.current.querySelector('canvas')?.focus({ preventScroll: true });
  }, [image]);

  async function loadPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    setOptimizing(true);
    try {
      const source = await openPhoto(await optimizePhoto(file));
      setView(center);
      setImage(source);
    } catch { setError('This photo couldn’t be opened. Try another image.'); }
    finally { setOptimizing(false); setBusy(false); }
  }

  async function apply(value) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onApply(image ? exportPhoto(image, view) : value);
      onClose();
    } catch {
      setError('Couldn’t save this avatar. Please try again.');
      setBusy(false);
    }
  }
  return createPortal(<dialog ref={dialog} aria-labelledby="avatar-title" className="avatar-editor"
    onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
    onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <motion.section initial={reduced ? false : { opacity: 0, y: 35, scale: .92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}>
      <CloudWaves className="avatar-clouds" />
      <button type="button" className="avatar-close" aria-label="Close avatar editor" disabled={busy} onClick={onClose}><X size={18}/></button>
      <h2 id="avatar-title"><Tech>{image ? 'Edit photo' : 'Choose avatar'}</Tech></h2>
      {image ? <>
        <Crop image={image} view={view} update={setView} />
        <div className="avatar-actions">
          <button type="button" disabled={busy} onClick={() => { setImage(null); setError(''); }}>Back</button>
          <button type="button" disabled={busy} className="avatar-primary" onClick={() => apply()}>
            <Check size={18}/>Use photo
          </button>
        </div>
      </> : <>
        <ProfileAvatar user={user} className="avatar-preview" />
        <button type="button" className="avatar-primary" disabled={busy} onClick={() => fileInput.current.click()}>
          <Upload size={17}/>{optimizing ? <motion.span role="status" animate={reduced ? undefined : { opacity: [.55, 1, .55] }}
            transition={{ repeat: Infinity, duration: 1.2 }}>Optimizing photo…</motion.span> : 'Upload Photo'}
        </button>
        <input ref={fileInput} type="file" accept={acceptedPhotos} hidden onChange={loadPhoto} />
        <h3>Suggested avatars</h3>
        <div className="avatar-tray">
          {Object.entries(avatarNames).map(([key, name]) => <motion.button key={key} type="button"
            aria-label={name} title={name} aria-pressed={key === user.avatar} disabled={busy}
            onClick={() => apply(key)} whileHover={reduced ? undefined : { scale: 1.11, y: -3 }}
            whileTap={reduced ? undefined : { scale: .83, rotate: -9 }} transition={spring}>
            <FoodAvatar avatar={key} />
          </motion.button>)}
        </div>
        {user.avatar && <button type="button" className="avatar-remove" disabled={busy} onClick={() => apply(null)}>Remove avatar</button>}
      </>}
      {busy && <p role="status">Updating…</p>}
      {error && <p role="alert">{error}</p>}
    </motion.section>
  </dialog>, document.body);
}

export function Portrait({ user, disabled, onOpen }) {
  const reduced = useReducedMotion();
  return <motion.button type="button" className="portrait-launch" aria-label="Change profile photo"
    aria-haspopup="dialog" disabled={disabled} onClick={onOpen} transition={spring}
    whileTap={reduced ? undefined : { scale: .94 }} whileHover={reduced ? undefined : { scale: 1.04 }}>
    <ProfileAvatar user={user} shared />
    <span className="profile-photo-button"><Camera size={18} aria-hidden="true" /></span>
  </motion.button>;
}
