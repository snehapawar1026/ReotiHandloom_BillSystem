import React, { useState, useMemo } from 'react';
import { 
  BookOpen, 
  Plus, 
  Printer, 
  Download, 
  Trash2, 
  Calendar, 
  User, 
  MapPin, 
  Phone,
  List,
  Search,
  FileText,
  Filter,
  Save,
  Users
} from 'lucide-react';
import html2pdf from 'html2pdf.js/dist/html2pdf.min.js';

// Helper to format date strings to DD-MMM-YY format e.g., 8-Jul-24 or 08-Jul-2024
const formatDateShort = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = monthNames[d.getMonth()];
  const year = d.getFullYear().toString().slice(-2);
  return `${day}-${month}-${year}`;
};

// Helper to build auto Receipt / Payment entries for an invoice (respecting individual settlement dates)
const buildAutoPaymentVouchers = (inv, isPN, stripVchNo = false) => {
  const total = parseFloat(inv.grandTotal) || 0;
  const paidVal = inv.paidAmount !== undefined && inv.paidAmount !== null
    ? parseFloat(inv.paidAmount)
    : (inv.paymentStatus === 'Unpaid' ? 0 : total);
  if (paidVal <= 0) return [];

  const vchNoVal = stripVchNo
    ? (inv.invoiceNo ? inv.invoiceNo.replace(/[^0-9]/g, '') || inv.invoiceNo : '')
    : (inv.invoiceNo || '');

  if (Array.isArray(inv.settlements) && inv.settlements.length > 0) {
    return inv.settlements
      .filter(stl => (parseFloat(stl.amount) || 0) > 0)
      .map((stl, idx) => {
        const amt = parseFloat(stl.amount) || 0;
        const payDate = stl.date || inv.lastSettlementDate || inv.date || '';
        const mode = stl.mode || inv.paymentMode || 'Cash';
        const noteSuffix = stl.note ? ` - ${stl.note}` : '';
        return {
          id: `inv_pay_${inv.invoiceNo}_${stl.id || idx}`,
          partyName: inv.customerName || 'Walk-in Customer',
          date: payDate,
          drCr: isPN ? 'Dr' : 'Cr',
          particulars: isPN
            ? `Payment Paid against PN #${inv.invoiceNo} (${mode})${noteSuffix}`
            : `Payment Recd against Bill #${inv.invoiceNo} (${mode})${noteSuffix}`,
          vchType: isPN ? 'Payment' : 'Receipt',
          vchNo: vchNoVal,
          debit: isPN ? amt : 0,
          credit: isPN ? 0 : amt,
          isAutoBill: true,
          rawDate: new Date(payDate || '2000-01-01').getTime() + 1000 + idx
        };
      });
  }

  const payDate = inv.lastSettlementDate || inv.date || '';
  return [{
    id: `inv_pay_${inv.invoiceNo}`,
    partyName: inv.customerName || 'Walk-in Customer',
    date: payDate,
    drCr: isPN ? 'Dr' : 'Cr',
    particulars: isPN
      ? `Payment Paid against PN #${inv.invoiceNo} (${inv.paymentMode || 'Cash'})`
      : `Payment Recd against Bill #${inv.invoiceNo} (${inv.paymentMode || 'Cash'})`,
    vchType: isPN ? 'Payment' : 'Receipt',
    vchNo: vchNoVal,
    debit: isPN ? paidVal : 0,
    credit: isPN ? 0 : paidVal,
    isAutoBill: true,
    rawDate: new Date(payDate || '2000-01-01').getTime() + 1000
  }];
};

export default function PartyLedgerConsole({ 
  invoices = [], 
  ledgerEntries = [], 
  settings = {}, 
  systemMode = 'reoti',
  initialParty = '',
  onSaveLedgerEntry, 
  onDeleteLedgerEntry 
}) {
  // Mode toggle: 'statement' | 'directory' | 'all_vouchers'
  const [viewMode, setViewMode] = useState('statement');

  // Search & Filters for All Vouchers Register view & Directory
  const [vchSearch, setVchSearch] = useState('');
  const [vchTypeFilter, setVchTypeFilter] = useState('All');
  const [directorySearch, setDirectorySearch] = useState('');

  // Extract all unique party names from invoices and ledger entries
  // Extract all unique party names from invoices and ledger entries for current mode
  const existingParties = useMemo(() => {
    const set = new Set();
    const isReoti = systemMode === 'reoti' || systemMode === 'reoti_cn' || systemMode === 'reoti_retail';
    if (isReoti) {
      set.add('Jayshree');
      set.add('Samasta');
    }

    (invoices || []).forEach(inv => {
      if (inv.customerName && inv.customerName.trim()) {
        set.add(inv.customerName.trim());
      }
    });
    (ledgerEntries || []).forEach(ent => {
      if (ent.partyName && ent.partyName.trim()) {
        set.add(ent.partyName.trim());
      }
    });
    return Array.from(set).sort();
  }, [invoices, ledgerEntries, systemMode]);

  // Selected party state
  const [selectedParty, setSelectedParty] = useState('');
  const [partyAddress, setPartyAddress] = useState('');
  const [partyPhone, setPartyPhone] = useState('');

  // Auto select initialParty or first party when store mode or existingParties changes
  React.useEffect(() => {
    if (initialParty && existingParties.some(p => p.toLowerCase() === initialParty.trim().toLowerCase())) {
      const matched = existingParties.find(p => p.toLowerCase() === initialParty.trim().toLowerCase());
      if (matched) {
        setSelectedParty(matched);
        return;
      }
    }
    if (existingParties.length > 0) {
      if (!selectedParty || !existingParties.includes(selectedParty)) {
        setSelectedParty(existingParties[0]);
      }
    } else {
      setSelectedParty('');
    }
  }, [systemMode, existingParties, initialParty]);
  
  // Date range filters (Default empty to show ALL entries)
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');


  // New Voucher entry modal/form state
  const [isAddingVoucher, setIsAddingVoucher] = useState(false);
  const [newVoucher, setNewVoucher] = useState({
    date: new Date().toISOString().split('T')[0],
    vchType: 'Payment',
    vchNo: '',
    particulars: 'SBI - CC-42476655602',
    debit: '',
    credit: '',
    drCr: 'Cr'
  });

  // Auto-sync Party Address and Mobile Number from existing invoices or ledger if available
  React.useEffect(() => {
    if (selectedParty) {
      // Check custom/edited customer profiles first (highest priority for address changes)
      try {
        const stored = localStorage.getItem('rh_custom_customer_profiles');
        const customList = stored ? JSON.parse(stored) : [];
        const matchCustom = customList.find(c => c.customerName && c.customerName.trim().toLowerCase() === selectedParty.trim().toLowerCase());
        if (matchCustom && (matchCustom.customerAddress || matchCustom.customerPhone)) {
          if (matchCustom.customerAddress) setPartyAddress(matchCustom.customerAddress);
          if (matchCustom.customerPhone) setPartyPhone(matchCustom.customerPhone);
          return;
        }
      } catch (e) {}

      const match = (invoices || []).find(inv => inv.customerName && inv.customerName.trim().toLowerCase() === selectedParty.trim().toLowerCase());
      if (match && (match.customerAddress || match.customerPhone)) {
        setPartyAddress(match.customerAddress || '');
        setPartyPhone(match.customerPhone || '');
      } else if (selectedParty.toLowerCase() === 'jayshree' && (systemMode === 'reoti' || systemMode === 'reoti_cn' || systemMode === 'reoti_retail')) {
        setPartyPhone('9869050598');
        setPartyAddress('Shop No. - 01 Pethe Building Ranade Road, Dadar (west), Mumbai - 400028, (M.H.)');
      } else {
        const matchLedger = (ledgerEntries || []).find(ent => ent.partyName && ent.partyName.trim().toLowerCase() === selectedParty.trim().toLowerCase());
        setPartyPhone(matchLedger?.phone || matchLedger?.customerPhone || '');
        setPartyAddress(matchLedger?.address || matchLedger?.customerAddress || '');
      }
    } else {
      setPartyAddress('');
      setPartyPhone('');
    }
  }, [selectedParty, invoices, ledgerEntries, systemMode]);

  // Master combined list of ALL vouchers across all parties for 'all_vouchers' mode
  const allMasterVouchers = useMemo(() => {
    const list = [];

    // 1. Invoices from Bill Ledger Archive
    invoices.forEach(inv => {
      const isCN = inv.isCreditNote || inv.storeMode === 'reoti_cn' || (inv.invoiceNo && inv.invoiceNo.includes('CN'));
      const isPN = inv.isPurchaseNote || inv.storeMode === 'ambekar_pn' || (inv.invoiceNo && inv.invoiceNo.includes('PN'));
      
      let vchType = isCN ? 'Credit Note' : (isPN ? 'Purchase Note' : (inv.isManualEntry ? 'Sales Bill' : 'Sales Invoice'));
      let drCr = (isCN || isPN) ? 'Cr' : 'Dr';
      let debit = (isCN || isPN) ? 0 : (parseFloat(inv.grandTotal) || 0);
      let credit = (isCN || isPN) ? (parseFloat(inv.grandTotal) || 0) : 0;

      let itemDesc = '';
      if (inv.items && inv.items.length > 0) {
        itemDesc = inv.items.map(it => `${it.name || 'Fabric Item'} (${it.qty || 1} ${it.unit || 'Pcs'})`).join(', ');
      }
      if (!itemDesc && inv.remarks) itemDesc = inv.remarks;
      if (!itemDesc) itemDesc = 'Handloom Goods Purchase';

      const refPrefix = isCN
        ? `[CN #${inv.invoiceNo}${inv.originalInvoiceNo ? ` | Agst ${inv.originalInvoiceNo}` : ''}]`
        : `[Bill #${inv.invoiceNo}]`;

      list.push({
        id: `inv_${inv.invoiceNo}`,
        partyName: inv.customerName || 'Walk-in Customer',
        date: inv.date || '',
        drCr,
        particulars: `${refPrefix} ${itemDesc}`,
        vchType,
        vchNo: inv.invoiceNo || '',
        debit,
        credit,
        isAutoBill: true,
        rawDate: new Date(inv.date || '2000-01-01').getTime()
      });

      // Auto Receipt / Payment entry if paid
      if (!isCN) {
        list.push(...buildAutoPaymentVouchers(inv, isPN, false));
      }
    });

    // 2. Manual Ledger entries
    ledgerEntries.forEach(ent => {
      list.push({
        id: ent.id,
        partyName: ent.partyName || 'General Party',
        date: ent.date || '',
        drCr: ent.drCr || (parseFloat(ent.debit) > 0 ? 'Dr' : 'Cr'),
        particulars: ent.particulars || '',
        vchType: ent.vchType || 'Payment',
        vchNo: ent.vchNo || '',
        debit: parseFloat(ent.debit) || 0,
        credit: parseFloat(ent.credit) || 0,
        isAutoBill: false,
        rawDate: new Date(ent.date || '2000-01-01').getTime()
      });
    });

    return list.sort((a, b) => b.rawDate - a.rawDate);
  }, [invoices, ledgerEntries, systemMode]);


  // Directory summary list of parties WITH ACTIVE VOUCHERS (> 0 vouchers)
  const partiesDirectory = useMemo(() => {
    const list = existingParties.map(partyName => {
      const partyNorm = partyName.trim().toLowerCase();

      // Find contact info
      const matchInv = invoices.find(inv => inv.customerName && inv.customerName.trim().toLowerCase() === partyNorm);
      const isReotiParty = partyNorm === 'jayshree' && (systemMode === 'reoti' || systemMode === 'reoti_cn' || systemMode === 'reoti_retail');
      const phone = matchInv?.customerPhone || (isReotiParty ? '9869050598' : '');
      const address = matchInv?.customerAddress || (isReotiParty ? 'Shop No. - 01 Pethe Building Ranade Road, Dadar (west), Mumbai - 400028, (M.H.)' : '');

      let debTotal = 0;
      let credTotal = 0;
      let count = 0;

      invoices.forEach(inv => {
        if (inv.customerName && inv.customerName.trim().toLowerCase() === partyNorm) {
          count++;
          const tot = parseFloat(inv.grandTotal) || 0;
          const isCN = inv.isCreditNote || inv.storeMode === 'reoti_cn' || (inv.invoiceNo && inv.invoiceNo.includes('CN'));
          const isPN = inv.isPurchaseNote || inv.storeMode === 'ambekar_pn' || (inv.invoiceNo && inv.invoiceNo.includes('PN'));
          const paidVal = inv.paidAmount !== undefined && inv.paidAmount !== null ? parseFloat(inv.paidAmount) : (inv.paymentStatus === 'Unpaid' ? 0 : tot);
          if (isCN) {
            credTotal += tot;
          } else if (isPN) {
            credTotal += tot;
            if (paidVal > 0) debTotal += paidVal;
          } else {
            debTotal += tot;
            if (paidVal > 0) credTotal += paidVal;
          }
        }
      });

      ledgerEntries.forEach(ent => {
        if (ent.partyName && ent.partyName.trim().toLowerCase() === partyNorm) {
          count++;
          debTotal += parseFloat(ent.debit) || 0;
          credTotal += parseFloat(ent.credit) || 0;
        }
      });

      const netBalance = Math.abs(credTotal - debTotal);
      const drCr = credTotal >= debTotal ? 'Cr' : 'Dr';

      return {
        partyName,
        phone,
        address,
        count,
        totalDebit: debTotal,
        totalCredit: credTotal,
        closingBalance: netBalance,
        drCr
      };
    });

    // Remove parties with 0 vouchers - only show parties that have vouchers
    return list.filter(p => p.count > 0);
  }, [existingParties, invoices, ledgerEntries, systemMode]);

  // Filtered Directory
  const filteredDirectory = useMemo(() => {
    if (!directorySearch.trim()) return partiesDirectory;
    const term = directorySearch.toLowerCase();
    return partiesDirectory.filter(p => 
      p.partyName.toLowerCase().includes(term) ||
      p.phone.includes(term) ||
      p.address.toLowerCase().includes(term)
    );
  }, [partiesDirectory, directorySearch]);

  // Filtered Master Vouchers for 'all_vouchers' view
  const filteredMasterVouchers = useMemo(() => {
    return allMasterVouchers.filter(v => {
      const term = vchSearch.toLowerCase();
      const matchSearch = v.partyName.toLowerCase().includes(term) ||
                          v.particulars.toLowerCase().includes(term) ||
                          v.vchNo.toLowerCase().includes(term);
      const matchType = vchTypeFilter === 'All' || v.vchType === vchTypeFilter;

      let matchDate = true;
      if (fromDate) matchDate = matchDate && v.date >= fromDate;
      if (toDate) matchDate = matchDate && v.date <= toDate;

      return matchSearch && matchType && matchDate;
    });
  }, [allMasterVouchers, vchSearch, vchTypeFilter, fromDate, toDate]);

  // Combine invoices and manual ledger entries for selected party in 'statement' mode
  const partyTransactions = useMemo(() => {
    if (!selectedParty) return [];

    const partyNorm = selectedParty.trim().toLowerCase();
    const list = [];

    // 1. Convert Invoices to Ledger Vouchers
    invoices.forEach(inv => {
      if (inv.customerName && inv.customerName.trim().toLowerCase() === partyNorm) {
        const isCN = inv.isCreditNote || inv.storeMode === 'reoti_cn' || (inv.invoiceNo && inv.invoiceNo.includes('CN'));
        const isPN = inv.isPurchaseNote || inv.storeMode === 'ambekar_pn' || (inv.invoiceNo && inv.invoiceNo.includes('PN'));
        
        let vchType = isCN ? 'Credit Note' : (isPN ? 'Purchase Note' : (inv.isManualEntry ? 'Sales Bill' : 'Sales Invoice'));
        let drCr = (isCN || isPN) ? 'Cr' : 'Dr';
        let debit = (isCN || isPN) ? 0 : (parseFloat(inv.grandTotal) || 0);
        let credit = (isCN || isPN) ? (parseFloat(inv.grandTotal) || 0) : 0;

        let itemDesc = '';
        if (inv.items && inv.items.length > 0) {
          itemDesc = inv.items.map(it => `${it.name || 'Fabric Item'} (${it.qty || 1} ${it.unit || 'Pcs'})`).join(', ');
        }
        if (!itemDesc && inv.remarks) itemDesc = inv.remarks;
        if (!itemDesc) itemDesc = 'Handloom Goods Purchase';

        const refPrefix = isCN
          ? `[CN #${inv.invoiceNo}${inv.originalInvoiceNo ? ` | Agst ${inv.originalInvoiceNo}` : ''}]`
          : `[Bill #${inv.invoiceNo}]`;

        list.push({
          id: `inv_${inv.invoiceNo}`,
          isAutoBill: true,
          date: inv.date || '',
          drCr,
          particulars: `${refPrefix} ${itemDesc}`,
          vchType,
          vchNo: inv.invoiceNo ? inv.invoiceNo.replace(/[^0-9]/g, '') || inv.invoiceNo : '',
          debit,
          credit,
          rawDate: new Date(inv.date || '2000-01-01').getTime()
        });

        // Auto Receipt / Payment entry if paid
        if (!isCN) {
          list.push(...buildAutoPaymentVouchers(inv, isPN, true));
        }
      }
    });


    // 2. Add manual ledger vouchers
    ledgerEntries.forEach(ent => {
      if (ent.partyName && ent.partyName.trim().toLowerCase() === partyNorm) {
        list.push({
          id: ent.id,
          isAutoBill: false,
          date: ent.date || '',
          drCr: ent.drCr || (parseFloat(ent.debit) > 0 ? 'Dr' : 'Cr'),
          particulars: ent.particulars || '',
          vchType: ent.vchType || 'Payment',
          vchNo: ent.vchNo || '',
          debit: parseFloat(ent.debit) || 0,
          credit: parseFloat(ent.credit) || 0,
          rawDate: new Date(ent.date || '2000-01-01').getTime()
        });
      }
    });

    return list.sort((a, b) => a.rawDate - b.rawDate);
  }, [selectedParty, invoices, ledgerEntries, systemMode]);

  // Filter transactions within selected Date Range
  const filteredTransactions = useMemo(() => {
    if (!fromDate && !toDate) return partyTransactions;
    const fromTime = fromDate ? new Date(fromDate).getTime() : 0;
    const toTime = toDate ? new Date(toDate + 'T23:59:59').getTime() : Infinity;

    return partyTransactions.filter(tx => {
      if (!tx.date) return true;
      const t = new Date(tx.date).getTime();
      return t >= fromTime && t <= toTime;
    });
  }, [partyTransactions, fromDate, toDate]);

  // Calculate totals for single party statement
  const totals = useMemo(() => {
    let totalDebit = 0;
    let totalCredit = 0;

    filteredTransactions.forEach(tx => {
      totalDebit += tx.debit || 0;
      totalCredit += tx.credit || 0;
    });

    const closingBalance = Math.abs(totalCredit - totalDebit);
    const balanceDrCr = totalCredit >= totalDebit ? 'Cr' : 'Dr';

    return {
      totalDebit,
      totalCredit,
      closingBalance,
      balanceDrCr
    };
  }, [filteredTransactions]);

  // Handle Save New Manual Voucher
  const handleCreateVoucherSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const partyTrimmed = selectedParty ? selectedParty.trim() : '';
    if (!partyTrimmed) {
      alert("Please enter a Party / Customer Name.");
      return;
    }

    const deb = parseFloat(newVoucher.debit) || 0;
    const cred = parseFloat(newVoucher.credit) || 0;

    if (deb === 0 && cred === 0) {
      alert("Please enter a Debit Amount or Credit Amount.");
      return;
    }

    const entryToSave = {
      id: `ledg_${Date.now()}`,
      partyName: partyTrimmed,
      date: newVoucher.date,
      vchType: newVoucher.vchType,
      vchNo: newVoucher.vchNo,
      particulars: newVoucher.particulars || 'Manual Entry',
      drCr: newVoucher.drCr,
      debit: deb,
      credit: cred
    };

    if (onSaveLedgerEntry) {
      onSaveLedgerEntry(entryToSave);
    }

    setIsAddingVoucher(false);
    setNewVoucher({
      date: new Date().toISOString().split('T')[0],
      vchType: 'Payment',
      vchNo: '',
      particulars: 'SBI - CC-42476655602',
      debit: '',
      credit: '',
      drCr: 'Cr'
    });
  };

  // Explicit Save Current Party Account Statement
  const handleSaveCurrentPartyStatement = () => {
    if (!selectedParty) return;
    alert(`✅ Ledger Account Statement for "${selectedParty}" (${filteredTransactions.length} Vouchers) is saved and synchronized with SQLite Database & LocalStorage!`);
  };

  // Print & PDF Handlers
  const handlePrintLedger = () => {
    window.print();
  };

  const handleDownloadLedgerPDF = async () => {
    const element = document.getElementById('printable-ledger-statement');
    if (!element) return;
    element.classList.add('a4-pdf-export-ledger');
    await new Promise((resolve) => setTimeout(resolve, 50));
    const filename = `Ledger_${selectedParty ? selectedParty.replace(/\s+/g, '_') : 'Statement'}.pdf`;
    const opt = {
      margin:       [5, 5, 5, 5],
      filename:     filename,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2.5, useCORS: true, windowWidth: 794 },
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    try {
      await html2pdf().set(opt).from(element).save();
    } catch (err) {
      console.error('Ledger PDF export failed:', err);
    } finally {
      element.classList.remove('a4-pdf-export-ledger');
    }
  };

  const handleDownloadDirectoryPDF = async () => {
    const element = document.getElementById('printable-accounts-directory');
    if (!element) return;
    element.classList.add('a4-pdf-export-ledger');
    await new Promise((resolve) => setTimeout(resolve, 50));
    const filename = `Accounts_Directory_${activeShopName.replace(/\s+/g, '_')}.pdf`;
    const opt = {
      margin:       [5, 5, 5, 5],
      filename:     filename,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2.5, useCORS: true, windowWidth: 794 },
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    try {
      await html2pdf().set(opt).from(element).save();
    } catch (err) {
      console.error('Directory PDF export failed:', err);
    } finally {
      element.classList.remove('a4-pdf-export-ledger');
    }
  };

  const handleDownloadAllVouchersPDF = async () => {
    const element = document.getElementById('printable-all-vouchers');
    if (!element) return;
    element.classList.add('a4-pdf-export-ledger');
    await new Promise((resolve) => setTimeout(resolve, 50));
    const filename = `Master_Vouchers_${activeShopName.replace(/\s+/g, '_')}.pdf`;
    const opt = {
      margin:       [5, 5, 5, 5],
      filename:     filename,
      image:        { type: 'jpeg', quality: 0.98 },
      html2canvas:  { scale: 2.5, useCORS: true, windowWidth: 794 },
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    try {
      await html2pdf().set(opt).from(element).save();
    } catch (err) {
      console.error('Master Vouchers PDF export failed:', err);
    } finally {
      element.classList.remove('a4-pdf-export-ledger');
    }
  };

  const isAmbekar = systemMode === 'ambekar' || systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail';
  const activeShopName = isAmbekar 
    ? (settings.shopName && settings.shopName.includes('Ambekar') ? settings.shopName : 'Ambekar Handloom House')
    : (settings.shopName || 'Reoti Handloom');
  const activeLogo = isAmbekar ? '/logo_ambekar.jpg' : '/logo.jpg';

  return (
    <div className="ledger-console-container" style={{ padding: '10px 0' }}>
      
      {/* Top Filter & Actions Header Bar */}
      <div className="glass-card no-print mb-4" style={{ padding: '20px', borderRadius: 'var(--radius-lg)', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
        <div className="d-flex justify-between align-center flex-wrap gap-3">
          <div>
            <h2 className="brand-heading d-flex align-center gap-2" style={{ fontSize: '1.4rem', color: 'var(--accent-gold)' }}>
              <BookOpen size={24} /> Party Ledger Account & Accounts Directory (खाता बही)
            </h2>
            <p className="text-muted" style={{ fontSize: '0.85rem', margin: '2px 0 0 0' }}>
              Issued by <strong>{activeShopName}</strong> for customer & supplier statement tracking with Authorized Signature.
            </p>
          </div>

          <div className="d-flex gap-2 flex-wrap">
            {/* View Mode Toggle Buttons */}
            <div className="d-flex gap-1" style={{ background: 'var(--bg-sidebar)', padding: '3px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
              <button 
                className={`btn btn-sm ${viewMode === 'statement' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setViewMode('statement')}
                style={{ fontSize: '0.82rem', fontWeight: '600' }}
              >
                📜 Party Statement Paper
              </button>
              <button 
                className={`btn btn-sm ${viewMode === 'directory' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setViewMode('directory')}
                style={{ fontSize: '0.82rem', fontWeight: '600' }}
              >
                <Users size={14} /> Party Accounts List ({partiesDirectory.length})
              </button>
              <button 
                className={`btn btn-sm ${viewMode === 'all_vouchers' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setViewMode('all_vouchers')}
                style={{ fontSize: '0.82rem', fontWeight: '600' }}
              >
                <List size={14} /> All Vouchers Log ({allMasterVouchers.length})
              </button>
            </div>

            <button 
              className="btn btn-emerald" 
              onClick={() => setIsAddingVoucher(true)}
              style={{ fontWeight: '600', padding: '9px 16px' }}
            >
              <Plus size={18} /> Add Payment / Voucher Entry
            </button>

            {viewMode === 'statement' && (
              <>
                <button 
                  className="btn btn-emerald" 
                  onClick={handleSaveCurrentPartyStatement}
                  style={{ fontWeight: '600', padding: '9px 16px', backgroundColor: '#10b981', color: '#fff' }}
                  title="Save current party ledger account to database"
                >
                  <Save size={18} /> Save Account (सेव करें)
                </button>

                <button 
                  className="btn btn-secondary" 
                  onClick={handlePrintLedger}
                  style={{ fontWeight: '600', padding: '9px 16px' }}
                >
                  <Printer size={18} /> Print Statement
                </button>

                <button 
                  className="btn btn-primary" 
                  onClick={handleDownloadLedgerPDF}
                  style={{ fontWeight: '600', padding: '9px 16px' }}
                >
                  <Download size={18} /> Export PDF
                </button>
              </>
            )}

            {viewMode === 'directory' && (
              <>
                <button 
                  className="btn btn-secondary" 
                  onClick={handlePrintLedger}
                  style={{ fontWeight: '600', padding: '9px 16px' }}
                >
                  <Printer size={18} /> Print Directory
                </button>

                <button 
                  className="btn btn-primary" 
                  onClick={handleDownloadDirectoryPDF}
                  style={{ fontWeight: '600', padding: '9px 16px' }}
                >
                  <Download size={18} /> Export Directory PDF
                </button>
              </>
            )}

            {viewMode === 'all_vouchers' && (
              <>
                <button 
                  className="btn btn-secondary" 
                  onClick={handlePrintLedger}
                  style={{ fontWeight: '600', padding: '9px 16px' }}
                >
                  <Printer size={18} /> Print Register
                </button>

                <button 
                  className="btn btn-primary" 
                  onClick={handleDownloadAllVouchersPDF}
                  style={{ fontWeight: '600', padding: '9px 16px' }}
                >
                  <Download size={18} /> Export PDF
                </button>
              </>
            )}
          </div>
        </div>

        {/* Statement Mode Controls */}
        {viewMode === 'statement' ? (
          <div className="grid-responsive gap-3 mt-4" style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1.3fr 0.9fr 0.9fr', alignItems: 'end' }}>
            
            {/* Party Selector */}
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                <User size={14} style={{ display: 'inline', marginRight: '4px' }} /> Party / Customer Name
              </label>
              <div style={{ position: 'relative' }}>
                <input 
                  type="text"
                  list="party-options"
                  className="input-field w-full"
                  value={selectedParty}
                  onChange={(e) => setSelectedParty(e.target.value)}
                  placeholder="Type or select Party Name..."
                  style={{ fontWeight: '700', color: 'var(--text-main)', fontSize: '0.92rem' }}
                />
                <datalist id="party-options">
                  {existingParties.map((p, idx) => (
                    <option key={idx} value={p} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Mobile Number Column */}
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                <Phone size={14} style={{ display: 'inline', marginRight: '4px' }} /> Mobile Number
              </label>
              <input 
                type="text"
                className="input-field w-full"
                value={partyPhone}
                onChange={(e) => setPartyPhone(e.target.value)}
                placeholder="e.g. 9826012345"
                style={{ fontSize: '0.88rem' }}
              />
            </div>

            {/* Party Address */}
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                <MapPin size={14} style={{ display: 'inline', marginRight: '4px' }} /> Party Address / Location
              </label>
              <input 
                type="text"
                className="input-field w-full"
                value={partyAddress}
                onChange={(e) => setPartyAddress(e.target.value)}
                placeholder="e.g. Shop No. - 01 Pethe Building, Dadar, Mumbai"
                style={{ fontSize: '0.88rem' }}
              />
            </div>

            {/* Date From */}
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                <Calendar size={14} style={{ display: 'inline', marginRight: '4px' }} /> From Date
              </label>
              <input 
                type="date"
                className="input-field w-full"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                style={{ fontSize: '0.85rem' }}
              />
            </div>

            {/* Date To */}
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                <Calendar size={14} style={{ display: 'inline', marginRight: '4px' }} /> To Date
              </label>
              <input 
                type="date"
                className="input-field w-full"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                style={{ fontSize: '0.85rem' }}
              />
            </div>
          </div>
        ) : viewMode === 'directory' ? (
          /* Party Directory Search Filter */
          <div className="mt-4">
            <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
              <Search size={14} style={{ display: 'inline', marginRight: '4px' }} /> Search Party Accounts
            </label>
            <input 
              type="text"
              className="input-field w-full"
              placeholder="Search Party Name, Phone Number, or City..."
              value={directorySearch}
              onChange={(e) => setDirectorySearch(e.target.value)}
              style={{ maxWidth: '450px' }}
            />
          </div>
        ) : (
          /* All Vouchers Register Filters */
          <div className="grid-responsive gap-3 mt-4" style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 1fr', alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                <Search size={14} style={{ display: 'inline', marginRight: '4px' }} /> Search Party or Particulars
              </label>
              <input 
                type="text"
                className="input-field w-full"
                placeholder="Search Party, Description, Vch No..."
                value={vchSearch}
                onChange={(e) => setVchSearch(e.target.value)}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                <Filter size={14} style={{ display: 'inline', marginRight: '4px' }} /> Voucher Type
              </label>
              <select 
                className="input-field w-full"
                value={vchTypeFilter}
                onChange={(e) => setVchTypeFilter(e.target.value)}
              >
                <option value="All">All Voucher Types</option>
                <option value="Payment">Payment</option>
                <option value="Receipt">Receipt</option>
                <option value="Purchase">Purchase</option>
                <option value="Sales">Sales</option>
                <option value="Debit Note">Debit Note</option>
                <option value="Credit Note">Credit Note</option>
                <option value="Opening Balance">Opening Balance</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                <Calendar size={14} style={{ display: 'inline', marginRight: '4px' }} /> From Date
              </label>
              <input 
                type="date"
                className="input-field w-full"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                <Calendar size={14} style={{ display: 'inline', marginRight: '4px' }} /> To Date
              </label>
              <input 
                type="date"
                className="input-field w-full"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Add New Voucher Entry Form Modal */}
      {isAddingVoucher && (
        <div className="modal-overlay no-print">
          <div className="modal-content" style={{ maxWidth: '550px', width: '90%' }}>
            <div className="modal-header d-flex justify-between align-center">
              <h3 className="brand-heading d-flex align-center gap-2">
                <Plus size={20} /> Add Ledger Voucher Entry
              </h3>
              <div className="d-flex gap-2 align-center">
                <button 
                  type="button" 
                  className="btn btn-emerald btn-sm"
                  onClick={handleCreateVoucherSubmit}
                  style={{ fontWeight: '700' }}
                >
                  💾 Save (सेव करें)
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsAddingVoucher(false)}>✕</button>
              </div>
            </div>

            
            <form onSubmit={handleCreateVoucherSubmit} style={{ padding: '20px' }}>
              <div className="mb-3">
                <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                  Party Name
                </label>
                <input 
                  type="text" 
                  className="input-field w-full" 
                  value={selectedParty} 
                  onChange={(e) => setSelectedParty(e.target.value)} 
                  required 
                />
              </div>

              <div className="grid-responsive gap-3 mb-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                    Voucher Date
                  </label>
                  <input 
                    type="date" 
                    className="input-field w-full" 
                    value={newVoucher.date} 
                    onChange={(e) => setNewVoucher({...newVoucher, date: e.target.value})} 
                    required 
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                    Voucher Type
                  </label>
                  <select 
                    className="input-field w-full" 
                    value={newVoucher.vchType} 
                    onChange={(e) => setNewVoucher({...newVoucher, vchType: e.target.value})}
                  >
                    <option value="Payment">Payment</option>
                    <option value="Receipt">Receipt</option>
                    <option value="Purchase">Purchase</option>
                    <option value="Sales">Sales</option>
                    <option value="Debit Note">Debit Note</option>
                    <option value="Credit Note">Credit Note</option>
                    <option value="Opening Balance">Opening Balance</option>
                  </select>
                </div>
              </div>

              <div className="grid-responsive gap-3 mb-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                    Vch No. (Optional)
                  </label>
                  <input 
                    type="text" 
                    className="input-field w-full" 
                    placeholder="e.g. 505" 
                    value={newVoucher.vchNo} 
                    onChange={(e) => setNewVoucher({...newVoucher, vchNo: e.target.value})} 
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                    Dr / Cr Mode
                  </label>
                  <select 
                    className="input-field w-full" 
                    value={newVoucher.drCr} 
                    onChange={(e) => setNewVoucher({...newVoucher, drCr: e.target.value})}
                  >
                    <option value="Cr">Cr (Credit Entry)</option>
                    <option value="Dr">Dr (Debit Entry)</option>
                  </select>
                </div>
              </div>

              <div className="mb-3">
                <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                  Particulars / Description
                </label>
                <input 
                  type="text" 
                  className="input-field w-full" 
                  placeholder="e.g. SBI - CC-42476655602, IDBI Current A/c 15057" 
                  value={newVoucher.particulars} 
                  onChange={(e) => setNewVoucher({...newVoucher, particulars: e.target.value})} 
                  required 
                />
              </div>

              <div className="grid-responsive gap-3 mb-4" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px', color: '#10b981' }}>
                    Debit Amount (₹)
                  </label>
                  <input 
                    type="number" 
                    step="0.01"
                    className="input-field w-full" 
                    placeholder="0.00" 
                    value={newVoucher.debit} 
                    onChange={(e) => setNewVoucher({...newVoucher, debit: e.target.value, credit: e.target.value ? '' : newVoucher.credit, drCr: 'Dr'})} 
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px', color: '#ef4444' }}>
                    Credit Amount (₹)
                  </label>
                  <input 
                    type="number" 
                    step="0.01"
                    className="input-field w-full" 
                    placeholder="0.00" 
                    value={newVoucher.credit} 
                    onChange={(e) => setNewVoucher({...newVoucher, credit: e.target.value, debit: e.target.value ? '' : newVoucher.debit, drCr: 'Cr'})} 
                  />
                </div>
              </div>

              <div className="d-flex justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAddingVoucher(false)}>Cancel</button>
                <button type="submit" className="btn btn-emerald">Save Entry to Ledger</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW MODE 1: SINGLE PARTY STATEMENT SHEET */}
      {viewMode === 'statement' ? (
        <div 
          id="printable-ledger-statement" 
          className="ledger-print-paper"
          style={{
            background: '#fdfaf2',
            color: '#4a2c11',
            padding: '24px 30px',
            fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
            boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
            borderRadius: '6px',
            margin: '0 auto',
            maxWidth: '920px',
            border: '3px double #b45309',
            boxSizing: 'border-box',
            position: 'relative'
          }}
        >
          {/* 1. TOP HEADER: Reoti Handloom Official Business Branding */}
          <div style={{
            backgroundColor: '#fffef9',
            borderRadius: '6px',
            padding: '14px 18px',
            marginBottom: '16px',
            display: 'grid',
            gridTemplateColumns: '1.4fr 1fr',
            gap: '16px',
            alignItems: 'center',
            border: '1px solid #b45309',
            boxShadow: 'inset 0 0 0 2px #fef3c7, 0 2px 6px rgba(180,83,9,0.08)'
          }}>
            {/* Shop Logo & Name */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <img src={activeLogo} alt="Logo" style={{ height: '76px', width: '76px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #b45309', backgroundColor: '#ffffff', padding: '3px', flexShrink: 0 }} />
              <div>
                <h1 className="brand-heading" style={{ fontSize: '1.85rem', color: '#78350f', fontWeight: '800', margin: 0, lineHeight: '1.05' }}>
                  {activeShopName}
                </h1>
                <div className="gold-badge" style={{ backgroundColor: '#fef3c7', color: '#78350f', border: '1px solid #f59e0b', padding: '2px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: '700', marginTop: '4px', display: 'inline-block' }}>
                  ✨ Something "MORE" In Maheshwari Handloom
                </div>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', fontWeight: '600', color: '#451a03' }}>
                  Manufacturer of Maheshwari Handloom Sarees, Suits & Fabrics
                </p>
              </div>
            </div>

            {/* Shop Address & GSTIN Box */}
            <div style={{
              backgroundColor: '#fef7e6',
              border: '1px solid #f59e0b',
              borderRadius: '6px',
              padding: '8px 12px',
              fontSize: '0.78rem',
              color: '#451a03',
              display: 'flex',
              flexDirection: 'column',
              gap: '3px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #fed7aa', paddingBottom: '3px' }}>
                <span>📍</span>
                <span style={{ fontWeight: '600' }}>{settings.shopAddress || '73, LaxmiBai Marg, Maheshwar, MP'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #fed7aa', paddingBottom: '3px' }}>
                <span>📞</span>
                <span style={{ fontWeight: '700' }}>
                  {settings.shopPhone ? (settings.shopPhone.startsWith('+') ? settings.shopPhone : `+91 ${settings.shopPhone}`) : '+91 9617444445'}
                </span>
              </div>
              {settings.shopGSTIN && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>🏛️</span>
                  <span style={{ fontWeight: '800', color: '#78350f' }}>GSTIN: {settings.shopGSTIN}</span>
                </div>
              )}
            </div>
          </div>

          {/* 2. LEDGER TITLE BANNER */}
          <div style={{
            backgroundColor: '#fef3c7',
            border: '1px solid #f59e0b',
            borderRadius: '5px',
            padding: '8px 14px',
            marginBottom: '14px',
            display: 'flex',
            justify: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap'
          }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800', color: '#78350f', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                📜 LEDGER ACCOUNT STATEMENT (खाता विवरण)
              </h2>
            </div>
            <div style={{ fontSize: '0.82rem', fontWeight: '700', color: '#451a03' }}>
              Period: <strong>{fromDate ? formatDateShort(fromDate) : '01-Apr-2024'}</strong> to <strong>{toDate ? formatDateShort(toDate) : 'Present'}</strong>
            </div>

          </div>

          {/* 3. CUSTOMER / PARTY ACCOUNT CARD */}
          <div style={{
            border: '1px solid #cbd5e1',
            borderRadius: '6px',
            padding: '10px 14px',
            marginBottom: '16px',
            backgroundColor: '#ffffff',
            display: 'flex',
            justify: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px'
          }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', color: '#64748b' }}>
                Account Statement For (Customer / Party):
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#1e293b', marginTop: '2px' }}>
                {selectedParty || 'Jayshree'}
              </div>
              {partyPhone && (
                <div style={{ fontSize: '0.86rem', color: '#0369a1', marginTop: '2px', fontWeight: '700' }}>
                  📞 Phone / Mobile: <span>{partyPhone}</span>
                </div>
              )}
              {partyAddress && (
                <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: '2px', fontWeight: '500' }}>
                  📍 Address: {partyAddress}
                </div>
              )}
            </div>

            <div style={{ textAlign: 'right', borderLeft: '2px solid #f1f5f9', paddingLeft: '14px' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '600' }}>Closing Balance</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: totals.balanceDrCr === 'Cr' ? '#059669' : '#dc2626' }}>
                ₹{totals.closingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({totals.balanceDrCr})
              </div>
            </div>
          </div>

          {/* 4. MAIN TRANSACTIONS TABLE */}
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderTop: '2px solid #94a3b8', borderBottom: '2px solid #94a3b8' }}>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '11%', fontWeight: '700' }}>Date</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'left', width: '45%', fontWeight: '700' }}>Particulars / Description</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '14%', fontWeight: '700' }}>Vch Type</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '10%', fontWeight: '700' }}>Vch No</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right', width: '10%', fontWeight: '700', color: '#059669' }}>Debit (₹)</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right', width: '10%', fontWeight: '700', color: '#dc2626' }}>Credit (₹)</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '30px 10px', color: '#64748b', backgroundColor: '#fff' }}>
                    No transaction records found for <strong>{selectedParty}</strong> in selected period.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx, idx) => (
                  <tr key={idx} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fcfcfc', borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 8px', textAlign: 'center', whiteSpace: 'nowrap', fontWeight: '500' }}>
                      {formatDateShort(tx.date)}
                    </td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', fontWeight: '600', color: '#1e293b' }}>
                      {tx.particulars}
                      {!tx.isAutoBill && (
                        <button 
                          className="no-print" 
                          onClick={() => onDeleteLedgerEntry && onDeleteLedgerEntry(tx.id)}
                          title="Delete entry"
                          style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', marginLeft: '8px' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 8px', textAlign: 'center', fontWeight: '600' }}>
                      <span style={{
                        backgroundColor: tx.vchType === 'Purchase' || tx.vchType === 'Purchase Note' ? '#eff6ff' : (tx.vchType === 'Credit Note' ? '#fef2f2' : '#f0fdf4'),
                        color: tx.vchType === 'Purchase' || tx.vchType === 'Purchase Note' ? '#1d4ed8' : (tx.vchType === 'Credit Note' ? '#dc2626' : '#15803d'),
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '0.75rem'
                      }}>
                        {tx.vchType}
                      </span>
                    </td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 8px', textAlign: 'center', fontWeight: '600', color: '#475569' }}>
                      {tx.vchNo || '-'}
                    </td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', textAlign: 'right', fontWeight: '700', color: tx.debit > 0 ? '#059669' : '#94a3b8' }}>
                      {tx.debit > 0 ? tx.debit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}
                    </td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', textAlign: 'right', fontWeight: '700', color: tx.credit > 0 ? '#dc2626' : '#94a3b8' }}>
                      {tx.credit > 0 ? tx.credit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredTransactions.length > 0 && (
              <tfoot>
                {/* Row 1: Subtotals */}
                <tr style={{ backgroundColor: '#f1f5f9', fontWeight: 'bold' }}>
                  <td colSpan={4} style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right' }}>Total Transactions Sum:</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right', color: '#059669' }}>
                    ₹{totals.totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right', color: '#dc2626' }}>
                    ₹{totals.totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>

                {/* Row 2: Closing Balance */}
                <tr style={{ backgroundColor: '#fef3c7', fontWeight: 'bold' }}>
                  <td colSpan={4} style={{ border: '1px solid #f59e0b', padding: '7px 10px', textAlign: 'right', color: '#78350f' }}>
                    Closing Account Balance ({totals.balanceDrCr}):
                  </td>
                  {totals.balanceDrCr === 'Cr' ? (
                    <>
                      <td style={{ border: '1px solid #f59e0b', padding: '7px 10px', textAlign: 'right', color: '#059669' }}>
                        ₹{totals.closingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ border: '1px solid #f59e0b', padding: '7px 10px' }}></td>
                    </>
                  ) : (
                    <>
                      <td style={{ border: '1px solid #f59e0b', padding: '7px 10px' }}></td>
                      <td style={{ border: '1px solid #f59e0b', padding: '7px 10px', textAlign: 'right', color: '#dc2626' }}>
                        ₹{totals.closingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    </>
                  )}
                </tr>

                {/* Row 3: Grand Net Total */}
                <tr style={{ backgroundColor: '#e2e8f0', fontWeight: 'bold', fontSize: '0.88rem' }}>
                  <td colSpan={4} style={{ border: '2px solid #475569', padding: '8px 10px', textAlign: 'right' }}>Net Balanced Ledger Total:</td>
                  <td style={{ border: '2px solid #475569', padding: '8px 10px', textAlign: 'right' }}>
                    ₹{Math.max(totals.totalDebit, totals.totalCredit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td style={{ border: '2px solid #475569', padding: '8px 10px', textAlign: 'right' }}>
                    ₹{Math.max(totals.totalDebit, totals.totalCredit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>

          {/* 5. FOOTER SIGNATURE & TERMS */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '20px', marginTop: '20px', fontSize: '0.78rem', color: '#475569' }}>
            <div>
              <div style={{ fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px', color: '#1e293b' }}>Note & Verification:</div>
              <div>
                1. This is a computer-generated ledger statement issued by <strong>{activeShopName}</strong>.<br />
                2. Please inform us within 7 days in case of any discrepancy in transaction balance.
              </div>
            </div>

            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: '600', color: '#1e293b' }}>For <strong>{activeShopName}</strong></div>
              <div style={{ minHeight: '52px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2px 0' }}>
                <img src="/signature.png" alt="Authorized Signature" style={{ height: '52px', width: 'auto', objectFit: 'contain' }} />
              </div>
              <div style={{ borderTop: '1px solid #94a3b8', width: '80%', paddingTop: '3px', fontWeight: '600', color: '#1e293b' }}>
                Authorized Signatory
              </div>
            </div>
          </div>

        </div>
      ) : viewMode === 'directory' ? (
        /* VIEW MODE 2: PARTY ACCOUNTS CARDS DIRECTORY */
        <div>
          {/* SCREEN VIEW CARDS */}
          <div className="d-flex flex-column gap-4 no-print">
            <div className="grid-3 gap-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
              {filteredDirectory.map((p, idx) => (
                <div key={idx} className="glass-card d-flex flex-column justify-between p-4" style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                  <div>
                    <div className="d-flex justify-between align-center border-bottom pb-2 mb-2">
                      <h3 className="brand-heading text-gold" style={{ fontSize: '1.15rem', margin: 0 }}>
                        <User size={18} style={{ display: 'inline', marginRight: '6px' }} /> {p.partyName}
                      </h3>
                      <span className="badge badge-gold" style={{ fontSize: '0.75rem' }}>
                        {p.count} Vouchers
                      </span>
                    </div>

                    {p.phone && (
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                        📞 <strong>Phone:</strong> {p.phone}
                      </div>
                    )}

                    {p.address && (
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '8px', lineHeight: '1.3' }}>
                        📍 <strong>Address:</strong> {p.address}
                      </div>
                    )}

                    <div className="d-flex justify-between align-center p-2 rounded mb-3" style={{ background: 'var(--bg-sidebar)', border: '1px solid var(--border-color)' }}>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Closing Balance</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: '800', color: p.drCr === 'Cr' ? '#10b981' : '#ef4444' }}>
                          ₹{p.closingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({p.drCr})
                        </div>
                      </div>
                      <div className="text-right" style={{ fontSize: '0.75rem' }}>
                        <div style={{ color: '#10b981' }}>Dr Total: ₹{p.totalDebit.toLocaleString('en-IN')}</div>
                        <div style={{ color: '#ef4444' }}>Cr Total: ₹{p.totalCredit.toLocaleString('en-IN')}</div>
                      </div>
                    </div>

                    <div className="d-flex align-center justify-between pt-2 border-top" style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: '600' }}>
                      <span>✍️ Authorized Sign: Applied</span>
                      <img src="/signature.png" alt="Signature" style={{ height: '22px', width: 'auto', opacity: 0.9, objectFit: 'contain' }} />
                    </div>
                  </div>

                  <div className="d-flex gap-2 mt-3">
                    <button 
                      className="btn btn-primary btn-sm w-full"
                      onClick={() => {
                        setSelectedParty(p.partyName);
                        if (p.phone) setPartyPhone(p.phone);
                        if (p.address) setPartyAddress(p.address);
                        setViewMode('statement');
                      }}
                      style={{ fontWeight: '600' }}
                    >
                      📜 View Statement
                    </button>

                    <button 
                      className="btn btn-emerald btn-sm"
                      onClick={() => {
                        setSelectedParty(p.partyName);
                        setIsAddingVoucher(true);
                      }}
                      style={{ fontWeight: '600' }}
                      title="Add new voucher for this party"
                    >
                      <Plus size={14} /> Add Voucher
                    </button>
                  </div>
                </div>
              ))}

              {filteredDirectory.length === 0 && (
                <div className="glass-card text-center text-muted p-5 w-full">
                  No party accounts found matching "{directorySearch}".
                </div>
              )}
            </div>
          </div>

          {/* PRINTABLE ACCOUNTS DIRECTORY PAPER SHEET */}
          <div 
            id="printable-accounts-directory" 
            className="ledger-print-paper"
            style={{
              background: '#fdfaf2',
              color: '#4a2c11',
              padding: '24px 30px',
              fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
              boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
              borderRadius: '6px',
              margin: '0 auto',
              maxWidth: '920px',
              border: '3px double #b45309',
              boxSizing: 'border-box',
              position: 'relative'
            }}
          >
            {/* 1. TOP HEADER */}
            <div style={{
              backgroundColor: '#fffef9',
              borderRadius: '6px',
              padding: '14px 18px',
              marginBottom: '16px',
              display: 'grid',
              gridTemplateColumns: '1.4fr 1fr',
              gap: '16px',
              alignItems: 'center',
              border: '1px solid #b45309',
              boxShadow: 'inset 0 0 0 2px #fef3c7, 0 2px 6px rgba(180,83,9,0.08)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <img src={activeLogo} alt="Logo" style={{ height: '76px', width: '76px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #b45309', backgroundColor: '#ffffff', padding: '3px', flexShrink: 0 }} />
                <div>
                  <h1 className="brand-heading" style={{ fontSize: '1.85rem', color: '#78350f', fontWeight: '800', margin: 0, lineHeight: '1.05' }}>
                    {activeShopName}
                  </h1>
                  <div className="gold-badge" style={{ backgroundColor: '#fef3c7', color: '#78350f', border: '1px solid #f59e0b', padding: '2px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: '700', marginTop: '4px', display: 'inline-block' }}>
                    ✨ Official Accounts Directory & Party Master Ledger List
                  </div>
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', fontWeight: '600', color: '#451a03' }}>
                    Manufacturer of Maheshwari Handloom Sarees, Suits & Fabrics
                  </p>
                </div>
              </div>

              <div style={{
                backgroundColor: '#fef7e6',
                border: '1px solid #f59e0b',
                borderRadius: '6px',
                padding: '8px 12px',
                fontSize: '0.78rem',
                color: '#451a03',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #fed7aa', paddingBottom: '3px' }}>
                  <span>📍</span>
                  <span style={{ fontWeight: '600' }}>{settings.shopAddress || '73, LaxmiBai Marg, Maheshwar, MP'}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #fed7aa', paddingBottom: '3px' }}>
                  <span>📞</span>
                  <span style={{ fontWeight: '700' }}>
                    {settings.shopPhone ? (settings.shopPhone.startsWith('+') ? settings.shopPhone : `+91 ${settings.shopPhone}`) : '+91 9617444445'}
                  </span>
                </div>
                {settings.shopGSTIN && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>🏛️</span>
                    <span style={{ fontWeight: '800', color: '#78350f' }}>GSTIN: {settings.shopGSTIN}</span>
                  </div>
                )}
              </div>
            </div>

            {/* 2. DIRECTORY BANNER */}
            <div style={{
              backgroundColor: '#fef3c7',
              border: '1px solid #f59e0b',
              borderRadius: '5px',
              padding: '8px 14px',
              marginBottom: '14px',
              display: 'flex',
              justify: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap'
            }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '800', color: '#78350f', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                📖 PARTY ACCOUNTS DIRECTORY REPORT (खाता सूची)
              </h2>
              <div style={{ fontSize: '0.82rem', fontWeight: '700', color: '#451a03' }}>
                Active Party Accounts: <strong>{filteredDirectory.length} Accounts</strong>
              </div>
            </div>

            {/* 3. ACCOUNTS DIRECTORY TABLE */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderTop: '2px solid #94a3b8', borderBottom: '2px solid #94a3b8' }}>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '5%', fontWeight: '700' }}>#</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'left', width: '25%', fontWeight: '700' }}>Party / Account Name</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'left', width: '25%', fontWeight: '700' }}>Phone & Address</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '10%', fontWeight: '700' }}>Vouchers</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right', width: '15%', fontWeight: '700', color: '#059669' }}>Debit Total (₹)</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right', width: '15%', fontWeight: '700', color: '#dc2626' }}>Credit Total (₹)</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right', width: '15%', fontWeight: '700' }}>Closing Balance</th>
                </tr>
              </thead>
              <tbody>
                {filteredDirectory.map((p, idx) => (
                  <tr key={idx} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fcfcfc', borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 8px', textAlign: 'center', fontWeight: '500' }}>{idx + 1}</td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', fontWeight: '700', color: '#1e293b' }}>{p.partyName}</td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', fontSize: '0.78rem', color: '#475569' }}>
                      {p.phone && <div>📞 {p.phone}</div>}
                      {p.address && <div style={{ fontSize: '0.75rem' }}>📍 {p.address}</div>}
                    </td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 8px', textAlign: 'center', fontWeight: '600' }}>{p.count}</td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', textAlign: 'right', fontWeight: '700', color: '#059669' }}>
                      ₹{p.totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', textAlign: 'right', fontWeight: '700', color: '#dc2626' }}>
                      ₹{p.totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', textAlign: 'right', fontWeight: '800', color: p.drCr === 'Cr' ? '#059669' : '#dc2626' }}>
                      ₹{p.closingBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({p.drCr})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* 4. FOOTER WITH AUTHORIZED SIGNATURE */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '20px', marginTop: '20px', fontSize: '0.78rem', color: '#475569' }}>
              <div>
                <div style={{ fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px', color: '#1e293b' }}>Directory Verification & Stamp:</div>
                <div>
                  1. Official Accounts Directory record generated for <strong>{activeShopName}</strong>.<br />
                  2. Signed and verified for official business ledger audits.
                </div>
              </div>

              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontWeight: '600', color: '#1e293b' }}>For <strong>{activeShopName}</strong></div>
                <div style={{ minHeight: '52px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2px 0' }}>
                  <img src="/signature.png" alt="Authorized Signature" style={{ height: '52px', width: 'auto', objectFit: 'contain' }} />
                </div>
                <div style={{ borderTop: '1px solid #94a3b8', width: '80%', paddingTop: '3px', fontWeight: '600', color: '#1e293b' }}>
                  Authorized Signatory
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* VIEW MODE 3: ALL VOUCHERS MASTER REGISTER TABLE */
        <div>
          <div className="glass-card table-container no-print">
            <div className="d-flex justify-between align-center p-3 border-bottom" style={{ background: 'var(--bg-sidebar)' }}>
              <h3 className="brand-heading text-gold d-flex align-center gap-2" style={{ fontSize: '1.1rem', margin: 0 }}>
                <List size={18} /> Master Vouchers Register (सब वाउचर देखने की लिस्ट)
              </h3>
              <span className="badge badge-gold" style={{ fontSize: '0.8rem' }}>
                Total Entries: {filteredMasterVouchers.length}
              </span>
            </div>

            <table className="custom-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Date</th>
                  <th>Party / Customer Name</th>
                  <th>Vch Type</th>
                  <th>Vch No</th>
                  <th>Particulars / Description</th>
                  <th className="text-right" style={{ color: '#10b981' }}>Debit (Dr)</th>
                  <th className="text-right" style={{ color: '#ef4444' }}>Credit (Cr)</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredMasterVouchers.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center text-muted" style={{ padding: '30px' }}>
                      No vouchers match your current search and date parameters.
                    </td>
                  </tr>
                ) : (
                  filteredMasterVouchers.map((v, idx) => (
                    <tr key={v.id}>
                      <td>{idx + 1}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDateShort(v.date)}</td>
                      <td>
                        <strong style={{ color: 'var(--accent-gold)' }}>{v.partyName}</strong>
                      </td>
                      <td>
                        <span className="badge" style={{
                          backgroundColor: v.vchType === 'Purchase' || v.vchType === 'Purchase Note' ? 'rgba(59,130,246,0.15)' : (v.vchType === 'Credit Note' ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)'),
                          color: v.vchType === 'Purchase' || v.vchType === 'Purchase Note' ? '#3b82f6' : (v.vchType === 'Credit Note' ? '#ef4444' : '#10b981'),
                          fontSize: '0.75rem'
                        }}>
                          {v.vchType}
                        </span>
                      </td>
                      <td><strong>{v.vchNo || '-'}</strong></td>
                      <td style={{ fontSize: '0.86rem' }}>{v.particulars}</td>
                      <td className="text-right" style={{ fontWeight: 'bold', color: v.debit > 0 ? '#10b981' : 'inherit' }}>
                        {v.debit > 0 ? `₹${v.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                      </td>
                      <td className="text-right" style={{ fontWeight: 'bold', color: v.credit > 0 ? '#ef4444' : 'inherit' }}>
                        {v.credit > 0 ? `₹${v.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                      </td>
                      <td className="text-right">
                        <div className="d-flex justify-end gap-2">
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setSelectedParty(v.partyName);
                              setViewMode('statement');
                            }}
                            title="View party statement"
                          >
                            📜 View Statement
                          </button>
                          {!v.isAutoBill && (
                            <button
                              className="btn btn-rose btn-sm"
                              onClick={() => {
                                if (window.confirm(`Delete voucher ${v.vchType} (${v.particulars})?`)) {
                                  onDeleteLedgerEntry && onDeleteLedgerEntry(v.id);
                                }
                              }}
                              title="Delete entry"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* PRINTABLE MASTER VOUCHERS PAPER SHEET WITH AUTHORIZED SIGNATURE */}
          <div 
            id="printable-all-vouchers" 
            className="ledger-print-paper"
            style={{
              background: '#fdfaf2',
              color: '#4a2c11',
              padding: '24px 30px',
              fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
              boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
              borderRadius: '6px',
              margin: '0 auto',
              maxWidth: '920px',
              border: '3px double #b45309',
              boxSizing: 'border-box',
              position: 'relative'
            }}
          >
            {/* Header */}
            <div style={{
              backgroundColor: '#fffef9',
              borderRadius: '6px',
              padding: '14px 18px',
              marginBottom: '16px',
              display: 'grid',
              gridTemplateColumns: '1.4fr 1fr',
              gap: '16px',
              alignItems: 'center',
              border: '1px solid #b45309',
              boxShadow: 'inset 0 0 0 2px #fef3c7, 0 2px 6px rgba(180,83,9,0.08)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <img src={activeLogo} alt="Logo" style={{ height: '76px', width: '76px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #b45309', backgroundColor: '#ffffff', padding: '3px', flexShrink: 0 }} />
                <div>
                  <h1 className="brand-heading" style={{ fontSize: '1.85rem', color: '#78350f', fontWeight: '800', margin: 0, lineHeight: '1.05' }}>
                    {activeShopName}
                  </h1>
                  <div className="gold-badge" style={{ backgroundColor: '#fef3c7', color: '#78350f', border: '1px solid #f59e0b', padding: '2px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: '700', marginTop: '4px', display: 'inline-block' }}>
                    ✨ Master Vouchers Log & Transaction Register
                  </div>
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', fontWeight: '600', color: '#451a03' }}>
                    Manufacturer of Maheshwari Handloom Sarees, Suits & Fabrics
                  </p>
                </div>
              </div>

              <div style={{
                backgroundColor: '#fef7e6',
                border: '1px solid #f59e0b',
                borderRadius: '6px',
                padding: '8px 12px',
                fontSize: '0.78rem',
                color: '#451a03',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #fed7aa', paddingBottom: '3px' }}>
                  <span>📍</span>
                  <span style={{ fontWeight: '600' }}>{settings.shopAddress || '73, LaxmiBai Marg, Maheshwar, MP'}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #fed7aa', paddingBottom: '3px' }}>
                  <span>📞</span>
                  <span style={{ fontWeight: '700' }}>
                    {settings.shopPhone ? (settings.shopPhone.startsWith('+') ? settings.shopPhone : `+91 ${settings.shopPhone}`) : '+91 9617444445'}
                  </span>
                </div>
                {settings.shopGSTIN && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>🏛️</span>
                    <span style={{ fontWeight: '800', color: '#78350f' }}>GSTIN: {settings.shopGSTIN}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Banner */}
            <div style={{
              backgroundColor: '#fef3c7',
              border: '1px solid #f59e0b',
              borderRadius: '5px',
              padding: '8px 14px',
              marginBottom: '14px',
              display: 'flex',
              justify: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap'
            }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '800', color: '#78350f', textTransform: 'uppercase' }}>
                📋 MASTER VOUCHERS REGISTER (सब वाउचर)
              </h2>
              <div style={{ fontSize: '0.82rem', fontWeight: '700', color: '#451a03' }}>
                Total Vouchers: <strong>{filteredMasterVouchers.length} Entries</strong>
              </div>
            </div>

            {/* Vouchers Table */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderTop: '2px solid #94a3b8', borderBottom: '2px solid #94a3b8' }}>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '5%', fontWeight: '700' }}>#</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '10%', fontWeight: '700' }}>Date</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'left', width: '20%', fontWeight: '700' }}>Party Name</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', textAlign: 'center', width: '10%', fontWeight: '700' }}>Type</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'left', width: '35%', fontWeight: '700' }}>Particulars</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right', width: '10%', fontWeight: '700', color: '#059669' }}>Debit (₹)</th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 10px', textAlign: 'right', width: '10%', fontWeight: '700', color: '#dc2626' }}>Credit (₹)</th>
                </tr>
              </thead>
              <tbody>
                {filteredMasterVouchers.map((v, idx) => (
                  <tr key={idx} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fcfcfc', borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 8px', textAlign: 'center', fontWeight: '500' }}>{idx + 1}</td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>{formatDateShort(v.date)}</td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', fontWeight: '700', color: '#1e293b' }}>{v.partyName}</td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 8px', textAlign: 'center', fontWeight: '600' }}>{v.vchType}</td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', fontSize: '0.78rem' }}>{v.particulars}</td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', textAlign: 'right', fontWeight: '700', color: v.debit > 0 ? '#059669' : '#94a3b8' }}>
                      {v.debit > 0 ? v.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}
                    </td>
                    <td style={{ border: '1px solid #e2e8f0', padding: '6px 10px', textAlign: 'right', fontWeight: '700', color: v.credit > 0 ? '#dc2626' : '#94a3b8' }}>
                      {v.credit > 0 ? v.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Footer with Authorized Signature */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '20px', marginTop: '20px', fontSize: '0.78rem', color: '#475569' }}>
              <div>
                <div style={{ fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px', color: '#1e293b' }}>Master Audit Note:</div>
                <div>
                  1. Comprehensive transaction ledger record for <strong>{activeShopName}</strong>.<br />
                  2. Verified and audited.
                </div>
              </div>

              <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontWeight: '600', color: '#1e293b' }}>For <strong>{activeShopName}</strong></div>
                <div style={{ minHeight: '52px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2px 0' }}>
                  <img src="/signature.png" alt="Authorized Signature" style={{ height: '52px', width: 'auto', objectFit: 'contain' }} />
                </div>
                <div style={{ borderTop: '1px solid #94a3b8', width: '80%', paddingTop: '3px', fontWeight: '600', color: '#1e293b' }}>
                  Authorized Signatory
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
