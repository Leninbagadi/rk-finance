import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportToExcel({ title, transactions, balances, upiPayments }) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Transactions Ledger (All 12+ Columns)
  const txnRows = transactions.map((t, idx) => ({
    'S.No': idx + 1,
    Date: t.txnDate,
    Name: t.customerName,
    'Amount Swiped': Number(t.amountSwiped),
    Site: t.site?.siteCode,
    'Card Type': t.cardType,
    'Site Charge %': Number(t.siteChargePct),
    'My Side %': Number(t.mySidePct),
    'Transfer Charge': Number(t.transferCharge),
    'Site Given': Number(t.siteGiven),
    'My Side': Number(t.mySideAmount),
    'Customer Sent': Number(t.customerSent),
    'Benefit (Profit)': Number(t.benefitProfit),
    Scenario: t.scenarioType,
    'Client Pending': Number(t.clientPendingAmount),
    'Our Pending': Number(t.ourPendingAmount),
    Status: t.status,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(txnRows), 'Transactions');

  // Sheet 2: Site Opening & Closing Balances
  if (balances && balances.length > 0) {
    const balRows = balances.map((b) => ({
      Date: b.ledgerDate,
      Site: b.site?.siteCode,
      'Opening Balance': Number(b.openingBalance),
      'Blocked / Hold Amount': Number(b.blockedHoldAmount),
      'Closing Balance': Number(b.closingBalance),
      'Net Variance': Number(b.closingBalance) - Number(b.openingBalance),
      'Day Closed': b.isDayClosed ? 'Yes' : 'No',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(balRows), 'Site Balances');
  }

  // Sheet 3: UPI Payments Received
  if (upiPayments && upiPayments.length > 0) {
    const upiRows = upiPayments.map((u, idx) => ({
      'S.No': idx + 1,
      Date: u.paymentDate,
      Customer: u.customerName,
      'Amount Received': Number(u.amountReceived),
      App: u.upiApp,
      'Ref No': u.referenceNo || '-',
      Remarks: u.remarks || '-',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(upiRows), 'UPI Received');
  }

  XLSX.writeFile(wb, `${title.replace(/\s+/g, '_')}.xlsx`);
}

export function exportToPDF({ title, transactions, balances, upiPayments }) {
  const doc = new jsPDF('landscape');

  doc.setFontSize(14);
  doc.text(title, 14, 15);

  const totalProfit = transactions.reduce((acc, t) => acc + Number(t.benefitProfit), 0);
  const totalSwiped = transactions.reduce((acc, t) => acc + Number(t.amountSwiped), 0);

  doc.setFontSize(10);
  doc.text(`Total Swiped: Rs. ${totalSwiped.toLocaleString()}   |   Total Benefit (Profit): Rs. ${totalProfit.toLocaleString()}`, 14, 22);

  // Main Transactions Table
  autoTable(doc, {
    startY: 27,
    head: [[
      '#', 'Date', 'Name', 'Swiped', 'Site', 'Card',
      'Site %', 'My %', 'Trf', 'Site Given', 'My Side',
      'Cust Sent', 'Benefit', 'Status'
    ]],
    body: transactions.map((t, i) => [
      i + 1,
      t.txnDate,
      t.customerName,
      t.amountSwiped,
      t.site?.siteCode,
      t.cardType,
      `${t.siteChargePct}%`,
      `${t.mySidePct}%`,
      t.transferCharge,
      t.siteGiven,
      t.mySideAmount,
      t.customerSent,
      t.benefitProfit,
      t.status,
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 58, 138] },
  });

  let finalY = doc.lastAutoTable.finalY + 10;

  // Site Balances Summary (for Daily sheets)
  if (balances && balances.length > 0) {
    doc.setFontSize(11);
    doc.text('Site Opening & Closing Reconciliation', 14, finalY);
    autoTable(doc, {
      startY: finalY + 4,
      head: [['Site', 'Opening Bal', 'Blocked Hold', 'Closing Bal', 'Variance']],
      body: balances.map((b) => [
        b.site?.siteCode,
        b.openingBalance,
        b.blockedHoldAmount,
        b.closingBalance,
        (Number(b.closingBalance) - Number(b.openingBalance)).toFixed(2),
      ]),
      styles: { fontSize: 8 },
      theme: 'grid',
    });
    finalY = doc.lastAutoTable.finalY + 10;
  }

  // UPI Received Summary
  if (upiPayments && upiPayments.length > 0) {
    doc.setFontSize(11);
    doc.text('UPI Payments Received (PhonePe / Paytm / GPay)', 14, finalY);
    autoTable(doc, {
      startY: finalY + 4,
      head: [['Date', 'Customer', 'Amount', 'App', 'Ref No']],
      body: upiPayments.map((u) => [
        u.paymentDate,
        u.customerName,
        u.amountReceived,
        u.upiApp,
        u.referenceNo || '-',
      ]),
      styles: { fontSize: 8 },
      theme: 'grid',
    });
  }

  doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
}