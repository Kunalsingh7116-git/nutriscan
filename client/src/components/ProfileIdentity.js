import { useEffect, useState } from 'react';
import api from '../utils/api';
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

function PrivateAvatar({ objectKey, fallback }) {
  const [url, setUrl] = useState('');
  const [retry, setRetry] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/users/me/avatar', { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted && data.key === objectKey) setUrl(data.url);
    }).catch(() => {});
    return () => controller.abort();
  }, [objectKey, retry]);
  return url ? <img src={url} referrerPolicy="no-referrer" width="192" height="192" alt=""
    onError={() => { setUrl(''); setRetry(true); }} /> : fallback;
}

export function ProfileAvatar({ user, shared = false, className = 'profile-avatar', fallback }) {
  const name = user?.displayName || user?.name?.first || user?.name?.last;
  const initial = Array.from(name?.trim() || '')[0]?.toUpperCase();
  const placeholder = initial || fallback || <UserRound size={27} />;
  return (
    <span className={className + (shared ? ' profile-avatar-shared' : '')} aria-hidden="true">
      {Object.hasOwn(avatarNames, user?.avatar) ? <FoodAvatar avatar={user.avatar} />
        : user?.avatar?.startsWith('users/') ? <PrivateAvatar key={user.avatar} objectKey={user.avatar} fallback={placeholder} />
        : user?.avatar ? <img src={user.avatar} width="192" height="192" alt="" /> : placeholder}
    </span>
  );
}
