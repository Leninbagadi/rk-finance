import { useState } from 'react';
import api from '../api';
import { exportToExcel, exportToPDF } from '../utils/exportReports';
import { Search, FileSpreadsheet, FileText } from 'lucide-react';

const formatMoney = (val) =>
  `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

const formatSiteMoney = (val) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function ReportsExport() {
  const today = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [transactions, setTransactions] = useState([]);
  const [upiPayments, setUpiPayments] = useState([]);

  const fetchReport = async (e) => {
    e.preventDefault();
    const [txnRes, upiRes] = await Promise.all([
      api.get(`/ledger/transactions/range?start=${startDate}&end=${endDate}`),
      api.get(`/ledger/upi/range?start=${startDate}&end=${endDate}`),
    ]);
    setTransactions(txnRes.data);
    setUpiPayments(upiRes.data);
  };

  const totalSwiped = transactions.reduce((s, t) => s + Number(t.amountSwiped), 0);
  const totalProfit = transactions.reduce((s, t) => s + Number(t.benefitProfit), 0);
  const totalPending = transactions.reduce((s, t) => s + Number(t.clientPendingAmount), 0);

  return (
    <div className="page-container">
      <form className="toolbar" onSubmit={fetchReport}>
        <div className="date-picker-box">
          <label>From:</label>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          <label>To:</label>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
          <button type="submit" className="btn-primary">
            <Search size={16} /> Load Report
          </button>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => exportToExcel({ title: `Report_${startDate}_to_${endDate}`, transactions, balances: [], upiPayments })}
          >
            <FileSpreadsheet size={16} /> Export Excel
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => exportToPDF({ title: `Report_${startDate}_to_${endDate}`, transactions, balances: [], upiPayments })}
          >
            <FileText size={16} /> Export PDF
          </button>
        </div>
      </form>

      <div className="recon-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="card">
          <h4>Total Swiped Volume</h4>
          <strong style={{ fontSize: '1.35rem' }}>{formatMoney(totalSwiped)}</strong>
        </div>
        <div className="card">
          <h4>Total Benefit / Profit</h4>
          <strong className="text-green" style={{ fontSize: '1.35rem' }}>{formatMoney(totalProfit)}</strong>
        </div>
        <div className="card">
          <h4>Total Pending</h4>
          <strong className="text-red" style={{ fontSize: '1.35rem' }}>{formatMoney(totalPending)}</strong>
        </div>
      </div>

      <div className="card table-wrap">
        <table className="ledger-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Customer</th>
              <th className="center">Site</th>
              <th className="center">Card</th>
              <th className="num">Amount Swipe</th>
              <th className="num">Site Given</th>
              <th className="num">Customer Sent</th>
              <th className="num">Benefit</th>
              <th className="center">Status</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id}>
                <td>{t.txnDate}</td>
                <td><strong>{t.customerName}</strong></td>
                <td className="center"><span className="badge">{t.site?.siteCode}</span></td>
                <td className="center">{t.cardType}</td>
                <td className="num">{formatMoney(t.amountSwiped)}</td>
                <td className="num">{formatSiteMoney(t.siteGiven)}</td>
                <td className="num">{formatMoney(t.customerSent)}</td>
                <td className="num text-green"><strong>{formatMoney(t.benefitProfit)}</strong></td>
                <td className="center">
                  <span className={`status-badge status-${t.status.toLowerCase()}`}>{t.status}</span>
                </td>
              </tr>
            ))}
            {transactions.length === 0 && (
              <tr>
                <td colSpan="9" className="empty-row">Select a date range and click Load Report</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}