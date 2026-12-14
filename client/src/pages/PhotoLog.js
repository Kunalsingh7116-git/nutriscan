import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Camera, Check, ChevronDown, CircleHelp, ImagePlus, RotateCcw, ScanLine } from 'lucide-react';
import { SkyHeader, Tech, FoodSticker, spring } from '../components/TabKit';
import MealTimeline from './MealTimeline';
import './ScanReview.css';
import { uploadPhoto } from '../utils/privatePhotos';
import { acceptedPhotos, optimizePhoto, asDataURL } from '../utils/photo';
import MealCamera from '../components/MealCamera';
import StoredMealPhoto from '../components/StoredMealPhoto';
import examplePhoto from '../assets/meal-bowl.webp';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { exampleMeal } from '../utils/exampleMeal';
import { logDate, timeKey } from '../utils/mealDate';
import useReducedMotion from '../hooks/useReducedMotion';

const portions = [
  [0.5, 'Half'], [0.75, '¾ portion'], [1, 'Estimated'], [1.25, '1¼ portions'], [1.5, '1½ portions'], [2, 'Double'],
];
const nutrients = ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'];
const summary = [['calories', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g']];
const moreNutrition = [['fiber', 'Fiber', 'g'], ['sugar', 'Sugar', 'g'], ['sodium', 'Sodium', 'mg'],
  ['saturatedFat', 'Saturated fat', 'g']];
const cameraSpring = { type: 'spring', stiffness: 410, damping: 37 };

function cameraClip(button, panel) {
  const inner = panel.getBoundingClientRect();
  const trigger = button.getBoundingClientRect();
  const top = Math.max(0, trigger.top - inner.top - panel.clientTop);
  const left = Math.max(0, trigger.left - inner.left - panel.clientLeft);
  const right = Math.max(0, panel.clientWidth - left - trigger.width);
  const bottom = Math.max(0, panel.clientHeight - top - trigger.height);
  return `inset(${top}px ${right}px ${bottom}px ${left}px round ${getComputedStyle(button).borderTopLeftRadius})`;
}

function selectedItems(scan, answers, sizes, excluded) {
  return scan.foods.flatMap((food, index) => {
    if (excluded.includes(index)) return [];
    const { name, grams, ...values } = food.options[answers[index] ?? 0];
    const size = sizes[index] || 1;
    const scale = Math.min(size, 5000 / grams);
    return [{ name, grams: Math.max(1, Math.round(grams * scale)),
      ...Object.fromEntries(nutrients.map(key => [key, Math.round(values[key] * scale * 10) / 10])),
      saturatedFat: Number.isFinite(values.saturatedFat) ? Math.round(values.saturatedFat * scale * 10) / 10 : null,
    }];
  });
}

function mealTitle(scan, items, answers, excluded) {
  const changedFood = scan.foods.some(({ options }, index) => options[answers[index] ?? 0].name !== options[0].name);
  if (!items.length || (!changedFood && !excluded.length)) return scan.title;
  const names = [...new Set(items.map(item => item.name))];
  const title = names.slice(0, 2).join(' & ');
  return title.length <= 100 ? title : names[0];
}

export default function PhotoLog() {
  const [params] = useSearchParams();
  const scanning = params.has('saved') || params.has('scan') || params.has('camera');
  useLayoutEffect(() => {
    if (scanning) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [scanning]);
  return scanning ? <Scanner /> : <MealTimeline />;
}

function Scanner() {
  const { workspaceCache } = useAuth();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const savedId = params.get('saved');
  const uploadInput = useRef(null);
  const heading = useRef(null);
  const librarySheet = useRef(null);
  const request = useRef(null);
  const saveIdentity = useRef(null);
  const optimizedPhoto = useRef(null);
  const pendingKey = useRef(null);
  const cameraTrigger = useRef(null);
  const [cameraOrigin, setCameraOrigin] = useState(null);
  const [cameraHandoff, setCameraHandoff] = useState(false);
  const uploadedPhoto = useRef(null);
  const [stage, setStage] = useState(savedId ? 'library-loading' : 'start');
  const [photo, setPhoto] = useState('');
  const [scan, setScan] = useState(null);
  const [savedFood, setSavedFood] = useState(null);
  const [answers, setAnswers] = useState({});
  const [sizes, setSizes] = useState({});
  const [excluded, setExcluded] = useState([]);
  const [example, setExample] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveChoice, setSaveChoice] = useState(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!savedId) return;
    const controller = new AbortController();
    setStage('library-loading');
    setError('');
    setSavedFood(null);
    setExample(false);
    setAnswers({});
    setSizes({});
    setExcluded([]);
    setSaveChoice(null);
    saveIdentity.current = null;
    api.get('/saved-foods/' + encodeURIComponent(savedId), { signal: controller.signal })
      .then(({ data }) => {
        setSavedFood(data);
        setScan({ title: data.title, foods: data.items.map(item => ({ options: [item] })) });
        setStage('review');
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError('This saved food could not be opened.');
        setStage('library-error');
      });
    return () => controller.abort();
  }, [savedId]);

  const questionIndex = stage === 'question' ? scan.foods.findIndex((food, index) => food.question && answers[index] === undefined) : -1;
  const previousFocusScene = useRef({ stage, questionIndex });
  useEffect(() => {
    const previous = previousFocusScene.current;
    if (previous.stage === stage && previous.questionIndex === questionIndex) return;
    previousFocusScene.current = { stage, questionIndex };
    if (stage === 'review' && previous.stage !== 'library-choice') window.scrollTo({ top: 0, behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, [stage, questionIndex]);
  const cameraEntry = params.get('camera') === '1' && location.state?.mealCamera === true;
  const cameraProcessing = cameraHandoff && (stage === 'preparing' || stage === 'analyzing');
  const cameraVisible = !!cameraOrigin && (cameraEntry || cameraProcessing);
  const displayStage = cameraProcessing ? cameraOrigin.stage : stage;
  useEffect(() => {
    if (stage !== 'library-choice') return;
    const dialog = librarySheet.current;
    dialog.showModal();
    dialog.querySelector('h2').focus({ preventScroll: true });
    return () => dialog.close();
  }, [stage]);

  function startCamera(event) {
    const button = event.currentTarget;
    const panel = button.closest('.upload-panel');
    cameraTrigger.current = button;
    setCameraOrigin({
      stage,
      height: panel.offsetHeight,
      collapsed: cameraClip(button, panel),
      expanded: `inset(0px 0px 0px 0px round ${getComputedStyle(panel).borderTopLeftRadius})`,
    });
    const next = new URLSearchParams(params);
    next.set('camera', '1');
    setParams(next, { state: { mealCamera: true } });
  }

  function closeCamera() {
    if (cameraEntry) navigate(-1);
  }

  function useCameraPhoto(file) {
    const next = new URLSearchParams(params);
    next.delete('camera');
    setParams(next, { replace: true });
    scanFile(file, true);
  }

  function prepareReview(result) {
    setScan(result);
    setAnswers({});
    setSizes({});
    setExcluded([]);
    setStage(result.foods.some(food => food.question) ? 'question' : 'review');
  }

  async function analyze(image, fromCamera = false) {
    request.current?.abort();
    setCameraHandoff(fromCamera);
    setExample(false);
    setError('');
    setPhoto(image);
    setStage('analyzing');
    saveIdentity.current = null;
    setSaveChoice(null);
    const controller = new AbortController();
    request.current = controller;
    try {
      const { signal } = controller;
      const key = pendingKey.current || await uploadPhoto(optimizedPhoto.current, 'scans', signal);
      if (signal.aborted) return;
      pendingKey.current = key;
      const { data } = await api.post('/meal-scan', { key }, { signal });
      if (signal.aborted) return;
      if (data.status === 'retake') { setScan(data); setStage('retake'); }
      else prepareReview(data);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err.response?.status === 410) pendingKey.current = null;
      setError(err.response?.data?.message || 'Photo analysis didn’t finish. Try again.');
      setStage(err.response?.data?.code === 'VISION_SETUP_REQUIRED' ? 'setup' : 'failed');
    }
  }

  async function scanFile(file, fromCamera = false) {
    if (!file) return;
    setError('');
    setCameraHandoff(fromCamera);
    setStage('preparing');
    try {
      const jpeg = await optimizePhoto(file);
      const preview = await asDataURL(jpeg);
      optimizedPhoto.current = jpeg;
      pendingKey.current = null;
      uploadedPhoto.current = null;
      setSavedFood(null);
      await analyze(preview, fromCamera);
    }
    catch {
      setError('This photo couldn’t be opened. Try another image.');
      setStage('start');
    }
  }

  function chooseFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    scanFile(file);
  }

  function showExample() {
    request.current?.abort();
    setPhoto(examplePhoto);
    setError('');
    setExample(true);
    prepareReview(exampleMeal);
  }

  function chooseAnswer(index, option) {
    setAnswers({ ...answers, [index]: option });
    if (!scan.foods.some((food, i) => i !== index && food.question && answers[i] === undefined)) setStage('review');
  }

  function reset() {
    request.current?.abort();
    setStage('start');
    setPhoto('');
    setError('');
    setExample(false);
    setSavedFood(null);
    optimizedPhoto.current = null;
    pendingKey.current = null;
    uploadedPhoto.current = null;
    saveIdentity.current = null;
    setSaveChoice(null);
    if (savedId) navigate('/log-food', { replace: true });
  }

  async function save(items, saveToLibrary = false) {
    setSaving(true);
    setError('');
    setSaveChoice(saveToLibrary);
    if (!saveIdentity.current) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      const id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').replace(/^(........)(....)(....)(....)/, '$1-$2-$3-$4-');
      const now = new Date();
      saveIdentity.current = { id, date: logDate(params.get('date')), time: timeKey(now) };
    }
    try {
      const title = mealTitle(scan, items, answers, excluded);
      if (!savedFood && !uploadedPhoto.current) {
        const commit = key => api.post('/meal-photos', { key });
        try {
          uploadedPhoto.current = (await commit(pendingKey.current)).data.id;
        } catch (failure) {
          // The staged upload may have expired or a successful save response was lost.
          if (failure.response?.status !== 410) throw failure;
          pendingKey.current = await uploadPhoto(optimizedPhoto.current, 'scans');
          uploadedPhoto.current = (await commit(pendingKey.current)).data.id;
        }
      }
      await api.post('/consumption/meal', {
        ...saveIdentity.current, title, items, saveToLibrary,
        ...(savedFood ? { savedFoodId: savedFood._id } : { photoId: uploadedPhoto.current }),
      });
      workspaceCache.current.clear();
      window.dispatchEvent(new Event('nutriscan:alerts-updated'));
      navigate('/dashboard', { state: { loggedDate: saveIdentity.current.date, savedToLibrary: saveToLibrary } });
    } catch (err) {
      setError(err.response?.data?.message || 'Your meal couldn’t be saved. Try again.');
    } finally { setSaving(false); }
  }

  const hasReview = stage === 'review' || stage === 'library-choice';
  const items = hasReview ? selectedItems(scan, answers, sizes, excluded) : [];
  const title = hasReview ? mealTitle(scan, items, answers, excluded) : '';
  const totals = Object.fromEntries(nutrients.map(key => [key, Math.round(items.reduce((sum, item) => sum + item[key], 0))]));
  if (items.length && items.every(item => Number.isFinite(item.saturatedFat))) {
    totals.saturatedFat = Math.round(items.reduce((sum, item) => sum + item.saturatedFat, 0) * 10) / 10;
  }
  const foodQuestion = questionIndex >= 0 ? scan.foods[questionIndex] : null;
  const photoActions = <>
    <button type="button" className="btn btn-primary" aria-expanded={cameraVisible} onClick={startCamera}><Camera size={18} /> Take a photo</button>
    <button type="button" className="btn btn-outline" onClick={() => uploadInput.current.click()}><ImagePlus size={18} /> Upload a photo</button>
  </>;
  const cameraLayer = <AnimatePresence onExitComplete={() => {
    if (cameraTrigger.current?.isConnected) cameraTrigger.current.focus({ preventScroll: true });
  }}>
    {cameraVisible && <motion.div key="meal-camera-layer" className="meal-camera-layer"
      initial={reducedMotion ? false : { clipPath: cameraOrigin.collapsed }}
      animate={{ clipPath: cameraOrigin.expanded }}
      exit={{ clipPath: reducedMotion ? cameraOrigin.expanded : cameraOrigin.collapsed }}
      transition={reducedMotion ? { duration: 0 } : cameraSpring}>
      <MealCamera onCapture={useCameraPhoto} onClose={closeCamera} processing={cameraProcessing ? stage : ''}
        onCancelAnalysis={reset} />
    </motion.div>}
  </AnimatePresence>;
  const idleAttributes = {
    className: 'meal-camera-idle',
    inert: cameraVisible ? '' : undefined,
    'aria-hidden': cameraVisible || undefined,
  };
  const cameraHostStyle = cameraVisible ? { minHeight: cameraOrigin.height } : undefined;

  return (
    <div className="page photo-page sky-tab">
      <SkyHeader title={hasReview ? 'Your meal' : foodQuestion ? 'Quick check' : 'Scan Meal'} badge={new Date(logDate(params.get('date')) + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} />
      {displayStage === 'start' && <nav className="scan-links" aria-label="Food logging options">
        <Link className="inline-link" to={'/log-food?date=' + logDate(params.get('date'))}><ArrowLeft size={16} /> Food Log</Link>
        <Link className="inline-link" to={'/log-food/manual?date=' + logDate(params.get('date'))}>Log manually</Link>
      </nav>}
      <input ref={uploadInput} type="file" accept={acceptedPhotos} onChange={chooseFile} hidden />
      <div className={displayStage === 'start' ? 'log-scanner pb-28' : 'log-scanner'}>
        <section className="card photo-card" aria-label="Log a meal">
          {displayStage === 'start' && <div className="upload-panel meal-camera-host" data-camera-open={cameraVisible || undefined} style={cameraHostStyle}>
            <div {...idleAttributes}>
              <span className="camera-glyph"><ScanLine size={34} aria-hidden="true" /></span>
              <h2 tabIndex={-1} data-focus-target ref={heading}>Snap your meal</h2>
              <p>Get the whole plate in good light for a better estimate.</p>
              {error && <p className="alert-box alert-error" role="alert">{error}</p>}
              <div className="scan-actions">{photoActions}</div>
              <Link className="inline-link" to="/food-products">Browse food library</Link>
              <p className="photo-note">Meal photos are sent to the configured AI provider for analysis.</p>
              <button type="button" className="text-button" onClick={showExample}>Try an example scan</button>
            </div>
            {cameraLayer}
          </div>}

          {stage === 'library-loading' && <div className="upload-panel" role="status">Loading saved food…</div>}
          {stage === 'library-error' && <div className="upload-panel">
            <p role="alert">{error}</p><Link className="btn btn-outline" to="/food-products">Back to Food Library</Link>
          </div>}
          {stage === 'library-choice' && <dialog ref={librarySheet} className="library-sheet" aria-labelledby="library-sheet-title"
            aria-describedby="library-sheet-description" onCancel={event => {
              event.preventDefault();
              if (!saving && saveChoice === null) { setError(''); setStage('review'); }
            }}>
            <h2 tabIndex={-1} data-focus-target id="library-sheet-title"><span className="sheet-sticker"><FoodSticker name="bowl" /></span><Tech>Save this food to your library?</Tech></h2>
            <p id="library-sheet-description">Keep the photo and these nutrition estimates so you can log it again.</p>
            {error && <p className="alert-box alert-error" role="alert">{error}</p>}
            <div className="scan-actions">
              {saveChoice !== false && <button type="button" className="btn btn-primary" disabled={saving} onClick={() => save(items, true)}>
                {saving ? 'Saving…' : 'Log & save to library'}
              </button>}
              {saveChoice !== true && <button type="button" className="btn btn-outline" disabled={saving} onClick={() => save(items)}>
                {saving ? 'Saving…' : 'Log meal only'}
              </button>}
            </div>
            {saveChoice === null && <button type="button" className="text-button" onClick={() => { setError(''); setStage('review'); }}>Back to review</button>}
          </dialog>}
          {!cameraProcessing && (stage === 'preparing' || stage === 'analyzing') && <div className="upload-panel" role="status">
            {photo && stage === 'analyzing' && <img className="meal-photo" src={photo} alt="Meal awaiting analysis" />}
            <motion.div className="spinner" aria-hidden="true" animate={reducedMotion ? undefined : { opacity: [.55, 1, .55] }}
              transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }} />
            <h2 tabIndex={-1} data-focus-target ref={heading}>{stage === 'preparing' ? 'Optimizing photo for AI scan…' : 'Scanning your meal…'}</h2>
            {stage === 'analyzing' && <button type="button" className="text-button" onClick={reset}>Cancel scan</button>}
          </div>}

          {(displayStage === 'failed' || displayStage === 'retake' || displayStage === 'setup') && <div className="upload-panel meal-camera-host" data-camera-open={cameraVisible || undefined} style={cameraHostStyle}>
            <div {...idleAttributes}>
              <span className="camera-glyph"><CircleHelp size={30} /></span>
              <h2 tabIndex={-1} data-focus-target ref={heading}>{displayStage === 'retake' ? 'Want to try another photo?' : displayStage === 'setup' ? 'Photo analysis needs setup' : 'Scan unavailable'}</h2>
              <p role="alert">{displayStage === 'retake' ? scan.reason || 'A brighter, closer photo may help.' : error}</p>
              {displayStage !== 'setup' && <div className="scan-actions">{photoActions}</div>}
              {displayStage !== 'retake' && <div className="scan-actions">
                <button type="button" className="text-button" onClick={() => analyze(photo)}>Retry scan</button>
                <button type="button" className="text-button" onClick={showExample}>Try an example scan</button>
              </div>}
            </div>
            {cameraLayer}
          </div>}

          {foodQuestion && <div className="photo-review">
            <img className="meal-photo" src={photo} alt={example ? 'Example chicken and quinoa bowl' : 'Your selected meal'} />
            <div className="review-label">{example ? 'Example scan' : 'Quick check'} · {scan.foods.slice(0, questionIndex + 1).filter(food => food.question).length} of {scan.foods.filter(food => food.question).length}</div>
            <h2 tabIndex={-1} data-focus-target ref={heading}>{foodQuestion.question}</h2>
            <div className="answer-options">
              {foodQuestion.options.map((option, index) => <button type="button" key={index} onClick={() => chooseAnswer(questionIndex, index)}>{option.label}</button>)}
            </div>
            <button type="button" className="text-button" onClick={() => chooseAnswer(questionIndex, 0)}>Use the estimate</button>
          </div>}

          {hasReview && <div className="photo-review">
            {savedFood ? <StoredMealPhoto id={savedFood.photo_id} className="meal-photo" alt={savedFood.title} />
              : <img className="meal-photo" src={photo} alt={example ? 'Example chicken and quinoa bowl' : 'Your selected meal'} />}
            <div className="review-label">{example ? 'Example scan' : savedFood ? 'From your Food Library' : 'Review your scan'}</div>
            <h2 tabIndex={-1} data-focus-target ref={stage === 'review' ? heading : null}><Tech>{title}</Tech></h2>
            <p>Estimated nutrition. Tap a food to change its portion or remove it.</p>
            <div className="review-totals">
              {summary.map(([key, label, unit]) => <div key={key}><span>{label}</span><strong><Tech counter>{totals[key]}</Tech><small> {unit}</small></strong></div>)}
            </div>
            <details className="review-food">
              <summary><span>More nutrition details</span><ChevronDown size={17} /></summary>
              {moreNutrition.map(([key, label, unit]) => <div className="nutrient-row" key={key}>
                <span>{label}</span><strong>{totals[key] == null ? 'Unavailable' : `${totals[key]} ${unit}`}</strong>
              </div>)}
            </details>
            <div className="review-foods">
              {scan.foods.map((food, index) => {
                const selected = food.options[answers[index] ?? 0];
                const isExcluded = excluded.includes(index);
                return <details className="review-food" key={index}>
                  <summary><span>{selected.name}</span><small>{isExcluded ? 'Removed' : `${Math.min(5000, Math.max(1, Math.round(selected.grams * (sizes[index] || 1))))} g`}</small><ChevronDown size={17} /></summary>
                  {food.options.length > 1 && <label>Food estimate
                    <select className="form-input" value={answers[index] ?? 0} disabled={saving || isExcluded} onChange={event => {
                      setAnswers({ ...answers, [index]: Number(event.target.value) });
                      setSizes({ ...sizes, [index]: 1 });
                    }}>{food.options.map((option, key) => <option key={key} value={key}>{option.label}</option>)}</select>
                  </label>}
                  <label>Portion
                    <select className="form-input" value={sizes[index] || 1} disabled={saving || isExcluded} onChange={event => setSizes({ ...sizes, [index]: Number(event.target.value) })}>
                      {portions.map(([size, name]) => <option key={size} value={size}>{name}</option>)}
                    </select>
                  </label>
                  <button type="button" className="text-button" disabled={saving} onClick={() => setExcluded(isExcluded ? excluded.filter(item => item !== index) : [...excluded, index])}>{isExcluded ? 'Restore food' : 'Remove food'}</button>
                </details>;
              })}
            </div>
            {stage === 'review' && error && <p className="alert-box alert-error" role="alert">{error}</p>}
            <motion.div className="scan-actions review-actions"
              initial={reducedMotion ? false : { y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring}>
              {example ? <button type="button" className="btn btn-primary" onClick={reset}><Check size={16} /> Finish example</button> :
                <button type="button" className="btn btn-primary" disabled={saving || !items.length} onClick={() => {
                  if (savedFood) save(items);
                  else setStage('library-choice');
                }}><Check size={16} /> {saving ? 'Saving…' : 'Save to Food Log'}</button>}
              {!example && <button type="button" className="btn btn-outline restart-scan" disabled={saving} onClick={reset}
                aria-label="Start over" title="Start over"><RotateCcw size={18} /><span>Start over</span></button>}
            </motion.div>
          </div>}
        </section>

      </div>
    </div>
  );
}
