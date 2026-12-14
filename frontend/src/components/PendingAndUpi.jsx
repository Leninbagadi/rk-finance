import { useState, useEffect } from 'react';
import api from '../api';

const formatMoney = (val) =>
  `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

export default function PendingAndUpi({ selectedDate }) {
  const [pendingTxns, setPendingTxns] = useState([]);
  const [upiLogs, setUpiLogs] = useState([]);

  const [selectedTxnId, setSelectedTxnId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [amountReceived, setAmountReceived] = useState('');
  const [upiApp, setUpiApp] = useState('PhonePe');
  const [referenceNo, setReferenceNo] = useState('');

  const loadData = async () => {
    const [pendRes, upiRes] = await Promise.all([
      api.get('/ledger/pending'),
      api.get(`/ledger/upi?date=${selectedDate}`),
    ]);
    setPendingTxns(pendRes.data);
    setUpiLogs(upiRes.data);
  };

  useEffect(() => {
    loadData();
  }, [selectedDate]);

  const handleSelectPendingForUpi = (txn) => {
    setSelectedTxnId(txn.id);
    setCustomerName(txn.customerName);
    setAmountReceived(Math.round(Number(txn.clientPendingAmount) || 0));
  };

  const handleRecordUpi = async (e) => {
    e.preventDefault();
    await api.post('/ledger/upi', {
      paymentDate: selectedDate,
      transactionId: selectedTxnId || null,
      customerName,
      amountReceived: Math.round(parseFloat(amountReceived) || 0),
      upiApp,
      referenceNo,
    });
    setSelectedTxnId('');
    setCustomerName('');
    setAmountReceived('');
    setReferenceNo('');
    loadData();
  };

  const handleReleaseOurPending = async (txn) => {
    const defaultVal = Math.round(Number(txn.ourPendingAmount) || 0);
    const amt = window.prompt(
      `Enter payout amount sent to ${txn.customerName} (Pending: ${formatMoney(defaultVal)}):`,
      defaultVal
    );
    if (!amt) return;
    await api.post(`/ledger/pending/${txn.id}/settle-our-side`, { amount: amt });
    loadData();
  };

  const clientSideList = pendingTxns.filter((t) => Number(t.clientPendingAmount) > 0);
  const ourSideList = pendingTxns.filter((t) => Number(t.ourPendingAmount) > 0);

  return (
    <div className="page-container">
      <div className="two-col-grid">
        {/* Left: Pending From Client */}
        <div className="card">
          <h3>Pending From Clients (To Receive via UPI / Cash)</h3>
          <table className="mini-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Customer</th>
                <th>Site</th>
                <th>Type</th>
                <th>Pending Amt</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {clientSideList.map((t) => (
                <tr key={t.id}>
                  <td>{t.txnDate}</td>
                  <td><strong>{t.customerName}</strong></td>
                  <td><span className="badge">{t.site?.siteCode}</span></td>
                  <td>{t.scenarioType === 'FULL_TRANSFER_UPI' ? 'Full UPI Repay' : 'Profit Due'}</td>
                  <td className="text-red"><strong>{formatMoney(t.clientPendingAmount)}</strong></td>
                  <td>
                    <button
                      type="button"
                      className="btn-sm-primary"
                      onClick={() => handleSelectPendingForUpi(t)}
                    >
                      Collect UPI
                    </button>
                  </td>
                </tr>
              ))}
              {clientSideList.length === 0 && (
                <tr><td colSpan="6" className="empty-row">No client pending dues</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Right: Pending From Our Side */}
        <div className="card">
          <h3>Pending From Our Side (Payouts &amp; Site Blocked Holds)</h3>
          <table className="mini-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Customer</th>
                <th>Site</th>
                <th>Status</th>
                <th>We Owe</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {ourSideList.map((t) => (
                <tr key={t.id}>
                  <td>{t.txnDate}</td>
                  <td><strong>{t.customerName}</strong></td>
                  <td><span className="badge">{t.site?.siteCode}</span></td>
                  <td>
                    <span className={`status-badge status-${t.status.toLowerCase()}`}>
                      {t.status}
                    </span>
                  </td>
                  <td className="text-amber"><strong>{formatMoney(t.ourPendingAmount)}</strong></td>
                  <td>
                    <button
                      type="button"
                      className="btn-sm-secondary"
                      onClick={() => handleReleaseOurPending(t)}
                    >
                      Release / Pay
                    </button>
                  </td>
                </tr>
              ))}
              {ourSideList.length === 0 && (
                <tr><td colSpan="6" className="empty-row">No pending payouts from our side</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* UPI Payments Received Entry + Log */}
      <div className="card" style={{ marginTop: '1.25rem' }}>
        <h3>Record UPI Payment Received (PhonePe / Paytm / GPay)</h3>
        <form className="upi-form-row" onSubmit={handleRecordUpi}>
          <input
            type="text"
            placeholder="Customer Name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            required
          />
          <input
            type="number"
            step="1"
            placeholder="Amount Received"
            value={amountReceived}
            onChange={(e) => setAmountReceived(e.target.value)}
            required
          />
          <select value={upiApp} onChange={(e) => setUpiApp(e.target.value)}>
            <option value="PhonePe">PhonePe</option>
            <option value="Paytm">Paytm</option>
            <option value="GPay">Google Pay</option>
            <option value="UPI">Other UPI</option>
          </select>
          <input
            type="text"
            placeholder="UTR / Ref No (Optional)"
            value={referenceNo}
            onChange={(e) => setReferenceNo(e.target.value)}
          />
          <button type="submit" className="btn-primary">Save UPI Receipt</button>
        </form>

        <table className="mini-table" style={{ marginTop: '1rem' }}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Customer</th>
              <th>Amount Received</th>
              <th>UPI App</th>
              <th>UTR / Ref</th>
            </tr>
          </thead>
          <tbody>
            {upiLogs.map((u) => (
              <tr key={u.id}>
                <td>{u.paymentDate}</td>
                <td><strong>{u.customerName}</strong></td>
                <td className="text-green"><strong>{formatMoney(u.amountReceived)}</strong></td>
                <td><span className="badge">{u.upiApp}</span></td>
                <td>{u.referenceNo || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}