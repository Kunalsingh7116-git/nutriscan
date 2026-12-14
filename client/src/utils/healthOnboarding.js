const guestKey = user => 'ns_health_done_' + user.user_id;

export function rememberGuestHealth(user) {
  if (!user?.isGuest || !user.user_id || !user.hasCompletedOrSkippedHealthProfile) return;
  try { localStorage.setItem(guestKey(user), '1'); } catch { /* Server state is sufficient. */ }
}

export function sessionProfile(user) {
  if (!user?.isGuest || !user.user_id) return user;
  rememberGuestHealth(user);
  if (user.hasCompletedOrSkippedHealthProfile == null) {
    try {
      if (localStorage.getItem(guestKey(user)) === '1') {
        return { ...user, hasCompletedOrSkippedHealthProfile: true };
      }
    } catch { /* Storage can be disabled. */ }
  }
  return user;
}

export function postAuthPath(user) {
  return user.hasCompletedOrSkippedHealthProfile ? '/dashboard' : '/profile/health';
}
