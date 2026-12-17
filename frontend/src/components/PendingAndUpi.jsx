import { useState, useEffect } from 'react';
import api from '../api';

const formatMoney = (val) =>
  `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

export default function PendingAndUpi({ selectedDate }) {
  const [pendingTxns, setPendingTxns] = useState([]);
  const [upiLogs, setUpiLogs] = useState([]);
  const [allTxns, setAllTxns] = useState([]);

  const [selectedTxnId, setSelectedTxnId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [amountReceived, setAmountReceived] = useState('');
  const [upiApp, setUpiApp] = useState('PhonePe');
  const [referenceNo, setReferenceNo] = useState('');

  const loadData = async () => {
    const [pendRes, upiRes, rangeRes] = await Promise.all([
      api.get('/ledger/pending'),
      api.get(`/ledger/upi?date=${selectedDate}`),
      api.get('/ledger/transactions/range'),
    ]);
    setPendingTxns(pendRes.data);
    setUpiLogs(upiRes.data);
    setAllTxns(rangeRes.data);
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

  const handleRepayMoneySend = async (txn) => {
    const defaultVal = Math.round(Number(txn.clientPendingAmount) || 0);
    const amt = window.prompt(
      `Enter repayment received from ${txn.customerName} (Pending: ${formatMoney(defaultVal)}):`,
      defaultVal
    );
    if (!amt || Number(amt) <= 0) return;
    const note = window.prompt('Optional remark (e.g. Partial GPay):', '') || '';
    await api.post(`/ledger/transactions/${txn.id}/repay`, {
      amount: parseFloat(amt),
      notes: note,
    });
    loadData();
  };

  const moneySendList = allTxns.filter((t) => t.scenarioType === 'MONEY_SEND');
  const totalSentPrincipal = moneySendList.reduce((s, t) => s + Number(t.amountSwiped || 0), 0);
  const totalSentInterest = moneySendList.reduce((s, t) => s + Number(t.interestAmount || 0), 0);
  const totalSentRepaid = moneySendList.reduce((s, t) => s + Number(t.repaidAmount || 0), 0);
  const totalSentPending = moneySendList.reduce((s, t) => s + Number(t.clientPendingAmount || 0), 0);

  const clientSideList = pendingTxns.filter(
    (t) => t.scenarioType !== 'MONEY_SEND' && Number(t.clientPendingAmount) > 0
  );
  const ourSideList = pendingTxns.filter((t) => Number(t.ourPendingAmount) > 0);

  return (
    <div className="page-container">
      {/* Dedicated Client Money Transfers (Sent Money + Interest + Partial Repayments) */}
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="section-header-row" style={{ marginBottom: '0.75rem' }}>
          <div>
            <h3>Client Money Transfers (Principal + Interest &amp; Repayments)</h3>
            <span className="section-sub">
              Sent: <strong>{formatMoney(totalSentPrincipal)}</strong> • Interest:{' '}
              <strong>{formatMoney(totalSentInterest)}</strong> • Repaid:{' '}
              <strong className="text-green">{formatMoney(totalSentRepaid)}</strong> • Pending:{' '}
              <strong className="text-red">{formatMoney(totalSentPending)}</strong>
            </span>
          </div>
        </div>

        <table className="mini-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Client</th>
              <th>Site</th>
              <th>Principal</th>
              <th>Interest</th>
              <th>Total Due</th>
              <th>Repaid</th>
              <th>Pending</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {moneySendList.map((t) => {
              const principal = Number(t.amountSwiped || 0);
              const interest = Number(t.interestAmount || 0);
              const totalDue = principal + interest;
              const repaid = Number(t.repaidAmount || 0);
              const pending = Number(t.clientPendingAmount || 0);
              return (
                <tr key={t.id}>
                  <td>{t.txnDate}</td>
                  <td><strong>{t.customerName}</strong></td>
                  <td><span className="badge">{t.site?.siteCode}</span></td>
                  <td>{formatMoney(principal)}</td>
                  <td>{formatMoney(interest)}</td>
                  <td><strong>{formatMoney(totalDue)}</strong></td>
                  <td className="text-green"><strong>{formatMoney(repaid)}</strong></td>
                  <td className={pending > 0 ? 'text-red' : 'text-green'}>
                    <strong>{formatMoney(pending)}</strong>
                  </td>
                  <td>
                    <span className={`status-badge status-${t.status.toLowerCase()}`}>
                      {t.status}
                    </span>
                  </td>
                  <td>
                    {pending > 0 ? (
                      <button
                        type="button"
                        className="btn-sm-primary"
                        onClick={() => handleRepayMoneySend(t)}
                      >
                        Record Payment
                      </button>
                    ) : (
                      <span className="text-green" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                        ✓ Settled
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {moneySendList.length === 0 && (
              <tr>
                <td colSpan="10" className="empty-row">
                  No client money transfers recorded yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="two-col-grid">
        {/* Left: Pending From Client (Card Swipes) */}
        <div className="card">
          <h3>Pending From Clients (Swipe Fees Due)</h3>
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