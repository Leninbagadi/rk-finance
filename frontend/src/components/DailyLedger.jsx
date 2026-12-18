import { useState, useEffect, useRef } from 'react';
import api from '../api';
import { exportToExcel, exportToPDF } from '../utils/exportReports';
import {
  CheckCircle2,
  Lock,
  FileSpreadsheet,
  FileText,
  Plus,
  Pencil,
  Trash2,
  X,
  ShieldCheck,
  Calendar,
  TrendingUp,
  Wallet,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

const STATUS_LABELS = {
  ALL: 'All',
  PAID: 'Paid',
  PENDING: 'Pending',
  UPI_PAYMENT: 'UPI Payment',
  PROCESSING: 'Processing',
  BLOCKED: 'Processing',
  PARTIAL: 'Partial',
  SETTLED: 'Settled',
  MONEY_SEND: 'Money Sent',
  SITE_TRANSFER: 'Site Transfer',
};

// Rounded whole-rupee formatter (NO decimals for non-site amounts)
const formatMoney = (val) =>
  `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

// Decimal formatter (2 decimals ONLY for site balances & site given)
const formatSiteMoney = (val) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

// Helpers to identify transfer types
const isTransferTxn = (t) =>
  t.scenarioType === 'MONEY_SEND' || t.cardType === 'TRANSFER';

const isSiteTransferTxn = (t) =>
  t.scenarioType === 'SITE_TRANSFER' || t.cardType === 'SITE_TRF';

export default function DailyLedger({ selectedDate, setSelectedDate }) {
  const [sites, setSites] = useState([]);
  const [cards, setCards] = useState([]);
  const [balances, setBalances] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [upiPayments, setUpiPayments] = useState([]);

  // Independent Date-Range State (Overall Summary KPI Cards)
  const [cardFromDate, setCardFromDate] = useState('');
  const [cardToDate, setCardToDate] = useState('');
  const [rangeTransactions, setRangeTransactions] = useState([]);

  const loadRangeCards = async (from = cardFromDate, to = cardToDate) => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await api.get(`/ledger/transactions/range${query}`);
    setRangeTransactions(res.data);
  };

  // Overall / Date-Range Totals (Accurate Pending + Settled for Partial Transfers)
  const rPaidTxns = rangeTransactions.filter(
    (t) => t.status === 'PAID' || t.status === 'SETTLED'
  );
  const rPendingTxns = rangeTransactions.filter(
    (t) => t.status === 'PENDING' || t.status === 'PARTIAL'
  );
  const rUpiTxns = rangeTransactions.filter((t) => t.status === 'UPI_PAYMENT');
  const rProcessingTxns = rangeTransactions.filter(
    (t) => t.status === 'PROCESSING' || t.status === 'BLOCKED'
  );

  const partialSettledRange = rPendingTxns
    .filter(isTransferTxn)
    .reduce((s, t) => s + Number(t.repaidAmount || 0), 0);

  const overallPaid =
    rPaidTxns.reduce((s, t) => s + Number(t.amountSwiped || 0), 0) +
    partialSettledRange;

  const overallPending = rPendingTxns.reduce((s, t) => {
    if (isTransferTxn(t) || Number(t.clientPendingAmount || 0) > 0) {
      return s + Number(t.clientPendingAmount || 0);
    }
    return s + Number(t.amountSwiped || 0);
  }, 0);

  const overallUpi = rUpiTxns.reduce((s, t) => s + Number(t.amountSwiped || 0), 0);
  const overallProcessing = rProcessingTxns.reduce(
    (s, t) => s + Number(t.amountSwiped || 0),
    0
  );
  const overallTotalMoney = rangeTransactions.reduce(
    (s, t) => s + Number(t.amountSwiped || 0),
    0
  );
  const overallProfit = rangeTransactions.reduce(
    (s, t) => s + Number(t.benefitProfit || 0),
    0
  );

  useEffect(() => {
    loadRangeCards();
  }, [cardFromDate, cardToDate]);

  // Interactive Filters
  const [showEntryDrawer, setShowEntryDrawer] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [tableScope, setTableScope] = useState('DAY'); // 'DAY' or 'RANGE'
  const [siteFilter, setSiteFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const tableRef = useRef(null);

  const applyCardFilter = (scope, status, siteCode = siteFilter) => {
    setTableScope(scope);
    setStatusFilter(status);
    setSiteFilter(siteCode);
    setTimeout(() => {
      tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  // Manual Entry Fields
  const [customerName, setCustomerName] = useState('');
  const [amountSwiped, setAmountSwiped] = useState('');
  const [siteId, setSiteId] = useState('');
  const [targetSiteId, setTargetSiteId] = useState('');
  const [cardType, setCardType] = useState('');
  const [siteChargePct, setSiteChargePct] = useState('');
  const [mySidePct, setMySidePct] = useState('');
  const [transferCharge, setTransferCharge] = useState('');
  const [scenarioType, setScenarioType] = useState('PAID');
  const [entryMode, setEntryMode] = useState('SWIPE'); // 'SWIPE' | 'MONEY_SEND' | 'SITE_TRANSFER'
  const [interestPct, setInterestPct] = useState('');
  const [interestAmount, setInterestAmount] = useState('');
  const [repaidAmount, setRepaidAmount] = useState('');
  const [notes, setNotes] = useState('');

  // Action Password Gate State
  const [authModal, setAuthModal] = useState({ open: false, mode: null, txn: null });
  const [actionPassword, setActionPassword] = useState('');
  const [verifiedPassword, setVerifiedPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState(null);

  // Edit Modal State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    id: null,
    scenarioType: 'PAID',
    customerName: '',
    amountSwiped: '',
    siteId: '',
    cardType: '',
    siteChargePct: '',
    mySidePct: '',
    transferCharge: '',
    interestPct: '',
    interestAmount: '',
    repaidAmount: '',
    notes: '',
    status: 'PAID',
    upiApp: 'PhonePe',
    referenceNo: '',
  });

  const showToast = (message, type = 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadDayData = async () => {
    const [sitesRes, cardsRes, balRes, txnRes, upiRes] = await Promise.all([
      api.get('/ledger/sites'),
      api.get('/ledger/cards'),
      api.get(`/ledger/balances?date=${selectedDate}`),
      api.get(`/ledger/transactions?date=${selectedDate}`),
      api.get(`/ledger/upi?date=${selectedDate}`),
    ]);
    setSites(sitesRes.data);
    setCards(cardsRes.data);
    setBalances(balRes.data);
    setTransactions(txnRes.data);
    setUpiPayments(upiRes.data);
    loadRangeCards();

    if (!siteId && sitesRes.data.length > 0) setSiteId(sitesRes.data[0].id);
    if (!targetSiteId && sitesRes.data.length > 1) setTargetSiteId(sitesRes.data[1].id);
    if (!cardType && cardsRes.data.length > 0) setCardType(cardsRes.data[0].cardName);
  };

  useEffect(() => {
    loadDayData();
  }, [selectedDate]);

  // Live Preview Calculations
  const amt = parseFloat(amountSwiped) || 0;
  const sPct = parseFloat(siteChargePct) || 0;
  const mPct = parseFloat(mySidePct) || 0;
  const trf = parseFloat(transferCharge) || 0;

  const siteFeeOnly = (amt * sPct) / 100;
  const siteGiven = siteFeeOnly + trf;
  const mySideAmt = (amt * mPct) / 100;
  const customerSent = scenarioType === 'UPI_PAYMENT' ? amt : amt - mySideAmt - trf;
  const benefitProfit =
    scenarioType === 'UPI_PAYMENT'
      ? mySideAmt - siteFeeOnly + trf
      : mySideAmt - siteFeeOnly;

  const isMoneySend = entryMode === 'MONEY_SEND';
  const isSiteTransfer = entryMode === 'SITE_TRANSFER';
  const intPct = parseFloat(interestPct) || 0;
  const computedInterestAmt =
    interestAmount !== '' && !Number.isNaN(parseFloat(interestAmount))
      ? parseFloat(interestAmount)
      : (amt * intPct) / 100;
  const initRepaid = parseFloat(repaidAmount) || 0;
  const transferTotalDue = amt + computedInterestAmt;
  const transferPending = Math.max(0, transferTotalDue - initRepaid);

  const handleAddTransaction = async (e) => {
    e.preventDefault();
    try {
      if (isSiteTransfer) {
        if (!targetSiteId || String(siteId) === String(targetSiteId)) {
          showToast('Sending site and receiving site must be different.', 'error');
          return;
        }
        await api.post('/ledger/transactions', {
          txnDate: selectedDate,
          siteId,
          targetSiteId,
          amountSwiped: amt,
          transferCharge: trf,
          notes,
          scenarioType: 'SITE_TRANSFER',
        });
      } else if (isMoneySend) {
        await api.post('/ledger/transactions', {
          txnDate: selectedDate,
          customerName,
          amountSwiped: amt,
          siteId,
          cardType: 'TRANSFER',
          siteChargePct: 0,
          mySidePct: intPct,
          transferCharge: trf,
          interestPct: intPct,
          interestAmount: computedInterestAmt,
          repaidAmount: initRepaid,
          notes,
          scenarioType: 'MONEY_SEND',
        });
      } else {
        await api.post('/ledger/transactions', {
          txnDate: selectedDate,
          customerName,
          amountSwiped: amt,
          siteId,
          cardType,
          siteChargePct: sPct,
          mySidePct: mPct,
          transferCharge: trf,
          scenarioType,
        });
      }
      setCustomerName('');
      setAmountSwiped('');
      setSiteChargePct('');
      setMySidePct('');
      setTransferCharge('');
      setInterestPct('');
      setInterestAmount('');
      setRepaidAmount('');
      setNotes('');
      showToast(
        isSiteTransfer
          ? 'Site-to-site transfer saved.'
          : isMoneySend
          ? 'Money Sent entry added.'
          : 'Entry added to register.',
        'success'
      );
      loadDayData();
    } catch (err) {
      console.error('Save transaction failed:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to save entry.';
      showToast(msg, 'error');
    }
  };

  const requestActionAuth = (mode, txn) => {
    setActionPassword('');
    setAuthError('');
    setAuthModal({ open: true, mode, txn });
  };

  const handleConfirmAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      await api.post('/ledger/verify-action-password', { actionPassword });
      const { mode, txn } = authModal;
      setVerifiedPassword(actionPassword);
      setAuthModal({ open: false, mode: null, txn: null });

      if (mode === 'EDIT') {
        const isTransfer = isTransferTxn(txn);
        setEditForm({
          id: txn.id,
          scenarioType: isTransfer ? 'MONEY_SEND' : txn.scenarioType || txn.status,
          customerName: txn.customerName,
          amountSwiped: txn.amountSwiped,
          siteId: txn.site?.id || '',
          cardType: txn.cardType,
          siteChargePct: txn.siteChargePct,
          mySidePct: txn.mySidePct,
          transferCharge: txn.transferCharge,
          interestPct: txn.interestPct ?? txn.mySidePct ?? '',
          interestAmount: txn.interestAmount ?? txn.mySideAmount ?? '',
          repaidAmount: txn.repaidAmount ?? 0,
          notes: txn.notes || '',
          status: txn.status === 'BLOCKED' ? 'PROCESSING' : txn.status,
          upiApp: 'PhonePe',
          referenceNo: '',
        });
        setEditModalOpen(true);
      } else if (mode === 'DELETE') {
        await api.delete(`/ledger/transactions/${txn.id}`, {
          headers: { 'X-Action-Password': actionPassword },
        });
        showToast('Entry deleted.', 'success');
        loadDayData();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Wrong Action Password!';
      setAuthError(msg);
      setActionPassword('');
      showToast(msg, 'error');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      const isEditingTransfer = editForm.scenarioType === 'MONEY_SEND';
      const payload = isEditingTransfer
        ? {
            scenarioType: 'MONEY_SEND',
            customerName: editForm.customerName,
            amountSwiped: parseFloat(editForm.amountSwiped) || 0,
            siteId: editForm.siteId,
            cardType: 'TRANSFER',
            siteChargePct: 0,
            mySidePct: parseFloat(editForm.interestPct) || 0,
            transferCharge: parseFloat(editForm.transferCharge) || 0,
            interestPct: parseFloat(editForm.interestPct) || 0,
            interestAmount:
              editForm.interestAmount !== '' && editForm.interestAmount != null
                ? parseFloat(editForm.interestAmount)
                : null,
            repaidAmount: parseFloat(editForm.repaidAmount) || 0,
            notes: editForm.notes || '',
            status: editForm.status,
          }
        : {
            scenarioType: editForm.status,
            customerName: editForm.customerName,
            amountSwiped: parseFloat(editForm.amountSwiped) || 0,
            siteId: editForm.siteId,
            cardType: editForm.cardType,
            siteChargePct: parseFloat(editForm.siteChargePct) || 0,
            mySidePct: parseFloat(editForm.mySidePct) || 0,
            transferCharge: parseFloat(editForm.transferCharge) || 0,
            status: editForm.status,
            paymentDate: selectedDate,
            upiApp: editForm.upiApp,
            referenceNo: editForm.referenceNo,
          };

      await api.put(`/ledger/transactions/${editForm.id}`, payload, {
        headers: { 'X-Action-Password': verifiedPassword },
      });
      setEditModalOpen(false);
      setVerifiedPassword('');
      showToast('Entry updated.', 'success');
      loadDayData();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to update entry.';
      showToast(msg, 'error');
    }
  };

  const handleUpdateOpening = async (targetSiteId, newOpening) => {
    await api.put('/ledger/balances/opening', {
      date: selectedDate,
      siteId: targetSiteId,
      openingBalance: newOpening,
    });
    loadDayData();
  };

  const handleCloseDay = async () => {
    if (!window.confirm(`Close register for ${selectedDate} and roll balances forward to tomorrow?`)) return;
    await api.post(`/ledger/balances/close-day?date=${selectedDate}`);
    showToast('Day closed & balances carried forward.', 'success');
    loadDayData();
  };

  // Filtered table rows (supports Daily, Overall Range, Status, and Site filters)
  const sourceTransactions = tableScope === 'RANGE' ? rangeTransactions : transactions;

  const filteredTransactions = sourceTransactions.filter((t) => {
    const normalizedStatus = t.status === 'BLOCKED' ? 'PROCESSING' : t.status;
    const isTransfer = isTransferTxn(t);

    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'MONEY_SEND' && isTransfer) ||
      (statusFilter === 'PAID' &&
        (normalizedStatus === 'PAID' || normalizedStatus === 'SETTLED')) ||
      (statusFilter === 'PENDING' &&
        (normalizedStatus === 'PENDING' || normalizedStatus === 'PARTIAL')) ||
      (statusFilter !== 'MONEY_SEND' &&
        statusFilter !== 'PENDING' &&
        statusFilter !== 'PAID' &&
        normalizedStatus === statusFilter);

    const matchesSite =
      siteFilter === 'ALL' ||
      t.site?.siteCode === siteFilter ||
      t.targetSite?.siteCode === siteFilter;

    const matchesSearch =
      !searchTerm.trim() ||
      t.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.site?.siteCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.targetSite?.siteCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.cardType || '').toLowerCase().includes(searchTerm.toLowerCase());

    return matchesStatus && matchesSite && matchesSearch;
  });

  // Daily Money Categorized by Status (Accurate Pending + Settled for Partial Transfers)
  const paidTxns = transactions.filter(
    (t) => t.status === 'PAID' || t.status === 'SETTLED'
  );
  const pendingTxns = transactions.filter(
    (t) => t.status === 'PENDING' || t.status === 'PARTIAL'
  );
  const upiTxns = transactions.filter((t) => t.status === 'UPI_PAYMENT');
  const processingTxns = transactions.filter(
    (t) => t.status === 'PROCESSING' || t.status === 'BLOCKED'
  );

  const partialSettledToday = pendingTxns
    .filter(isTransferTxn)
    .reduce((s, t) => s + Number(t.repaidAmount || 0), 0);

  const paidMoney =
    paidTxns.reduce((s, t) => s + Number(t.amountSwiped || 0), 0) +
    partialSettledToday;

  const pendingMoney = pendingTxns.reduce((s, t) => {
    if (isTransferTxn(t) || Number(t.clientPendingAmount || 0) > 0) {
      return s + Number(t.clientPendingAmount || 0);
    }
    return s + Number(t.amountSwiped || 0);
  }, 0);

  const upiMoney = upiTxns.reduce((s, t) => s + Number(t.amountSwiped || 0), 0);
  const processingMoney = processingTxns.reduce(
    (s, t) => s + Number(t.amountSwiped || 0),
    0
  );
  const totalAllMoney = transactions.reduce(
    (s, t) => s + Number(t.amountSwiped || 0),
    0
  );

  // Site Balances (Keep 2 decimals)
  const totalOpening = balances.reduce((s, b) => s + Number(b.openingBalance), 0);
  const totalClosing = balances.reduce((s, b) => s + Number(b.closingBalance), 0);

  // Profit & Summary (Rounded)
  const totalProfit = transactions.reduce((s, t) => s + Number(t.benefitProfit), 0);
  const totalClientPending = transactions.reduce(
    (s, t) => s + Number(t.clientPendingAmount),
    0
  );
  const totalUpiReceived = upiPayments.reduce(
    (s, u) => s + Number(u.amountReceived),
    0
  );

  // Donut Chart Segments
  const totalCount = Math.max(transactions.length, 1);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const segments = [
    { key: 'PAID', label: 'Paid / Settled', count: paidTxns.length, amount: paidMoney, color: '#10b981' },
    { key: 'UPI_PAYMENT', label: 'UPI Payment', count: upiTxns.length, amount: upiMoney, color: '#7c5dfa' },
    { key: 'PENDING', label: 'Pending Due', count: pendingTxns.length, amount: pendingMoney, color: '#f43f5e' },
    { key: 'PROCESSING', label: 'Processing', count: processingTxns.length, amount: processingMoney, color: '#f59e0b' },
  ];
  let cumulativeOffset = 0;

  // Cumulative Profit Sparkline
  const chartWidth = 480;
  const chartHeight = 120;
  const runningProfits = transactions.reduce((acc, t) => {
    const prev = acc.length > 0 ? acc[acc.length - 1] : 0;
    acc.push(prev + Number(t.benefitProfit));
    return acc;
  }, []);
  const maxVal = Math.max(...runningProfits, 100);
  const points =
    runningProfits.length === 0
      ? `0,${chartHeight - 12} ${chartWidth},${chartHeight - 12}`
      : runningProfits
          .map((val, idx) => {
            const x =
              runningProfits.length === 1
                ? chartWidth / 2
                : (idx / (runningProfits.length - 1)) * chartWidth;
            const y = chartHeight - 14 - (val / maxVal) * (chartHeight - 28);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ');
  const areaPoints = `0,${chartHeight} ${points} ${chartWidth},${chartHeight}`;

  return (
    <div className="page-container">
      {toast && (
        <div className={`rk-toast ${toast.type}`}>
          <span>{toast.message}</span>
        </div>
      )}

      {/* Top Toolbar */}
      <div className="toolbar">
        <div className="date-picker-box">
          <Calendar size={17} style={{ color: 'var(--accent)' }} />
          <label>Register Date:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setTableScope('DAY');
            }}
          />
        </div>
        <div className="toolbar-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setShowEntryDrawer(!showEntryDrawer)}
          >
            {showEntryDrawer ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            {showEntryDrawer ? 'Hide Entry Form' : 'New Swipe Entry'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              exportToExcel({
                title: `Daily_Ledger_${selectedDate}`,
                transactions,
                balances,
                upiPayments,
              })
            }
          >
            <FileSpreadsheet size={15} /> Excel
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              exportToPDF({
                title: `Daily_Ledger_${selectedDate}`,
                transactions,
                balances,
                upiPayments,
              })
            }
          >
            <FileText size={15} /> PDF
          </button>
          {/* <button type="button" className="btn-primary" onClick={handleCloseDay}>
            <Lock size={15} /> Close Day &amp; Roll Over
          </button> */}
        </div>
      </div>

      {/* 1. Overall / Date-Range Summary Cards (Click any card to filter table across range) */}
      <div className="overall-cards-wrapper">
        <div className="overall-cards-topbar">
          <div>
            <strong style={{ fontSize: '0.92rem', color: 'var(--text-main)' }}>
              {cardFromDate || cardToDate
                ? 'Selected Range Summary'
                : 'Overall Total Summary (All Time)'}
            </strong>
            <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Click any card to view matching records across this range
            </span>
          </div>

          <div className="overall-range-controls">
            <label style={{ margin: 0, fontSize: '0.75rem' }}>From:</label>
            <input
              type="date"
              value={cardFromDate}
              onChange={(e) => setCardFromDate(e.target.value)}
            />
            <label style={{ margin: 0, fontSize: '0.75rem' }}>To:</label>
            <input
              type="date"
              value={cardToDate}
              onChange={(e) => setCardToDate(e.target.value)}
            />
            {(cardFromDate || cardToDate) && (
              <button
                type="button"
                className="btn-sm-secondary"
                onClick={() => {
                  setCardFromDate('');
                  setCardToDate('');
                }}
              >
                All Time
              </button>
            )}
          </div>
        </div>

        <div className="money-breakdown-grid-6">
          <div
            className={`money-stat-card ${tableScope === 'RANGE' && statusFilter === 'ALL' ? 'selected' : ''}`}
            onClick={() => applyCardFilter('RANGE', 'ALL')}
          >
            <span className="kpi-label">Total Money ({rangeTransactions.length})</span>
            <div className="kpi-value">{formatMoney(overallTotalMoney)}</div>
          </div>

          <div
            className={`money-stat-card card-paid ${tableScope === 'RANGE' && statusFilter === 'PAID' ? 'selected' : ''}`}
            onClick={() => applyCardFilter('RANGE', 'PAID')}
          >
            <span className="kpi-label">Paid / Settled ({rPaidTxns.length})</span>
            <div className="kpi-value text-green">{formatMoney(overallPaid)}</div>
            {partialSettledRange > 0 && (
              <small style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                Incl. {formatMoney(partialSettledRange)} partial
              </small>
            )}
          </div>

          <div
            className={`money-stat-card card-pending ${tableScope === 'RANGE' && statusFilter === 'PENDING' ? 'selected' : ''}`}
            onClick={() => applyCardFilter('RANGE', 'PENDING')}
          >
            <span className="kpi-label">Pending Due ({rPendingTxns.length})</span>
            <div className="kpi-value text-red">{formatMoney(overallPending)}</div>
            {partialSettledRange > 0 && (
              <small style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                Settled: {formatMoney(partialSettledRange)}
              </small>
            )}
          </div>

          <div
            className={`money-stat-card card-upi ${tableScope === 'RANGE' && statusFilter === 'UPI_PAYMENT' ? 'selected' : ''}`}
            onClick={() => applyCardFilter('RANGE', 'UPI_PAYMENT')}
          >
            <span className="kpi-label">UPI Payment ({rUpiTxns.length})</span>
            <div className="kpi-value" style={{ color: 'var(--accent)' }}>
              {formatMoney(overallUpi)}
            </div>
          </div>

          <div
            className={`money-stat-card card-processing ${tableScope === 'RANGE' && statusFilter === 'PROCESSING' ? 'selected' : ''}`}
            onClick={() => applyCardFilter('RANGE', 'PROCESSING')}
          >
            <span className="kpi-label">Processing ({rProcessingTxns.length})</span>
            <div className="kpi-value text-amber">{formatMoney(overallProcessing)}</div>
          </div>

          <div
            className="money-stat-card card-profit"
            onClick={() => applyCardFilter('RANGE', 'ALL')}
          >
            <span className="kpi-label">Total Profit / Benefit</span>
            <div className="kpi-value text-green">{formatMoney(overallProfit)}</div>
          </div>
        </div>
      </div>

      {/* 1b. Daily Summary Breakdown by Status (Click any card to filter selectedDate) */}
      <div className="money-breakdown-grid">
        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'ALL' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'ALL')}
        >
          <span className="kpi-label">Daily Total ({selectedDate})</span>
          <div className="kpi-value">{formatMoney(totalAllMoney)}</div>
          <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
            {transactions.length} total entries
          </small>
        </div>

        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'PAID' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'PAID')}
        >
          <span className="kpi-label">Paid / Settled ({paidTxns.length})</span>
          <div className="kpi-value text-green">{formatMoney(paidMoney)}</div>
          <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
            {partialSettledToday > 0
              ? `Incl. ${formatMoney(partialSettledToday)} partial`
              : 'Settled entries'}
          </small>
        </div>

        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'PENDING' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'PENDING')}
        >
          <span className="kpi-label">Pending Due ({pendingTxns.length})</span>
          <div className="kpi-value text-red">{formatMoney(pendingMoney)}</div>
          <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
            {partialSettledToday > 0
              ? `Settled so far: ${formatMoney(partialSettledToday)}`
              : 'Awaiting payment'}
          </small>
        </div>

        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'UPI_PAYMENT' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'UPI_PAYMENT')}
        >
          <span className="kpi-label">UPI Payment ({upiTxns.length})</span>
          <div className="kpi-value" style={{ color: 'var(--accent)' }}>
            {formatMoney(upiMoney)}
          </div>
          <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
            Direct &amp; cleared UPI
          </small>
        </div>

        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'PROCESSING' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'PROCESSING')}
        >
          <span className="kpi-label">Processing ({processingTxns.length})</span>
          <div className="kpi-value text-amber">{formatMoney(processingMoney)}</div>
          <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
            Stuck / blocked in site
          </small>
        </div>
      </div>

      {/* 2. Site Liquidity Wallet Cards (Click to filter by site) */}
      <div className="wallet-strip">
        {balances.map((b) => {
          const code = b.site?.siteCode;
          const variance = Number(b.closingBalance) - Number(b.openingBalance);
          const isSiteSelected = siteFilter === code;
          return (
            <div
              key={b.id}
              className={`site-wallet-card ${isSiteSelected ? 'selected' : ''}`}
              style={{
                cursor: 'pointer',
                border: isSiteSelected ? '1px solid var(--accent)' : undefined,
              }}
              onClick={() =>
                applyCardFilter(tableScope, statusFilter, isSiteSelected ? 'ALL' : code)
              }
              title={`Click to filter ${code} transactions`}
            >
              <div className="wallet-top">
                <span className="wallet-site-tag">
                  <span className="wallet-dot" />
                  {code}
                </span>
                <Wallet size={16} style={{ color: 'var(--text-muted)' }} />
              </div>

              <div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  Site Closing Balance
                </div>
                <div className="wallet-balance">{formatSiteMoney(b.closingBalance)}</div>
              </div>

              <div className="wallet-meta">
                <span>Open: {formatSiteMoney(b.openingBalance)}</span>
                <span
                  className={variance >= 0 ? 'text-green' : 'text-red'}
                  style={{ fontWeight: 700 }}
                >
                  {variance >= 0
                    ? `+${formatSiteMoney(variance)}`
                    : `-${formatSiteMoney(Math.abs(variance))}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Theme-Adaptive Analytics Row */}
      <div className="analytics-grid">
        <div className="chart-card">
          <div className="chart-header">
            <div>
              <div className="chart-title">Net Profit ({selectedDate})</div>
              <div className="chart-big-num text-green">{formatMoney(totalProfit)}</div>
            </div>
            <span className="chart-badge-pill">
              <TrendingUp size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              Total Money: {formatMoney(totalAllMoney)}
            </span>
          </div>

          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            style={{ width: '100%', height: '125px', overflow: 'visible' }}
          >
            <defs>
              <linearGradient id="profitAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-stroke)" stopOpacity="0.4" />
                <stop offset="100%" stopColor="var(--chart-stroke)" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <polygon points={areaPoints} fill="url(#profitAreaGrad)" />
            <polyline
              fill="none"
              stroke="var(--chart-stroke)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
          </svg>
        </div>

        <div className="chart-card">
          <div className="chart-header" style={{ marginBottom: '0.4rem' }}>
            <div>
              <div className="chart-title">Money Breakdown by Status</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Pending Due: <strong className="text-red">{formatMoney(totalClientPending)}</strong>{' '}
                • UPI Collected:{' '}
                <strong className="text-amber">{formatMoney(totalUpiReceived)}</strong>
              </div>
            </div>
          </div>

          <div className="donut-layout">
            <svg width="112" height="112" viewBox="0 0 112 112">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="12"
              />
              {transactions.length > 0 &&
                segments.map((seg) => {
                  const pct = seg.count / totalCount;
                  const dash = pct * circumference;
                  const strokeDasharray = `${dash} ${circumference - dash}`;
                  const strokeDashoffset = -cumulativeOffset;
                  cumulativeOffset += dash;
                  return (
                    <circle
                      key={seg.key}
                      cx="56"
                      cy="56"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="12"
                      strokeDasharray={strokeDasharray}
                      strokeDashoffset={strokeDashoffset}
                      transform="rotate(-90 56 56)"
                      strokeLinecap="round"
                    />
                  );
                })}
              <text
                x="56"
                y="53"
                textAnchor="middle"
                fill="var(--text-main)"
                fontSize="16"
                fontWeight="700"
              >
                {transactions.length}
              </text>
              <text
                x="56"
                y="68"
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="9"
                fontWeight="600"
              >
                ENTRIES
              </text>
            </svg>

            <div className="donut-legend">
              {segments.map((seg) => (
                <div key={seg.key} className="legend-item">
                  <span className="legend-left">
                    <span className="legend-swatch" style={{ background: seg.color }} />
                    <span>
                      {seg.label} ({seg.count})
                    </span>
                  </span>
                  <strong style={{ color: 'var(--text-main)' }}>{formatMoney(seg.amount)}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. New Swipe / Money Sent / Site Transfer Entry Form */}
      {showEntryDrawer && (
        <form className="card entry-form" onSubmit={handleAddTransaction}>
          <div className="section-header-row">
            <h3>
              {isSiteTransfer
                ? 'Site-to-Site Transfer (FI → SI)'
                : isMoneySend
                ? 'New Money Sent (Client Transfer)'
                : 'New Swipe Entry'}
            </h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={entryMode === 'SWIPE' ? 'btn-primary' : 'btn-secondary'}
                onClick={() => setEntryMode('SWIPE')}
              >
                Card Swipe
              </button>
              <button
                type="button"
                className={entryMode === 'MONEY_SEND' ? 'btn-primary' : 'btn-secondary'}
                onClick={() => setEntryMode('MONEY_SEND')}
              >
                Money Sent (Transfer)
              </button>
              <button
                type="button"
                className={entryMode === 'SITE_TRANSFER' ? 'btn-primary' : 'btn-secondary'}
                onClick={() => setEntryMode('SITE_TRANSFER')}
              >
                Site Transfer (FI → SI)
              </button>
            </div>
          </div>

          {isSiteTransfer ? (
            <>
              <div className="form-grid-manual">
                <div>
                  <label>1. From Site (Deducted) *</label>
                  <select value={siteId} onChange={(e) => setSiteId(e.target.value)} required>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.siteCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>2. To Site (Added) *</label>
                  <select
                    value={targetSiteId}
                    onChange={(e) => setTargetSiteId(e.target.value)}
                    required
                  >
                    <option value="">Select receiving site</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.siteCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>3. Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="20000"
                    value={amountSwiped}
                    onChange={(e) => setAmountSwiped(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>4. Transfer Charge (Optional)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={transferCharge}
                    onChange={(e) => setTransferCharge(e.target.value)}
                  />
                </div>
                <div>
                  <label>5. Notes (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Internal balance move"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-auto">
                <div>
                  <label>Deducted from Sending Site</label>
                  <input
                    type="text"
                    className="auto-box"
                    value={`-${formatSiteMoney(amt + trf)}`}
                    readOnly
                  />
                </div>
                <div>
                  <label>Added to Receiving Site</label>
                  <input
                    type="text"
                    className="auto-box-profit"
                    value={`+${formatSiteMoney(amt)}`}
                    readOnly
                  />
                </div>
                <div>
                  <button type="submit" className="btn-primary w-full">
                    <Plus size={16} /> Save Site Transfer
                  </button>
                </div>
              </div>
            </>
          ) : isMoneySend ? (
            <>
              <div className="form-grid-manual">
                <div>
                  <label>1. Client Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Suresh"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>2. Principal Sent *</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="50000"
                    value={amountSwiped}
                    onChange={(e) => setAmountSwiped(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>3. Site (Deducted From) *</label>
                  <select value={siteId} onChange={(e) => setSiteId(e.target.value)} required>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.siteCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>4. Interest % (Optional)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 2"
                    value={interestPct}
                    onChange={(e) => {
                      setInterestPct(e.target.value);
                      setInterestAmount('');
                    }}
                  />
                </div>
                <div>
                  <label>5. Interest ₹ (Flat Override)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 2000"
                    value={interestAmount}
                    onChange={(e) => setInterestAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label>6. Transfer Charge</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={transferCharge}
                    onChange={(e) => setTransferCharge(e.target.value)}
                  />
                </div>
                <div>
                  <label>7. Initial Repaid ₹ (If any)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0"
                    value={repaidAmount}
                    onChange={(e) => setRepaidAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label>8. Notes (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Hand loan"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-auto">
                <div>
                  <label>Interest Charged</label>
                  <input
                    type="text"
                    className="auto-box"
                    value={formatMoney(computedInterestAmt)}
                    readOnly
                  />
                </div>
                <div>
                  <label>Total Due (Principal + Int)</label>
                  <input
                    type="text"
                    className="auto-box-payout"
                    value={formatMoney(transferTotalDue)}
                    readOnly
                  />
                </div>
                <div>
                  <label>Pending Balance</label>
                  <input
                    type="text"
                    className="auto-box"
                    value={formatMoney(transferPending)}
                    readOnly
                  />
                </div>
                <div>
                  <label>Deducted from Site</label>
                  <input
                    type="text"
                    className="auto-box-profit"
                    value={`-${formatSiteMoney(amt + trf)}`}
                    readOnly
                  />
                </div>
                <div>
                  <button type="submit" className="btn-primary w-full">
                    <Plus size={16} /> Save Transfer
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="form-grid-manual">
                <div>
                  <label>1. Customer Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Raj"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>2. Amount Swiped *</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="100000"
                    value={amountSwiped}
                    onChange={(e) => setAmountSwiped(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>3. Site *</label>
                  <select value={siteId} onChange={(e) => setSiteId(e.target.value)} required>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.siteCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>4. Card Type *</label>
                  <select value={cardType} onChange={(e) => setCardType(e.target.value)} required>
                    {cards.map((c) => (
                      <option key={c.id} value={c.cardName}>
                        {c.cardName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>5. Site Charge % *</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="1.5"
                    value={siteChargePct}
                    onChange={(e) => setSiteChargePct(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>6. My Side % *</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="2.0"
                    value={mySidePct}
                    onChange={(e) => setMySidePct(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>7. Transfer Charge *</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="20"
                    value={transferCharge}
                    onChange={(e) => setTransferCharge(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>12. Status *</label>
                  <select value={scenarioType} onChange={(e) => setScenarioType(e.target.value)}>
                    <option value="PAID">Paid</option>
                    <option value="PENDING">Pending</option>
                    <option value="UPI_PAYMENT">UPI Payment</option>
                    <option value="PROCESSING">Processing (Blocked/Stuck)</option>
                  </select>
                </div>
              </div>

              <div className="form-grid-auto">
                <div>
                  <label>8. Site Given (2 Decimals)</label>
                  <input
                    type="text"
                    className="auto-box"
                    value={formatSiteMoney(siteGiven)}
                    readOnly
                  />
                </div>
                <div>
                  <label>9. My Side Amount (Rounded)</label>
                  <input type="text" className="auto-box" value={formatMoney(mySideAmt)} readOnly />
                </div>
                <div>
                  <label>10. Customer Sent (Rounded)</label>
                  <input
                    type="text"
                    className="auto-box-payout"
                    value={formatMoney(customerSent)}
                    readOnly
                  />
                </div>
                <div>
                  <label>11. Net Profit (Rounded)</label>
                  <input
                    type="text"
                    className="auto-box-profit"
                    value={formatMoney(benefitProfit)}
                    readOnly
                  />
                </div>
                <div>
                  <button type="submit" className="btn-primary w-full">
                    <Plus size={16} /> Save Entry
                  </button>
                </div>
              </div>
            </>
          )}
        </form>
      )}

      {/* 5. Main Ledger Table */}
      <div ref={tableRef} className="card table-wrap" style={{ scrollMarginTop: '20px' }}>
        {(tableScope === 'RANGE' || statusFilter !== 'ALL' || siteFilter !== 'ALL') && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.5rem 0.85rem',
              marginBottom: '0.75rem',
              borderRadius: '8px',
              background: 'var(--accent-soft, rgba(124, 93, 250, 0.12))',
              border: '1px solid var(--accent)',
              fontSize: '0.82rem',
            }}
          >
            <span>
              Showing{' '}
              <strong>
                {tableScope === 'RANGE' ? 'Overall Range' : `Daily (${selectedDate})`}
              </strong>
              {siteFilter !== 'ALL' && (
                <>
                  {' '}
                  • Site: <strong>{siteFilter}</strong>
                </>
              )}{' '}
              • Filter: <strong>{STATUS_LABELS[statusFilter] || statusFilter}</strong> (
              {filteredTransactions.length} records)
            </span>
            <button
              type="button"
              className="btn-sm-secondary"
              onClick={() => {
                setTableScope('DAY');
                setStatusFilter('ALL');
                setSiteFilter('ALL');
              }}
            >
              Reset Filter
            </button>
          </div>
        )}

        <div className="filter-bar">
          <div className="filter-pills">
            {[
              {
                key: 'ALL',
                label: `All (${formatMoney(
                  tableScope === 'RANGE' ? overallTotalMoney : totalAllMoney
                )})`,
              },
              {
                key: 'PAID',
                label: `Paid (${formatMoney(
                  tableScope === 'RANGE' ? overallPaid : paidMoney
                )})`,
              },
              {
                key: 'PENDING',
                label: `Pending (${formatMoney(
                  tableScope === 'RANGE' ? overallPending : pendingMoney
                )})`,
              },
              {
                key: 'UPI_PAYMENT',
                label: `UPI Payment (${formatMoney(
                  tableScope === 'RANGE' ? overallUpi : upiMoney
                )})`,
              },
              {
                key: 'PROCESSING',
                label: `Processing (${formatMoney(
                  tableScope === 'RANGE' ? overallProcessing : processingMoney
                )})`,
              },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`filter-pill ${statusFilter === tab.key ? 'active' : ''}`}
                onClick={() => setStatusFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            className="search-input-compact"
            placeholder="Search name, site, or card..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <table className="ledger-table">
          <thead>
            <tr>
              <th>#</th>
              <th>1. Name</th>
              <th className="num">2. Amount Swipe</th>
              <th className="center">3. Site</th>
              <th className="center">4. Card</th>
              <th className="num">5. Site %</th>
              <th className="num">6. My %</th>
              <th className="num">7. Trf</th>
              <th className="num">8. Site Given</th>
              <th className="num">9. My Side</th>
              <th className="num">10. Customer Sent</th>
              <th className="num">11. Profit</th>
              <th className="center">12. Status</th>
              <th className="center">13. Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredTransactions.map((t, index) => {
              const isTransfer = isTransferTxn(t);
              const isSiteTrf = isSiteTransferTxn(t);
              return (
                <tr key={t.id}>
                  <td>{index + 1}</td>
                  <td>
                    <strong>{t.customerName}</strong>
                  </td>
                  <td className="num">{formatMoney(t.amountSwiped)}</td>
                  <td className="center">
                    <span className="badge">
                      {isSiteTrf && t.targetSite
                        ? `${t.site?.siteCode} → ${t.targetSite?.siteCode}`
                        : t.site?.siteCode}
                    </span>
                  </td>
                  <td className="center">{t.cardType}</td>
                  <td className="num">{t.siteChargePct}%</td>
                  <td className="num">{t.mySidePct}%</td>
                  <td className="num">{formatMoney(t.transferCharge)}</td>
                  <td className="num">{formatSiteMoney(t.siteGiven)}</td>
                  <td className="num">{formatMoney(t.mySideAmount)}</td>
                  <td className="num">
                    <strong>{formatMoney(isTransfer ? t.repaidAmount : t.customerSent)}</strong>
                    {isTransfer && (
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        Repaid
                      </div>
                    )}
                  </td>
                  <td className="num text-green">
                    <strong>{formatMoney(t.benefitProfit)}</strong>
                  </td>
                  <td className="center">
                    <span className={`status-badge status-${t.status.toLowerCase()}`}>
                      {isSiteTrf ? 'Site Transfer' : STATUS_LABELS[t.status] || t.status}
                    </span>
                    {isTransfer && Number(t.clientPendingAmount) > 0 && (
                      <div
                        style={{
                          fontSize: '0.7rem',
                          color: '#f43f5e',
                          fontWeight: 700,
                          marginTop: '4px',
                        }}
                      >
                        Due: {formatMoney(t.clientPendingAmount)}
                      </div>
                    )}
                    {t.settledFromPending && t.status === 'UPI_PAYMENT' && (
                      <div
                        style={{
                          fontSize: '0.68rem',
                          color: 'var(--success-text)',
                          fontWeight: 600,
                          marginTop: '4px',
                        }}
                      >
                        ✓ Cleared Pending via UPI
                      </div>
                    )}
                  </td>
                  <td className="center">
                    <div className="action-btn-group">
                      <button
                        type="button"
                        className="icon-action-btn"
                        title="Edit Entry"
                        onClick={() => requestActionAuth('EDIT', t)}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className="icon-action-btn delete"
                        title="Delete Entry"
                        onClick={() => requestActionAuth('DELETE', t)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredTransactions.length === 0 && (
              <tr>
                <td colSpan="14" className="empty-row">
                  No matching transactions{' '}
                  {tableScope === 'RANGE' ? 'in selected range' : `for ${selectedDate}`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 6. Bottom Site Balances (2 Decimals) & Daily Summary (Rounded) */}
      <div className="recon-grid">
        <div className="card">
          <h4>Site Opening vs. Closing Balance (Decimals Preserved)</h4>
          <table className="mini-table">
            <thead>
              <tr>
                <th>Site</th>
                <th>Opening Bal</th>
                <th>Closing Bal</th>
                <th>Net Change</th>
              </tr>
            </thead>
            <tbody>
              {balances.map((b) => {
                const variance = Number(b.closingBalance) - Number(b.openingBalance);
                return (
                  <tr key={b.id}>
                    <td>
                      <strong>{b.site?.siteCode}</strong>
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.01"
                        className="inline-num"
                        defaultValue={b.openingBalance}
                        onBlur={(e) => handleUpdateOpening(b.site.id, e.target.value)}
                      />
                    </td>
                    <td>
                      <strong>{formatSiteMoney(b.closingBalance)}</strong>
                    </td>
                    <td className={variance >= 0 ? 'text-green' : 'text-red'}>
                      {variance >= 0
                        ? `+${formatSiteMoney(variance)}`
                        : `-${formatSiteMoney(Math.abs(variance))}`}
                    </td>
                  </tr>
                );
              })}
              <tr className="total-row">
                <td>Total</td>
                <td>{formatSiteMoney(totalOpening)}</td>
                <td>{formatSiteMoney(totalClosing)}</td>
                <td>{formatSiteMoney(totalClosing - totalOpening)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="card summary-box">
          <h4>Daily Summary (Rounded)</h4>
          <div className="sum-line">
            <span>Total Money (All Statuses):</span>
            <strong>{formatMoney(totalAllMoney)}</strong>
          </div>
          <div className="sum-line">
            <span>Total Profit:</span>
            <strong className="text-green">{formatMoney(totalProfit)}</strong>
          </div>
          <div className="sum-line">
            <span>Client Pending Due:</span>
            <strong className="text-red">{formatMoney(totalClientPending)}</strong>
          </div>
          <div className="sum-line">
            <span>UPI Received:</span>
            <strong className="text-amber">{formatMoney(totalUpiReceived)}</strong>
          </div>
          <div className="recon-status">
            <CheckCircle2 size={16} /> All site balances synced
          </div>
        </div>
      </div>

      {/* Modal 1: Action Password Verification */}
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
                onClick={() => setAuthModal({ open: false, mode: null, txn: null })}
              >
                <X size={16} />
              </button>
            </div>
            <p
              style={{
                fontSize: '0.85rem',
                color: 'var(--text-secondary)',
                marginBottom: '1rem',
              }}
            >
              Enter your Action Password to{' '}
              {authModal.mode === 'DELETE' ? 'delete' : 'edit'}{' '}
              <strong>{authModal.txn?.customerName}</strong>&apos;s record.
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
                  onClick={() => setAuthModal({ open: false, mode: null, txn: null })}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={authModal.mode === 'DELETE' ? 'btn-danger' : 'btn-primary'}
                >
                  {authModal.mode === 'DELETE' ? 'Delete Record' : 'Continue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Edit Transaction */}
      {editModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '620px' }}>
            <div className="modal-header">
              <h3>
                {editForm.scenarioType === 'MONEY_SEND'
                  ? 'Edit Money Sent (Client Transfer)'
                  : 'Edit Swipe Entry'}
              </h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setEditModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit}>
              {editForm.scenarioType === 'MONEY_SEND' ? (
                <div
                  className="form-grid"
                  style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.9rem' }}
                >
                  <div>
                    <label>Client Name *</label>
                    <input
                      type="text"
                      value={editForm.customerName}
                      onChange={(e) =>
                        setEditForm({ ...editForm, customerName: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label>Principal Sent *</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.amountSwiped}
                      onChange={(e) =>
                        setEditForm({ ...editForm, amountSwiped: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label>Site (Deducted From) *</label>
                    <select
                      value={editForm.siteId}
                      onChange={(e) => setEditForm({ ...editForm, siteId: e.target.value })}
                    >
                      {sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.siteCode}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>Interest %</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.interestPct}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          interestPct: e.target.value,
                          interestAmount: '',
                        })
                      }
                    />
                  </div>
                  <div>
                    <label>Interest ₹ (Flat Override)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.interestAmount}
                      onChange={(e) =>
                        setEditForm({ ...editForm, interestAmount: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label>Transfer Charge</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.transferCharge}
                      onChange={(e) =>
                        setEditForm({ ...editForm, transferCharge: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label>Repaid Amount ₹</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.repaidAmount}
                      onChange={(e) =>
                        setEditForm({ ...editForm, repaidAmount: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label>Notes</label>
                    <input
                      type="text"
                      value={editForm.notes}
                      onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    />
                  </div>
                </div>
              ) : (
                <div
                  className="form-grid"
                  style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.9rem' }}
                >
                  <div>
                    <label>Customer Name *</label>
                    <input
                      type="text"
                      value={editForm.customerName}
                      onChange={(e) =>
                        setEditForm({ ...editForm, customerName: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label>Amount Swiped *</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.amountSwiped}
                      onChange={(e) =>
                        setEditForm({ ...editForm, amountSwiped: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label>Site *</label>
                    <select
                      value={editForm.siteId}
                      onChange={(e) => setEditForm({ ...editForm, siteId: e.target.value })}
                    >
                      {sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.siteCode}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>Card Type *</label>
                    <select
                      value={editForm.cardType}
                      onChange={(e) =>
                        setEditForm({ ...editForm, cardType: e.target.value })
                      }
                    >
                      {cards.map((c) => (
                        <option key={c.id} value={c.cardName}>
                          {c.cardName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>Site Charge % *</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.siteChargePct}
                      onChange={(e) =>
                        setEditForm({ ...editForm, siteChargePct: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label>My Side % *</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.mySidePct}
                      onChange={(e) =>
                        setEditForm({ ...editForm, mySidePct: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label>Transfer Charge *</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.transferCharge}
                      onChange={(e) =>
                        setEditForm({ ...editForm, transferCharge: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label>Status *</label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    >
                      <option value="PAID">Paid</option>
                      <option value="PENDING">Pending</option>
                      <option value="UPI_PAYMENT">UPI Payment</option>
                      <option value="PROCESSING">Processing (Blocked/Stuck)</option>
                    </select>
                  </div>

                  {editForm.status === 'UPI_PAYMENT' && (
                    <>
                      <div>
                        <label>UPI App</label>
                        <select
                          value={editForm.upiApp}
                          onChange={(e) =>
                            setEditForm({ ...editForm, upiApp: e.target.value })
                          }
                        >
                          <option value="PhonePe">PhonePe</option>
                          <option value="GPay">GPay</option>
                          <option value="Paytm">Paytm</option>
                          <option value="UPI">Other UPI</option>
                        </select>
                      </div>
                      <div>
                        <label>UTR / Reference No (Optional)</label>
                        <input
                          type="text"
                          placeholder="Enter UTR"
                          value={editForm.referenceNo}
                          onChange={(e) =>
                            setEditForm({ ...editForm, referenceNo: e.target.value })
                          }
                        />
                      </div>
                    </>
                  )}
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '8px',
                  marginTop: '1.35rem',
                }}
              >
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setEditModalOpen(false)}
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