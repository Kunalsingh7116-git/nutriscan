import { useEffect, useRef } from 'react';
import { ArrowLeft, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import ShinyText from './ui/ShinyText';
import useReducedMotion from '../hooks/useReducedMotion';

export function accountName(user) {
  return user?.displayName || [user?.name?.first, user?.name?.last].map(part => part?.trim()).filter(Boolean).join(' ') || 'My account';
}

export function accountDate(value) {
  if (!value) return '';
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00' : value);
  if (Number.isNaN(date.valueOf())) return '';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function ProfileAvatar({ user, shared = false, className = 'profile-avatar', fallback }) {
  const name = user?.displayName || user?.name?.first || user?.name?.last;
  const initial = Array.from(name?.trim() || '')[0]?.toUpperCase();
  return (
    <span className={className + (shared ? ' profile-avatar-shared' : '')} aria-hidden="true">
      {user?.avatar ? <img src={user.avatar} width="192" height="192" alt="" /> : initial || fallback || <UserRound size={27} />}
    </span>
  );
}

export function ProfilePageHeader({ title, back, backLabel, children }) {
  const reduced = useReducedMotion();
  const heading = useRef(null);
  useEffect(() => {
    if (back) heading.current?.focus({ preventScroll: true });
  }, [back]);
  return (
    <header className="profile-page-header">
      {back && <Link className="icon-button" to={back} aria-label={backLabel} viewTransition={!reduced}><ArrowLeft size={20} aria-hidden="true" /></Link>}
      <h1 ref={heading} tabIndex={back ? -1 : undefined} data-focus-target={back ? true : undefined}><ShinyText>{title}</ShinyText></h1>
      {children}
    </header>
  );
}
