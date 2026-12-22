import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, Eye, Edit3, Trash2, Download, Plus, FileText, Calendar, CreditCard, User, Phone, MapPin } from 'lucide-react';
import { formatCurrency, formatDisplayDate, isCreditNoteDoc, getInvoiceSareeQty, matchCreditNoteToInvoice } from '../utils';

export default function InvoiceList({ invoices = [], allInvoices = [], systemMode = 'reoti', onSelectInvoice, onEditInvoice, onDeleteInvoice, onSaveInvoice, onViewInLedger }) {

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [modeFilter, setModeFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // State for manual old bill creation modal
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualBill, setManualBill] = useState({
    invoiceNo: '',
    date: new Date().toISOString().split('T')[0],
    customerName: '',
    customerPhone: '',
    customerAddress: '',
    customerGSTIN: '',
    particulars: 'Interstate -Reg Dealer Purchase @5%',
    grandTotal: '',
    paymentMode: 'Cash',
    paymentStatus: 'Paid',
    paidAmount: '',
    remarks: 'Manual Past Bill Entry'
  });

  // Collect Credit Notes (from allInvoices/invoices) so Reoti Tax Invoices reflect linked CN adjustments
  const creditNotesList = useMemo(() => {
    const map = new Map();
    const combined = [...(allInvoices || []), ...(invoices || [])];
    combined.forEach(doc => {
      if (isCreditNoteDoc(doc) && doc.invoiceNo) {
        map.set(doc.invoiceNo, doc);
      }
    });
    return Array.from(map.values());
  }, [allInvoices, invoices]);

  // Compute linked Credit Note & effective balance metrics per invoice
  const invoiceMetricsMap = useMemo(() => {
    const map = new Map();
    const canLinkCN = systemMode === 'reoti' || systemMode === 'reoti_gst';

    invoices.forEach(inv => {
      const isCN = isCreditNoteDoc(inv);
      const isPN = inv.isPurchaseNote || (inv.invoiceNo && inv.invoiceNo.includes('PN'));
      const linkedCNs = (!isCN && !isPN && canLinkCN)
        ? creditNotesList.filter(cn => matchCreditNoteToInvoice(cn, inv))
        : [];

      const cnTotal = linkedCNs.reduce((s, cn) => s + (parseFloat(cn.grandTotal) || 0), 0);
      const cnQty = linkedCNs.reduce((s, cn) => s + getInvoiceSareeQty(cn), 0);
      const invQty = getInvoiceSareeQty(inv);
      const netQty = isCN ? invQty : (invQty - cnQty);

      const grandTotal = parseFloat(inv.grandTotal) || 0;
      const advanceAdjusted = parseFloat(inv.advanceAdjusted) || 0;
      const netAfterCN = Math.max(0, grandTotal - cnTotal);
      const netPayable = Math.max(0, grandTotal - advanceAdjusted - cnTotal);
      const paidVal = (inv.paidAmount !== undefined && inv.paidAmount !== null && inv.paidAmount !== '')
        ? parseFloat(inv.paidAmount)
        : (inv.paymentStatus === 'Unpaid' ? 0 : Math.max(0, grandTotal - advanceAdjusted));
      const dueAmt = Math.max(0, netPayable - paidVal);
      const excessPaid = Math.max(0, paidVal - netPayable);

      let effectiveStatus = inv.paymentStatus || 'Paid';
      if (!isCN) {
        if (dueAmt <= 0) effectiveStatus = 'Paid';
        else if (paidVal > 0 || cnTotal > 0) effectiveStatus = 'Partial';
        else effectiveStatus = 'Unpaid';
      }

      map.set(inv.invoiceNo, {
        isCN,
        isPN,
        linkedCNs,
        cnTotal,
        cnQty,
        invQty,
        netQty,
        grandTotal,
        advanceAdjusted,
        netAfterCN,
        netPayable,
        paidVal,
        dueAmt,
        excessPaid,
        effectiveStatus
      });
    });

    return map;
  }, [invoices, creditNotesList, systemMode]);

  // State for Settle Balance & Editable Settlement Date Modal
  const [settleModalInv, setSettleModalInv] = useState(null);
  const [settleForm, setSettleForm] = useState({
    amount: '',
    date: new Date().toISOString().split('T')[0],
    mode: 'Cash',
    note: ''
  });
  const [editableSettlements, setEditableSettlements] = useState([]);

  const openSettleModal = (inv) => {
    const m = invoiceMetricsMap.get(inv.invoiceNo);
    const currentPaid = m ? m.paidVal : (parseFloat(inv.paidAmount) || 0);
    const currentDue = m ? m.dueAmt : Math.max(0, (parseFloat(inv.grandTotal) || 0) - currentPaid);
    const todayStr = new Date().toISOString().split('T')[0];

    let existingList = [];
    if (Array.isArray(inv.settlements) && inv.settlements.length > 0) {
      existingList = inv.settlements.map((s, idx) => ({
        id: s.id || `stl_${idx}_${Date.now()}`,
        date: s.date || inv.lastSettlementDate || inv.date || todayStr,
        amount: s.amount !== undefined ? s.amount : 0,
        mode: s.mode || inv.paymentMode || 'Cash',
        note: s.note || ''
      }));
    } else if (currentPaid > 0) {
      existingList = [{
        id: `stl_legacy_${Date.now()}`,
        date: inv.lastSettlementDate || inv.date || todayStr,
        amount: currentPaid,
        mode: inv.paymentMode || 'Cash',
        note: 'Initial / Prior Payment'
      }];
    }

    setEditableSettlements(existingList);
    setSettleForm({
      amount: currentDue > 0 ? String(currentDue) : '',
      date: todayStr,
      mode: inv.paymentMode || 'Cash',
      note: ''
    });
    setSettleModalInv(inv);
  };

  const commitSettlementsToInvoice = (inv, settlementsList, extraRemarks = '') => {
    const m = invoiceMetricsMap.get(inv.invoiceNo);
    const grandTotal = m ? m.grandTotal : (parseFloat(inv.grandTotal) || 0);
    const cnTotal = m ? m.cnTotal : 0;
    const netPayable = m ? m.netPayable : Math.max(0, grandTotal - (parseFloat(inv.advanceAdjusted) || 0) - cnTotal);

    const sanitizedList = settlementsList
      .map(s => ({
        ...s,
        amount: Math.max(0, parseFloat(s.amount) || 0),
        date: s.date || new Date().toISOString().split('T')[0],
        mode: s.mode || inv.paymentMode || 'Cash',
        note: s.note || ''
      }))
      .filter(s => s.amount > 0);

    const rawPaid = sanitizedList.reduce((sum, s) => sum + s.amount, 0);
    const newPaid = Math.min(netPayable, rawPaid);
    const newDue = Math.max(0, netPayable - newPaid);
    const newStatus = newDue <= 0 ? 'Paid' : (newPaid > 0 ? 'Partial' : 'Unpaid');
    const lastSettlementDate = sanitizedList.length > 0 ? sanitizedList[sanitizedList.length - 1].date : '';

    const updatedInvoice = {
      ...inv,
      paidAmount: newPaid,
      dueAmount: newDue,
      paymentStatus: newStatus,
      settlements: sanitizedList,
      lastSettlementDate,
      isEditing: true,
      skipInventoryUpdate: true,
      remarks: extraRemarks ? (inv.remarks ? `${inv.remarks} | ${extraRemarks}` : extraRemarks) : inv.remarks
    };

    if (onSaveInvoice) {
      onSaveInvoice(updatedInvoice, false);
    }
    setSettleModalInv(null);
  };

  const handleAddSettlementSubmit = (e) => {
    e.preventDefault();
    if (!settleModalInv) return;

    const addAmt = parseFloat(settleForm.amount);
    if (isNaN(addAmt) || addAmt <= 0) {
      alert("Please enter a valid numeric payment amount.");
      return;
    }
    if (!settleForm.date) {
      alert("Please select or enter a settlement date.");
      return;
    }

    const newEntry = {
      id: `stl_${Date.now()}`,
      date: settleForm.date,
      amount: addAmt,
      mode: settleForm.mode || 'Cash',
      note: settleForm.note || ''
    };
    const nextList = [...editableSettlements, newEntry];
    const remarkText = `Recd ₹${addAmt} on ${settleForm.date} (${newEntry.mode})`;
    commitSettlementsToInvoice(settleModalInv, nextList, remarkText);
  };

  const handleSaveEditedSettlements = () => {
    if (!settleModalInv) return;
    commitSettlementsToInvoice(settleModalInv, editableSettlements, '');
  };

  // Submit manual past bill
  const handleSaveManualBill = (e) => {
    e.preventDefault();
    if (!manualBill.invoiceNo || !manualBill.invoiceNo.trim()) {
      alert("Please enter a Bill / Invoice Number (e.g. RH-2024-073).");
      return;
    }

    const totalVal = parseFloat(manualBill.grandTotal) || 0;
    const paidVal = manualBill.paymentStatus === 'Paid' ? totalVal : (manualBill.paymentStatus === 'Unpaid' ? 0 : (parseFloat(manualBill.paidAmount) || 0));
    const dueVal = Math.max(0, totalVal - paidVal);

    // Create complete invoice object
    const newInvoiceObj = {
      invoiceNo: manualBill.invoiceNo.trim(),
      date: manualBill.date,
      customerName: manualBill.customerName.trim() || 'Walk-in Customer',
      customerPhone: manualBill.customerPhone.trim(),
      customerAddress: manualBill.customerAddress.trim(),
      customerGSTIN: manualBill.customerGSTIN.trim(),
      items: [
        {
          id: `item_${Date.now()}`,
          name: manualBill.particulars || 'Handloom Items Purchase',
          hsn: '5208',
          rate: totalVal,
          qty: 1,
          unit: 'Pcs',
          taxable: totalVal,
          total: totalVal
        }
      ],
      courierCharges: 0,
      invoiceGstRate: 5,
      grandTotal: totalVal,
      paidAmount: paidVal,
      dueAmount: dueVal,
      paymentMode: manualBill.paymentMode,
      paymentStatus: manualBill.paymentStatus,
      remarks: manualBill.remarks || 'Manual Past Bill Entry',
      isManualEntry: true
    };

    if (onSaveInvoice) {
      onSaveInvoice(newInvoiceObj, false);
    }

    setIsManualModalOpen(false);
    setManualBill({
      invoiceNo: '',
      date: new Date().toISOString().split('T')[0],
      customerName: '',
      customerPhone: '',
      customerAddress: '',
      customerGSTIN: '',
      particulars: 'Interstate -Reg Dealer Purchase @5%',
      grandTotal: '',
      paymentMode: 'Cash',
      paymentStatus: 'Paid',
      paidAmount: '',
      remarks: 'Manual Past Bill Entry'
    });
  };

  // 1. Process filtering operations
  const filteredInvoices = invoices.filter(inv => {
    const m = invoiceMetricsMap.get(inv.invoiceNo);
    const term = searchTerm.toLowerCase();
    const matchLinkedCN = m?.linkedCNs?.some(cn => cn.invoiceNo && cn.invoiceNo.toLowerCase().includes(term));
    const matchSearch = inv.invoiceNo.toLowerCase().includes(term) ||
                        (inv.customerName && inv.customerName.toLowerCase().includes(term)) ||
                        (inv.customerPhone && inv.customerPhone.includes(term)) ||
                        (inv.originalInvoiceNo && inv.originalInvoiceNo.toLowerCase().includes(term)) ||
                        matchLinkedCN;
                        
    const statusToCompare = m ? m.effectiveStatus : inv.paymentStatus;
    const matchStatus = statusFilter === 'All' || statusToCompare === statusFilter;
    const matchMode = modeFilter === 'All' || inv.paymentMode === modeFilter;
    
    let matchDate = true;
    if (startDate) {
      matchDate = matchDate && inv.date >= startDate;
    }
    if (endDate) {
      matchDate = matchDate && inv.date <= endDate;
    }

    return matchSearch && matchStatus && matchMode && matchDate;
  });

  // 2. Export historic invoices list to format compatible with Excel/Sheets
  const exportToCSV = () => {
    if (filteredInvoices.length === 0) return;
    
    // Header Row
    const headers = [
      'Invoice No',
      'Date',
      'Customer Name',
      'Customer Phone',
      'Customer GSTIN',
      'Payment Mode',
      'Payment Status',
      'Grand Total (Rs.)',
      'Remarks'
    ];
    
    // Rows composition
    const csvRows = [
      headers.join(','),
      ...filteredInvoices.map(inv => [
        `"${inv.invoiceNo}"`,
        `"${inv.date}"`,
        `"${inv.customerName || 'Walk-in Customer'}"`,
        `"${inv.customerPhone || ''}"`,
        `"${inv.customerGSTIN || ''}"`,
        `"${inv.paymentMode}"`,
        `"${inv.paymentStatus}"`,
        inv.grandTotal,
        `"${inv.remarks || ''}"`
      ].join(','))
    ];
    
    const csvContent = "data:text/csv;charset=utf-8," + csvRows.join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const exportFileName = `RH_Invoices_Export_${new Date().toISOString().split('T')[0]}.csv`;
    link.setAttribute("download", exportFileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="d-flex flex-column gap-6 animate-fade-in">
      {/* Header and exports */}
      <div className="d-flex justify-between align-center flex-wrap gap-4">
        <div>
          <h2 className="brand-heading text-gold">Transactional Bills Archive</h2>
          <p className="text-muted" style={{ fontSize: '0.85rem' }}>
            Browse historical billing vouchers, add manual old bills, print receipts, or export database logs.
          </p>
        </div>

        <div className="d-flex gap-2 flex-wrap">
          <button
            className="btn btn-emerald"
            onClick={() => setIsManualModalOpen(true)}
            style={{ fontWeight: '600' }}
          >
            <Plus size={18} /> Add Manual / Old Past Bill (पुराना बिल जोड़ें)
          </button>

          <button
            className="btn btn-secondary"
            onClick={exportToCSV}
            disabled={filteredInvoices.length === 0}
            title="Backup visible logs to CSV"
          >
            <Download size={18} /> Export List as CSV
          </button>
        </div>
      </div>

      {/* Modal for Settle Balance & Editable Settlement Dates */}
      {settleModalInv && createPortal((() => {
        const m = invoiceMetricsMap.get(settleModalInv.invoiceNo);
        const grandTotal = m ? m.grandTotal : (parseFloat(settleModalInv.grandTotal) || 0);
        const cnTotal = m ? m.cnTotal : 0;
        const netPayable = m ? m.netPayable : Math.max(0, grandTotal - (parseFloat(settleModalInv.advanceAdjusted) || 0));
        const editedPaidSum = editableSettlements.reduce((s, x) => s + (parseFloat(x.amount) || 0), 0);
        const currentDueInModal = Math.max(0, netPayable - editedPaidSum);

        return (
          <div className="modal-overlay no-print" style={{ zIndex: 9999 }} onClick={() => setSettleModalInv(null)}>
            <div className="modal-content" style={{ maxWidth: '660px', width: '94%', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header d-flex justify-between align-center">
                <h3 className="brand-heading d-flex align-center gap-2" style={{ color: 'var(--accent-gold)' }}>
                  <Calendar size={20} /> Settle Balance & Settlement Date — #{settleModalInv.invoiceNo}
                </h3>
                <button className="btn btn-secondary btn-sm" onClick={() => setSettleModalInv(null)}>✕</button>
              </div>

              <div style={{ padding: '20px' }} className="d-flex flex-column gap-4">
                <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '12px' }}>
                  <div className="d-flex justify-between align-center flex-wrap gap-2">
                    <div>
                      <strong style={{ fontSize: '1rem' }}>{settleModalInv.customerName || 'Walk-in Customer'}</strong>
                      <div className="text-muted" style={{ fontSize: '0.8rem' }}>Bill Date: {formatDisplayDate(settleModalInv.date)}</div>
                    </div>
                    <div className="text-right" style={{ fontSize: '0.85rem' }}>
                      <div>Bill Total: <strong>{formatCurrency(grandTotal)}</strong></div>
                      {cnTotal > 0 && <div style={{ color: '#f87171' }}>CN Adjusted: <strong>-{formatCurrency(cnTotal)}</strong></div>}
                      <div>Net Payable: <strong style={{ color: 'var(--accent-gold)' }}>{formatCurrency(netPayable)}</strong></div>
                      <div>Paid: <strong style={{ color: '#10b981' }}>{formatCurrency(editedPaidSum)}</strong> | Due: <strong style={{ color: '#ef4444' }}>{formatCurrency(currentDueInModal)}</strong></div>
                    </div>
                  </div>
                </div>

                {/* Add New Settlement Payment */}
                <form onSubmit={handleAddSettlementSubmit} style={{ border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '8px', padding: '14px', background: 'rgba(16, 185, 129, 0.04)' }}>
                  <h4 style={{ fontSize: '0.92rem', color: '#10b981', marginBottom: '10px', fontWeight: '700' }}>
                    + Record New Payment / Settlement
                  </h4>
                  <div className="grid-2" style={{ gap: '12px', marginBottom: '10px' }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                        Amount Received (₹) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        className="input-field w-full"
                        placeholder="0.00"
                        value={settleForm.amount}
                        onChange={(e) => setSettleForm({ ...settleForm, amount: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: '600', display: 'block', marginBottom: '4px', color: 'var(--accent-gold)' }}>
                        Settlement Date (Editable) *
                      </label>
                      <input
                        type="date"
                        className="input-field w-full"
                        value={settleForm.date}
                        onChange={(e) => setSettleForm({ ...settleForm, date: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <div className="grid-2" style={{ gap: '12px', marginBottom: '12px' }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                        Payment Mode
                      </label>
                      <select
                        className="input-field w-full"
                        value={settleForm.mode}
                        onChange={(e) => setSettleForm({ ...settleForm, mode: e.target.value })}
                      >
                        <option value="Cash">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="Net Banking">Net Banking</option>
                        <option value="Card">Card</option>
                        <option value="Cheque">Cheque</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                        Note / Reference (Optional)
                      </label>
                      <input
                        type="text"
                        className="input-field w-full"
                        placeholder="e.g. UTR / Cheque No."
                        value={settleForm.note}
                        onChange={(e) => setSettleForm({ ...settleForm, note: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="d-flex justify-end">
                    <button type="submit" className="btn btn-emerald btn-sm" style={{ fontWeight: '700' }}>
                      💾 Save Settlement with Date
                    </button>
                  </div>
                </form>

                {/* Existing Settlement History (Editable Dates & Amounts) */}
                {editableSettlements.length > 0 && (
                  <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '14px' }}>
                    <div className="d-flex justify-between align-center mb-2">
                      <h4 style={{ fontSize: '0.92rem', color: 'var(--accent-gold)', fontWeight: '700', margin: 0 }}>
                        Settlement History (Dates & Amounts Editable)
                      </h4>
                    </div>
                    <div className="d-flex flex-column gap-2">
                      {editableSettlements.map((stl, idx) => (
                        <div key={stl.id || idx} className="d-flex gap-2 align-center flex-wrap" style={{ background: 'rgba(255,255,255,0.02)', padding: '8px', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                          <div style={{ flex: '1 1 135px' }}>
                            <label style={{ fontSize: '0.7rem', display: 'block' }} className="text-muted">Date</label>
                            <input
                              type="date"
                              className="input-field w-full"
                              value={stl.date}
                              onChange={(e) => {
                                const next = [...editableSettlements];
                                next[idx] = { ...next[idx], date: e.target.value };
                                setEditableSettlements(next);
                              }}
                            />
                          </div>
                          <div style={{ flex: '1 1 110px' }}>
                            <label style={{ fontSize: '0.7rem', display: 'block' }} className="text-muted">Amount (₹)</label>
                            <input
                              type="number"
                              step="0.01"
                              className="input-field w-full"
                              value={stl.amount}
                              onChange={(e) => {
                                const next = [...editableSettlements];
                                next[idx] = { ...next[idx], amount: e.target.value };
                                setEditableSettlements(next);
                              }}
                            />
                          </div>
                          <div style={{ flex: '1 1 110px' }}>
                            <label style={{ fontSize: '0.7rem', display: 'block' }} className="text-muted">Mode</label>
                            <select
                              className="input-field w-full"
                              value={stl.mode || 'Cash'}
                              onChange={(e) => {
                                const next = [...editableSettlements];
                                next[idx] = { ...next[idx], mode: e.target.value };
                                setEditableSettlements(next);
                              }}
                            >
                              <option value="Cash">Cash</option>
                              <option value="UPI">UPI</option>
                              <option value="Net Banking">Net Banking</option>
                              <option value="Card">Card</option>
                              <option value="Cheque">Cheque</option>
                            </select>
                          </div>
                          <div style={{ flex: '1 1 130px' }}>
                            <label style={{ fontSize: '0.7rem', display: 'block' }} className="text-muted">Note</label>
                            <input
                              type="text"
                              className="input-field w-full"
                              value={stl.note || ''}
                              placeholder="Note..."
                              onChange={(e) => {
                                const next = [...editableSettlements];
                                next[idx] = { ...next[idx], note: e.target.value };
                                setEditableSettlements(next);
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            className="btn btn-rose btn-sm"
                            style={{ marginTop: '14px' }}
                            title="Delete this settlement entry"
                            onClick={() => setEditableSettlements(editableSettlements.filter((_, i) => i !== idx))}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="d-flex justify-end gap-2 mt-3">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSettleModalInv(null)}>
                        Cancel
                      </button>
                      <button type="button" className="btn btn-primary btn-sm" style={{ fontWeight: '700' }} onClick={handleSaveEditedSettlements}>
                        💾 Update Settlement Dates
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })(), document.body)}

      {/* Modal for Manual Old Past Bill Entry */}
      {isManualModalOpen && createPortal(
        <div className="modal-overlay no-print" style={{ zIndex: 9999 }} onClick={() => setIsManualModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '620px', width: '92%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header d-flex justify-between align-center">
              <h3 className="brand-heading d-flex align-center gap-2" style={{ color: 'var(--accent-gold)' }}>
                <FileText size={20} /> Add Old / Past Bill Entry (पुराना बिल)
              </h3>
              <div className="d-flex gap-2 align-center">
                <button
                  type="button"
                  className="btn btn-emerald btn-sm"
                  onClick={handleSaveManualBill}
                  style={{ fontWeight: '700' }}
                >
                  💾 Save Old Bill (सेव करें)
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => setIsManualModalOpen(false)}>✕</button>
              </div>
            </div>


            <form onSubmit={handleSaveManualBill} style={{ padding: '20px' }}>
              <p className="text-muted mb-3" style={{ fontSize: '0.84rem' }}>
                This bill will be permanently saved to your SQLite Database and automatically included in Party Ledger statements.
              </p>

              <div className="grid-responsive gap-3 mb-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Bill / Invoice No. *
                  </label>
                  <input 
                    type="text" 
                    className="input-field w-full" 
                    placeholder="e.g. RH-2024-073" 
                    value={manualBill.invoiceNo} 
                    onChange={(e) => setManualBill({...manualBill, invoiceNo: e.target.value})} 
                    required 
                    style={{ fontWeight: '700' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Bill Date *
                  </label>
                  <input 
                    type="date" 
                    className="input-field w-full" 
                    value={manualBill.date} 
                    onChange={(e) => setManualBill({...manualBill, date: e.target.value})} 
                    required 
                  />
                </div>
              </div>

              <div className="grid-responsive gap-3 mb-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Customer / Party Name *
                  </label>
                  <input 
                    type="text" 
                    className="input-field w-full" 
                    placeholder="e.g. Samasta" 
                    value={manualBill.customerName} 
                    onChange={(e) => setManualBill({...manualBill, customerName: e.target.value})} 
                    required 
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Mobile Number
                  </label>
                  <input 
                    type="text" 
                    className="input-field w-full" 
                    placeholder="e.g. 9826012345" 
                    value={manualBill.customerPhone} 
                    onChange={(e) => setManualBill({...manualBill, customerPhone: e.target.value})} 
                  />
                </div>
              </div>

              <div className="mb-3">
                <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                  Customer Address / City
                </label>
                <input 
                  type="text" 
                  className="input-field w-full" 
                  placeholder="e.g. No-29, C.P.Ramaswamy Road, Chennai" 
                  value={manualBill.customerAddress} 
                  onChange={(e) => setManualBill({...manualBill, customerAddress: e.target.value})} 
                />
              </div>

              <div className="mb-3">
                <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                  Item Description / Particulars
                </label>
                <input 
                  type="text" 
                  className="input-field w-full" 
                  placeholder="e.g. Interstate -Reg Dealer Purchase @5%" 
                  value={manualBill.particulars} 
                  onChange={(e) => setManualBill({...manualBill, particulars: e.target.value})} 
                />
              </div>

              <div className="grid-responsive gap-3 mb-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px', color: 'var(--accent-gold)' }}>
                    Grand Total Amount (₹) *
                  </label>
                  <input 
                    type="number" 
                    step="0.01" 
                    className="input-field w-full" 
                    placeholder="0.00" 
                    value={manualBill.grandTotal} 
                    onChange={(e) => setManualBill({...manualBill, grandTotal: e.target.value})} 
                    required 
                    style={{ fontWeight: '700', fontSize: '1rem' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Payment Method
                  </label>
                  <select 
                    className="input-field w-full" 
                    value={manualBill.paymentMode} 
                    onChange={(e) => setManualBill({...manualBill, paymentMode: e.target.value})}
                  >
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="UPI">UPI</option>
                    <option value="Net Banking">Net Banking</option>
                    <option value="Credit">Credit / Udhar</option>
                  </select>
                </div>
              </div>

              <div className="grid-responsive gap-3 mb-4" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Payment Status
                  </label>
                  <select 
                    className="input-field w-full" 
                    value={manualBill.paymentStatus} 
                    onChange={(e) => setManualBill({...manualBill, paymentStatus: e.target.value})}
                  >
                    <option value="Paid">Paid</option>
                    <option value="Unpaid">Unpaid / Udhar</option>
                    <option value="Partial">Partial Paid</option>
                  </select>
                </div>

                {manualBill.paymentStatus === 'Partial' && (
                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px', color: '#10b981' }}>
                      Paid Amount (₹)
                    </label>
                    <input 
                      type="number" 
                      step="0.01" 
                      className="input-field w-full" 
                      placeholder="0.00" 
                      value={manualBill.paidAmount} 
                      onChange={(e) => setManualBill({...manualBill, paidAmount: e.target.value})} 
                    />
                  </div>
                )}
              </div>

              <div className="d-flex justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setIsManualModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-emerald" style={{ fontWeight: '600' }}>Save Old Bill to Database</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Advanced filters card */}
      <div className="glass-card d-flex flex-column gap-4 py-4">
        <h4 className="brand-heading text-gold" style={{ fontSize: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px' }}>
          Search & Query Parameters
        </h4>
        <div className="grid-4" style={{ gap: '15px' }}>
          {/* Main search bar */}
          <div className="d-flex flex-column">
            <label htmlFor="searchField">General Query Search</label>
            <div className="d-flex align-center" style={{ relative: 'true' }}>
              <Search size={16} className="text-muted" style={{ position: 'absolute', marginLeft: '12px' }} />
              <input
                id="searchField"
                type="text"
                placeholder="Search Bill #, Name, Phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '36px' }}
              />
            </div>
          </div>

          {/* Date range filters */}
          <div>
            <label htmlFor="dateStart">Bill From Date</label>
            <input
              id="dateStart"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="dateEnd">Bill To Date</label>
            <input
              id="dateEnd"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          {/* Status Dropdowns selector */}
          <div className="grid-2" style={{ gap: '10px' }}>
            <div>
              <label htmlFor="statusSel">Payment</label>
              <select id="statusSel" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="All">All Status</option>
                <option value="Paid">Paid</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Partial">Partial</option>
              </select>
            </div>
            <div>
              <label htmlFor="modeSel">Gateway</label>
              <select id="modeSel" value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
                <option value="All">All Modes</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="UPI">UPI</option>
                <option value="Net Banking">Net Banking</option>
                <option value="Credit">Credit</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Database log table */}
      <div className="glass-card table-container">
        <div className="d-flex justify-between align-center p-3 border-bottom flex-wrap gap-2">
          <div className="d-flex align-center gap-3">
            <span style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--accent-gold)' }}>
              Filtered Records: {filteredInvoices.length} Bills
            </span>
            <span className="badge" style={{ backgroundColor: 'rgba(245, 158, 11, 0.2)', color: '#f59e0b', fontWeight: '800', fontSize: '0.82rem', padding: '4px 10px', borderRadius: '12px' }}>
              Total Sarees: {filteredInvoices.reduce((sum, inv) => {
                const m = invoiceMetricsMap.get(inv.invoiceNo);
                if (m) {
                  return sum + (m.isCN ? -m.invQty : m.netQty);
                }
                const isCN = isCreditNoteDoc(inv);
                const mult = isCN ? -1 : 1;
                return sum + (mult * getInvoiceSareeQty(inv));
              }, 0)} Pcs
            </span>
          </div>
          <span className="text-muted" style={{ fontSize: '0.8rem' }}>
            Total Value: {formatCurrency(filteredInvoices.reduce((sum, inv) => {
              const m = invoiceMetricsMap.get(inv.invoiceNo);
              if (m) {
                return sum + (m.isCN ? -m.grandTotal : m.netAfterCN);
              }
              const isCN = isCreditNoteDoc(inv);
              const mult = isCN ? -1 : 1;
              return sum + (mult * (parseFloat(inv.grandTotal) || 0));
            }, 0))}
          </span>
        </div>
        <table className="custom-table">
          <thead>
            <tr>
              <th>Document #</th>
              <th>Date</th>
              <th>Customer Details</th>
              <th>Original Invoice / Reason</th>
              <th className="text-center" style={{ color: 'var(--accent-gold)' }}>Sarees / Qty</th>
              <th className="text-right">Net Amount</th>
              <th>Method</th>
              <th>Status</th>
              <th className="text-right no-print">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredInvoices.map((inv) => {
              const m = invoiceMetricsMap.get(inv.invoiceNo);
              const isCN = m ? m.isCN : isCreditNoteDoc(inv);
              const isPN = m ? m.isPN : (inv.isPurchaseNote || (inv.invoiceNo && inv.invoiceNo.includes('PN')));
              const linkedCNs = m ? m.linkedCNs : [];
              const cnTotal = m ? m.cnTotal : 0;
              const cnQty = m ? m.cnQty : 0;
              const sareeQty = m ? m.invQty : getInvoiceSareeQty(inv);
              const netQty = m ? m.netQty : sareeQty;
              const netAfterCN = m ? m.netAfterCN : (parseFloat(inv.grandTotal) || 0);
              const paidVal = m ? m.paidVal : 0;
              const dueAmt = m ? m.dueAmt : 0;
              const excessPaid = m ? m.excessPaid : 0;
              const effectiveStatus = m ? m.effectiveStatus : inv.paymentStatus;

              return (
                <tr key={inv.invoiceNo}>
                  {/* Invoice / Credit Note / Purchase Note tag */}
                  <td>
                    <div className="d-flex flex-column">
                      <strong style={{ color: isCN ? '#ef4444' : (isPN ? '#a855f7' : 'var(--text-gold)') }}>{inv.invoiceNo}</strong>
                      {isCN && (
                        <span className="badge" style={{ fontSize: '0.65rem', backgroundColor: 'rgba(239,68,68,0.15)', color: '#ef4444', marginTop: '2px', padding: '1px 6px' }}>
                          CREDIT NOTE
                        </span>
                      )}
                      {isPN && (
                        <span className="badge" style={{ fontSize: '0.65rem', backgroundColor: 'rgba(139,92,246,0.15)', color: '#a855f7', marginTop: '2px', padding: '1px 6px' }}>
                          PURCHASE NOTE
                        </span>
                      )}
                      {linkedCNs.length > 0 && (
                        <span className="badge" style={{ fontSize: '0.65rem', backgroundColor: 'rgba(239,68,68,0.15)', color: '#f87171', marginTop: '2px', padding: '1px 6px' }}>
                          CN ADJUSTED ({linkedCNs.length})
                        </span>
                      )}
                      {inv.isManualEntry && (
                        <span className="badge" style={{ fontSize: '0.65rem', backgroundColor: 'rgba(16,185,129,0.15)', color: '#10b981', marginTop: '2px', padding: '1px 6px' }}>
                          OLD PAST BILL
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Date */}
                  <td>{inv.date}</td>

                  {/* Consumer / Supplier */}
                  <td>
                    <div className="d-flex flex-column">
                      <strong>{inv.customerName || (isPN ? 'Weaver / Vendor' : 'Walk-in Customer')}</strong>
                      {inv.customerPhone && <span className="text-muted" style={{ fontSize: '0.8rem' }}>📞 {inv.customerPhone}</span>}
                    </div>
                  </td>

                  {/* Reference / Voucher Type */}
                  <td>
                    {isCN ? (
                      <div className="d-flex flex-column" style={{ fontSize: '0.82rem' }}>
                        <span style={{ fontWeight: '600', color: 'var(--text-gold)' }}>Orig Inv: {inv.originalInvoiceNo || 'N/A'}</span>
                        <span className="text-muted" style={{ fontSize: '0.75rem' }}>Reason: {inv.reasonForCN || 'Sales Return'}</span>
                      </div>
                    ) : isPN ? (
                      <span className="text-muted" style={{ fontSize: '0.8rem', color: '#a855f7' }}>Inward Purchase Note</span>
                    ) : linkedCNs.length > 0 ? (
                      <div className="d-flex flex-column gap-1" style={{ fontSize: '0.78rem' }}>
                        <span className="text-muted" style={{ fontSize: '0.76rem' }}>
                          {inv.isManualEntry ? 'Manual Old Entry' : 'Tax Invoice'}
                        </span>
                        {linkedCNs.map(cn => (
                          <button
                            key={cn.invoiceNo}
                            type="button"
                            onClick={() => onSelectInvoice && onSelectInvoice(cn)}
                            title="Click to View / Print linked Credit Note"
                            style={{
                              background: 'rgba(239,68,68,0.12)',
                              border: '1px solid rgba(239,68,68,0.35)',
                              color: '#f87171',
                              borderRadius: '6px',
                              padding: '3px 7px',
                              fontSize: '0.74rem',
                              fontWeight: '600',
                              cursor: 'pointer',
                              textAlign: 'left',
                              width: 'fit-content'
                            }}
                          >
                            <div>↩ CN: {cn.invoiceNo} {cn.date ? `(${formatDisplayDate(cn.date)})` : ''}</div>
                            <div style={{ fontSize: '0.7rem', opacity: 0.9 }}>-{formatCurrency(cn.grandTotal)} | -{getInvoiceSareeQty(cn)} Pcs</div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-muted" style={{ fontSize: '0.8rem' }}>{inv.isManualEntry ? 'Manual Old Entry' : 'Tax / Retail Invoice'}</span>
                    )}
                  </td>

                  {/* Sarees / Quantity */}
                  <td className="text-center">
                    <div className="d-flex flex-column align-center">
                      <span className="badge" style={{ backgroundColor: isCN ? 'rgba(239,68,68,0.15)' : 'rgba(217, 119, 6, 0.15)', color: isCN ? '#ef4444' : 'var(--accent-gold)', fontWeight: '700', padding: '3px 8px', borderRadius: '8px' }}>
                        {isCN ? '-' : ''}{linkedCNs.length > 0 ? netQty : sareeQty} Pcs
                      </span>
                      {linkedCNs.length > 0 && (
                        <span style={{ fontSize: '0.7rem', color: '#f87171', marginTop: '2px', whiteSpace: 'nowrap' }}>
                          {sareeQty} - {cnQty} CN
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Amount */}
                  <td className="text-right">
                    <div className="d-flex flex-column align-end">
                      <strong style={{ fontSize: '0.95rem', color: isCN ? '#ef4444' : 'inherit' }}>
                        {formatCurrency(inv.grandTotal)}
                      </strong>
                      {cnTotal > 0 && (
                        <>
                          <span style={{ fontSize: '0.74rem', color: '#f87171', fontWeight: '600', whiteSpace: 'nowrap' }}>
                            CN Credit: -{formatCurrency(cnTotal)}
                          </span>
                          <span style={{ fontSize: '0.78rem', color: 'var(--accent-gold)', fontWeight: '700', whiteSpace: 'nowrap' }}>
                            Net Bill: {formatCurrency(netAfterCN)}
                          </span>
                        </>
                      )}
                      {(parseFloat(inv.advanceAdjusted) || 0) > 0 && (
                        <span style={{ fontSize: '0.72rem', color: '#8b5cf6', fontWeight: '600', whiteSpace: 'nowrap' }}>
                          Advance: -{formatCurrency(inv.advanceAdjusted)}
                        </span>
                      )}
                      {(dueAmt > 0 || effectiveStatus !== 'Paid') && !isCN && (
                        <div className="d-flex flex-column align-end" style={{ fontSize: '0.75rem', marginTop: '2px' }}>
                          <span style={{ color: 'var(--accent-emerald, #10b981)', whiteSpace: 'nowrap' }}>Paid: {formatCurrency(paidVal)}</span>
                          <span style={{ color: '#dc2626', fontWeight: 'bold', whiteSpace: 'nowrap' }}>Due: {formatCurrency(dueAmt)}</span>
                        </div>
                      )}
                      {!isCN && Array.isArray(inv.settlements) && inv.settlements.length > 0 && (
                        <div className="d-flex flex-column align-end" style={{ fontSize: '0.7rem', marginTop: '3px', gap: '2px' }}>
                          {inv.settlements.map((stl, idx) => (
                            <button
                              key={stl.id || idx}
                              type="button"
                              onClick={() => openSettleModal(inv)}
                              title="Click to edit settlement date or amount"
                              style={{
                                background: 'rgba(16, 185, 129, 0.12)',
                                border: '1px solid rgba(16, 185, 129, 0.3)',
                                color: '#10b981',
                                borderRadius: '4px',
                                padding: '1px 5px',
                                fontSize: '0.69rem',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              📅 {formatDisplayDate(stl.date)}: {formatCurrency(stl.amount)} ({stl.mode || 'Cash'})
                            </button>
                          ))}
                        </div>
                      )}
                      {!isCN && (!inv.settlements || inv.settlements.length === 0) && inv.lastSettlementDate && paidVal > 0 && (
                        <button
                          type="button"
                          onClick={() => openSettleModal(inv)}
                          title="Click to edit settlement date"
                          style={{
                            background: 'rgba(16, 185, 129, 0.12)',
                            border: '1px solid rgba(16, 185, 129, 0.3)',
                            color: '#10b981',
                            borderRadius: '4px',
                            padding: '1px 5px',
                            fontSize: '0.69rem',
                            cursor: 'pointer',
                            marginTop: '3px',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          📅 Settled: {formatDisplayDate(inv.lastSettlementDate)}
                        </button>
                      )}
                      {excessPaid > 0 && !isCN && (
                        <div className="d-flex flex-column align-end" style={{ fontSize: '0.75rem', marginTop: '2px' }}>
                          <span style={{ color: 'var(--accent-emerald, #10b981)', whiteSpace: 'nowrap' }}>Paid: {formatCurrency(paidVal)}</span>
                          <span style={{ color: '#059669', fontWeight: 'bold', whiteSpace: 'nowrap' }}>✨ Excess: {formatCurrency(excessPaid)}</span>
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Gateway Mode */}
                  <td>
                    <span className="badge badge-gold" style={{ fontSize: '0.75rem' }}>{inv.paymentMode}</span>
                  </td>

                  {/* Payment status */}
                  <td>
                    <span className={`badge ${effectiveStatus === 'Paid' ? 'badge-emerald' : 'badge-rose'}`}>
                      {effectiveStatus === 'Paid'
                        ? (isCN ? 'Credited' : (cnTotal > 0 && paidVal === 0 ? 'Settled (CN)' : 'Paid'))
                        : (effectiveStatus === 'Partial' ? 'Partial' : 'Unpaid')}
                    </span>
                  </td>

                {/* Control bindings */}
                <td className="text-right no-print">
                  <div className="d-flex gap-2 justify-end">
                    {(dueAmt > 0 || effectiveStatus !== 'Paid') && !isCN ? (
                      <button
                        className="btn btn-emerald btn-sm"
                        onClick={() => openSettleModal(inv)}
                        title="Record customer balance payment settlement & date"
                        style={{ backgroundColor: '#10b981', color: '#fff', fontWeight: '600' }}
                      >
                        ₹ Settle Balance
                      </button>
                    ) : (!isCN && (paidVal > 0 || (inv.settlements && inv.settlements.length > 0)) && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => openSettleModal(inv)}
                        title="View or edit settlement date(s)"
                        style={{ fontWeight: '600', color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.4)' }}
                      >
                        📅 Edit Date
                      </button>
                    ))}
                    {onViewInLedger && (
                      <button
                        className="btn btn-emerald btn-sm"
                        onClick={() => onViewInLedger(inv)}
                        title="View customer account statement in Party Ledger"
                        style={{ fontWeight: '600' }}
                      >
                        📖 Party Ledger
                      </button>
                    )}
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => onSelectInvoice(inv)}
                      title="Load invoice design view / Print"
                    >
                      <Eye size={14} /> View / Print
                    </button>

                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => onEditInvoice(inv)}
                      title="Pre-populate to billing screen to modify items"
                    >
                      <Edit3 size={14} /> Edit
                    </button>
                    <button
                      className="btn btn-rose btn-sm"
                      onClick={() => {
                        if (window.confirm(`Permanently delete invoice ${inv.invoiceNo} from database files?`)) {
                          onDeleteInvoice(inv.invoiceNo);
                        }
                      }}
                      title="Erase invoice log"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
                </tr>
              );
            })}
            {filteredInvoices.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center text-muted" style={{ padding: '24px' }}>
                  No historical bills match your current filter parameters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
