import { useState } from 'react';
import api from '../api';
import { Lock, ShieldCheck, X } from 'lucide-react';

export default function ChangePasswordModal({ onClose }) {
  const [mode, setMode] = useState('LOGIN'); // 'LOGIN' or 'ACTION'
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setMsg({ type: '', text: '' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });

    if (newPassword !== confirmPassword) {
      setMsg({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    try {
      const endpoint =
        mode === 'LOGIN' ? '/auth/change-password' : '/auth/change-action-password';
      const payload =
        mode === 'LOGIN'
          ? { currentPassword, newPassword }
          : { currentActionPassword: currentPassword, newActionPassword: newPassword };

      const res = await api.post(endpoint, payload);
      setMsg({ type: 'success', text: res.data.message });
      setTimeout(onClose, 1200);
    } catch (err) {
      setMsg({
        type: 'error',
        text: err.response?.data?.message || 'Failed to update password.',
      });
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: '430px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            {mode === 'LOGIN' ? (
              <Lock size={18} style={{ color: 'var(--accent)' }} />
            ) : (
              <ShieldCheck size={18} style={{ color: 'var(--accent)' }} />
            )}
            Security Settings
          </h3>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Switcher between Login Password and Edit/Delete Action Password */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '6px',
            background: 'var(--bg-elevated)',
            padding: '4px',
            borderRadius: '10px',
            border: '1px solid var(--border-strong)',
            marginBottom: '1rem',
          }}
        >
          <button
            type="button"
            onClick={() => switchMode('LOGIN')}
            style={{
              padding: '0.5rem',
              borderRadius: '7px',
              border: 'none',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: mode === 'LOGIN' ? 'var(--accent)' : 'transparent',
              color: mode === 'LOGIN' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            Login Password
          </button>
          <button
            type="button"
            onClick={() => switchMode('ACTION')}
            style={{
              padding: '0.5rem',
              borderRadius: '7px',
              border: 'none',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: mode === 'ACTION' ? 'var(--accent)' : 'transparent',
              color: mode === 'ACTION' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            Edit/Delete Password
          </button>
        </div>

        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.9rem' }}>
          {mode === 'LOGIN'
            ? 'Update the password used to sign in to your workspace.'
            : 'Update the separate PIN/password required to edit or delete ledger entries.'}
        </p>

        {msg.text && (
          <div
            className={msg.type === 'error' ? 'error-msg' : 'recon-status'}
            style={{ marginBottom: '0.85rem' }}
          >
            {msg.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="stack-form">
          <div>
            <label>
              {mode === 'LOGIN' ? 'Current Login Password' : 'Current Action Password'}
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>

          <div>
            <label>
              {mode === 'LOGIN' ? 'New Login Password' : 'New Action Password'}
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>

          <div>
            <label>Confirm New Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <div
            className="modal-actions"
            style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '0.75rem' }}
          >
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Update Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}