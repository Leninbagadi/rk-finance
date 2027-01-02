import { useState, useEffect, useRef } from 'react';
import api from '../api';
import { exportToExcel, exportToPDF } from '../utils/exportReports';
import {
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
};

const formatMoney = (val) =>
  `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

const formatSiteMoney = (val) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const isTransferTxn = (t) =>
  t.scenarioType === 'MONEY_SEND' || t.cardType === 'TRANSFER';

const getRowPending = (t) => {
  const isPending = t.status === 'PENDING' || t.status === 'PARTIAL';
  if (!isPending) return 0;
  return Number(t.clientPendingAmount || 0);
};

export default function DailyLedger({ selectedDate, setSelectedDate }) {
  const [sites, setSites] = useState([]);
  const [cards, setCards] = useState([]);
  const [balances, setBalances] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [upiPayments, setUpiPayments] = useState([]);

  const [cardFromDate, setCardFromDate] = useState('');
  const [cardToDate, setCardToDate] = useState('');
  const [draftFromDate, setDraftFromDate] = useState('');
  const [draftToDate, setDraftToDate] = useState('');
  const [rangeTransactions, setRangeTransactions] = useState([]);

  const loadRangeCards = async (from = cardFromDate, to = cardToDate) => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await api.get(`/ledger/transactions/range${query}`);
    setRangeTransactions(res.data);
  };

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

  const overallPending = rPendingTxns.reduce((s, t) => s + getRowPending(t), 0);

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

  const [showEntryDrawer, setShowEntryDrawer] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [tableScope, setTableScope] = useState('DAY');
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

  const [customerName, setCustomerName] = useState('');
  const [amountSwiped, setAmountSwiped] = useState('');
  const [siteId, setSiteId] = useState('');
  const [cardType, setCardType] = useState('');
  const [siteChargePct, setSiteChargePct] = useState('');
  const [mySidePct, setMySidePct] = useState('');
  const [transferCharge, setTransferCharge] = useState('');
  const [scenarioType, setScenarioType] = useState('PAID');
  const [entryMode, setEntryMode] = useState('SWIPE');
  const [interestPct, setInterestPct] = useState('');
  const [interestAmount, setInterestAmount] = useState('');
  const [notes, setNotes] = useState('');

  const [authModal, setAuthModal] = useState({ open: false, mode: null, txn: null });
  const [actionPassword, setActionPassword] = useState('');
  const [verifiedPassword, setVerifiedPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [toast, setToast] = useState(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    id: null,
    scenarioType: 'PAID',
    customerName: '',
    amountSwiped: '',
    siteId: '',
    targetSiteId: '',
    cardType: '',
    siteChargePct: '',
    mySidePct: '',
    transferCharge: '',
    interestPct: '',
    interestAmount: '',
    repaidAmount: '',
    clientPendingAmount: 0,
    newRepayAmount: '',
    repayDate: selectedDate,
    repaySiteId: '',
    repayNotes: '',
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
    if (!cardType && cardsRes.data.length > 0) setCardType(cardsRes.data[0].cardName);
  };

  useEffect(() => {
    loadDayData();
  }, [selectedDate]);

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
  const intPct = parseFloat(interestPct) || 0;
  const computedInterestAmt =
    interestAmount !== '' && !Number.isNaN(parseFloat(interestAmount))
      ? parseFloat(interestAmount)
      : (amt * intPct) / 100;
  const transferTotalDue = amt + computedInterestAmt;

  const handleAddTransaction = async (e) => {
    e.preventDefault();
    try {
      if (isMoneySend) {
        const selectedSiteBalance = balances.find(
          (b) => String(b.site?.id) === String(siteId)
        );
        const availableBal = Number(selectedSiteBalance?.closingBalance || 0);
        const totalRequired = amt + trf;

        if (totalRequired > availableBal) {
          showToast(
            `Insufficient balance in ${selectedSiteBalance?.site?.siteCode || 'selected site'}. Available: ${formatSiteMoney(availableBal)}, Required: ${formatSiteMoney(totalRequired)}`,
            'error'
          );
          return;
        }

        await api.post('/ledger/transactions', {
          txnDate: selectedDate,
          customerName,
          amountSwiped: amt,
          siteId,
          targetSiteId: null,
          cardType: 'TRANSFER',
          siteChargePct: 0,
          mySidePct: intPct,
          transferCharge: trf,
          interestPct: intPct,
          interestAmount: computedInterestAmt,
          repaidAmount: 0,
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
      setNotes('');
      showToast('Saved.', 'success');
      loadDayData();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to save.';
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
          targetSiteId: txn.targetSite?.id || txn.site?.id || '',
          cardType: txn.cardType,
          siteChargePct: txn.siteChargePct,
          mySidePct: txn.mySidePct,
          transferCharge: txn.transferCharge,
          interestPct: txn.interestPct ?? txn.mySidePct ?? '',
          interestAmount: txn.interestAmount ?? txn.mySideAmount ?? '',
          repaidAmount: txn.repaidAmount ?? 0,
          clientPendingAmount: txn.clientPendingAmount ?? 0,
          newRepayAmount: '',
          repayDate: selectedDate,
          repaySiteId: txn.targetSite?.id || txn.site?.id || '',
          repayNotes: '',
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
        showToast('Deleted.', 'success');
        loadDayData();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Wrong Action Password';
      setAuthError(msg);
      setActionPassword('');
      showToast(msg, 'error');
    }
  };

  const formatTxnDate = (isoDate) => {
    if (!isoDate) return '-';
    const [y, m, d] = String(isoDate).split('-');
    if (!y || !m || !d) return isoDate;
    return `${d}-${m}-${y}`;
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
            targetSiteId: editForm.targetSiteId || editForm.siteId,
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

      if (isEditingTransfer && parseFloat(editForm.newRepayAmount) > 0) {
        await api.post(`/ledger/transactions/${editForm.id}/repay`, {
          amount: parseFloat(editForm.newRepayAmount),
          paymentDate: editForm.repayDate || selectedDate,
          receivedSiteId:
            editForm.repaySiteId || editForm.targetSiteId || editForm.siteId,
          notes: editForm.repayNotes || '',
        });
      }

      setEditModalOpen(false);
      setVerifiedPassword('');
      showToast('Updated.', 'success');
      loadDayData();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Update failed.';
      showToast(msg, 'error');
    }
  };

  const handleUpdateOpening = async (targetSiteIdParam, newOpening) => {
    await api.put('/ledger/balances/opening', {
      date: selectedDate,
      siteId: targetSiteIdParam,
      openingBalance: newOpening,
    });
    loadDayData();
  };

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

  const tableTotals = filteredTransactions.reduce(
    (acc, t) => {
      const isTransfer = isTransferTxn(t);
      acc.amount += Number(t.amountSwiped || 0);
      acc.trf += Number(t.transferCharge || 0);
      acc.siteGiven += Number(t.siteGiven || 0);
      acc.mySide += Number(t.mySideAmount || 0);
      acc.sentRepaid += Number(isTransfer ? t.repaidAmount : t.customerSent) || 0;
      acc.profit += Number(t.benefitProfit || 0);
      acc.pending += getRowPending(t);
      return acc;
    },
    { amount: 0, trf: 0, siteGiven: 0, mySide: 0, sentRepaid: 0, profit: 0, pending: 0 }
  );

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

  const pendingMoney = pendingTxns.reduce((s, t) => s + getRowPending(t), 0);

  const upiMoney = upiTxns.reduce((s, t) => s + Number(t.amountSwiped || 0), 0);
  const processingMoney = processingTxns.reduce(
    (s, t) => s + Number(t.amountSwiped || 0),
    0
  );
  const totalAllMoney = transactions.reduce(
    (s, t) => s + Number(t.amountSwiped || 0),
    0
  );

  const totalOpening = balances.reduce((s, b) => s + Number(b.openingBalance), 0);
  const totalClosing = balances.reduce((s, b) => s + Number(b.closingBalance), 0);
  const totalProfit = transactions.reduce((s, t) => s + Number(t.benefitProfit), 0);
  const totalClientPending = transactions.reduce(
    (s, t) => s + Number(t.clientPendingAmount),
    0
  );
  const totalUpiReceived = upiPayments.reduce(
    (s, u) => s + Number(u.amountReceived),
    0
  );

  const totalCount = Math.max(transactions.length, 1);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const segments = [
    { key: 'PAID', label: 'Paid', count: paidTxns.length, amount: paidMoney, color: '#10b981' },
    { key: 'UPI_PAYMENT', label: 'UPI', count: upiTxns.length, amount: upiMoney, color: '#7c5dfa' },
    { key: 'PENDING', label: 'Pending', count: pendingTxns.length, amount: pendingMoney, color: '#f43f5e' },
    { key: 'PROCESSING', label: 'Processing', count: processingTxns.length, amount: processingMoney, color: '#f59e0b' },
  ];
  let cumulativeOffset = 0;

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
          <label>Date:</label>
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
            {showEntryDrawer ? 'Hide Form' : 'New Entry'}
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
        </div>
      </div>

      {/* Overall Summary */}
      <div className="overall-cards-wrapper">
        <div className="overall-cards-topbar">
          <strong style={{ fontSize: '0.92rem', color: 'var(--text-main)' }}>
            {cardFromDate || cardToDate ? 'Range Summary' : 'Overall Summary'}
          </strong>

          <div className="overall-range-controls">
            <label style={{ margin: 0, fontSize: '0.75rem' }}>From:</label>
            <input
              type="date"
              value={draftFromDate}
              onChange={(e) => setDraftFromDate(e.target.value)}
            />
            <label style={{ margin: 0, fontSize: '0.75rem' }}>To:</label>
            <input
              type="date"
              value={draftToDate}
              onChange={(e) => setDraftToDate(e.target.value)}
            />
            <button
              type="button"
              className="btn-primary"
              style={{ padding: '4px 12px', fontSize: '0.78rem' }}
              onClick={() => {
                setCardFromDate(draftFromDate);
                setCardToDate(draftToDate);
              }}
            >
              Filter
            </button>
            {(draftFromDate || draftToDate || cardFromDate || cardToDate) && (
              <button
                type="button"
                className="btn-sm-secondary"
                onClick={() => {
                  setDraftFromDate('');
                  setDraftToDate('');
                  setCardFromDate('');
                  setCardToDate('');
                }}
              >
                All
              </button>
            )}
          </div>
        </div>

        <div className="money-breakdown-grid-6">
          <div
            className={`money-stat-card ${tableScope === 'RANGE' && statusFilter === 'ALL' ? 'selected' : ''}`}
            onClick={() => applyCardFilter('RANGE', 'ALL')}
          >
            <span className="kpi-label">Total ({rangeTransactions.length})</span>
            <div className="kpi-value">{formatMoney(overallTotalMoney)}</div>
          </div>

          <div
            className={`money-stat-card card-paid ${tableScope === 'RANGE' && statusFilter === 'PAID' ? 'selected' : ''}`}
            onClick={() => applyCardFilter('RANGE', 'PAID')}
          >
            <span className="kpi-label">Paid ({rPaidTxns.length})</span>
            <div className="kpi-value text-green">{formatMoney(overallPaid)}</div>
          </div>

          <div
            className={`money-stat-card card-pending ${tableScope === 'RANGE' && statusFilter === 'PENDING' ? 'selected' : ''}`}
            onClick={() => applyCardFilter('RANGE', 'PENDING')}
          >
            <span className="kpi-label">Pending ({rPendingTxns.length})</span>
            <div className="kpi-value text-red">{formatMoney(overallPending)}</div>
          </div>

          <div
            className={`money-stat-card card-upi ${tableScope === 'RANGE' && statusFilter === 'UPI_PAYMENT' ? 'selected' : ''}`}
            onClick={() => applyCardFilter('RANGE', 'UPI_PAYMENT')}
          >
            <span className="kpi-label">UPI ({rUpiTxns.length})</span>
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
            <span className="kpi-label">Profit</span>
            <div className="kpi-value text-green">{formatMoney(overallProfit)}</div>
          </div>
        </div>
      </div>

      {/* Daily Summary */}
      <div className="money-breakdown-grid">
        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'ALL' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'ALL')}
        >
          <span className="kpi-label">Today ({transactions.length})</span>
          <div className="kpi-value">{formatMoney(totalAllMoney)}</div>
        </div>

        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'PAID' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'PAID')}
        >
          <span className="kpi-label">Paid ({paidTxns.length})</span>
          <div className="kpi-value text-green">{formatMoney(paidMoney)}</div>
        </div>

        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'PENDING' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'PENDING')}
        >
          <span className="kpi-label">Pending ({pendingTxns.length})</span>
          <div className="kpi-value text-red">{formatMoney(pendingMoney)}</div>
          {partialSettledToday > 0 && (
            <small style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
              Paid: {formatMoney(partialSettledToday)}
            </small>
          )}
        </div>

        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'UPI_PAYMENT' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'UPI_PAYMENT')}
        >
          <span className="kpi-label">UPI ({upiTxns.length})</span>
          <div className="kpi-value" style={{ color: 'var(--accent)' }}>
            {formatMoney(upiMoney)}
          </div>
        </div>

        <div
          className={`money-stat-card ${tableScope === 'DAY' && statusFilter === 'PROCESSING' ? 'selected' : ''}`}
          onClick={() => applyCardFilter('DAY', 'PROCESSING')}
        >
          <span className="kpi-label">Processing ({processingTxns.length})</span>
          <div className="kpi-value text-amber">{formatMoney(processingMoney)}</div>
        </div>
      </div>

      {/* Site Wallet Cards */}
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
                  Closing Balance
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

      {/* Analytics */}
      <div className="analytics-grid">
        <div className="chart-card">
          <div className="chart-header">
            <div>
              <div className="chart-title">Profit ({selectedDate})</div>
              <div className="chart-big-num text-green">{formatMoney(totalProfit)}</div>
            </div>
            <span className="chart-badge-pill">
              <TrendingUp size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              {formatMoney(totalAllMoney)}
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
              <div className="chart-title">Status Breakdown</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Due: <strong className="text-red">{formatMoney(totalClientPending)}</strong> • UPI:{' '}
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

      {/* Entry Form: Card Swipe / Money Sent */}
      {showEntryDrawer && (
        <form className="card entry-form" onSubmit={handleAddTransaction}>
          <div className="section-header-row">
            <h3>{isMoneySend ? 'Money Sent' : 'Card Swipe'}</h3>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className={!isMoneySend ? 'btn-primary' : 'btn-secondary'}
                onClick={() => setEntryMode('SWIPE')}
              >
                Card Swipe
              </button>
              <button
                type="button"
                className={isMoneySend ? 'btn-primary' : 'btn-secondary'}
                onClick={() => setEntryMode('MONEY_SEND')}
              >
                Money Sent
              </button>
            </div>
          </div>

          {isMoneySend ? (
            <>
              <div className="form-grid-manual">
                <div>
                  <label>Client Name *</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={amountSwiped}
                    onChange={(e) => setAmountSwiped(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>Site *</label>
                  <select
                    value={siteId}
                    onChange={(e) => setSiteId(e.target.value)}
                    required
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
                    value={interestPct}
                    onChange={(e) => {
                      setInterestPct(e.target.value);
                      setInterestAmount('');
                    }}
                  />
                </div>
                <div>
                  <label>Interest ₹</label>
                  <input
                    type="number"
                    step="0.01"
                    value={interestAmount}
                    onChange={(e) => setInterestAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label>Transfer Charge</label>
                  <input
                    type="number"
                    step="0.01"
                    value={transferCharge}
                    onChange={(e) => setTransferCharge(e.target.value)}
                  />
                </div>
                <div>
                  <label>Notes</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-auto">
                <div>
                  <label>Interest</label>
                  <input
                    type="text"
                    className="auto-box"
                    value={formatMoney(computedInterestAmt)}
                    readOnly
                  />
                </div>
                <div>
                  <label>Total Due</label>
                  <input
                    type="text"
                    className="auto-box-payout"
                    value={formatMoney(transferTotalDue)}
                    readOnly
                  />
                </div>
                <div>
                  <label>Site Debit</label>
                  <input
                    type="text"
                    className="auto-box-profit"
                    value={`-${formatSiteMoney(amt + trf)}`}
                    readOnly
                  />
                </div>
                <div>
                  <button type="submit" className="btn-primary w-full">
                    <Plus size={16} /> Save
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="form-grid-manual">
                <div>
                  <label>Customer Name *</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>Amount Swiped *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={amountSwiped}
                    onChange={(e) => setAmountSwiped(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>Site *</label>
                  <select value={siteId} onChange={(e) => setSiteId(e.target.value)} required>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.siteCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Card Type *</label>
                  <select value={cardType} onChange={(e) => setCardType(e.target.value)} required>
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
                    value={siteChargePct}
                    onChange={(e) => setSiteChargePct(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>My Side % *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={mySidePct}
                    onChange={(e) => setMySidePct(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>Transfer Charge *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={transferCharge}
                    onChange={(e) => setTransferCharge(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label>Status *</label>
                  <select value={scenarioType} onChange={(e) => setScenarioType(e.target.value)}>
                    <option value="PAID">Paid</option>
                    <option value="PENDING">Pending</option>
                    <option value="UPI_PAYMENT">UPI Payment</option>
                    <option value="PROCESSING">Processing</option>
                  </select>
                </div>
              </div>

              <div className="form-grid-auto">
                <div>
                  <label>Site Given</label>
                  <input
                    type="text"
                    className="auto-box"
                    value={formatSiteMoney(siteGiven)}
                    readOnly
                  />
                </div>
                <div>
                  <label>My Side</label>
                  <input type="text" className="auto-box" value={formatMoney(mySideAmt)} readOnly />
                </div>
                <div>
                  <label>Customer Sent</label>
                  <input
                    type="text"
                    className="auto-box-payout"
                    value={formatMoney(customerSent)}
                    readOnly
                  />
                </div>
                <div>
                  <label>Profit</label>
                  <input
                    type="text"
                    className="auto-box-profit"
                    value={formatMoney(benefitProfit)}
                    readOnly
                  />
                </div>
                <div>
                  <button type="submit" className="btn-primary w-full">
                    <Plus size={16} /> Save
                  </button>
                </div>
              </div>
            </>
          )}
        </form>
      )}

      {/* Ledger Table */}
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
              {tableScope === 'RANGE' ? 'Range' : selectedDate}
              {siteFilter !== 'ALL' ? ` • ${siteFilter}` : ''} •{' '}
              {STATUS_LABELS[statusFilter] || statusFilter} ({filteredTransactions.length})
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
              Reset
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
                label: `UPI (${formatMoney(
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
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <table className="ledger-table">
          <thead>
            <tr>
              <th>S.No</th>
              <th>Name</th>
              <th>DATE</th>
              <th className="num">Amount</th>
              <th className="center">Site</th>
              <th className="center">Card</th>
              <th className="num">Site %</th>
              <th className="num">My %</th>
              <th className="num">Trf</th>
              <th className="num">Site Given</th>
              <th className="num">My Side</th>
              <th className="num">Sent / Repaid</th>
              <th className="num">Profit</th>
              <th className="num">Pending</th>
              <th className="center">Status</th>
              <th className="center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredTransactions.map((t, index) => {
              const isTransfer = isTransferTxn(t);
              const showDualSites =
                isTransfer && t.targetSite && t.targetSite.id !== t.site?.id;
              return (
                <tr key={t.id}>
                  <td>{index + 1}</td>
                  <td>
                    <strong>{t.customerName}</strong>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', color: '#9ca3af', fontSize: '0.85rem', fontWeight: '600' }}>
                    {formatTxnDate(t.txnDate)}
                  </td>
                  <td className="num">{formatMoney(t.amountSwiped)}</td>
                  <td className="center">
                    <span className="badge">
                      {showDualSites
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
                  </td>
                  <td className="num text-green">
                    <strong>{formatMoney(t.benefitProfit)}</strong>
                  </td>
                  <td className="num">
                    {getRowPending(t) > 0 ? (
                      <strong style={{ color: '#f43f5e' }}>
                        {formatMoney(getRowPending(t))}
                      </strong>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>-</span>
                    )}
                  </td>
                  <td className="center">
                    <span className={`status-badge status-${t.status.toLowerCase()}`}>
                      {STATUS_LABELS[t.status] || t.status}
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
                  </td>
                  <td className="center">
                    <div className="action-btn-group">
                      <button
                        type="button"
                        className="icon-action-btn"
                        title="Edit"
                        onClick={() => requestActionAuth('EDIT', t)}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className="icon-action-btn delete"
                        title="Delete"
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
                <td colSpan="16" className="empty-row">
                  No records
                </td>
              </tr>
            )}
          </tbody>
          {filteredTransactions.length > 0 && (
            <tfoot>
              <tr
                style={{
                  background: 'rgba(99, 102, 241, 0.12)',
                  borderTop: '2px solid rgba(99, 102, 241, 0.45)',
                  fontWeight: 700,
                }}
              >
                <td colSpan="3" style={{ padding: '12px 10px' }}>
                  TOTAL ({filteredTransactions.length})
                </td>
                <td className="num">{formatMoney(tableTotals.amount)}</td>
                <td colSpan="4"></td>
                <td className="num">{formatMoney(tableTotals.trf)}</td>
                <td className="num">{formatSiteMoney(tableTotals.siteGiven)}</td>
                <td className="num">{formatMoney(tableTotals.mySide)}</td>
                <td className="num">{formatMoney(tableTotals.sentRepaid)}</td>
                <td className="num text-green">{formatMoney(tableTotals.profit)}</td>
                <td className="num" style={{ color: '#f43f5e' }}>
                  {formatMoney(tableTotals.pending)}
                </td>
                <td colSpan="2"></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Total Money / End-of-Day Breakdown */}
      <div
        className="card"
        style={{
          padding: '16px 20px',
          marginBottom: '1rem',
          border: '1px solid #3b82f6',
          background: '#0f172a',
          color: '#f8fafc',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.75rem',
                color: '#cbd5e1',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                fontWeight: 700,
              }}
            >
              Total Money Position ({tableScope === 'RANGE' ? 'Range' : selectedDate})
            </div>
            <div
              style={{
                fontSize: '0.85rem',
                color: '#e2e8f0',
                marginTop: '6px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <span>
                Opening: <strong style={{ color: '#ffffff' }}>{formatSiteMoney(totalOpening)}</strong>
              </span>
              <span style={{ color: '#64748b' }}>•</span>
              <span>
                In Sites (Closing): <strong style={{ color: '#ffffff' }}>{formatSiteMoney(totalClosing)}</strong>
              </span>
              <span style={{ color: '#64748b' }}>•</span>
              <span>
                Pending to Receive:{' '}
                <strong style={{ color: '#fb7185' }}>{formatMoney(tableTotals.pending)}</strong>
              </span>
              <span style={{ color: '#64748b' }}>•</span>
              <span>
                Site Given: <strong style={{ color: '#ffffff' }}>{formatSiteMoney(tableTotals.siteGiven)}</strong>
              </span>
              <span style={{ color: '#64748b' }}>•</span>
              <span>
                Profit: <strong style={{ color: '#34d399' }}>{formatMoney(tableTotals.profit)}</strong>
              </span>
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.7rem', color: '#cbd5e1', fontWeight: 700 }}>
              CLOSING + PENDING
            </div>
            <div style={{ fontSize: '1.45rem', fontWeight: 700, color: '#60a5fa' }}>
              {formatSiteMoney(totalClosing + tableTotals.pending)}
            </div>
          </div>
        </div>
      </div>

      {/* Site Balances & Summary */}
      <div className="recon-grid">
        <div className="card">
          <h4>Site Balances</h4>
          <table className="mini-table">
            <thead>
              <tr>
                <th>Site</th>
                <th>Opening</th>
                <th>Closing</th>
                <th>Change</th>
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
          <h4>Daily Summary</h4>
          <div className="sum-line">
            <span>Total:</span>
            <strong>{formatMoney(totalAllMoney)}</strong>
          </div>
          <div className="sum-line">
            <span>Profit:</span>
            <strong className="text-green">{formatMoney(totalProfit)}</strong>
          </div>
          <div className="sum-line">
            <span>Pending Due:</span>
            <strong className="text-red">{formatMoney(totalClientPending)}</strong>
          </div>
          <div className="sum-line">
            <span>UPI Received:</span>
            <strong className="text-amber">{formatMoney(totalUpiReceived)}</strong>
          </div>
        </div>
      </div>

      {/* Action Password Modal */}
      {authModal.open && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '390px' }}>
            <div className="modal-header">
              <h4>
                <ShieldCheck size={18} style={{ color: 'var(--accent)' }} />
                {authModal.mode === 'DELETE' ? 'Confirm Delete' : 'Action Password'}
              </h4>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setAuthModal({ open: false, mode: null, txn: null })}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleConfirmAuth}>
              <input
                type="password"
                placeholder="Password"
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
                  {authModal.mode === 'DELETE' ? 'Delete' : 'Continue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '620px' }}>
            <div className="modal-header">
              <h3>
                {editForm.scenarioType === 'MONEY_SEND'
                  ? 'Edit Money Sent'
                  : 'Edit Card Swipe'}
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
                    <label>Amount *</label>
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
                    <label>Sent Site *</label>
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
                    <label>Received Site</label>
                    <select
                      value={editForm.targetSiteId}
                      onChange={(e) =>
                        setEditForm({ ...editForm, targetSiteId: e.target.value })
                      }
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
                    <label>Interest ₹</label>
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
                    <label>Notes</label>
                    <input
                      type="text"
                      value={editForm.notes}
                      onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    />
                  </div>
                  <div>
                    <label>Repaid So Far (Read-only)</label>
                    <input
                      type="text"
                      value={formatMoney(editForm.repaidAmount)}
                      readOnly
                    />
                  </div>
                  <div>
                    <label>Pending Due</label>
                    <input
                      type="text"
                      value={formatMoney(editForm.clientPendingAmount)}
                      readOnly
                      style={{ color: '#f43f5e', fontWeight: 700 }}
                    />
                  </div>

                  {/* Add New Dated Repayment */}
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      borderTop: '1px solid var(--border-strong)',
                      paddingTop: '0.75rem',
                      marginTop: '0.25rem',
                    }}
                  >
                    <strong style={{ fontSize: '0.82rem', color: 'var(--accent)' }}>
                      + Log New Repayment (Optional)
                    </strong>
                  </div>
                  <div>
                    <label>Payment Date</label>
                    <input
                      type="date"
                      value={editForm.repayDate}
                      onChange={(e) =>
                        setEditForm({ ...editForm, repayDate: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label>Received Site</label>
                    <select
                      value={editForm.repaySiteId}
                      onChange={(e) =>
                        setEditForm({ ...editForm, repaySiteId: e.target.value })
                      }
                    >
                      {sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.siteCode}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>New Repayment ₹</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="e.g. 12000"
                      value={editForm.newRepayAmount}
                      onChange={(e) =>
                        setEditForm({ ...editForm, newRepayAmount: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label>Repayment Note</label>
                    <input
                      type="text"
                      value={editForm.repayNotes}
                      onChange={(e) =>
                        setEditForm({ ...editForm, repayNotes: e.target.value })
                      }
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
                      <option value="PROCESSING">Processing</option>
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
                        <label>UTR / Ref</label>
                        <input
                          type="text"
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
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}