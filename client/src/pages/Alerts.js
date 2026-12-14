import Calendar from '../components/Calendar';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import useReducedMotion from '../hooks/useReducedMotion';
import Reminder from '../components/Reminder';
import { dateKey } from '../utils/mealDate';
import { PillRow, SkyHeader, spring, Tech, useToday } from '../components/TabKit';
import AlertFilters from '../components/AlertFilters';
import { Activity, Bell, ChevronDown, Clock3, Trophy, CalendarDays, Check, CheckCheck, CircleAlert, Droplets, Flame, Leaf, ShieldCheck, Wheat } from 'lucide-react';
import api from '../utils/api';
import { getAll } from '../utils/paginatedApi';
import './Alerts.css';

const alertStyles = {
  'Meal reminder': { Icon: Clock3, tone: 'blue' },
  'Logging streak': { Icon: Flame, tone: 'coral' },
  'Protein goal': { Icon: Trophy, tone: 'violet' },
  'High Calories': { Icon: Flame, tone: 'coral' },
  'High Sugar': { Icon: Wheat, tone: 'rose' },
  'High Sodium': { Icon: Droplets, tone: 'blue' },
  'High Fat': { Icon: Droplets, tone: 'amber' },
  'Low Protein': { Icon: Activity, tone: 'violet' },
  Balanced: { Icon: Leaf, tone: 'green' },
};

function formatDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en', {
    month: 'short', day: 'numeric', year: 'numeric',
  }).format(date);
}

const categories = ['All', 'Meal Reminders', 'Goals & Streaks', 'Tips'];
function categoryOf(alert) {
  if (/reminder/i.test(alert.alert_type)) return 'Meal Reminders';
  if (/goal|streak|milestone/i.test(alert.alert_type)) return 'Goals & Streaks';
  return 'Tips';
}

function dayOf(alert) {
  const stamp = new Date(alert.createdAt);
  return alert.createdAt && Number.isFinite(stamp.getTime()) ? dateKey(stamp) : alert.date;
}

function dayTitle(key, today) {
  const date = new Date(key + 'T12:00');
  const yesterday = new Date(today + 'T12:00');
  yesterday.setDate(yesterday.getDate() - 1);
  const prefix = key === today ? 'Today • ' : key === dateKey(yesterday) ? 'Yesterday • ' : '';
  return prefix + date.toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: key.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
  });
}

function AlertRow({ alert, onMarkRead, busy }) {
  const unread = alert.status === 'Unread';
  const reduced = useReducedMotion();
  const { Icon, tone } = alertStyles[alert.alert_type] || { Icon: CircleAlert, tone: 'amber' };
  const stamp = new Date(alert.createdAt);
  const hasTime = alert.createdAt && Number.isFinite(stamp.valueOf());
  const date = hasTime ? stamp.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : formatDate(alert.date);
  const swipe = unread && !busy;
  return <motion.li className="alert-track" initial={reduced ? false : { opacity: 0, y: 14 }}
    animate={{ opacity: 1, y: 0 }} transition={spring}>
    {unread && <span className="read-tray" aria-hidden="true"><CheckCheck size={21} />Read</span>}
    <motion.article className={'notification tab-card' + (unread ? ' fresh' : '')}
      drag={swipe ? 'x' : false} dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: .48, right: 0 }}
      dragMomentum={false} dragSnapToOrigin dragTransition={{ bounceStiffness: 410, bounceDamping: 34 }}
      onDragEnd={(_, info) => { if (swipe && info.offset.x < -72) onMarkRead(alert.alert_id); }}
      whileHover={reduced ? undefined : { y: -2 }} transition={reduced ? { duration: 0 } : spring}>
      <span className={'alert-art tone-' + tone}><Icon size={22} aria-hidden="true" /></span>
      <div className="notification-copy">
        <div className="notification-title"><h3>{alert.alert_type}</h3>{unread && <span className="tab-chip chip-purple">Unread</span>}</div>
        <p>{alert.message}</p>
        <div className="notification-foot">
          <time dateTime={hasTime ? alert.createdAt : alert.date}><CalendarDays size={13} />{date}</time>
          {unread ? <button type="button" className="alert-action" disabled={busy}
            onClick={() => onMarkRead(alert.alert_id)} aria-label={'Mark ' + alert.alert_type + ' alert from ' + date + ' as read'}>
            <Check size={15} />{busy ? 'Updating…' : 'Mark read'}
          </button> : <span><CheckCheck size={16} />Read</span>}
        </div>
      </div>
    </motion.article>
  </motion.li>;
}

export default function Alerts() {
  const reduced = useReducedMotion();
  const today = useToday();
  const [selectedDate, setDate] = useState('');
  const [shown, setShown] = useState(5);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [category, setCategory] = useState('All');
  const [filter, setFilter] = useState('All');
  const [pending, setPending] = useState([]);
  const [markingAll, setMarkingAll] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    getAll('/alerts', { signal: controller.signal })
      .then(({ data }) => setAlerts(data))
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => {
    const refresh = () => setLoadAttempt(value => value + 1);
    window.addEventListener('nutriscan:reminder', refresh);
    return () => window.removeEventListener('nutriscan:reminder', refresh);
  }, []);

  async function markRead(id) {
    if (markingAll || pending.includes(id)) return;
    setError('');
    setPending(prev => [...prev, id]);
    try {
      await api.patch(`/alerts/${id}/read`);
      setAlerts(prev => prev.map(alert => alert.alert_id === id ? { ...alert, status: 'Read' } : alert));
      setNotice('Alert marked as read.');
      window.dispatchEvent(new Event('nutriscan:alerts-updated'));
    } catch { setError('Couldn’t update this alert. Please try again.'); }
    finally { setPending(prev => prev.filter(value => value !== id)); }
  }

  async function markAllRead() {
    setError('');
    setMarkingAll(true);
    try {
      await api.patch('/alerts/read-all');
      setAlerts(prev => prev.map(alert => ({ ...alert, status: 'Read' })));
      setNotice('All alerts marked as read.');
      window.dispatchEvent(new Event('nutriscan:alerts-updated'));
    } catch { setError('Couldn’t mark all alerts as read. Please try again.'); }
    finally { setMarkingAll(false); }
  }

  const allUnread = alerts.filter(alert => alert.status === 'Unread').length;
  const categoryAlerts = category === 'All' ? alerts : alerts.filter(alert => categoryOf(alert) === category);
  const group = selectedDate ? categoryAlerts.filter(alert => dayOf(alert) === selectedDate) : categoryAlerts;
  const unread = group.filter(alert => alert.status === 'Unread').length;
  const filtered = filter === 'All' ? group : group.filter(alert => alert.status === filter);

  const sections = new Map();
  [...filtered].sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, shown).forEach(alert => {
      const day = dayOf(alert);
      if (!sections.has(day)) sections.set(day, []);
      sections.get(day).push(alert);
    });
  function selectDate(key) {
    setDate(key);
    setShown(5);
  }

  return <div className="page sky-tab health-alerts-page">
    <SkyHeader title="Alerts" badge={<><Bell size={14} />{loading || loadError ? 'Notifications' : <><Tech counter>{allUnread}</Tech> unread</>}</>} />
    <div className="alerts-wrap">
      <PillRow label="Alert categories" options={categories} value={category}
        onChange={next => { setCategory(next); setShown(5); setFilter('All'); }} />
      {(category === 'Meal Reminders' || category === 'All') && <Reminder />}
      <span className="health-alerts-live" role="status">{notice}</span>
      {error && <p className="alert-box alert-error" role="alert">{error}</p>}
      {loading ? <div className="loading" role="status"><div className="spinner" />Loading your alerts…</div>
        : loadError ? <div className="tab-card tab-empty" role="alert">
          <CircleAlert size={28} /><h2>Alerts couldn’t be loaded</h2>
          <button className="btn btn-outline" onClick={() => setLoadAttempt(value => value + 1)}>Try again</button>
        </div> : <>
          <div className="tab-head alerts-heading"><div><h2>Notifications</h2>
            <Calendar className="alerts-calendar" label="Filter alerts by date" value={selectedDate}
              marked={categoryAlerts.map(dayOf)} onChange={selectDate} /></div>
            {allUnread > 0 && <button type="button" className="text-button" disabled={markingAll || pending.length > 0} onClick={markAllRead}>
              {markingAll ? 'Updating…' : 'Mark all as read'}</button>}
          </div>
          {selectedDate && <button className="filter-date" type="button" onClick={() => selectDate('')}
            aria-label="Clear date filter">{formatDate(selectedDate)} ×</button>}
          <AlertFilters filter={filter} counts={[group.length, unread, group.length - unread]} onChange={next => { setShown(5); setFilter(next); }} reduced={reduced} />
          <motion.div key={category + filter + selectedDate} aria-live="polite" initial={reduced ? false : { opacity: .7, y: 6 }}
            animate={{ opacity: 1, y: 0 }} transition={spring}>
            {filtered.length ? <>
              {Array.from(sections, ([day, entries]) => <section className="alert-day" key={day}>
                <h3><time dateTime={day}>{dayTitle(day, today)}</time></h3>
                <ul className="notification-list">
                  {entries.map(alert => <AlertRow key={alert.alert_id} alert={alert} onMarkRead={markRead}
                    busy={markingAll || pending.includes(alert.alert_id)} />)}
                </ul>
              </section>)}
              {filtered.length > shown && <motion.button className="more-alerts" type="button"
                whileTap={reduced ? undefined : { scale: .94 }} transition={spring} onClick={() => setShown(count => count + 5)}>
                <ChevronDown size={18} />Show more alerts
              </motion.button>}
            </> : <div className="tab-card tab-empty">
              <ShieldCheck size={27} /><h2>{filter === 'Unread' ? 'No unread alerts' : filter === 'Read' ? 'No read alerts yet' : 'No alerts yet'}</h2>
              <p>{category === 'Meal Reminders' ? 'Scheduled reminders will appear here.' : category === 'Goals & Streaks'
                ? 'Your logging milestones and protein goal updates will appear here.' : 'Updates from your food log will appear here.'}</p>
              {filter !== 'All' && <button className="text-button" onClick={() => { setFilter('All'); setShown(5); }}>View all updates</button>}
            </div>}
          </motion.div>
          <div className="tab-head"><p className="tab-note">Based on your logged meals and daily references.</p><Link to="/dashboard" className="inline-link">View overview</Link></div>
        </>}
    </div>
  </div>;
}
