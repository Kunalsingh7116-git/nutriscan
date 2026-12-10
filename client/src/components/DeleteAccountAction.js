import { useState } from 'react';
import { ChevronRight, Trash2 } from 'lucide-react';
import DeleteAccountDialog from './DeleteAccountDialog';

export default function DeleteAccountAction({ compact = false, disabled = false }) {
  const [origin, setOrigin] = useState(null);

  function open(event) {
    if (!origin) setOrigin(event.currentTarget);
  }

  return (
    <>
      <button type="button" className={compact ? 'profile-delete-link' : 'account-setting account-setting-delete'}
        onClick={open} disabled={disabled}>
        <span className="account-setting-icon"><Trash2 size={18} aria-hidden="true" /></span>
        <strong>Delete Account</strong>
        {!compact && <ChevronRight size={17} aria-hidden="true" />}
      </button>
      {origin && <DeleteAccountDialog origin={origin} onExited={() => setOrigin(null)} />}
    </>
  );
}
