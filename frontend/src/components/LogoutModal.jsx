import { LogOut, X } from 'lucide-react';

export default function LogoutModal({ onConfirm, onCancel }) {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        className="modal-card"
        style={{ maxWidth: '400px', textAlign: 'center', padding: '1.85rem 1.75rem' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '-0.5rem' }}>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onCancel}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            width: '52px',
            height: '52px',
            borderRadius: '14px',
            background: 'rgba(244, 63, 94, 0.14)',
            border: '1px solid rgba(244, 63, 94, 0.35)',
            color: '#fb7185',
            display: 'grid',
            placeItems: 'center',
            margin: '0 auto 1rem auto',
            boxShadow: '0 8px 20px rgba(244, 63, 94, 0.18)',
          }}
        >
          <LogOut size={22} />
        </div>

        <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#ffffff', marginBottom: '0.45rem' }}>
          Sign out of register?
        </h3>
        <p style={{ fontSize: '0.86rem', color: '#8b95b0', marginBottom: '1.5rem', lineHeight: 1.5 }}>
          Your current session will end and you&apos;ll need to sign in again to open the ledger.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', padding: '0.68rem 1rem' }}
            onClick={onCancel}
          >
            Stay Signed In
          </button>
          <button
            type="button"
            className="btn-danger"
            style={{
              width: '100%',
              padding: '0.68rem 1rem',
              background: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
              color: '#ffffff',
              borderColor: 'transparent',
              boxShadow: '0 6px 18px rgba(244, 63, 94, 0.35)',
            }}
            onClick={onConfirm}
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}