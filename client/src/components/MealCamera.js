import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Camera, Check, ChevronLeft, ImagePlus, RotateCcw, SwitchCamera, Volume2, X, Zap, ZapOff } from 'lucide-react';
import { motion, useIsPresent } from 'motion/react';
import useReducedMotion from '../hooks/useReducedMotion';
import { acceptedPhotos, optimizePhoto } from '../utils/photo';
import './MealCamera.css';

function photoCanvas(source, width, height, scale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const framing = 'Fit the whole plate in the frame. Double-tap the viewfinder or use Flip camera to switch cameras.';
const cameraStartupTimeout = 15000;
const pressSpring = { type: 'spring', stiffness: 520, damping: 33 };

function CameraControl({ disabled, ...props }) {
  const reducedMotion = useReducedMotion();
  return <motion.button type="button" {...props} disabled={disabled}
    whileTap={disabled || reducedMotion ? undefined : { scaleX: 0.94, scaleY: 0.88 }}
    transition={pressSpring} />;
}

export default function MealCamera({ onCapture, onClose, processing, onCancelAnalysis }) {
  const reducedMotion = useReducedMotion();
  const video = useRef(null);
  const title = useRef(null);
  const deviceCapture = useRef(null);
  const upload = useRef(null);
  const lastFacing = useRef(null);
  const lastTap = useRef(null);
  const speaking = useRef(false);
  const [facing, setFacing] = useState('environment');
  const [attempt, setAttempt] = useState(0);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [notice, setNotice] = useState('');
  const [canTorch, setCanTorch] = useState(false);
  const [torch, setTorch] = useState(false);
  const [torchPending, setTorchPending] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(0);
  const [exitFrame, setExitFrame] = useState('');
  const present = useIsPresent();
  const allowDeviceCamera = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const legacyWrapper = navigator.userAgent.includes('NutriScanAndroid') && !navigator.userAgent.includes('NutriScanInlineCamera');

  useLayoutEffect(() => {
    if (present) title.current.focus({ preventScroll: true });
    else if (video.current?.videoWidth && video.current?.srcObject?.active) {
      const frame = video.current;
      setExitFrame(photoCanvas(frame, frame.videoWidth, frame.videoHeight, Math.min(1, 720 / frame.videoWidth)).toDataURL('image/jpeg', .8));
    }
  }, [photo, processing, present]);
  useEffect(() => () => {
    if (speaking.current) window.speechSynthesis.cancel();
  }, []);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (photo || !present) return;
    if (legacyWrapper) {
      setUnavailable(true);
      return;
    }
    let cancelled = false;
    let expired = false;
    let stream;
    const source = video.current;
    setReady(false);
    setUnavailable(false);
    setCanTorch(false);
    setTorch(false);
    setTorchPending(false);
    function stop() {
      stream?.getTracks().forEach(track => track.stop());
      source.srcObject = null;
    }
    const timeout = window.setTimeout(() => {
      expired = true;
      stop();
      setReady(false);
      setCanTorch(false);
      setUnavailable(true);
    }, cameraStartupTimeout);
    const clearStartupTimeout = () => window.clearTimeout(timeout);
    source.addEventListener('loadeddata', clearStartupTimeout);
    async function open() {
      try {
        const previous = lastFacing.current;
        const constraint = previous && previous !== facing ? { exact: facing } : { ideal: facing };
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: constraint }, audio: false });
        if (cancelled || expired) return stream.getTracks().forEach(track => track.stop());
        const track = stream.getVideoTracks()[0];
        lastFacing.current = facing;
        track.addEventListener('ended', () => {
          if (!cancelled && !expired) { setReady(false); setUnavailable(true); setCanTorch(false); setCapturing(false); }
        });
        setCanTorch(track.getCapabilities?.().torch === true);
        source.srcObject = stream;
      } catch (error) {
        if (cancelled || expired) return;
        clearStartupTimeout();
        stop();
        if (lastFacing.current && lastFacing.current !== facing
          && ['NotFoundError', 'OverconstrainedError', 'NotReadableError'].includes(error.name)) {
          setNotice('The other camera isn’t available. Switched back.');
          setFacing(lastFacing.current);
          return;
        }
        setUnavailable(true);
      }
    }
    open();
    return () => {
      cancelled = true;
      clearStartupTimeout();
      source.removeEventListener('loadeddata', clearStartupTimeout);
      stop();
    };
  }, [facing, photo, attempt, legacyWrapper, present]);

  function flip() {
    if (!ready || capturing || torchPending) return;
    setReady(false);
    setNotice('');
    setFacing(value => value === 'environment' ? 'user' : 'environment');
  }

  function tapViewfinder(event) {
    if (!ready || event.button !== 0 || !event.isPrimary) return;
    const previous = lastTap.current;
    const tap = { x: event.clientX, y: event.clientY, time: performance.now() };
    if (previous && tap.time - previous.time < 320 && Math.hypot(tap.x - previous.x, tap.y - previous.y) < 30) {
      lastTap.current = null;
      flip();
    } else lastTap.current = tap;
  }

  async function toggleTorch() {
    const track = video.current?.srcObject?.getVideoTracks()[0];
    if (!track || torchPending) return;
    setTorchPending(true);
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch }] });
      setTorch(track.getSettings().torch ?? !torch);
    } catch {
      setNotice('The camera light couldn’t change. Try again or move to better light.');
    } finally {
      setTorchPending(false);
    }
  }

  function capture() {
    const source = video.current;
    const stream = source?.srcObject;
    if (!ready || capturing || !source?.videoWidth || !source.videoHeight) return;
    setCapturing(true);
    setShutterFlash(value => value + 1);
    navigator.vibrate?.(12);
    setNotice('');
    const scale = Math.min(1, 1920 / Math.max(source.videoWidth, source.videoHeight));
    try {
      photoCanvas(source, source.videoWidth, source.videoHeight, scale).toBlob(image => {
        if (video.current?.srcObject !== stream) return;
        setCapturing(false);
        if (image) setPhoto(image);
        else setNotice('That photo couldn’t be captured. Try again.');
      }, 'image/jpeg', 0.92);
    } catch {
      setCapturing(false);
      setNotice('That photo couldn’t be captured. Try again.');
    }
  }

  async function choosePhoto(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setNotice('');
    setOptimizing(true);
    try { setPhoto(await optimizePhoto(file)); }
    catch { setNotice('This photo couldn’t be opened. Try another image.'); }
    finally { setOptimizing(false); }
  }

  function retake() {
    setNotice('');
    setPreview('');
    setPhoto(null);
  }

  function readInstructions() {
    window.speechSynthesis.cancel();
    speaking.current = true;
    const words = new SpeechSynthesisUtterance(photo
      ? 'Review your photo. Choose Retake to discard it, or Use photo to start analysis.'
      : unavailable ? 'The live camera couldn’t open. You can choose a photo from your device.' : framing);
    window.speechSynthesis.speak(words);
  }

  return (
    <section className="meal-camera" aria-labelledby="meal-camera-title" aria-hidden={!present || undefined}
      inert={!present ? '' : undefined} onKeyDown={event => {
      if (event.key === 'Escape' && !processing) { event.preventDefault(); onClose(); }
    }}>
      <input ref={deviceCapture} type="file" accept={acceptedPhotos} capture="environment" onChange={choosePhoto} hidden />
      <input ref={upload} type="file" accept={acceptedPhotos} onChange={choosePhoto} hidden />
      <h2 ref={title} className="meal-camera-sr" id="meal-camera-title" tabIndex={-1} data-focus-target>{processing ? 'Analyze meal photo' : photo ? 'Review photo' : 'Take a meal photo'}</h2>
      <div className="meal-camera-viewfinder" onPointerUp={photo ? undefined : tapViewfinder}>
        {photo ? (preview && <img src={preview} alt="Your captured meal photo" onError={() => setNotice('A preview isn’t available for this image. You can retake it or try using it.')} />)
          : <video ref={video} autoPlay muted playsInline onLoadedData={event => {
              if (event.currentTarget.srcObject?.active) setReady(true);
            }}
              data-live={ready || undefined} data-front={facing === 'user' || undefined} aria-label="Live camera preview" />}
        {exitFrame && <img src={exitFrame} alt="" data-front={facing === 'user' || undefined} />}
        {!photo && (unavailable ? <div className="meal-camera-empty" role={legacyWrapper ? 'status' : 'alert'}><Camera size={28} aria-hidden="true" /><p>{legacyWrapper
          ? 'Take a picture with your device camera, then review it here.' : 'The live camera couldn’t open. Check camera permission or choose a photo.'}</p></div>
          : !ready && <div className="meal-camera-empty" role="status"><Camera size={28} aria-hidden="true" /><p>Opening camera…</p></div>)}
        {shutterFlash > 0 && <span className="meal-camera-flash" key={shutterFlash} aria-hidden="true" />}
      </div>
      {notice && <p className="meal-camera-note" role="status">{notice}</p>}
      {!processing && <>
        <div className="meal-camera-tools">
          {!photo && !unavailable && <>
            <CameraControl className="meal-camera-icon" aria-label="Flashlight" aria-pressed={torch}
              title={canTorch ? 'Flashlight' : 'Flashlight unavailable for this camera'} disabled={!ready || !canTorch || torchPending || capturing} onClick={toggleTorch}>
              {torch ? <Zap size={20} aria-hidden="true" /> : <ZapOff size={20} aria-hidden="true" />}
            </CameraControl>
            <CameraControl className="meal-camera-icon" aria-label="Flip camera" disabled={!ready || capturing || torchPending} onClick={flip}><SwitchCamera size={20} aria-hidden="true" /></CameraControl>
          </>}
          <CameraControl className="meal-camera-icon" aria-label="Close camera" onClick={onClose}><X size={20} aria-hidden="true" /></CameraControl>
        </div>
        <CameraControl className="meal-camera-icon meal-camera-back" aria-label="Back to Food Log" onClick={onClose}><ChevronLeft size={22} aria-hidden="true" /></CameraControl>
        {window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function' &&
          <CameraControl className="meal-camera-icon meal-camera-help" aria-label="Read camera instructions" onClick={readInstructions}><Volume2 size={19} aria-hidden="true" /></CameraControl>}
      </>}
      {processing || optimizing ? <div className="meal-camera-actions meal-camera-progress" role="status">
        <motion.span animate={reducedMotion ? undefined : { opacity: [.6, 1, .6] }} transition={{ repeat: Infinity, duration: 1.2 }}>
          {optimizing || processing === 'preparing' ? 'Optimizing photo for AI scan…' : 'Scanning your meal…'}
        </motion.span>
        {processing === 'analyzing' && <CameraControl className="meal-camera-action" onClick={onCancelAnalysis}>Cancel scan</CameraControl>}
      </div> : photo ? <div className="meal-camera-actions">
        <CameraControl className="meal-camera-action" onClick={retake}><RotateCcw size={17} aria-hidden="true" /> Retake</CameraControl>
        <CameraControl className="meal-camera-action" title="Send this image for nutrition analysis" onClick={() => onCapture(photo)}><Check size={17} aria-hidden="true" /> Use photo</CameraControl>
      </div> : unavailable ? <div className="meal-camera-actions meal-camera-fallback">
        {!legacyWrapper && <CameraControl className="meal-camera-action" onClick={() => setAttempt(value => value + 1)}>Try again</CameraControl>}
        {allowDeviceCamera && <CameraControl className="meal-camera-action" onClick={() => deviceCapture.current.click()}><Camera size={17} aria-hidden="true" /> Device camera</CameraControl>}
        <CameraControl className="meal-camera-action" onClick={() => upload.current.click()}><ImagePlus size={17} aria-hidden="true" /> Choose photo</CameraControl>
      </div> : <>
        <CameraControl className="meal-camera-shutter" aria-label="Capture photo" aria-describedby="meal-camera-instructions" disabled={!ready || capturing || torchPending} onClick={capture} />
        <p id="meal-camera-instructions" className="meal-camera-sr">{framing}</p>
      </>}
    </section>
  );
}
