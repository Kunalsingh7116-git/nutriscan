import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue } from 'motion/react';
import { Activity, ArrowLeft, Bell, Bookmark, CalendarDays, Camera, HeartPulse, Trash2, Utensils } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { accountDate, accountName, ProfileAvatar } from './ProfileIdentity';
import { Tech } from './TabKit';
import './DeleteAccountDialog.css';

const reasons = [
  ['no-longer-tracking', 'I no longer track my meals'],
  ['meal-logging', 'Logging meals takes too much time'],
  ['scan-accuracy', 'Photo scan results were inaccurate'],
  ['missing-features', 'I need features NutriScan doesn’t have'],
  ['technical-issues', 'I ran into bugs or errors'],
  ['privacy', 'I have privacy concerns'],
  ['other', 'Other'],
  ['', 'Prefer not to say'],
];
const stats = [
  ['meals', 'Meals logged', 'meal', 'meals', Utensils],
  ['savedFoods', 'Saved foods', 'food', 'foods', Bookmark],
  ['photos', 'Scanned food photos saved', 'photo', 'photos', Camera],
  ['nutrition', 'Nutrition tracking history', 'day', 'days', Activity],
  ['health', 'Health profile & nutrition goals', 'profile', 'profiles', HeartPulse],
  ['alerts', 'Nutrition alerts & insights', 'alert', 'alerts', Bell],
];
const summaryHeading = 'Your NutriScan account will be permanently deleted';
const spring = { type: 'spring', stiffness: 273, damping: 28, restDelta: 0.008, restSpeed: 0.04 };
const numbers = new Intl.NumberFormat();

function useDeletionSummary(present) {
  const [result, setResult] = useState({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!present) return undefined;
    const controller = new AbortController();
    let nextFrame;
    const firstFrame = requestAnimationFrame(() => {
      nextFrame = requestAnimationFrame(() => {
        api.get('/users/me/deletion-summary', { signal: controller.signal })
          .then(({ data }) => { if (!controller.signal.aborted) setResult({ data }); })
          .catch(() => { if (!controller.signal.aborted) setResult({ error: true }); });
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(nextFrame);
      controller.abort();
    };
  }, [attempt, present]);
  return { ...result, retry: () => { setResult({}); setAttempt(value => value + 1); } };
}

const DataLoss = memo(function DataLoss({ user, summary }) {
  const joined = summary.data?.createdAt ?? user?.createdAt;
  return <>
    <div className="delete-account-identity">
      <ProfileAvatar user={user} />
      <div><strong>{accountName(user)}</strong>{user?.email && <span>{user.email}</span>}
        {accountDate(joined) && <span><CalendarDays size={13} aria-hidden="true" /> Joined <time dateTime={joined}>{accountDate(joined)}</time></span>}
      </div>
    </div>
    <h3 className="delete-summary-heading">You'll permanently lose access to the following data</h3>
    <div className="delete-summary-status" role="status">
      {summary.error ? <>Your activity counts couldn’t load. <button type="button" className="text-button" onClick={summary.retry}>Try again</button></>
        : null}
    </div>
    <ul className="delete-summary-list" aria-busy={!summary.data && !summary.error}>
      {stats.map(([key, label, singular, plural, Icon]) => {
        const record = summary.data?.[key];
        const latest = accountDate(record?.latest);
        return <li key={key}>
          <span className="delete-summary-icon"><Icon size={18} aria-hidden="true" /></span>
          <div><strong>{label}</strong>{latest && <small>{key === 'health' ? 'Updated' : 'Latest'} <time dateTime={record.latest}>{latest}</time></small>}</div>
          {Number.isInteger(record?.count) && <span className="delete-summary-count">{numbers.format(record.count)} {record.count === 1 ? singular : plural}</span>}
        </li>;
      })}
    </ul>
    <p className="delete-irreversible">This action cannot be undone.</p>
  </>;
});

function useSheetMotion(dialog, sheet, origin, present, onExited) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scaleX = useMotionValue(1);
  const scaleY = useMotionValue(1);
  const opacity = useMotionValue(0);
  const motionValues = useRef([x, y, scaleX, scaleY]);
  const remove = useRef(onExited);
  remove.current = onExited;

  useLayoutEffect(() => {
    const root = dialog.current;
    const visual = window.visualViewport;
    const initialOverflow = document.body.style.overflow;
    function fit() {
      if (!visual) return;
      root.style.setProperty('--delete-visual-height', Math.round(visual.height) + 'px');
      root.style.setProperty('--delete-visual-top', Math.round(visual.offsetTop) + 'px');
    }
    fit();
    visual?.addEventListener('resize', fit);
    visual?.addEventListener('scroll', fit);
    document.body.style.overflow = 'hidden';
    root.showModal();
    return () => {
      visual?.removeEventListener('resize', fit);
      visual?.removeEventListener('scroll', fit);
      root.close();
      document.body.style.overflow = initialOverflow;
      if (origin.isConnected) origin.focus({ preventScroll: true });
    };
  }, [dialog, origin]);

  useLayoutEffect(() => {
    function delta() {
      const target = sheet.current.getBoundingClientRect();
      const trigger = origin.getBoundingClientRect();
      const targetWidth = target.width / scaleX.get();
      const targetHeight = target.height / scaleY.get();
      if (!trigger.width || trigger.bottom < 0 || trigger.top >= window.innerHeight) return [0, targetHeight, 1, 1];
      return [
        trigger.left - (target.left - x.get()), trigger.top - (target.top - y.get()),
        Math.max(0.05, trigger.width / targetWidth), Math.max(0.05, trigger.height / targetHeight),
      ];
    }
    const destination = present ? [0, 0, 1, 1] : delta();
    if (present) {
      delta().forEach((value, index) => motionValues.current[index].set(value));
    }
    const running = motionValues.current.map((value, index) => animate(value, destination[index], spring));
    // Fade the entire surface, including the gradient. Release the native
    // dialog as soon as the fade ends, even if the spring is still settling.
    running.push(animate(opacity, present ? 1 : 0, {
      duration: present ? 0.23 : 0.18,
      onComplete: present ? undefined : () => remove.current?.(),
    }));
    return () => running.forEach(animation => animation.stop());
  }, [opacity, origin, present, scaleX, scaleY, sheet, x, y]);

  return { shellStyle: { x, y, scaleX, scaleY, opacity }, opacity };
}

export default function DeleteAccountDialog({ onExited, origin }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [closing, setClosing] = useState(false);
  const present = !closing;
  const dialog = useRef(null);
  const sheet = useRef(null);
  const title = useRef(null);
  const request = useRef(false);
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const summary = useDeletionSummary(present);
  const { shellStyle, opacity } = useSheetMotion(dialog, sheet, origin, present, onExited);
  const canDelete = !user?.requires_password || Boolean(password);

  useLayoutEffect(() => {
    const content = title.current.closest('.delete-account-content');
    if (content) content.scrollTop = 0;
    title.current.focus({ preventScroll: true });
  }, [confirming]);

  function requestClose() {
    if (!request.current && present) setClosing(true);
  }

  function back() {
    if (request.current || !present) return;
    setPassword('');
    setError('');
    setConfirming(false);
  }

  async function submit(event) {
    event.preventDefault();
    if (request.current || !present) return;
    if (!confirming) {
      setConfirming(true);
      navigator.vibrate?.(12);
      return;
    }
    if (!canDelete) return;
    request.current = true;
    setDeleting(true);
    setError('');
    try {
      await api.delete('/users/me', { data: { confirmation: 'DELETE', password, ...(reason && { reason }) } });
      await logout({ revoke: false });
      navigate('/login', { replace: true, state: { accountDeleted: true } });
    } catch (failure) {
      setError(failure.response?.data?.message || 'Couldn’t delete your account. Try again.');
      request.current = false;
      setDeleting(false);
    }
  }

  return (
    <dialog ref={dialog} className="delete-account-dialog" aria-labelledby="delete-account-title"
      onClose={event => { if (!event.currentTarget.open) onExited(); }}
      onCancel={event => { event.preventDefault(); requestClose(); }}>
      <motion.div className="delete-account-backdrop" aria-hidden="true" onClick={requestClose} style={{ opacity }} />
      <motion.div className="delete-account-shell" ref={sheet} style={shellStyle}>
        <motion.form className="delete-account-sheet" onSubmit={submit} aria-busy={deleting}
          data-step={confirming ? 'summary' : 'reason'} layout="size" transition={{ layout: spring }}>
          <div className="delete-account-content">
            <header>
              {confirming
                ? <button className="icon-button" type="button" onClick={back} aria-label="Back to reason for leaving" disabled={deleting || !present}><ArrowLeft size={20} aria-hidden="true" /></button>
                : <span className="delete-account-symbol"><Trash2 size={20} aria-hidden="true" /></span>}
              <h2 id="delete-account-title" ref={title} tabIndex={-1} data-focus-target><Tech>{confirming ? summaryHeading : 'Why are you leaving?'}</Tech></h2>
            </header>
            {!confirming ? <fieldset className="delete-reason-fieldset" disabled={!present}>
              <legend>Reason for leaving <span>(optional)</span></legend>
              <div className="delete-account-reasons">
                {reasons.map(([value, label]) => <label key={value}>
                  <input type="radio" name="delete-reason" value={value} checked={reason === value} onChange={() => setReason(value)} />
                  {label}
                </label>)}
              </div>
            </fieldset> : <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={spring}>
              <DataLoss user={user} summary={summary} />
              {user?.requires_password && <div className="delete-reauth">
                <label className="form-label" htmlFor="delete-password">Current password</label>
                <input id="delete-password" className="form-input" type="password" autoComplete="current-password" disabled={deleting || !present}
                  value={password} required onChange={event => setPassword(event.target.value)} />
              </div>}
            </motion.div>}
            {error && <p className="alert-box alert-error" role="alert">{error}</p>}
          </div>
          <div className="delete-account-actions">
            <button className="btn btn-outline" type="button" disabled={deleting || !present} onClick={requestClose}>Cancel</button>
            <button className={confirming ? 'btn btn-delete-confirm' : 'btn btn-primary'} type="submit"
              disabled={deleting || !present || (confirming && !canDelete)}>
              {!confirming ? 'Continue' : deleting ? 'Deleting…' : 'Permanently delete account'}
            </button>
          </div>
        </motion.form>
      </motion.div>
    </dialog>
  );
}
