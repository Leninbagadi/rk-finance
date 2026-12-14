import { useState, useEffect } from 'react';
import api from '../api';
import { Pencil, Trash2, ShieldCheck, X } from 'lucide-react';

export default function SiteMaster() {
  const [sites, setSites] = useState([]);
  const [cards, setCards] = useState([]);
  const [siteCode, setSiteCode] = useState('');
  const [siteName, setSiteName] = useState('');
  const [cardName, setCardName] = useState('');
  const [toast, setToast] = useState(null);

  // Action Password Gate State
  const [authModal, setAuthModal] = useState({
    open: false,
    entityType: null, // 'SITE' or 'CARD'
    mode: null,       // 'EDIT' or 'DELETE'
    item: null,
  });
  const [actionPassword, setActionPassword] = useState('');
  const [verifiedPassword, setVerifiedPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // Edit Modal State
  const [editModal, setEditModal] = useState({
    open: false,
    entityType: null,
    id: null,
    siteCode: '',
    siteName: '',
    cardName: '',
  });

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  };

  const loadMasters = async () => {
    const [sRes, cRes] = await Promise.all([
      api.get('/ledger/sites'),
      api.get('/ledger/cards'),
    ]);
    setSites(sRes.data);
    setCards(cRes.data);
  };

  useEffect(() => {
    loadMasters();
  }, []);

  const handleAddSite = async (e) => {
    e.preventDefault();
    if (!siteCode.trim()) return;
    await api.post('/ledger/sites', {
      siteCode: siteCode.trim().toUpperCase(),
      siteName: siteName.trim() || siteCode.trim().toUpperCase(),
      visaChargePct: 0,
      masterChargePct: 0,
      rupayChargePct: 0,
      amexChargePct: 0,
      defaultTransferCharge: 0,
      isActive: true,
    });
    setSiteCode('');
    setSiteName('');
    showToast('Site added to your workspace.');
    loadMasters();
  };

  const handleAddCard = async (e) => {
    e.preventDefault();
    if (!cardName.trim()) return;
    await api.post('/ledger/cards', {
      cardName: cardName.trim().toUpperCase(),
      isActive: true,
    });
    setCardName('');
    showToast('Card type added to your workspace.');
    loadMasters();
  };

  const requestAuth = (entityType, mode, item) => {
    setActionPassword('');
    setAuthError('');
    setAuthModal({ open: true, entityType, mode, item });
  };

  const handleConfirmAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      await api.post('/ledger/verify-action-password', { actionPassword });
      const { entityType, mode, item } = authModal;
      setVerifiedPassword(actionPassword);
      setAuthModal({ open: false, entityType: null, mode: null, item: null });

      if (mode === 'EDIT') {
        setEditModal({
          open: true,
          entityType,
          id: item.id,
          siteCode: item.siteCode || '',
          siteName: item.siteName || '',
          cardName: item.cardName || '',
        });
      } else if (mode === 'DELETE') {
        const endpoint =
          entityType === 'SITE' ? `/ledger/sites/${item.id}` : `/ledger/cards/${item.id}`;
        await api.delete(endpoint, {
          headers: { 'X-Action-Password': actionPassword },
        });
        showToast(`${entityType === 'SITE' ? 'Site' : 'Card'} deleted.`);
        loadMasters();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Wrong Action Password!';
      setAuthError(msg);
      setActionPassword('');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      if (editModal.entityType === 'SITE') {
        await api.put(
          `/ledger/sites/${editModal.id}`,
          {
            siteCode: editModal.siteCode.trim().toUpperCase(),
            siteName: editModal.siteName.trim() || editModal.siteCode.trim().toUpperCase(),
          },
          { headers: { 'X-Action-Password': verifiedPassword } }
        );
        showToast('Site updated.');
      } else {
        await api.put(
          `/ledger/cards/${editModal.id}`,
          { cardName: editModal.cardName.trim().toUpperCase() },
          { headers: { 'X-Action-Password': verifiedPassword } }
        );
        showToast('Card updated.');
      }
      setEditModal({ open: false, entityType: null, id: null, siteCode: '', siteName: '', cardName: '' });
      setVerifiedPassword('');
      loadMasters();
    } catch (err) {
      showToast(err.response?.data?.message || 'Update failed.', 'error');
    }
  };

  return (
    <div className="page-container">
      {toast && (
        <div className={`rk-toast ${toast.type}`}>
          <span>{toast.message}</span>
        </div>
      )}

      <div className="two-col-grid">
        {/* Manage Sites */}
        <div className="card">
          <h3>Manage Your Sites (Private to Your Account)</h3>
          <form
            className="upi-form-row"
            style={{ gridTemplateColumns: '1fr 1.3fr auto' }}
            onSubmit={handleAddSite}
          >
            <input
              type="text"
              placeholder="Site Code (e.g. FI, PI)"
              value={siteCode}
              onChange={(e) => setSiteCode(e.target.value)}
              required
            />
            <input
              type="text"
              placeholder="Description (Optional)"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
            />
            <button type="submit" className="btn-primary">Add Site</button>
          </form>

          <table className="mini-table" style={{ marginTop: '1rem' }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Site Code</th>
                <th>Description</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sites.map((s, i) => (
                <tr key={s.id}>
                  <td>{i + 1}</td>
                  <td><span className="badge">{s.siteCode}</span></td>
                  <td>{s.siteName}</td>
                  <td style={{ textAlign: 'center' }}>
                    <div className="action-btn-group">
                      <button
                        type="button"
                        className="icon-action-btn"
                        onClick={() => requestAuth('SITE', 'EDIT', s)}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className="icon-action-btn delete"
                        onClick={() => requestAuth('SITE', 'DELETE', s)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {sites.length === 0 && (
                <tr>
                  <td colSpan="4" className="empty-row">No sites added yet. Add your first site above.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Manage Card Types */}
        <div className="card">
          <h3>Manage Your Card Types (Private to Your Account)</h3>
          <form
            className="upi-form-row"
            style={{ gridTemplateColumns: '1fr auto' }}
            onSubmit={handleAddCard}
          >
            <input
              type="text"
              placeholder="Card Name (e.g. VISA, RUPAY)"
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
              required
            />
            <button type="submit" className="btn-primary">Add Card</button>
          </form>

          <table className="mini-table" style={{ marginTop: '1rem' }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Card Type</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((c, i) => (
                <tr key={c.id}>
                  <td>{i + 1}</td>
                  <td><strong>{c.cardName}</strong></td>
                  <td style={{ textAlign: 'center' }}>
                    <div className="action-btn-group">
                      <button
                        type="button"
                        className="icon-action-btn"
                        onClick={() => requestAuth('CARD', 'EDIT', c)}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className="icon-action-btn delete"
                        onClick={() => requestAuth('CARD', 'DELETE', c)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {cards.length === 0 && (
                <tr>
                  <td colSpan="3" className="empty-row">No card types added yet. Add your first card above.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Action Password Verification Modal */}
      {authModal.open && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '390px' }}>
            <div className="modal-header">
              <h4>
                <ShieldCheck size={18} style={{ color: 'var(--accent)' }} />
                {authModal.mode === 'DELETE' ? 'Confirm Delete' : 'Unlock Edit'}
              </h4>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setAuthModal({ open: false, entityType: null, mode: null, item: null })}
              >
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Enter your Action Password to {authModal.mode === 'DELETE' ? 'delete' : 'edit'}{' '}
              <strong>
                {authModal.entityType === 'SITE'
                  ? authModal.item?.siteCode
                  : authModal.item?.cardName}
              </strong>
              .
            </p>
            <form onSubmit={handleConfirmAuth}>
              <input
                type="password"
                placeholder="Action Password"
                value={actionPassword}
                onChange={(e) => setActionPassword(e.target.value)}
                autoFocus
                required
                style={{ marginBottom: '0.85rem' }}
              />
              {authError && <div className="error-msg">{authError}</div>}
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setAuthModal({ open: false, entityType: null, mode: null, item: null })}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={authModal.mode === 'DELETE' ? 'btn-danger' : 'btn-primary'}
                >
                  {authModal.mode === 'DELETE' ? 'Delete' : 'Continue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Site / Card Modal */}
      {editModal.open && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3>{editModal.entityType === 'SITE' ? 'Edit Site' : 'Edit Card Type'}</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setEditModal({ ...editModal, open: false })}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="stack-form">
              {editModal.entityType === 'SITE' ? (
                <>
                  <div style={{ marginBottom: '0.85rem' }}>
                    <label>Site Code *</label>
                    <input
                      type="text"
                      value={editModal.siteCode}
                      onChange={(e) => setEditModal({ ...editModal, siteCode: e.target.value })}
                      required
                    />
                  </div>
                  <div style={{ marginBottom: '1rem' }}>
                    <label>Description</label>
                    <input
                      type="text"
                      value={editModal.siteName}
                      onChange={(e) => setEditModal({ ...editModal, siteName: e.target.value })}
                    />
                  </div>
                </>
              ) : (
                <div style={{ marginBottom: '1rem' }}>
                  <label>Card Name *</label>
                  <input
                    type="text"
                    value={editModal.cardName}
                    onChange={(e) => setEditModal({ ...editModal, cardName: e.target.value })}
                    required
                  />
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setEditModal({ ...editModal, open: false })}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}