import avatarNames from '../utils/avatarNames';
import FoodAvatar from './FoodAvatar';
import { UserRound } from 'lucide-react';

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
      {Object.hasOwn(avatarNames, user?.avatar) ? <FoodAvatar avatar={user.avatar} /> : user?.avatar ? <img src={user.avatar} width="192" height="192" alt="" /> : initial || fallback || <UserRound size={27} />}
    </span>
  );
}
