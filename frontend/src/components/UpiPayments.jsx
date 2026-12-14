import { useState, useEffect } from 'react';
import api from '../api';
import { Plus, Calendar } from 'lucide-react';

// Rounded whole-rupee formatter (no decimals for non-site amounts)
const formatMoney = (val) =>
  `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

export function UpiPayments({ selectedDate, setSelectedDate }) {
  const [upiList, setUpiList] = useState([]);
  const [pendingTxns, setPendingTxns] = useState([]);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [transactionId, setTransactionId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [amountReceived, setAmountReceived] = useState('');
  const [upiApp, setUpiApp] = useState('PhonePe');
  const [referenceNo, setReferenceNo] = useState('');
  const [remarks, setRemarks] = useState('');

  const loadData = async () => {
    const [upiRes, txnRes] = await Promise.all([
      api.get(`/ledger/upi?date=${selectedDate}`),
      api.get(`/ledger/transactions?date=${selectedDate}`),
    ]);
    setUpiList(upiRes.data);
    setPendingTxns(txnRes.data.filter((t) => Number(t.clientPendingAmount) > 0 || t.status === 'PENDING'));
  };

  useEffect(() => {
    loadData();
  }, [selectedDate]);

  const handleSelectTxn = (id) => {
    setTransactionId(id);
    const found = pendingTxns.find((t) => String(t.id) === String(id));
    if (found) {
      setCustomerName(found.customerName);
      setAmountReceived(Math.round(Number(found.clientPendingAmount) || 0));
    }
  };

  const handleAddUpi = async (e) => {
    e.preventDefault();
    await api.post('/ledger/upi', {
      paymentDate: selectedDate,
      transactionId: transactionId || null,
      customerName,
      amountReceived: Math.round(parseFloat(amountReceived) || 0),
      upiApp,
      referenceNo,
      remarks,
    });
    setTransactionId('');
    setCustomerName('');
    setAmountReceived('');
    setReferenceNo('');
    setRemarks('');
    loadData();
  };

  const totalCollected = upiList.reduce((s, u) => s + Number(u.amountReceived), 0);
  const clearedPendingList = upiList.filter((u) => u.transaction?.settledFromPending);
  const directList = upiList.filter((u) => !u.transaction?.settledFromPending);

  const clearedPendingTotal = clearedPendingList.reduce((s, u) => s + Number(u.amountReceived), 0);
  const directTotal = directList.reduce((s, u) => s + Number(u.amountReceived), 0);

  const filteredUpi = upiList.filter((u) => {
    const isCleared = Boolean(u.transaction?.settledFromPending);
    if (typeFilter === 'CLEARED') return isCleared;
    if (typeFilter === 'DIRECT') return !isCleared;
    return true;
  });

  return (
    <div className="page-container">
      <div className="toolbar">
        <div className="date-picker-box">
          <Calendar size={17} style={{ color: 'var(--accent)' }} />
          <label>Payment Date:</label>
          <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} />
        </div>
      </div>

      {/* UPI Pulse Strip (Click any card to filter) */}
      <div className="kpi-strip" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div
          className={`kpi-card profit ${typeFilter === 'ALL' ? 'selected' : ''}`}
          style={{ cursor: 'pointer' }}
          onClick={() => setTypeFilter('ALL')}
        >
          <span className="kpi-label">Total UPI Received ({upiList.length})</span>
          <span className="kpi-value text-green">{formatMoney(totalCollected)}</span>
        </div>
        <div
          className={`kpi-card upi ${typeFilter === 'CLEARED' ? 'selected' : ''}`}
          style={{ cursor: 'pointer' }}
          onClick={() => setTypeFilter('CLEARED')}
        >
          <span className="kpi-label">Cleared Pending via UPI ({clearedPendingList.length})</span>
          <span className="kpi-value text-amber">{formatMoney(clearedPendingTotal)}</span>
        </div>
        <div
          className={`kpi-card ${typeFilter === 'DIRECT' ? 'selected' : ''}`}
          style={{ cursor: 'pointer' }}
          onClick={() => setTypeFilter('DIRECT')}
        >
          <span className="kpi-label">Direct UPI Payments ({directList.length})</span>
          <span className="kpi-value">{formatMoney(directTotal)}</span>
        </div>
      </div>

      <form className="card entry-form" onSubmit={handleAddUpi}>
        <div className="section-header-row">
          <h3>Record UPI Payment</h3>
          <span className="section-sub">Link a pending due or log a direct UPI receipt</span>
        </div>
        <div className="form-grid">
          <div>
            <label>Link Pending Entry</label>
            <select value={transactionId} onChange={(e) => handleSelectTxn(e.target.value)}>
              <option value="">-- Direct / Unlinked --</option>
              {pendingTxns.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.customerName} (Pending: {formatMoney(t.clientPendingAmount)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Customer Name *</label>
            <input
              type="text"
              placeholder="e.g. Praveen"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              required
            />
          </div>
          <div>
            <label>Amount Received *</label>
            <input
              type="number"
              step="1"
              placeholder="2025"
              value={amountReceived}
              onChange={(e) => setAmountReceived(e.target.value)}
              required
            />
          </div>
          <div>
            <label>UPI App *</label>
            <select value={upiApp} onChange={(e) => setUpiApp(e.target.value)}>
              <option value="PhonePe">PhonePe</option>
              <option value="GPay">GPay</option>
              <option value="Paytm">Paytm</option>
              <option value="UPI">Other UPI</option>
            </select>
          </div>
          <div>
            <label>Reference / UTR</label>
            <input
              type="text"
              placeholder="Optional UTR"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
            />
          </div>
          <div>
            <button type="submit" className="btn-primary w-full">
              <Plus size={16} /> Save Payment
            </button>
          </div>
        </div>
      </form>

      <div className="card table-wrap">
        <div className="filter-bar">
          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill ${typeFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setTypeFilter('ALL')}
            >
              All ({formatMoney(totalCollected)})
            </button>
            <button
              type="button"
              className={`filter-pill ${typeFilter === 'CLEARED' ? 'active' : ''}`}
              onClick={() => setTypeFilter('CLEARED')}
            >
              Cleared Pending ({formatMoney(clearedPendingTotal)})
            </button>
            <button
              type="button"
              className={`filter-pill ${typeFilter === 'DIRECT' ? 'active' : ''}`}
              onClick={() => setTypeFilter('DIRECT')}
            >
              Direct UPI ({formatMoney(directTotal)})
            </button>
          </div>
        </div>

        <table className="ledger-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Date</th>
              <th>Customer Name</th>
              <th className="center">Source</th>
              <th className="center">UPI App</th>
              <th>Reference / UTR</th>
              <th className="num">Amount Received</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {filteredUpi.map((u, idx) => {
              const isClearedPending = u.transaction?.settledFromPending;
              return (
                <tr key={u.id}>
                  <td>{idx + 1}</td>
                  <td>{u.paymentDate}</td>
                  <td><strong>{u.customerName}</strong></td>
                  <td className="center">
                    {isClearedPending ? (
                      <span className="status-badge status-paid">Cleared Pending via UPI</span>
                    ) : (
                      <span className="status-badge status-upi_payment">Direct UPI</span>
                    )}
                  </td>
                  <td className="center"><span className="badge">{u.upiApp}</span></td>
                  <td>{u.referenceNo || '-'}</td>
                  <td className="num text-green">
                    <strong>{formatMoney(u.amountReceived)}</strong>
                  </td>
                  <td>{u.remarks || '-'}</td>
                </tr>
              );
            })}
            {filteredUpi.length === 0 && (
              <tr>
                <td colSpan="8" className="empty-row">No UPI payments recorded for {selectedDate}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export default UpiPayments;