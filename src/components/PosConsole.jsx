import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, RotateCcw, Save, Printer, Search, PlusCircle, Edit, X, Sparkles, Filter, Check, MapPin, Building, UserCheck, Plus, Phone, User, FileText, CheckCircle2 } from 'lucide-react';
import { formatCurrency, calculateTotals } from '../utils';
import { CATEGORIES } from '../constants';

export default function PosConsole({
  inventory = [],
  invoices = [],
  allInvoices = [],
  ledgerEntries = [],
  currentInvoice = null,
  settings = {},
  systemMode = 'reoti',
  onSaveInvoice,
  onClearInvoice,
  onUpdateCurrentInvoice,
  onSaveLedgerEntry,
  onDeleteLedgerEntry,
  onUpdateSettings,
  onDeleteProduct,
  onUpdateProduct,
  hasGST = true
}) {
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedCatalogCat, setSelectedCatalogCat] = useState('All');

  // Advance Payment Modal states
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [advanceModalTab, setAdvanceModalTab] = useState('add'); // 'add' | 'history'
  const [editingAdvanceEntry, setEditingAdvanceEntry] = useState(null);
  const [advanceForm, setAdvanceForm] = useState({
    date: new Date().toISOString().split('T')[0],
    amount: '',
    paymentMode: 'UPI',
    remarks: 'Advance Payment for Weaver Stock',
    vchNo: ''
  });

  // Destructure invoice fields from parent-controlled object
  const {
    invoiceNo = '',
    date = '',
    isCreditNote = false,
    isPurchaseNote = false,
    originalInvoiceNo = '',
    originalInvoiceDate = '',
    reasonForCN = 'Sales Return',
    customerName = '',
    customerPhone = '',
    customerEmail = '',
    customerAddress = '',
    customerGSTIN = '',
    items = [],
    courierCharges = 0,
    paymentMode = 'Cash',
    paymentStatus = 'Paid',
    paidAmount = null,
    advanceAdjusted = 0,
    remarks = '',
    isInterState = false,
    cgstOverride = null,
    sgstOverride = null,
    igstOverride = null
  } = currentInvoice || {};

  const effectiveIsPurchaseNote = systemMode === 'ambekar_pn' || isPurchaseNote;

  // Compute live calculations
  const totals = useMemo(() => {
    return calculateTotals(items, isInterState, courierCharges, hasGST);
  }, [items, isInterState, courierCharges, hasGST]);

  // Tax calculations based on overall selected invoiceGstRate (hardcoded to 5%)
  const invoiceGstRate = 5;
  const computedCGST = !hasGST || isInterState ? 0 : parseFloat((totals.taxableValue * 0.025).toFixed(2));
  const computedSGST = !hasGST || isInterState ? 0 : parseFloat((totals.taxableValue * 0.025).toFixed(2));
  const computedIGST = !hasGST || !isInterState ? 0 : parseFloat((totals.taxableValue * 0.05).toFixed(2));

  const displayCGST = cgstOverride !== null && cgstOverride !== undefined
    ? cgstOverride
    : (computedCGST === 0 ? '' : computedCGST);

  const displaySGST = sgstOverride !== null && sgstOverride !== undefined
    ? sgstOverride
    : (computedSGST === 0 ? '' : computedSGST);

  const displayIGST = igstOverride !== null && igstOverride !== undefined
    ? igstOverride
    : (computedIGST === 0 ? '' : computedIGST);

  const finalCGST = isInterState ? 0 : (parseFloat(displayCGST) || 0);
  const finalSGST = isInterState ? 0 : (parseFloat(displaySGST) || 0);
  const finalIGST = isInterState ? (parseFloat(displayIGST) || 0) : 0;

  const finalPreRound = totals.taxableValue + (isInterState ? finalIGST : (finalCGST + finalSGST)) + (parseFloat(courierCharges) || 0);
  const grandTotal = Math.round(finalPreRound);
  const roundOff = grandTotal - finalPreRound;
  const totalQty = items.reduce((sum, item) => sum + (parseFloat(item.qty) || 0), 0);

  // Advance adjustment & Net payable computation
  const adjAdvance = parseFloat(advanceAdjusted) || 0;
  const netPayable = Math.max(0, grandTotal - adjAdvance);

  // Udhar / Partial payment computation
  const actualPaidAmount = paymentStatus === 'Paid'
    ? (paidAmount !== null && paidAmount !== undefined && paidAmount !== '' ? parseFloat(paidAmount) : netPayable)
    : (paymentStatus === 'Unpaid' ? 0 : (paidAmount !== null && paidAmount !== undefined && paidAmount !== '' ? parseFloat(paidAmount) : 0));

  const dueAmount = Math.max(0, netPayable - actualPaidAmount);
  const excessPaid = Math.max(0, actualPaidAmount - netPayable);

  // Helper to generate a unique key for each customer profile & address
  // Ensures multiple addresses for the same party name are preserved and manageable
  const getCustomerProfileKey = (name, address, phone) => {
    const cleanName = (name || '').trim().toLowerCase();
    const cleanAddr = (address || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const cleanPhone = (phone || '').trim().replace(/\s+/g, '');
    if (cleanName && cleanAddr) {
      return `${cleanName}:::${cleanAddr}`;
    }
    if (cleanName && cleanPhone) {
      return `${cleanName}:::phone_${cleanPhone}`;
    }
    if (cleanName) {
      return `${cleanName}:::no_address`;
    }
    return `phone:::${cleanPhone}`;
  };

  // Deleted Customer Profiles (keys of removed parties/addresses)
  const [deletedCustomerProfiles, setDeletedCustomerProfiles] = useState(() => {
    try {
      const stored = localStorage.getItem('rh_deleted_customer_profiles');
      const fromLocal = stored ? JSON.parse(stored) : [];
      const fromSettings = Array.isArray(settings?.deletedCustomerProfiles) ? settings.deletedCustomerProfiles : [];
      return new Set([...fromLocal, ...fromSettings].map(s => (s || '').trim().toLowerCase()));
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    if (Array.isArray(settings?.deletedCustomerProfiles)) {
      setDeletedCustomerProfiles(prev => {
        let changed = false;
        const next = new Set(prev);
        settings.deletedCustomerProfiles.forEach(key => {
          const clean = (key || '').trim().toLowerCase();
          if (clean && !next.has(clean)) {
            next.add(clean);
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }
  }, [settings?.deletedCustomerProfiles]);

  // Custom / Edited Customer & Party profiles
  const [customCustomerProfiles, setCustomCustomerProfiles] = useState(() => {
    try {
      const stored = localStorage.getItem('rh_custom_customer_profiles');
      const fromLocal = stored ? JSON.parse(stored) : [];
      const fromSettings = Array.isArray(settings?.customCustomerProfiles) ? settings.customCustomerProfiles : [];
      const map = new Map();
      [...fromLocal, ...fromSettings].forEach(p => {
        if (p && (p.customerName || p.customerPhone)) {
          const k = getCustomerProfileKey(p.customerName, p.customerAddress, p.customerPhone);
          map.set(k, { ...p, key: k, id: p.id || `cust_${Date.now()}_${Math.random().toString(36).substr(2, 6)}` });
        }
      });
      return Array.from(map.values());
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (Array.isArray(settings?.customCustomerProfiles)) {
      setCustomCustomerProfiles(prev => {
        const map = new Map();
        prev.forEach(p => {
          if (p?.customerName || p?.customerPhone) {
            const k = getCustomerProfileKey(p.customerName, p.customerAddress, p.customerPhone);
            map.set(k, p);
          }
        });
        settings.customCustomerProfiles.forEach(p => {
          if (p?.customerName || p?.customerPhone) {
            const k = getCustomerProfileKey(p.customerName, p.customerAddress, p.customerPhone);
            map.set(k, p);
          }
        });
        return Array.from(map.values());
      });
    }
  }, [settings?.customCustomerProfiles]);

  // Extract unique saved customer profiles from custom entries, all invoices & ledger entries
  // Supports multiple addresses for the same customer name ("same name ke address change wale")
  const savedCustomers = useMemo(() => {
    const customerMap = new Map();

    const addCustomerProfile = (name, phone, email, address, gstin, isCustom = false, id = null, branchTag = '') => {
      const cleanName = (name || '').trim();
      const cleanPhone = (phone || '').trim();
      const cleanAddress = (address || '').trim();
      const cleanEmail = (email || '').trim();
      const cleanGSTIN = (gstin || '').trim();

      if (!cleanName && !cleanPhone) return;

      const profileKey = getCustomerProfileKey(cleanName, cleanAddress, cleanPhone);

      // Check if user permanently deleted this address / profile
      if (deletedCustomerProfiles.has(profileKey.toLowerCase()) && !isCustom) {
        return;
      }

      if (!customerMap.has(profileKey)) {
        customerMap.set(profileKey, {
          id: id || `cust_${Math.random().toString(36).substr(2, 8)}`,
          key: profileKey,
          customerName: cleanName,
          customerPhone: cleanPhone,
          customerEmail: cleanEmail,
          customerAddress: cleanAddress,
          customerGSTIN: cleanGSTIN,
          branchTag: branchTag || '',
          isCustom
        });
      } else {
        const existing = customerMap.get(profileKey);
        customerMap.set(profileKey, {
          ...existing,
          customerName: existing.customerName || cleanName,
          customerPhone: existing.customerPhone || cleanPhone,
          customerEmail: existing.customerEmail || cleanEmail,
          customerAddress: existing.customerAddress || cleanAddress,
          customerGSTIN: existing.customerGSTIN || cleanGSTIN,
          branchTag: existing.branchTag || branchTag || '',
          isCustom: existing.isCustom || isCustom
        });
      }
    };

    // 1. Add explicitly created/edited custom customer profiles (Highest priority)
    (customCustomerProfiles || []).forEach(p => {
      addCustomerProfile(
        p.customerName,
        p.customerPhone,
        p.customerEmail,
        p.customerAddress,
        p.customerGSTIN,
        true,
        p.id,
        p.branchTag
      );
    });

    // 2. Add from invoices in reverse order (newest invoices first)
    const sourceInvoices = (allInvoices && allInvoices.length > 0) ? allInvoices : invoices;
    const invReversed = [...(sourceInvoices || [])].reverse();
    invReversed.forEach(inv => {
      addCustomerProfile(
        inv.customerName,
        inv.customerPhone,
        inv.customerEmail,
        inv.customerAddress,
        inv.customerGSTIN
      );
    });

    // 3. Add from ledger entries
    (ledgerEntries || []).forEach(ent => {
      addCustomerProfile(
        ent.partyName || ent.customerName,
        ent.customerPhone || ent.phone,
        ent.customerEmail || ent.email,
        ent.customerAddress || ent.address,
        ent.customerGSTIN || ent.gstin
      );
    });

    return Array.from(customerMap.values());
  }, [invoices, allInvoices, ledgerEntries, customCustomerProfiles, deletedCustomerProfiles]);

  // Compute live ledger balance / available advance for current customer/supplier
  const partyBalanceInfo = useMemo(() => {
    if (!customerName || !customerName.trim()) {
      return { totalDebit: 0, totalCredit: 0, advanceBalance: 0, pendingDue: 0, entries: [] };
    }

    const partyNorm = customerName.trim().toLowerCase();
    let totalDebit = 0;
    let totalCredit = 0;
    const entries = [];

    // Filter relevant invoices for current store family (excluding current invoice if editing)
    const rawSource = (allInvoices && allInvoices.length > 0) ? allInvoices : invoices;
    const sourceInvoices = (rawSource || []).filter(inv => {
      const m = inv.storeMode || systemMode;
      if (systemMode === 'reoti' || systemMode === 'reoti_cn') {
        return m === 'reoti' || m === 'reoti_cn' || (inv.invoiceNo && (inv.invoiceNo.startsWith('RH-') || inv.invoiceNo.startsWith('RH-CN-')));
      }
      return m === systemMode;
    });
    sourceInvoices.forEach(inv => {
      if (inv.invoiceNo === invoiceNo) return; // exclude current invoice being edited
      if (inv.customerName && inv.customerName.trim().toLowerCase() === partyNorm) {
        const isCN = inv.isCreditNote || inv.storeMode === 'reoti_cn' || (inv.invoiceNo && inv.invoiceNo.includes('CN'));
        const isPN = inv.isPurchaseNote || inv.storeMode === 'ambekar_pn' || (inv.invoiceNo && inv.invoiceNo.includes('PN'));
        
        const total = parseFloat(inv.grandTotal) || 0;
        const paidVal = inv.paidAmount !== undefined && inv.paidAmount !== null ? parseFloat(inv.paidAmount) : (inv.paymentStatus === 'Unpaid' ? 0 : total);

        if (isPN) {
          // In Purchase Note: Goods purchased = Credit to supplier, Payments made = Debit to supplier
          totalCredit += total;
          totalDebit += paidVal;
        } else if (isCN) {
          // Credit Note reduces customer receivable (Credit to customer)
          totalCredit += total;
        } else {
          // Sales: Goods sold = Debit to customer, Payments received = Credit to customer
          totalDebit += total;
          totalCredit += paidVal;
        }
      }
    });

    // Ledger entries for this party
    (ledgerEntries || []).forEach(ent => {
      if (ent.partyName && ent.partyName.trim().toLowerCase() === partyNorm) {
        const deb = parseFloat(ent.debit) || 0;
        const cred = parseFloat(ent.credit) || 0;
        totalDebit += deb;
        totalCredit += cred;
        entries.push(ent);
      }
    });

    let advanceBalance = 0;
    let pendingDue = 0;

    if (isPurchaseNote) {
      if (totalDebit > totalCredit) {
        advanceBalance = totalDebit - totalCredit;
      } else {
        pendingDue = totalCredit - totalDebit;
      }
    } else {
      if (totalCredit > totalDebit) {
        advanceBalance = totalCredit - totalDebit;
      } else {
        pendingDue = totalDebit - totalCredit;
      }
    }

    return {
      totalDebit,
      totalCredit,
      advanceBalance: Math.round(advanceBalance * 100) / 100,
      pendingDue: Math.round(pendingDue * 100) / 100,
      entries
    };
  }, [customerName, invoices, allInvoices, ledgerEntries, invoiceNo, isPurchaseNote, systemMode]);

  const handleSelectSavedCustomer = (cust) => {
    if (!cust) return;
    let updatedInvoice = {
      ...currentInvoice,
      customerName: cust.customerName || '',
      customerPhone: cust.customerPhone || '',
      customerEmail: cust.customerEmail || '',
      customerAddress: cust.customerAddress || '',
      customerGSTIN: cust.customerGSTIN || ''
    };

    if (cust.customerGSTIN) {
      const cleanGSTIN = cust.customerGSTIN.trim().toUpperCase();
      const shopStateCode = settings?.shopGSTIN?.substring(0, 2) || '23';
      if (cleanGSTIN.length >= 2) {
        const custStateCode = cleanGSTIN.substring(0, 2);
        updatedInvoice.isInterState = (custStateCode !== shopStateCode);
      }
    }

    onUpdateCurrentInvoice(updatedInvoice);
  };

  // Form input update handler
  const handleInputChange = (field, value) => {
    let updatedInvoice = {
      ...currentInvoice,
      [field]: value
    };

    // Auto-fill existing customer details if Customer Name matches a saved record with a single address
    if (field === 'customerName') {
      const valTrim = value.trim().toLowerCase();
      if (valTrim.length >= 2) {
        const exactMatches = savedCustomers.filter(
          c => c.customerName && c.customerName.trim().toLowerCase() === valTrim
        );
        // Only auto-fill address if there is exactly one profile for this name.
        // If there are multiple addresses for this same name ("same name ke address change wale"),
        // we do NOT auto-overwrite so the user can choose from the interactive dropdown.
        if (exactMatches.length === 1) {
          const match = exactMatches[0];
          updatedInvoice = {
            ...updatedInvoice,
            customerPhone: match.customerPhone || updatedInvoice.customerPhone,
            customerEmail: match.customerEmail || updatedInvoice.customerEmail,
            customerAddress: match.customerAddress || updatedInvoice.customerAddress,
            customerGSTIN: match.customerGSTIN || updatedInvoice.customerGSTIN
          };
        }
      }
    }

    // Auto-fill existing customer details if Customer Phone matches a saved record
    if (field === 'customerPhone') {
      const cleanPhone = value.trim();
      if (cleanPhone.length >= 4) {
        const match = savedCustomers.find(
          c => c.customerPhone && c.customerPhone.trim() === cleanPhone
        );
        if (match) {
          updatedInvoice = {
            ...updatedInvoice,
            customerName: match.customerName || updatedInvoice.customerName,
            customerEmail: match.customerEmail || updatedInvoice.customerEmail,
            customerAddress: match.customerAddress || updatedInvoice.customerAddress,
            customerGSTIN: match.customerGSTIN || updatedInvoice.customerGSTIN
          };
        }
      }
    }

    // Auto-detect inter-state tax type if Customer GSTIN changes or gets auto-filled
    const activeGSTIN = (field === 'customerGSTIN' ? value : (updatedInvoice.customerGSTIN || '')).trim().toUpperCase();
    if (activeGSTIN.length >= 2) {
      const shopStateCode = settings?.shopGSTIN?.substring(0, 2) || '23';
      const custStateCode = activeGSTIN.substring(0, 2);
      updatedInvoice.isInterState = (custStateCode !== shopStateCode);
    } else if (field === 'customerGSTIN') {
      updatedInvoice.isInterState = false;
    }
    
    onUpdateCurrentInvoice(updatedInvoice);
  };

  const handlePaymentStatusChange = (status) => {
    let newPaid = paidAmount;
    if (status === 'Paid') {
      newPaid = netPayable;
    } else if (status === 'Unpaid') {
      newPaid = 0;
    } else if (status === 'Partial') {
      if (newPaid === netPayable || newPaid === null || newPaid === undefined || newPaid === 0 || newPaid === '0') {
        newPaid = '';
      }
    }

    onUpdateCurrentInvoice({
      ...currentInvoice,
      paymentStatus: status,
      paidAmount: newPaid
    });
  };

  const handlePaidAmountChange = (val) => {
    let newStatus = paymentStatus;
    if (val === '' || val === null || val === undefined) {
      newStatus = 'Partial';
    } else {
      const num = parseFloat(val);
      if (!isNaN(num)) {
        if (num >= netPayable) {
          newStatus = 'Paid';
        } else if (num <= 0) {
          newStatus = 'Unpaid';
        } else {
          newStatus = 'Partial';
        }
      }
    }

    onUpdateCurrentInvoice({
      ...currentInvoice,
      paidAmount: val,
      paymentStatus: newStatus
    });
  };

  // Advance adjustment handlers - free manual entry
  const handleAdvanceAdjustChange = (val) => {
    const rawVal = val === '' ? 0 : parseFloat(val) || 0;
    const newNetPayable = Math.max(0, grandTotal - rawVal);

    let newPaid = paidAmount;
    if (paymentStatus === 'Paid') {
      newPaid = newNetPayable;
    }

    onUpdateCurrentInvoice({
      ...currentInvoice,
      advanceAdjusted: val,
      paidAmount: newPaid
    });
  };

  const handleClearAdvance = () => {
    onUpdateCurrentInvoice({
      ...currentInvoice,
      advanceAdjusted: 0,
      paidAmount: paymentStatus === 'Paid' ? grandTotal : paidAmount
    });
  };

  // Save Advance Voucher directly to Ledger
  const handleSaveAdvanceVoucher = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const partyNameTrim = (customerName || '').trim();
    if (!partyNameTrim) {
      alert("Please enter / select a Supplier / Weaver name first.");
      return;
    }

    const amt = parseFloat(advanceForm.amount);
    if (isNaN(amt) || amt <= 0) {
      alert("Please enter a valid advance payment amount (₹).");
      return;
    }

    const entryToSave = {
      id: editingAdvanceEntry ? editingAdvanceEntry.id : `ledg_adv_${Date.now()}`,
      partyName: partyNameTrim,
      date: advanceForm.date || new Date().toISOString().split('T')[0],
      vchType: 'Payment',
      vchNo: advanceForm.vchNo || (isPurchaseNote ? 'ADV-PAY' : 'ADV-REC'),
      particulars: advanceForm.remarks ? `${advanceForm.remarks} (${advanceForm.paymentMode})` : `Advance Payment (${advanceForm.paymentMode})`,
      drCr: isPurchaseNote ? 'Dr' : 'Cr',
      debit: isPurchaseNote ? amt : 0,
      credit: isPurchaseNote ? 0 : amt,
      phone: customerPhone || '',
      address: customerAddress || ''
    };

    if (onSaveLedgerEntry) {
      onSaveLedgerEntry(entryToSave);
    }

    setIsAdvanceModalOpen(false);
    setEditingAdvanceEntry(null);
    setAdvanceForm({
      date: new Date().toISOString().split('T')[0],
      amount: '',
      paymentMode: 'UPI',
      remarks: isPurchaseNote ? 'Advance Payment for Weaver Stock' : 'Advance from Customer',
      vchNo: ''
    });
  };

  const handleEditAdvanceEntry = (entry) => {
    setEditingAdvanceEntry(entry);
    const amt = isPurchaseNote ? (entry.debit || 0) : (entry.credit || 0);
    setAdvanceForm({
      date: entry.date || new Date().toISOString().split('T')[0],
      amount: amt > 0 ? amt : '',
      paymentMode: entry.particulars && entry.particulars.includes('Cash') ? 'Cash' : (entry.particulars && entry.particulars.includes('Bank') ? 'Bank Transfer' : 'UPI'),
      remarks: entry.particulars || '',
      vchNo: entry.vchNo || ''
    });
    setAdvanceModalTab('add');
  };

  const handleDeleteAdvanceEntry = (id) => {
    if (window.confirm("Are you sure you want to delete this advance payment voucher?")) {
      if (onDeleteLedgerEntry) {
        onDeleteLedgerEntry(id);
      }
    }
  };

  // Set of deleted item suggestion names (in lower-case for case-insensitive matching)
  const [deletedItemSuggestions, setDeletedItemSuggestions] = useState(() => {
    try {
      const stored = localStorage.getItem('rh_deleted_item_suggestions');
      const fromLocal = stored ? JSON.parse(stored) : [];
      const fromSettings = Array.isArray(settings?.deletedItemSuggestions) ? settings.deletedItemSuggestions : [];
      const combined = new Set([
        ...fromLocal.map(s => String(s).trim().toLowerCase()),
        ...fromSettings.map(s => String(s).trim().toLowerCase())
      ]);
      return combined;
    } catch {
      return new Set();
    }
  });

  // Keep state in sync if settings changes from backend
  useEffect(() => {
    if (Array.isArray(settings?.deletedItemSuggestions)) {
      setDeletedItemSuggestions(prev => {
        let changed = false;
        const next = new Set(prev);
        settings.deletedItemSuggestions.forEach(s => {
          const lower = String(s).trim().toLowerCase();
          if (lower && !next.has(lower)) {
            next.add(lower);
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }
  }, [settings?.deletedItemSuggestions]);

  // Manage Names Modal state
  const [isManageNamesModalOpen, setIsManageNamesModalOpen] = useState(false);
  const [manageNamesSearch, setManageNamesSearch] = useState('');
  const [manageNamesTab, setManageNamesTab] = useState('active'); // 'active' | 'deleted'

  // Editing Suggestion Modal state
  const [editingSuggestion, setEditingSuggestion] = useState(null); // null or { originalName, name, rate, meter, hsn, unit }

  // Custom / Edited item suggestions list
  const [customItemSuggestions, setCustomItemSuggestions] = useState(() => {
    try {
      const stored = localStorage.getItem('rh_custom_item_suggestions');
      const fromLocal = stored ? JSON.parse(stored) : [];
      const fromSettings = Array.isArray(settings?.customItemSuggestions) ? settings.customItemSuggestions : [];
      const map = new Map();
      [...fromLocal, ...fromSettings].forEach(item => {
        if (item && item.name && item.name.trim()) {
          map.set(item.name.trim().toLowerCase(), item);
        }
      });
      return Array.from(map.values());
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (Array.isArray(settings?.customItemSuggestions)) {
      setCustomItemSuggestions(prev => {
        const map = new Map();
        prev.forEach(item => {
          if (item?.name) map.set(item.name.trim().toLowerCase(), item);
        });
        settings.customItemSuggestions.forEach(item => {
          if (item?.name) map.set(item.name.trim().toLowerCase(), item);
        });
        return Array.from(map.values());
      });
    }
  }, [settings?.customItemSuggestions]);

  // Active custom dropdown tracking
  const [activeItemDropdownIndex, setActiveItemDropdownIndex] = useState(null);
  const [dropdownPosition, setDropdownPosition] = useState(null);
  const itemInputRefs = useRef({});
  const dropdownRef = useRef(null);

  const updateDropdownPos = (index) => {
    const input = itemInputRefs.current[index];
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 260 && rect.top > 260;
    
    setDropdownPosition({
      top: openUpward ? Math.max(10, rect.top - 260) : rect.bottom + 4,
      left: Math.max(10, Math.min(rect.left, window.innerWidth - 380)),
      width: Math.max(rect.width, 360),
      openUpward
    });
  };

  useEffect(() => {
    const handleScrollOrResize = () => {
      if (activeItemDropdownIndex !== null) {
        updateDropdownPos(activeItemDropdownIndex);
      }
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [activeItemDropdownIndex]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        dropdownRef.current && 
        !dropdownRef.current.contains(e.target) &&
        !Object.values(itemInputRefs.current).some(input => input && input.contains(e.target))
      ) {
        setActiveItemDropdownIndex(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Customer & Party dropdown and modal states
  const [isCustDropdownOpen, setIsCustDropdownOpen] = useState(false);
  const [custDropdownPosition, setCustDropdownPosition] = useState(null);
  const custInputRef = useRef(null);
  const custDropdownRef = useRef(null);

  const updateCustDropdownPos = () => {
    const input = custInputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 320 && rect.top > 320;

    setCustDropdownPosition({
      top: openUpward ? Math.max(10, rect.top - 320) : rect.bottom + 4,
      left: Math.max(10, Math.min(rect.left, window.innerWidth - 440)),
      width: Math.max(rect.width, 420),
      openUpward
    });
  };

  useEffect(() => {
    const handleScrollOrResize = () => {
      if (isCustDropdownOpen) {
        updateCustDropdownPos();
      }
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isCustDropdownOpen]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        custDropdownRef.current &&
        !custDropdownRef.current.contains(e.target) &&
        custInputRef.current &&
        !custInputRef.current.contains(e.target)
      ) {
        setIsCustDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Manage Parties Modal state
  const [isManagePartiesModalOpen, setIsManagePartiesModalOpen] = useState(false);
  const [managePartiesSearch, setManagePartiesSearch] = useState('');
  const [managePartiesTab, setManagePartiesTab] = useState('active'); // 'active' | 'deleted'

  // Add / Edit Party Modal state: null or { isEdit, originalKey, id, customerName, customerAddress, customerPhone, customerEmail, customerGSTIN, branchTag }
  const [partyModalData, setPartyModalData] = useState(null);

  // Customer / Party Action Handlers
  const handleSaveCustomerProfile = (profileData) => {
    if (!profileData || (!profileData.customerName?.trim() && !profileData.customerPhone?.trim())) {
      alert("Please provide at least a Party Name or Phone Number.");
      return;
    }

    const cleanName = (profileData.customerName || '').trim();
    const cleanAddress = (profileData.customerAddress || '').trim();
    const cleanPhone = (profileData.customerPhone || '').trim();
    const cleanEmail = (profileData.customerEmail || '').trim();
    const cleanGSTIN = (profileData.customerGSTIN || '').trim().toUpperCase();
    const cleanBranchTag = (profileData.branchTag || '').trim();

    const newKey = getCustomerProfileKey(cleanName, cleanAddress, cleanPhone);
    const newId = profileData.id || `cust_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

    const savedProfile = {
      id: newId,
      key: newKey,
      customerName: cleanName,
      customerAddress: cleanAddress,
      customerPhone: cleanPhone,
      customerEmail: cleanEmail,
      customerGSTIN: cleanGSTIN,
      branchTag: cleanBranchTag,
      isCustom: true,
      updatedAt: new Date().toISOString()
    };

    let updatedDeletedList = Array.isArray(settings?.deletedCustomerProfiles)
      ? [...settings.deletedCustomerProfiles]
      : Array.from(deletedCustomerProfiles);

    if (profileData.originalKey && profileData.originalKey.toLowerCase() !== newKey.toLowerCase()) {
      const origLower = profileData.originalKey.toLowerCase();
      if (!updatedDeletedList.includes(origLower)) {
        updatedDeletedList.push(origLower);
      }
      setDeletedCustomerProfiles(prev => new Set([...prev, origLower]));
    }

    updatedDeletedList = updatedDeletedList.filter(k => (k || '').toLowerCase() !== newKey.toLowerCase());
    setDeletedCustomerProfiles(prev => {
      const next = new Set(prev);
      next.delete(newKey.toLowerCase());
      return next;
    });

    setCustomCustomerProfiles(prev => {
      const next = prev.filter(p => {
        if (profileData.id && p.id === profileData.id) return false;
        if (profileData.originalKey && p.key === profileData.originalKey) return false;
        if (p.key === newKey) return false;
        return true;
      });
      next.unshift(savedProfile);
      try {
        localStorage.setItem('rh_custom_customer_profiles', JSON.stringify(next));
        localStorage.setItem('rh_deleted_customer_profiles', JSON.stringify(updatedDeletedList));
      } catch (e) {
        console.error('Error persisting custom customer profiles:', e);
      }
      return next;
    });

    const updatedSettings = {
      ...settings,
      customCustomerProfiles: [
        ...(settings?.customCustomerProfiles || []).filter(p => p.key !== newKey && p.key !== profileData.originalKey),
        savedProfile
      ],
      deletedCustomerProfiles: updatedDeletedList
    };

    if (typeof onUpdateSettings === 'function') {
      onUpdateSettings(updatedSettings);
    }

    fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, settings: updatedSettings })
    }).catch(err => console.error('Failed to sync settings:', err));

    // Update active invoice if this was for the currently selected customer
    if (
      !currentInvoice?.customerName ||
      currentInvoice.customerName.trim().toLowerCase() === cleanName.toLowerCase() ||
      (profileData.originalKey && currentInvoice.customerName.trim().toLowerCase() === (profileData.customerName || '').trim().toLowerCase())
    ) {
      handleSelectSavedCustomer(savedProfile);
    }

    setPartyModalData(null);
  };

  const handleDeleteCustomerProfile = (profile) => {
    if (!profile) return;
    const profileKey = profile.key || getCustomerProfileKey(profile.customerName, profile.customerAddress, profile.customerPhone);
    const cleanLower = profileKey.toLowerCase();

    if (!window.confirm(`Are you sure you want to delete "${profile.customerName}" (${profile.customerAddress || 'Address'}) from saved suggestions? (हटाएं)`)) {
      return;
    }

    setDeletedCustomerProfiles(prev => {
      const next = new Set(prev);
      next.add(cleanLower);
      try {
        localStorage.setItem('rh_deleted_customer_profiles', JSON.stringify(Array.from(next)));
      } catch (e) {}
      return next;
    });

    setCustomCustomerProfiles(prev => {
      const next = prev.filter(p => p.key !== profileKey && p.id !== profile.id);
      try {
        localStorage.setItem('rh_custom_customer_profiles', JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    const currentDeleted = Array.isArray(settings?.deletedCustomerProfiles)
      ? settings.deletedCustomerProfiles
      : [];
    const updatedDeletedList = currentDeleted.includes(cleanLower) ? currentDeleted : [...currentDeleted, cleanLower];
    const updatedCustom = Array.isArray(settings?.customCustomerProfiles)
      ? settings.customCustomerProfiles.filter(p => p.key !== profileKey && p.id !== profile.id)
      : [];

    const updatedSettings = {
      ...settings,
      deletedCustomerProfiles: updatedDeletedList,
      customCustomerProfiles: updatedCustom
    };

    if (typeof onUpdateSettings === 'function') {
      onUpdateSettings(updatedSettings);
    }

    fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, settings: updatedSettings })
    }).catch(err => console.error('Failed to sync settings:', err));
  };

  const handleRestoreCustomerProfile = (profileKey) => {
    if (!profileKey) return;
    const cleanLower = profileKey.toLowerCase();

    setDeletedCustomerProfiles(prev => {
      const next = new Set(prev);
      next.delete(cleanLower);
      try {
        localStorage.setItem('rh_deleted_customer_profiles', JSON.stringify(Array.from(next)));
      } catch (e) {}
      return next;
    });

    const currentDeleted = Array.isArray(settings?.deletedCustomerProfiles)
      ? settings.deletedCustomerProfiles
      : [];
    const updatedDeletedList = currentDeleted.filter(k => (k || '').toLowerCase() !== cleanLower);
    const updatedSettings = {
      ...settings,
      deletedCustomerProfiles: updatedDeletedList
    };

    if (typeof onUpdateSettings === 'function') {
      onUpdateSettings(updatedSettings);
    }

    fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, settings: updatedSettings })
    }).catch(err => console.error('Failed to sync settings:', err));
  };

  const handleQuickSaveCurrentAddress = () => {
    if (!customerName || !customerName.trim()) {
      alert("Please enter a Customer / Party Name first.");
      return;
    }
    if (!customerAddress || !customerAddress.trim()) {
      alert("Please enter a Billing Address to save.");
      return;
    }

    handleSaveCustomerProfile({
      customerName,
      customerAddress,
      customerPhone,
      customerEmail,
      customerGSTIN,
      branchTag: ''
    });
    alert(`✅ Address saved for "${customerName.trim()}"! (नया पता सुरक्षित हो गया है)`);
  };

  // Extract all raw unique item suggestions from custom suggestions, inventory & past invoices
  const allRawItemSuggestions = useMemo(() => {
    const map = new Map();

    // 1. Priority: Custom/Edited suggestions
    (customItemSuggestions || []).forEach(p => {
      if (p.name && p.name.trim()) {
        const cleanName = p.name.trim();
        const key = cleanName.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            name: cleanName,
            rate: (p.rate !== undefined && p.rate !== null && p.rate !== '') ? p.rate : '',
            meter: (p.meter !== undefined && p.meter !== null && p.meter !== '') ? p.meter : '6.20',
            hsn: p.hsn || '5208',
            unit: p.unit || 'Pcs',
            sku: p.sku || 'CUSTOM'
          });
        }
      }
    });

    // 2. Inventory products
    (inventory || []).forEach(p => {
      if (p.name && p.name.trim()) {
        const cleanName = p.name.trim();
        const key = cleanName.toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            name: cleanName,
            rate: (p.rate !== undefined && p.rate !== null && p.rate !== '') ? p.rate : '',
            meter: (p.meter !== undefined && p.meter !== null && p.meter !== '') ? p.meter : '6.20',
            hsn: p.hsn || '5208',
            unit: p.unit || 'Pcs',
            sku: p.sku || 'CUSTOM'
          });
        }
      }
    });

    // 3. Past Invoices items
    const sourceInvoices = (allInvoices && allInvoices.length > 0) ? allInvoices : invoices;
    (sourceInvoices || []).forEach(inv => {
      (inv.items || []).forEach(it => {
        if (it.name && it.name.trim()) {
          const cleanName = it.name.trim();
          const key = cleanName.toLowerCase();
          if (!map.has(key)) {
            map.set(key, {
              name: cleanName,
              rate: (it.rate !== undefined && it.rate !== null && it.rate !== '') ? it.rate : '',
              meter: (it.meter !== undefined && it.meter !== null && it.meter !== '') ? it.meter : '6.20',
              hsn: it.hsn || '5208',
              unit: it.unit || 'Pcs',
              sku: it.sku || 'CUSTOM'
            });
          }
        }
      });
    });

    return Array.from(map.values());
  }, [customItemSuggestions, inventory, invoices, allInvoices]);

  // Active suggestions with deleted / typo names filtered out
  const itemSuggestions = useMemo(() => {
    return allRawItemSuggestions.filter(s => !deletedItemSuggestions.has(s.name.trim().toLowerCase()));
  }, [allRawItemSuggestions, deletedItemSuggestions]);

  // Permanent Delete Suggestion
  const handleDeleteSuggestion = (nameToDelete) => {
    if (!nameToDelete || !nameToDelete.trim()) return;
    const clean = nameToDelete.trim();
    const cleanLower = clean.toLowerCase();

    setDeletedItemSuggestions(prev => {
      const next = new Set(prev);
      next.add(cleanLower);
      try {
        localStorage.setItem('rh_deleted_item_suggestions', JSON.stringify(Array.from(next)));
      } catch (e) {
        console.error('Error saving deleted item suggestions:', e);
      }
      return next;
    });

    const currentDeleted = Array.isArray(settings?.deletedItemSuggestions) 
      ? settings.deletedItemSuggestions 
      : [];
    if (!currentDeleted.includes(clean)) {
      const updatedDeletedList = [...currentDeleted, clean];
      const updatedSettings = {
        ...settings,
        deletedItemSuggestions: updatedDeletedList
      };
      if (typeof onUpdateSettings === 'function') {
        onUpdateSettings(updatedSettings);
      }
      fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: systemMode, settings: updatedSettings })
      }).catch(err => console.error('Failed to sync settings:', err));
    }

    if (typeof onDeleteProduct === 'function' && Array.isArray(inventory)) {
      const prod = inventory.find(p => p.name && p.name.trim().toLowerCase() === cleanLower);
      if (prod) {
        onDeleteProduct(prod.id);
      }
    }
  };

  // Restore Suggestion
  const handleRestoreSuggestion = (nameToRestore) => {
    if (!nameToRestore) return;
    const cleanLower = nameToRestore.trim().toLowerCase();

    setDeletedItemSuggestions(prev => {
      const next = new Set(prev);
      next.delete(cleanLower);
      try {
        localStorage.setItem('rh_deleted_item_suggestions', JSON.stringify(Array.from(next)));
      } catch (e) {}
      return next;
    });

    const currentDeleted = Array.isArray(settings?.deletedItemSuggestions) 
      ? settings.deletedItemSuggestions 
      : [];
    const updated = currentDeleted.filter(s => s.trim().toLowerCase() !== cleanLower);
    const updatedSettings = {
      ...settings,
      deletedItemSuggestions: updated
    };
    if (typeof onUpdateSettings === 'function') {
      onUpdateSettings(updatedSettings);
    }
    fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, settings: updatedSettings })
    }).catch(err => console.error('Failed to sync settings:', err));
  };

  const handleSelectItemSuggestion = (index, suggestion) => {
    const updatedItems = [...items];
    const prevItem = updatedItems[index] || {};
    updatedItems[index] = {
      ...prevItem,
      name: suggestion.name,
      rate: (suggestion.rate !== undefined && suggestion.rate !== null && suggestion.rate !== '') 
        ? suggestion.rate 
        : prevItem.rate,
      meter: (suggestion.meter !== undefined && suggestion.meter !== null && suggestion.meter !== '') 
        ? suggestion.meter 
        : (prevItem.meter || '6.20'),
      hsn: suggestion.hsn || prevItem.hsn || '5208',
      unit: suggestion.unit || prevItem.unit || 'Pcs',
      sku: suggestion.sku || prevItem.sku || 'CUSTOM',
    };
    onUpdateCurrentInvoice({ ...currentInvoice, items: updatedItems });
    setActiveItemDropdownIndex(null);
  };

  // Save edited suggestion (updates name, rate, meter, hsn and replaces old typo name)
  const handleSaveEditedSuggestion = (e) => {
    if (e) e.preventDefault();
    if (!editingSuggestion || !editingSuggestion.name || !editingSuggestion.name.trim()) return;

    const oldName = (editingSuggestion.originalName || '').trim();
    const oldKey = oldName.toLowerCase();
    const newName = editingSuggestion.name.trim();
    const newKey = newName.toLowerCase();

    // 1. If name was modified, hide the old misspelled name permanently
    if (oldKey && oldKey !== newKey) {
      setDeletedItemSuggestions(prev => {
        const next = new Set(prev);
        next.add(oldKey);
        try {
          localStorage.setItem('rh_deleted_item_suggestions', JSON.stringify(Array.from(next)));
        } catch (err) {}
        return next;
      });
    }

    // Un-delete newKey if it was previously marked deleted
    setDeletedItemSuggestions(prev => {
      if (prev.has(newKey)) {
        const next = new Set(prev);
        next.delete(newKey);
        try {
          localStorage.setItem('rh_deleted_item_suggestions', JSON.stringify(Array.from(next)));
        } catch (err) {}
        return next;
      }
      return prev;
    });

    // 2. Add / Update in customItemSuggestions
    const newSuggestionObj = {
      name: newName,
      rate: editingSuggestion.rate !== '' ? editingSuggestion.rate : '',
      meter: editingSuggestion.meter || '6.20',
      hsn: editingSuggestion.hsn || '5208',
      unit: editingSuggestion.unit || 'Pcs',
      sku: 'CUSTOM'
    };

    setCustomItemSuggestions(prev => {
      const filtered = prev.filter(p => p.name.trim().toLowerCase() !== oldKey && p.name.trim().toLowerCase() !== newKey);
      const updated = [newSuggestionObj, ...filtered];
      try {
        localStorage.setItem('rh_custom_item_suggestions', JSON.stringify(updated));
      } catch (err) {}
      return updated;
    });

    // 3. Persist to settings & backend database
    const currentDeleted = Array.isArray(settings?.deletedItemSuggestions) 
      ? settings.deletedItemSuggestions 
      : [];
    let updatedDeleted = currentDeleted;
    if (oldKey && oldKey !== newKey && !currentDeleted.map(x => x.toLowerCase()).includes(oldKey)) {
      updatedDeleted = [...currentDeleted, oldName];
    }
    updatedDeleted = updatedDeleted.filter(x => x.toLowerCase() !== newKey);

    const currentCustom = Array.isArray(settings?.customItemSuggestions)
      ? settings.customItemSuggestions
      : [];
    const updatedCustom = [
      newSuggestionObj,
      ...currentCustom.filter(p => p.name.trim().toLowerCase() !== oldKey && p.name.trim().toLowerCase() !== newKey)
    ];

    const updatedSettings = {
      ...settings,
      deletedItemSuggestions: updatedDeleted,
      customItemSuggestions: updatedCustom
    };

    if (typeof onUpdateSettings === 'function') {
      onUpdateSettings(updatedSettings);
    }
    fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, settings: updatedSettings })
    }).catch(err => console.error('Failed to sync settings:', err));

    // 4. If product exists in catalog inventory, update its name and specs in inventory
    if (typeof onUpdateProduct === 'function' && Array.isArray(inventory)) {
      const prod = inventory.find(p => p.name && p.name.trim().toLowerCase() === oldKey);
      if (prod) {
        onUpdateProduct(prod.id, {
          name: newName,
          rate: editingSuggestion.rate !== '' ? editingSuggestion.rate : prod.rate,
          meter: editingSuggestion.meter || prod.meter,
          hsn: editingSuggestion.hsn || prod.hsn
        });
      }
    }

    // 5. If the current active row has the old name, update it to the new corrected name
    if (activeItemDropdownIndex !== null && items[activeItemDropdownIndex]) {
      const currentRow = items[activeItemDropdownIndex];
      if (!currentRow.name || currentRow.name.trim().toLowerCase() === oldKey) {
        const updatedItems = [...items];
        updatedItems[activeItemDropdownIndex] = {
          ...currentRow,
          name: newName,
          rate: editingSuggestion.rate !== '' ? editingSuggestion.rate : currentRow.rate,
          meter: editingSuggestion.meter || currentRow.meter,
          hsn: editingSuggestion.hsn || currentRow.hsn
        };
        onUpdateCurrentInvoice({ ...currentInvoice, items: updatedItems });
      }
    }

    setEditingSuggestion(null);
  };

  // Item row operations
  const handleItemRowChange = (index, field, value) => {
    const updatedItems = [...items];
    if (field === 'name') {
      updatedItems[index] = {
        ...updatedItems[index],
        name: value
      };
    } else if (field === 'total') {
      const newTotal = value === '' ? '' : parseFloat(value);
      if (newTotal === '' || isNaN(newTotal)) {
        updatedItems[index] = {
          ...updatedItems[index],
          rate: ''
        };
      } else {
        const qty = parseFloat(updatedItems[index].qty) || 1;
        const calculatedRate = newTotal / qty;
        updatedItems[index] = {
          ...updatedItems[index],
          rate: parseFloat(calculatedRate.toFixed(4))
        };
      }
    } else {
      updatedItems[index] = {
        ...updatedItems[index],
        [field]: field === 'qty' || field === 'rate' || field === 'meter'
          ? (value === '' ? '' : value)
          : value
      };
    }
    onUpdateCurrentInvoice({ ...currentInvoice, items: updatedItems });
  };

  const handleRemoveItem = (index) => {
    const updatedItems = items.filter((_, idx) => idx !== index);
    onUpdateCurrentInvoice({ ...currentInvoice, items: updatedItems });
  };

  const handleAddItemFromCatalog = (product) => {
    const existingIndex = items.findIndex(item => item.productId === product.id);
    
    if (existingIndex > -1) {
      // Increment quantity if already exists
      const updatedItems = [...items];
      updatedItems[existingIndex] = {
        ...updatedItems[existingIndex],
        qty: (parseFloat(updatedItems[existingIndex].qty) || 0) + 1
      };
      onUpdateCurrentInvoice({ ...currentInvoice, items: updatedItems });
    } else {
      // Add new row representation
      const newItem = {
        productId: product.id,
        name: product.name,
        sku: product.sku,
        hsn: product.hsn || '5208',
        meter: product.meter !== undefined && product.meter !== null ? product.meter : '6.20',
        qty: '',
        unit: product.unit || 'Pcs',
        rate: product.rate,
        gstRate: product.gstRate || 0
      };
      onUpdateCurrentInvoice({ ...currentInvoice, items: [...items, newItem] });
    }
  };

  const handleAddCustomItem = () => {
    const newItem = {
      productId: `custom-${Date.now()}`,
      name: '',
      sku: 'CUSTOM',
      hsn: '5208',
      meter: '6.20',
      qty: '',
      unit: 'Pcs',
      rate: '',
      gstRate: 5
    };
    onUpdateCurrentInvoice({ ...currentInvoice, items: [...items, newItem] });
  };

  // Submit complete invoice / credit note
  const handleCommit = (e, shouldPrint) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!invoiceNo || !invoiceNo.trim()) {
      alert("Please enter a valid Invoice Number.");
      return;
    }
    if (isCreditNote && (!originalInvoiceNo || !originalInvoiceNo.trim())) {
      alert("Please enter the Original Tax Invoice Number for this Credit Note.");
      return;
    }
    if (items.length === 0) {
      alert("No products have been added. Please select items from the stock catalogue card shelf.");
      return;
    }
    
    const derivedStatus = dueAmount === 0 ? 'Paid' : (actualPaidAmount > 0 ? 'Partial' : 'Unpaid');

    // Save invoice payload containing computed values for persistence
    const invoicePayload = {
      ...currentInvoice,
      isCreditNote: isCreditNote,
      originalInvoiceNo: originalInvoiceNo,
      originalInvoiceDate: originalInvoiceDate,
      reasonForCN: reasonForCN,
      invoiceGstRate, // Save the selected overall invoice GST rate
      items: totals.items.map(item => ({
        ...item,
        name: item.name?.trim() ? item.name : (isCreditNote ? 'Returned Fabric / Item' : 'Custom Fabric / Item')
      })),
      subtotal: totals.subtotal,
      totalDiscount: totals.totalDiscount,
      taxableValue: totals.taxableValue,
      totalCGST: finalCGST,
      totalSGST: finalSGST,
      totalIGST: finalIGST,
      totalGST: finalCGST + finalSGST + finalIGST,
      courierCharges: parseFloat(courierCharges) || 0,
      roundOff: roundOff,
      grandTotal: grandTotal,
      advanceAdjusted: parseFloat(advanceAdjusted) || 0,
      netPayable: netPayable,
      paidAmount: actualPaidAmount,
      dueAmount: dueAmount,
      paymentStatus: derivedStatus,
      gstBreakdown: totals.gstBreakdown,
      isInterState: totals.isInterState
    };

    onSaveInvoice(invoicePayload, shouldPrint);
  };

  // Filter products in side-panel
  const filteredCatalog = inventory.filter(product => {
    const matchSearch = product.name.toLowerCase().includes(catalogSearch.toLowerCase()) ||
                        product.sku.toLowerCase().includes(catalogSearch.toLowerCase());
    const matchCat = selectedCatalogCat === 'All' || product.category === selectedCatalogCat;
    return matchSearch && matchCat;
  });

  return (
    <div 
      className="pos-split-container d-flex gap-5 flex-wrap w-full animate-fade-in" 
      style={{ alignItems: 'stretch' }}
      autoComplete="off"
      data-lpignore="true"
      data-form-type="other"
    >
      
      {/* 2/3 LEFT PANEL: Invoice Builder Grid */}
      <div className="d-flex flex-column gap-5" style={{ flex: '1 1 65%', minWidth: '320px' }}>
        
        {/* Customer / Supplier Profiles Panel */}
        <div className="glass-card d-flex flex-column gap-4" style={isCreditNote ? { border: '1px solid rgba(239,68,68,0.3)' } : (isPurchaseNote ? { border: '1px solid rgba(139,92,246,0.3)' } : {})}>
          <div className="d-flex justify-between align-center border-bottom pb-2">
            <h3 className="brand-heading text-gold" style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px', color: isCreditNote ? '#f87171' : (isPurchaseNote ? '#a855f7' : 'var(--text-gold)') }}>
              <span style={{ display: 'inline-flex', padding: '6px', borderRadius: '50%', backgroundColor: isCreditNote ? 'rgba(239,68,68,0.15)' : (isPurchaseNote ? 'rgba(139,92,246,0.15)' : 'var(--accent-gold-glow)') }}>
                {isCreditNote ? '📑' : (isPurchaseNote ? '📦' : '👤')}
              </span>
              {isPurchaseNote ? 'Purchase Note & Supplier Details' : (isCreditNote ? 'Credit Note & Customer Details' : 'Invoice & Customer Info')}
            </h3>
            <div className="d-flex gap-2 align-center flex-wrap">
              {isCreditNote && (
                <span className="badge" style={{ backgroundColor: 'rgba(239, 68, 68, 0.2)', color: '#ef4444', fontWeight: 'bold' }}>
                  GST CREDIT NOTE VOUCHER
                </span>
              )}
              {isPurchaseNote && (
                <span className="badge" style={{ backgroundColor: 'rgba(139, 92, 246, 0.2)', color: '#a855f7', fontWeight: 'bold' }}>
                  PURCHASE NOTE (INWARD STOCK)
                </span>
              )}

              {/* Customer & Party Management Header Action Buttons */}
              <button 
                type="button" 
                className="btn btn-secondary btn-sm"
                onClick={() => setIsManagePartiesModalOpen(true)}
                title="Manage customer profiles, saved addresses, edit or delete wrong addresses (ग्राहक व पते प्रबंधित करें)"
                style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                <UserCheck size={14} className="text-amber-400" />
                Manage Parties / पते ({savedCustomers.length})
              </button>

              <button 
                type="button" 
                className="btn btn-secondary btn-sm"
                onClick={() => setPartyModalData({
                  isEdit: false,
                  customerName: customerName || '',
                  customerAddress: customerAddress || '',
                  customerPhone: customerPhone || '',
                  customerEmail: customerEmail || '',
                  customerGSTIN: customerGSTIN || '',
                  branchTag: ''
                })}
                title="Add new customer / supplier party and address (नया पार्टी व पता जोड़ें)"
                style={{ display: 'flex', alignItems: 'center', gap: '5px', borderColor: '#10b981', color: '#10b981' }}
              >
                <Plus size={14} />
                + Add Party (+ पार्टी)
              </button>

              {/* Prominent Top Action Buttons */}
              <button
                type="button"
                onClick={(e) => handleCommit(e, false)}
                className={`btn btn-sm ${isCreditNote ? 'btn-rose' : (isPurchaseNote ? 'btn-primary' : 'btn-emerald')}`}
                style={{ fontWeight: '700', padding: '7px 14px', backgroundColor: isCreditNote ? '#dc2626' : (isPurchaseNote ? '#8b5cf6' : undefined), borderColor: isPurchaseNote ? '#8b5cf6' : undefined }}
                title="Save Bill to Database"
              >
                <Save size={16} /> {isPurchaseNote ? 'Save Purchase Note' : (isCreditNote ? 'Save Credit Note' : '💾 Save Bill (बिल सेव करें)')}
              </button>

              <button
                type="button"
                className={`btn btn-sm ${isCreditNote ? 'btn-rose' : (isPurchaseNote ? 'btn-primary' : 'btn-primary')}`}
                onClick={(e) => handleCommit(e, true)}
                style={{ fontWeight: '700', padding: '7px 14px', backgroundColor: isCreditNote ? '#b91c1c' : (isPurchaseNote ? '#7c3aed' : undefined), borderColor: isCreditNote ? '#b91c1c' : (isPurchaseNote ? '#7c3aed' : undefined) }}
                title="Save Bill & Print Receipt"
              >
                <Printer size={16} /> {isPurchaseNote ? 'Save & Print PN' : (isCreditNote ? 'Save & Print CN' : '🖨️ Save & Print')}
              </button>
            </div>
          </div>


          {/* Number & Dates Grid */}
          <div className={`grid-${isCreditNote ? '2' : '2'}`} style={{ gap: '15px' }}>
            <div>
              <label htmlFor="invoiceNoInput" style={{ fontWeight: '600', color: isCreditNote ? '#f87171' : (isPurchaseNote ? '#a855f7' : 'var(--text-gold)') }}>
                {isPurchaseNote ? 'Purchase Note Number' : (isCreditNote ? 'Credit Note Number' : 'Invoice Number')}
              </label>
              <input
                id="invoiceNoInput"
                name="bill_no_code"
                type="text"
                value={invoiceNo}
                onChange={(e) => handleInputChange('invoiceNo', e.target.value)}
                placeholder={isPurchaseNote ? "e.g. AH-PN-2026-0001" : (isCreditNote ? "e.g. RH-CN-2026-0001" : "e.g. RH-2026-0001")}
                autoComplete="off"
                data-lpignore="true"
                data-form-type="other"
                spellCheck="false"
                required
              />
            </div>
            <div>
              <label htmlFor="invoiceDateInput" style={{ fontWeight: '600', color: isCreditNote ? '#f87171' : (isPurchaseNote ? '#a855f7' : 'var(--text-gold)') }}>
                {isPurchaseNote ? 'Purchase Date' : (isCreditNote ? 'Credit Note Date' : 'Invoice Date')}
              </label>
              <input
                id="invoiceDateInput"
                type="date"
                value={date}
                onChange={(e) => handleInputChange('date', e.target.value)}
                required
              />
            </div>
          </div>

          {/* Original Invoice Reference Row for Credit Notes */}
          {isCreditNote && (
            <div className="grid-3 border-bottom pb-4" style={{ gap: '15px', backgroundColor: 'rgba(239, 68, 68, 0.03)', padding: '12px', borderRadius: '8px', border: '1px dashed rgba(239, 68, 68, 0.3)' }}>
              <div>
                <label htmlFor="origInvoiceNo" style={{ fontWeight: '600', color: '#ef4444' }}>
                  Original Tax Invoice No. *
                </label>
                <input
                  id="origInvoiceNo"
                  name="orig_bill_no"
                  type="text"
                  list="reoti-orig-invoices"
                  value={originalInvoiceNo}
                  onChange={(e) => {
                    const val = e.target.value;
                    const reotiBills = (allInvoices && allInvoices.length > 0 ? allInvoices : invoices).filter(
                      inv => !inv.isCreditNote && !(inv.invoiceNo && inv.invoiceNo.includes('CN')) && (inv.storeMode === 'reoti' || (inv.invoiceNo && inv.invoiceNo.startsWith('RH-')))
                    );
                    const matched = reotiBills.find(inv => inv.invoiceNo && inv.invoiceNo.trim().toUpperCase() === val.trim().toUpperCase());
                    if (matched) {
                      onUpdateCurrentInvoice({
                        ...currentInvoice,
                        originalInvoiceNo: matched.invoiceNo,
                        originalInvoiceDate: currentInvoice.originalInvoiceDate || matched.date || '',
                        customerName: currentInvoice.customerName || matched.customerName || '',
                        customerPhone: currentInvoice.customerPhone || matched.customerPhone || '',
                        customerEmail: currentInvoice.customerEmail || matched.customerEmail || '',
                        customerAddress: currentInvoice.customerAddress || matched.customerAddress || '',
                        customerGSTIN: currentInvoice.customerGSTIN || matched.customerGSTIN || ''
                      });
                    } else {
                      handleInputChange('originalInvoiceNo', val);
                    }
                  }}
                  placeholder="e.g. RH-2026-0303"
                  autoComplete="off"
                  data-lpignore="true"
                  data-form-type="other"
                  spellCheck="false"
                  required={isCreditNote}
                />
                <datalist id="reoti-orig-invoices">
                  {(allInvoices && allInvoices.length > 0 ? allInvoices : invoices)
                    .filter(inv => !inv.isCreditNote && !(inv.invoiceNo && inv.invoiceNo.includes('CN')) && (inv.storeMode === 'reoti' || (inv.invoiceNo && inv.invoiceNo.startsWith('RH-'))))
                    .map(inv => (
                      <option key={inv.invoiceNo} value={inv.invoiceNo}>
                        {inv.customerName ? `${inv.customerName} (${inv.date || ''})` : inv.date}
                      </option>
                    ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="origInvoiceDate" style={{ fontWeight: '600', color: '#ef4444' }}>
                  Original Invoice Date
                </label>
                <input
                  id="origInvoiceDate"
                  type="date"
                  value={originalInvoiceDate}
                  onChange={(e) => handleInputChange('originalInvoiceDate', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="reasonCN" style={{ fontWeight: '600', color: '#ef4444' }}>
                  Reason for Credit Note *
                </label>
                <select
                  id="reasonCN"
                  value={reasonForCN}
                  onChange={(e) => handleInputChange('reasonForCN', e.target.value)}
                >
                  <option value="Sales Return">🔄 Sales Return / Goods Return</option>
                  <option value="Goods Damaged / Defective">⚠️ Goods Damaged / Defective</option>
                  <option value="Rate / Price Difference">💲 Rate / Price Difference</option>
                  <option value="Quantity Discount">🏷️ Quantity Discount / Scheme</option>
                  <option value="Order Cancellation">❌ Order Cancellation</option>
                  <option value="Other">📝 Other Adjustment</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid-3">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label htmlFor="rh_party_query_no_autofill" style={{ margin: 0 }}>
                  {isPurchaseNote ? 'Supplier / Weaver Name' : 'Customer Name'}
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setIsManagePartiesModalOpen(true)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#d4af37',
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      padding: 0
                    }}
                    title="Manage saved party names and addresses (ग्राहक व पते)"
                  >
                    <UserCheck size={12} /> Manage ({savedCustomers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPartyModalData({
                      isEdit: false,
                      customerName: customerName || '',
                      customerAddress: customerAddress || '',
                      customerPhone: customerPhone || '',
                      customerEmail: customerEmail || '',
                      customerGSTIN: customerGSTIN || '',
                      branchTag: ''
                    })}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#10b981',
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '2px',
                      padding: 0
                    }}
                    title="Add new party & address (+ पार्टी)"
                  >
                    <Plus size={12} /> + Add
                  </button>
                </div>
              </div>
              <input
                ref={custInputRef}
                id="rh_party_query_no_autofill"
                name="rh_party_query_no_autofill"
                type="text"
                readOnly
                onMouseDown={(e) => {
                  e.target.readOnly = false;
                }}
                onTouchStart={(e) => {
                  e.target.readOnly = false;
                }}
                onKeyDown={(e) => {
                  e.target.readOnly = false;
                }}
                onFocus={(e) => {
                  e.target.readOnly = false;
                  setIsCustDropdownOpen(true);
                  updateCustDropdownPos();
                }}
                onBlur={(e) => {
                  e.target.readOnly = true;
                }}
                onClick={(e) => {
                  e.target.readOnly = false;
                  setIsCustDropdownOpen(true);
                  updateCustDropdownPos();
                }}
                onChange={(e) => {
                  handleInputChange('customerName', e.target.value);
                  setIsCustDropdownOpen(true);
                  updateCustDropdownPos();
                }}
                value={customerName}
                placeholder={isPurchaseNote ? "Weaver / Vendor Name" : "Walk-in Customer / Client Name"}
                autoComplete="one-time-code"
                data-lpignore="true"
                data-form-type="other"
                data-1p-ignore="true"
                data-dashlane-ignore="true"
                data-bwignore="true"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={isCustDropdownOpen}
                aria-haspopup="listbox"
                spellCheck="false"
              />
            </div>
            <div>
              <label htmlFor="custPhone">{isPurchaseNote ? 'Supplier Phone Number' : 'Phone Number'}</label>
              <input
                id="custPhone"
                name="rh_party_mobile_no"
                type="text"
                list="saved-customer-phones-list"
                value={customerPhone}
                onChange={(e) => handleInputChange('customerPhone', e.target.value)}
                placeholder="+91 XXXXX XXXXX"
                autoComplete="one-time-code"
                data-lpignore="true"
                data-form-type="other"
                spellCheck="false"
              />
              <datalist id="saved-customer-phones-list">
                {savedCustomers.filter(c => c.customerPhone).map((c, i) => (
                  <option key={i} value={c.customerPhone}>
                    {c.customerName ? `Name: ${c.customerName}` : ''} {c.customerAddress ? `| ${c.customerAddress}` : ''}
                  </option>
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="custEmail">{isPurchaseNote ? 'Supplier Email' : 'Email Address'}</label>
              <input
                id="custEmail"
                name="rh_party_mail_id"
                type="email"
                value={customerEmail}
                onChange={(e) => handleInputChange('customerEmail', e.target.value)}
                placeholder="vendor@email.com"
                autoComplete="one-time-code"
                data-lpignore="true"
                data-form-type="other"
                spellCheck="false"
              />
            </div>
          </div>
          <div className="grid-2">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label htmlFor="custAddress" style={{ margin: 0 }}>
                  {isPurchaseNote ? 'Supplier Address' : 'Billing Address'}
                </label>
                {customerName?.trim() && customerAddress?.trim() && (
                  <button
                    type="button"
                    onClick={handleQuickSaveCurrentAddress}
                    title="Save this address for this party so it appears in suggestions (यह पता सेव करें)"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#fbbf24',
                      fontSize: '0.75rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: 0
                    }}
                  >
                    <Save size={11} /> Save Address (पता सेव करें)
                  </button>
                )}
              </div>
              <input
                id="custAddress"
                name="rh_party_delivery_addr"
                type="text"
                value={customerAddress}
                onChange={(e) => handleInputChange('customerAddress', e.target.value)}
                placeholder="Weaver Workshop / Supplier Address"
                autoComplete="one-time-code"
                data-lpignore="true"
                data-form-type="other"
                spellCheck="false"
              />
            </div>
            <div>
              <label htmlFor="custGSTIN">{isPurchaseNote ? 'Supplier GSTIN (if applicable)' : 'Customer GSTIN (if applicable)'}</label>
              <input
                id="custGSTIN"
                name="rh_party_tax_gstin"
                type="text"
                value={customerGSTIN}
                onChange={(e) => handleInputChange('customerGSTIN', e.target.value.toUpperCase())}
                placeholder="e.g. 09ABCDE1234F1Z5"
                style={{ textTransform: 'uppercase' }}
                autoComplete="one-time-code"
                data-lpignore="true"
                data-form-type="other"
                spellCheck="false"
              />
            </div>
          </div>
        </div>

        {/* Invoice Item Details Grid */}
        <div className="glass-card d-flex flex-column gap-4">
          <div className="d-flex justify-between align-center border-bottom pb-2">
            <h3 className="brand-heading text-gold" style={{ fontSize: '1.2rem' }}>Bill Details (Voucher Rows)</h3>
            <div className="d-flex gap-2">
              <button 
                type="button" 
                className="btn btn-secondary btn-sm"
                onClick={() => setIsManageNamesModalOpen(true)}
                title="Manage all saved item names, delete wrong names or restore deleted names (नाम सूची साफ करें)"
                style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                <Edit size={13} /> Manage Names ({itemSuggestions.length})
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddCustomItem}>
                <PlusCircle size={14} /> Add Custom item row
              </button>
            </div>
          </div>

          <div className="table-container" style={{ maxHeight: '310px', overflowY: 'auto' }}>
            <table className="custom-table" style={{ fontSize: '0.9rem' }}>
              <thead>
                <tr>
                  <th style={{ width: '5%', textAlign: 'center' }}>#</th>
                  <th style={{ width: '31%' }}>Item / Description</th>
                  <th style={{ width: '13%', textAlign: 'center' }}>Meter (कट/मीटर)</th>
                  <th style={{ width: '13%' }}>Rate (₹)</th>
                  <th style={{ width: '10%', textAlign: 'center' }}>Qty</th>
                  <th style={{ width: '9%' }}>Unit</th>
                  <th style={{ width: '14%', textAlign: 'right' }}>Total (₹)</th>
                  <th style={{ width: '5%', textAlign: 'center' }}></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => {
                  // Locate corresponding warehouse stock details to render alerts
                  const stockDetails = inventory.find(p => p.id === item.productId);
                  const isUnderstocked = stockDetails && stockDetails.stock < item.qty;

                  return (
                    <tr key={item.productId || index} style={isUnderstocked ? { backgroundColor: 'rgba(239, 68, 68, 0.03)' } : {}}>
                      {/* Row Numbering */}
                      <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: '6px 4px' }}>
                        <span style={{ 
                          display: 'inline-flex', 
                          alignItems: 'center', 
                          justifyContent: 'center', 
                          width: '26px', 
                          height: '26px', 
                          borderRadius: '6px', 
                          backgroundColor: 'rgba(212, 175, 55, 0.14)', 
                          border: '1px solid rgba(212, 175, 55, 0.35)', 
                          color: 'var(--gold-color, #fbbf24)', 
                          fontWeight: '800', 
                          fontSize: '0.86rem' 
                        }}>
                          {index + 1}
                        </span>
                      </td>

                      {/* Name input & HSN */}
                      <td>
                        <div className="d-flex flex-column gap-1" style={{ position: 'relative' }}>
                          <input
                            ref={(el) => { itemInputRefs.current[index] = el; }}
                            type="text"
                            value={item.name}
                            onChange={(e) => {
                              handleItemRowChange(index, 'name', e.target.value);
                              setActiveItemDropdownIndex(index);
                              updateDropdownPos(index);
                            }}
                            onFocus={() => {
                              setActiveItemDropdownIndex(index);
                              updateDropdownPos(index);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setActiveItemDropdownIndex(null);
                              }
                            }}
                            placeholder={isCreditNote ? 'Returned Fabric / Item' : 'Custom Fabric / Item'}
                            style={{ padding: '6px' }}
                            autoComplete="off"
                            spellCheck="false"
                          />
                          <div className="d-flex align-center gap-2" style={{ paddingLeft: '2px', fontSize: '0.75rem' }}>
                            <span className="text-muted">HSN:</span>
                            <input
                              type="text"
                              value={item.hsn !== undefined ? item.hsn : '5208'}
                              onChange={(e) => handleItemRowChange(index, 'hsn', e.target.value)}
                              placeholder="5208"
                              style={{ width: '85px', padding: '2px 6px', fontSize: '0.75rem' }}
                            />
                            <span className="text-muted" style={{ fontSize: '0.72rem' }}>| SKU: {item.sku || 'N/A'}</span>
                          </div>
                        </div>
                      </td>

                      {/* Meter (Cut/Length) */}
                      <td>
                        <input
                          type="number"
                          step="0.01"
                          value={item.meter !== undefined && item.meter !== null ? item.meter : '6.20'}
                          onChange={(e) => handleItemRowChange(index, 'meter', e.target.value)}
                          style={{ padding: '6px', textAlign: 'center', fontWeight: '600', color: 'var(--text-gold)' }}
                          placeholder="6.20"
                        />
                      </td>

                      {/* Rate */}
                      <td>
                        <input
                          type="number"
                          step="0.01"
                          value={item.rate === 0 || item.rate === '' || item.rate === null || item.rate === undefined ? '' : item.rate}
                          onChange={(e) => handleItemRowChange(index, 'rate', e.target.value)}
                          placeholder="Rate (₹)"
                          style={{ padding: '6px', textAlign: 'right' }}
                          required
                        />
                      </td>

                      {/* Qty */}
                      <td>
                        <div className="d-flex flex-column align-center gap-1">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            value={item.qty === 0 || item.qty === '' || item.qty === null || item.qty === undefined ? '' : item.qty}
                            onChange={(e) => handleItemRowChange(index, 'qty', e.target.value)}
                            placeholder="Qty (मात्रा)"
                            style={{ padding: '6px', textAlign: 'center' }}
                            required
                          />
                          {stockDetails && (
                            <span className={`text-muted ${isUnderstocked ? 'text-rose font-bold' : ''}`} style={{ fontSize: '0.7rem' }}>
                              Stock: {stockDetails.stock}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Unit */}
                      <td>
                        <input
                          type="text"
                          value={item.unit}
                          onChange={(e) => handleItemRowChange(index, 'unit', e.target.value)}
                          style={{ padding: '6px' }}
                        />
                      </td>

                      {/* Line total (editable input) */}
                      <td>
                        <input
                          type="number"
                          step="0.01"
                          value={totals.items[index]?.total !== undefined && totals.items[index].total !== 0 ? parseFloat((totals.items[index].total).toFixed(2)) : ''}
                          onChange={(e) => handleItemRowChange(index, 'total', e.target.value)}
                          style={{ padding: '6px', textAlign: 'right', fontWeight: '600' }}
                          required
                        />
                      </td>

                      {/* Delete */}
                      <td className="text-center">
                        <button
                          type="button"
                          className="btn btn-rose btn-sm"
                          onClick={() => handleRemoveItem(index)}
                          style={{ padding: '4px' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={8} className="text-center text-muted" style={{ padding: '24px' }}>
                      Your billing list is empty. Click items in the stock panel on the right side to add them.
                    </td>
                  </tr>
                )}
              </tbody>
              {items.length > 0 && (
                <tfoot>
                  <tr style={{ borderTop: '2px solid var(--border-color)', fontWeight: 'bold', backgroundColor: 'var(--card-bg-subtle)' }}>
                    <td colSpan={4} style={{ textAlign: 'right', padding: '10px 12px' }}>Total Quantity:</td>
                    <td style={{ textAlign: 'center', padding: '10px 12px' }}>
                      <span className="badge badge-primary" style={{ fontSize: '0.9rem', padding: '4px 10px' }}>
                        {totalQty}
                      </span>
                    </td>
                    <td></td>
                    <td style={{ textAlign: 'right', padding: '10px 12px', color: 'var(--gold-color)' }}>{formatCurrency(totals.subtotal)}</td>
                    <td></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Transaction and billing options summaries */}
        <div className="glass-card grid-2">
          {/* Comments & gateways */}
          <div className="d-flex flex-column gap-4">
            <h4 className="brand-heading text-gold" style={{ fontSize: '1.05rem' }}>Transaction Options</h4>
            
            <div className={hasGST ? "grid-3" : "grid-2"}>
              <div>
                <label htmlFor="payGate">Payment gateway</label>
                <select id="payGate" value={paymentMode} onChange={(e) => handleInputChange('paymentMode', e.target.value)}>
                  <option value="Cash">💵 Cash</option>
                  <option value="Card">💳 Debit/Credit Card</option>
                  <option value="UPI">📱 GooglePay/UPI</option>
                  <option value="Net Banking">🏦 Net Banking</option>
                  <option value="Credit">⏳ Credit (Unpaid Ledger)</option>
                </select>
              </div>

              <div>
                <label htmlFor="payStat">Payment Status</label>
                <select id="payStat" value={paymentStatus} onChange={(e) => handlePaymentStatusChange(e.target.value)}>
                  <option value="Paid">Paid</option>
                  <option value="Unpaid">Unpaid</option>
                  <option value="Partial">Partial</option>
                </select>
              </div>

              {hasGST && (
                <div>
                  <label htmlFor="taxType">GST Tax Type</label>
                  <select id="taxType" value={isInterState ? 'IGST' : 'CGST_SGST'} onChange={(e) => handleInputChange('isInterState', e.target.value === 'IGST')}>
                    <option value="CGST_SGST">Intra-State (CGST+SGST)</option>
                    <option value="IGST">Inter-State (IGST)</option>
                  </select>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="invoiceNotes">Voucher Remarks / Internal Notes</label>
              <textarea
                id="invoiceNotes"
                value={remarks}
                onChange={(e) => handleInputChange('remarks', e.target.value)}
                placeholder="Include discount details or courier parcel slips..."
                rows={2}
              />
            </div>
          </div>

          {/* Detailed Receipts Calculator Calculations */}
          <div className="d-flex flex-column gap-3 pl-3" style={{ borderLeft: '1px solid var(--border-color)' }}>
            <h4 className="brand-heading text-gold" style={{ fontSize: '1.05rem' }}>Invoice Statement Summary</h4>
            
            <div className="d-flex justify-between" style={{ fontSize: '0.9rem' }}>
              <span className="text-muted">Total Gross Amount:</span>
              <span>{formatCurrency(totals.subtotal)}</span>
            </div>
            
            <div className="d-flex justify-between" style={{ fontSize: '0.9rem' }}>
              <span className="text-muted">Total Quantity:</span>
              <span style={{ fontWeight: 500 }}>{totalQty}</span>
            </div>
            
            {hasGST && (
              <>
                <div className="d-flex justify-between" style={{ fontSize: '0.9rem' }}>
                  <span className="text-muted">Total Taxable Value (Pre-tax):</span>
                  <span style={{ fontWeight: 500 }}>{formatCurrency(totals.taxableValue)}</span>
                </div>

                {!isInterState ? (
                  <>
                    <div className="d-flex justify-between align-center" style={{ fontSize: '0.9rem' }}>
                      <span className="text-muted">CGST Subtotal (2.5%):</span>
                      <div style={{ width: '120px' }}>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="₹ CGST"
                          value={displayCGST}
                          onChange={(e) => handleInputChange('cgstOverride', e.target.value)}
                          style={{ padding: '4px 8px', fontSize: '0.85rem', textAlign: 'right' }}
                        />
                      </div>
                    </div>
                    <div className="d-flex justify-between align-center" style={{ fontSize: '0.9rem' }}>
                      <span className="text-muted">SGST Subtotal (2.5%):</span>
                      <div style={{ width: '120px' }}>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="₹ SGST"
                          value={displaySGST}
                          onChange={(e) => handleInputChange('sgstOverride', e.target.value)}
                          style={{ padding: '4px 8px', fontSize: '0.85rem', textAlign: 'right' }}
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="d-flex justify-between align-center" style={{ fontSize: '0.9rem' }}>
                    <span className="text-muted">IGST Subtotal (5%):</span>
                    <div style={{ width: '120px' }}>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="₹ IGST"
                        value={displayIGST}
                        onChange={(e) => handleInputChange('igstOverride', e.target.value)}
                        style={{ padding: '4px 8px', fontSize: '0.85rem', textAlign: 'right' }}
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {!isPurchaseNote && !isCreditNote && (
              <div className="d-flex justify-between align-center" style={{ fontSize: '0.9rem' }}>
                <span className="text-muted">Courier Charges:</span>
                <div style={{ width: '100px' }}>
                  <input
                    type="number"
                    placeholder="₹ Amount"
                    value={courierCharges === 0 || courierCharges === '0' ? '' : courierCharges}
                    onChange={(e) => handleInputChange('courierCharges', e.target.value)}
                    style={{ padding: '4px 8px', fontSize: '0.85rem', textAlign: 'right' }}
                  />
                </div>
              </div>
            )}



            {Math.abs(roundOff) > 0 && (
              <div className="d-flex justify-between text-muted" style={{ fontSize: '0.8rem' }}>
                <span>Round Off:</span>
                <span>₹{roundOff.toFixed(2)}</span>
              </div>
            )}

            <div className="d-flex justify-between border-top pt-2" style={{ fontSize: '1.2rem', fontWeight: '700' }}>
              <span className="text-gold">Grand Total:</span>
              <span>{formatCurrency(grandTotal)}</span>
            </div>

            {/* Advance Adjustment Row - Only for Purchase Note (WITHOUT GST - Ambekar Purchase Note) */}
            {systemMode === 'ambekar_pn' && (
              <div className="d-flex flex-column gap-2 p-2 rounded" style={{ backgroundColor: 'rgba(139, 92, 246, 0.08)', border: '1px solid #8b5cf6' }}>
                <div className="d-flex justify-between align-center" style={{ fontSize: '0.9rem' }}>
                  <span style={{ fontWeight: '600', color: '#8b5cf6' }}>Advance Paid / Adjusted:</span>
                  <div style={{ width: '120px' }}>
                    <input
                      type="number"
                      step="any"
                      placeholder="₹ 0"
                      value={advanceAdjusted === 0 || advanceAdjusted === '0' ? '' : advanceAdjusted}
                      onChange={(e) => handleAdvanceAdjustChange(e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '4px 8px', fontSize: '0.9rem', textAlign: 'right', fontWeight: 'bold', color: '#8b5cf6' }}
                    />
                  </div>
                </div>
                {parseFloat(advanceAdjusted) > 0 && (
                  <div className="d-flex justify-between align-center pt-1" style={{ fontSize: '0.9rem', fontWeight: '700', borderTop: '1px dashed rgba(139, 92, 246, 0.3)' }}>
                    <span>Net Payable After Advance:</span>
                    <span style={{ color: '#a855f7' }}>{formatCurrency(netPayable)}</span>
                  </div>
                )}
              </div>
            )}

            {/* Udhar / Partial Payment Row */}
            <div className="d-flex flex-column gap-2 p-2 rounded" style={{ backgroundColor: paymentStatus !== 'Paid' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(16, 185, 129, 0.05)', border: `1px solid ${paymentStatus !== 'Paid' ? '#ef4444' : '#10b981'}` }}>
              <div className="d-flex justify-between align-center" style={{ fontSize: '0.9rem' }}>
                <span style={{ fontWeight: '600' }}>Amount Paid Now:</span>
                <div style={{ width: '120px' }}>
                  <input
                    type="number"
                    step="any"
                    placeholder="₹ Paid"
                    value={paidAmount !== null && paidAmount !== undefined ? paidAmount : (paymentStatus === 'Paid' ? netPayable : (paymentStatus === 'Unpaid' ? 0 : ''))}
                    onChange={(e) => handlePaidAmountChange(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '4px 8px', fontSize: '0.9rem', textAlign: 'right', fontWeight: 'bold' }}
                  />
                </div>
              </div>

              {dueAmount > 0 && (
                <div className="d-flex justify-between align-center pt-1" style={{ fontSize: '0.95rem', fontWeight: '800', color: '#dc2626', borderTop: '1px dashed rgba(220, 38, 38, 0.3)' }}>
                  <span>Balance Due Amount:</span>
                  <span>{formatCurrency(dueAmount)}</span>
                </div>
              )}

              {excessPaid > 0 && (
                <div className="d-flex justify-between align-center pt-1" style={{ fontSize: '0.85rem', fontWeight: '700', color: '#10b981', borderTop: '1px dashed rgba(16, 185, 129, 0.3)' }}>
                  <span>✨ Excess / Advance Paid:</span>
                  <span>{formatCurrency(excessPaid)}</span>
                </div>
              )}
            </div>

            {/* Action rows */}
            <div className="d-flex gap-2 mt-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClearInvoice}
                style={{ flex: 1 }}
                title="Wipe POS Form details"
              >
                <RotateCcw size={16} /> Reset
              </button>
              <button
                type="button"
                onClick={(e) => handleCommit(e, false)}
                className={`btn ${isCreditNote ? 'btn-rose' : (isPurchaseNote ? 'btn-primary' : 'btn-emerald')}`}
                style={{ flex: 1.2, backgroundColor: isCreditNote ? '#dc2626' : (isPurchaseNote ? '#8b5cf6' : undefined), borderColor: isPurchaseNote ? '#8b5cf6' : undefined }}
                title={isPurchaseNote ? "Save purchase note ledger" : (isCreditNote ? "Save credit note ledger" : "Save bill transaction ledger")}
              >
                <Save size={16} /> {isPurchaseNote ? 'Save Purchase Note' : (isCreditNote ? 'Save Credit Note' : 'Save Invoice')}
              </button>
              <button
                type="button"
                className={`btn ${isCreditNote ? 'btn-rose' : (isPurchaseNote ? 'btn-primary' : 'btn-primary')}`}
                onClick={(e) => handleCommit(e, true)}
                style={{ flex: 1.5, backgroundColor: isCreditNote ? '#b91c1c' : (isPurchaseNote ? '#7c3aed' : undefined), borderColor: isCreditNote ? '#b91c1c' : (isPurchaseNote ? '#7c3aed' : undefined) }}
                title={isPurchaseNote ? "Save & Display Purchase Note Print dialog" : (isCreditNote ? "Save & Display Credit Note Print dialog" : "Save & Display Invoice Print dialog")}
              >
                <Printer size={16} /> {isPurchaseNote ? 'Save & Print Purchase Note' : (isCreditNote ? 'Save & Print Credit Note' : 'Save & Print')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 1/3 RIGHT PANEL: Interactive Catalogue */}
      <div className="glass-card d-flex flex-column gap-4" style={{ flex: '1 1 30%', minWidth: '220px', maxHeight: '720px', overflowY: 'auto' }}>
        <h3 className="brand-heading text-gold" style={{ fontSize: '1.2rem' }}>Product Catalogue Shelf</h3>
        
        {/* Search bar inside stock */}
        <div className="d-flex align-center" style={{ relative: 'true' }}>
          <Search size={14} className="text-muted" style={{ position: 'absolute', marginLeft: '10px' }} />
          <input
            type="text"
            placeholder="Search items..."
            value={catalogSearch}
            onChange={(e) => setCatalogSearch(e.target.value)}
            style={{ paddingLeft: '32px', fontSize: '0.85rem' }}
          />
        </div>

        {/* Categories togglers */}
        <div className="d-flex gap-1 flex-wrap">
          {['All', ...CATEGORIES].map(cat => (
            <button
              key={cat}
              type="button"
              className={`btn btn-sm ${selectedCatalogCat === cat ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setSelectedCatalogCat(cat)}
              style={{ fontSize: '0.75rem', padding: '4px 8px' }}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Clickable Items list */}
        <div className="d-flex flex-column gap-2" style={{ overflowY: 'auto' }}>
          {filteredCatalog.map(product => {
            const isOutOfStock = product.stock <= 0;
            return (
              <div
                key={product.id}
                onClick={() => !isOutOfStock && handleAddItemFromCatalog(product)}
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 12px',
                  cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                  opacity: isOutOfStock ? 0.5 : 1,
                  display: 'flex',
                  justifyContent: 'between',
                  alignItems: 'center',
                  backgroundColor: 'rgba(255, 255, 255, 0.01)',
                  transition: 'transform 0.15s ease'
                }}
                className="catalog-item-row"
              >
                <div style={{ flexGrow: 1 }}>
                  <div className="d-flex align-center gap-2">
                    <strong style={{ fontSize: '0.9rem' }}>{product.name}</strong>
                    <span className="text-gold" style={{ fontSize: '0.75rem', fontWeight: 600 }}>{product.sku}</span>
                  </div>
                  <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                    Price: {formatCurrency(product.rate)} / {product.unit} (GST {product.gstRate}%)
                  </span>
                </div>
                <div className="text-right" style={{ textAlign: 'right' }}>
                  <span className={`badge ${isOutOfStock ? 'badge-rose' : product.stock < 5 ? 'badge-rose font-bold pulse-glow' : 'badge-emerald'}`} style={{ fontSize: '0.7rem' }}>
                    {isOutOfStock ? 'Out' : `${product.stock} left`}
                  </span>
                </div>
              </div>
            );
          })}
          {filteredCatalog.length === 0 && (
            <div className="text-center text-muted" style={{ padding: '16px', fontSize: '0.85rem' }}>
              No products found in catalogue.
            </div>
          )}
        </div>
      </div>

      {/* Advance Payment Manager Modal */}
      {isAdvanceModalOpen && (
        <div className="modal-overlay" style={{ zIndex: 1000, position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }}>
          <div className="glass-card modal-content" style={{ width: '92%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto', padding: '24px', position: 'relative' }}>
            {/* Modal Header */}
            <div className="d-flex justify-between align-center border-bottom pb-3 mb-3">
              <div className="d-flex align-center gap-2">
                <span style={{ fontSize: '1.4rem' }}>💰</span>
                <div>
                  <h3 className="brand-heading text-gold" style={{ fontSize: '1.2rem', margin: 0 }}>
                    {isPurchaseNote ? 'Supplier Advance Manager' : 'Customer Advance Manager'}
                  </h3>
                  <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                    Party: <strong style={{ color: 'var(--text-gold)' }}>{customerName || 'N/A'}</strong>
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setIsAdvanceModalOpen(false);
                  setEditingAdvanceEntry(null);
                }}
                style={{ padding: '4px 8px' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Current Advance Status card */}
            <div className="d-flex justify-between align-center p-3 rounded mb-3" style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', border: '1px solid #10b981' }}>
              <div>
                <span style={{ fontSize: '0.8rem', color: '#10b981', textTransform: 'uppercase', fontWeight: 'bold' }}>Current Net Advance Balance</span>
                <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#10b981' }}>
                  {formatCurrency(partyBalanceInfo.advanceBalance)}
                </div>
              </div>
              {partyBalanceInfo.pendingDue > 0 && (
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '0.8rem', color: '#ef4444', textTransform: 'uppercase', fontWeight: 'bold' }}>Previous Pending Due</span>
                  <div style={{ fontSize: '1.2rem', fontWeight: '700', color: '#ef4444' }}>
                    {formatCurrency(partyBalanceInfo.pendingDue)}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Tabs */}
            <div className="d-flex gap-2 mb-3 border-bottom pb-2">
              <button
                type="button"
                className={`btn btn-sm ${advanceModalTab === 'add' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setAdvanceModalTab('add');
                  setEditingAdvanceEntry(null);
                }}
              >
                ➕ {editingAdvanceEntry ? 'Edit Advance Entry' : 'Add New Advance Payment'}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${advanceModalTab === 'history' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setAdvanceModalTab('history')}
              >
                📋 Payment History ({partyBalanceInfo.entries.length})
              </button>
            </div>

            {/* Tab 1: Add/Edit Advance Entry Form */}
            {advanceModalTab === 'add' && (
              <div className="d-flex flex-column gap-3">
                <div className="grid-2" style={{ gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '0.85rem', fontWeight: '600' }}>Payment Date *</label>
                    <input
                      type="date"
                      value={advanceForm.date}
                      onChange={(e) => setAdvanceForm({ ...advanceForm, date: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.85rem', fontWeight: '600' }}>Advance Amount (₹) *</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="e.g. 30000"
                      value={advanceForm.amount}
                      onChange={(e) => setAdvanceForm({ ...advanceForm, amount: e.target.value })}
                      required
                      style={{ fontSize: '1.05rem', fontWeight: 'bold' }}
                    />
                  </div>
                </div>

                <div className="grid-2" style={{ gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '0.85rem', fontWeight: '600' }}>Payment Mode</label>
                    <select
                      value={advanceForm.paymentMode}
                      onChange={(e) => setAdvanceForm({ ...advanceForm, paymentMode: e.target.value })}
                    >
                      <option value="UPI">📱 GooglePay / PhonePe / UPI</option>
                      <option value="Cash">💵 Cash</option>
                      <option value="Bank Transfer">🏦 Bank Transfer / NEFT / IMPS</option>
                      <option value="Cheque">📜 Cheque</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.85rem', fontWeight: '600' }}>Voucher / Ref No. (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. ADV-2026-01 or UPI Ref"
                      value={advanceForm.vchNo}
                      onChange={(e) => setAdvanceForm({ ...advanceForm, vchNo: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600' }}>Remarks / Note</label>
                  <input
                    type="text"
                    placeholder="e.g. Advance paid for next 50 sarees lot"
                    value={advanceForm.remarks}
                    onChange={(e) => setAdvanceForm({ ...advanceForm, remarks: e.target.value })}
                  />
                </div>

                <div className="d-flex justify-end gap-2 mt-3 pt-3 border-top">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setIsAdvanceModalOpen(false);
                      setEditingAdvanceEntry(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-emerald"
                    onClick={handleSaveAdvanceVoucher}
                    style={{ fontWeight: '700' }}
                  >
                    <Save size={16} /> {editingAdvanceEntry ? 'Update Advance Entry' : '💾 Save Advance Payment'}
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: History of Manual Payment Vouchers for this party */}
            {advanceModalTab === 'history' && (
              <div className="d-flex flex-column gap-2" style={{ maxHeight: '350px', overflowY: 'auto' }}>
                {partyBalanceInfo.entries.length > 0 ? (
                  partyBalanceInfo.entries.map((ent) => {
                    const amt = parseFloat(ent.debit || ent.credit || 0);
                    return (
                      <div
                        key={ent.id}
                        className="d-flex justify-between align-center p-2 rounded"
                        style={{ border: '1px solid var(--border-color)', backgroundColor: 'rgba(255,255,255,0.02)' }}
                      >
                        <div className="d-flex flex-column">
                          <div className="d-flex align-center gap-2">
                            <strong style={{ fontSize: '0.9rem' }}>{ent.date}</strong>
                            <span className="badge badge-gold" style={{ fontSize: '0.7rem' }}>{ent.vchType || 'Payment'}</span>
                            {ent.vchNo && <span className="text-muted" style={{ fontSize: '0.75rem' }}>#{ent.vchNo}</span>}
                          </div>
                          <span className="text-muted" style={{ fontSize: '0.8rem' }}>{ent.particulars}</span>
                        </div>

                        <div className="d-flex align-center gap-3">
                          <strong style={{ fontSize: '1rem', color: '#10b981' }}>{formatCurrency(amt)}</strong>
                          <div className="d-flex gap-1">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleEditAdvanceEntry(ent)}
                              title="Edit Entry"
                              style={{ padding: '3px 6px' }}
                            >
                              <Edit size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-rose btn-sm"
                              onClick={() => handleDeleteAdvanceEntry(ent.id)}
                              title="Delete Entry"
                              style={{ padding: '3px 6px' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center text-muted p-4">
                    No manual advance / payment ledger entries recorded yet for this supplier.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Customer & Party Suggestions Autocomplete Dropdown */}
      {typeof document !== 'undefined' && isCustDropdownOpen && custDropdownPosition && (() => {
        const query = (customerName || '').trim().toLowerCase();
        const matches = savedCustomers.filter(c => {
          if (!query) return true;
          return (
            (c.customerName && c.customerName.toLowerCase().includes(query)) ||
            (c.customerPhone && c.customerPhone.includes(query)) ||
            (c.customerAddress && c.customerAddress.toLowerCase().includes(query)) ||
            (c.customerGSTIN && c.customerGSTIN.toLowerCase().includes(query))
          );
        }).slice(0, 30);

        return createPortal(
          <div
            ref={custDropdownRef}
            className="customer-suggestions-floating-menu"
            style={{
              position: 'fixed',
              top: `${custDropdownPosition.top}px`,
              left: `${custDropdownPosition.left}px`,
              width: `${custDropdownPosition.width}px`,
              maxHeight: '340px',
              backgroundColor: '#0f172a',
              border: '1.5px solid #d4af37',
              borderRadius: '8px',
              boxShadow: '0 16px 40px rgba(0, 0, 0, 0.8), 0 4px 16px rgba(0, 0, 0, 0.6)',
              zIndex: 999999,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              fontFamily: 'inherit'
            }}
          >
            {/* Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '8px 12px',
              backgroundColor: '#1e293b',
              borderBottom: '1px solid rgba(212, 175, 55, 0.25)',
              fontSize: '11.5px',
              color: '#94a3b8'
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700' }}>
                <span style={{ color: '#d4af37' }}>👥 Saved Parties & Addresses ({matches.length})</span>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setIsCustDropdownOpen(false);
                    setPartyModalData({
                      isEdit: false,
                      customerName: customerName || '',
                      customerAddress: '',
                      customerPhone: '',
                      customerEmail: '',
                      customerGSTIN: '',
                      branchTag: ''
                    });
                  }}
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.2)',
                    border: '1px solid rgba(16, 185, 129, 0.5)',
                    color: '#10b981',
                    borderRadius: '4px',
                    padding: '2px 8px',
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '3px'
                  }}
                  title="Add new customer / supplier party and address"
                >
                  <Plus size={11} /> + Add New Party
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); setIsCustDropdownOpen(false); }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: '700',
                    padding: '0 4px'
                  }}
                  title="Close suggestions"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Suggestions list */}
            <div style={{ overflowY: 'auto', flex: 1, padding: '4px 0' }}>
              {matches.length === 0 ? (
                <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  No saved parties found for "{customerName}".
                  <div style={{ marginTop: '8px' }}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setIsCustDropdownOpen(false);
                        setPartyModalData({
                          isEdit: false,
                          customerName: customerName || '',
                          customerAddress: '',
                          customerPhone: '',
                          customerEmail: '',
                          customerGSTIN: '',
                          branchTag: ''
                        });
                      }}
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                    >
                      <Plus size={12} /> Add "{customerName}" as New Party
                    </button>
                  </div>
                </div>
              ) : (
                matches.map((c, idx) => {
                  const sameNameCount = savedCustomers.filter(other => 
                    other.customerName && c.customerName && other.customerName.trim().toLowerCase() === c.customerName.trim().toLowerCase()
                  ).length;
                  const isMultipleAddress = sameNameCount > 1;

                  return (
                    <div
                      key={c.id || idx}
                      className="suggestion-dropdown-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                      }}
                      onClick={() => {
                        handleSelectSavedCustomer(c);
                        setIsCustDropdownOpen(false);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        cursor: 'pointer',
                        borderBottom: idx === matches.length - 1 ? 'none' : '1px solid rgba(255, 255, 255, 0.05)',
                        transition: 'background-color 0.15s ease',
                        gap: '8px'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(212, 175, 55, 0.14)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      {/* Left: Party Name, Address, Details */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{
                            fontSize: '13px',
                            fontWeight: '700',
                            color: '#f8fafc'
                          }}>
                            {c.customerName || 'Unnamed Party'}
                          </span>
                          {isMultipleAddress && (
                            <span style={{
                              fontSize: '10px',
                              backgroundColor: 'rgba(245, 158, 11, 0.2)',
                              color: '#fbbf24',
                              border: '1px solid rgba(245, 158, 11, 0.4)',
                              borderRadius: '4px',
                              padding: '1px 5px',
                              fontWeight: '600'
                            }}>
                              ⚡ Multiple Addresses / Branches
                            </span>
                          )}
                          {c.branchTag && (
                            <span style={{
                              fontSize: '10px',
                              backgroundColor: 'rgba(56, 189, 248, 0.15)',
                              color: '#38bdf8',
                              border: '1px solid rgba(56, 189, 248, 0.35)',
                              borderRadius: '4px',
                              padding: '1px 5px'
                            }}>
                              {c.branchTag}
                            </span>
                          )}
                        </div>

                        {/* Address row */}
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11.5px',
                          color: c.customerAddress ? '#fbbf24' : '#64748b',
                          fontWeight: c.customerAddress ? '600' : 'normal'
                        }}>
                          <MapPin size={12} style={{ flexShrink: 0, color: c.customerAddress ? '#fbbf24' : '#64748b' }} />
                          <span style={{
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}>
                            {c.customerAddress || 'No address specified'}
                          </span>
                        </div>

                        {/* Phone & GSTIN row */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '11px', color: '#94a3b8' }}>
                          {c.customerPhone && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <Phone size={11} className="text-cyan-400" /> {c.customerPhone}
                            </span>
                          )}
                          {c.customerGSTIN && (
                            <span style={{ color: '#a78bfa', fontWeight: '600' }}>
                              GSTIN: {c.customerGSTIN}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Edit & Delete buttons */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                        <button
                          type="button"
                          title={`Edit "${c.customerName}" (पता या नाम बदलें)`}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsCustDropdownOpen(false);
                            setPartyModalData({
                              isEdit: true,
                              originalKey: c.key,
                              id: c.id,
                              customerName: c.customerName,
                              customerAddress: c.customerAddress,
                              customerPhone: c.customerPhone,
                              customerEmail: c.customerEmail,
                              customerGSTIN: c.customerGSTIN,
                              branchTag: c.branchTag || ''
                            });
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            backgroundColor: 'rgba(212, 175, 55, 0.15)',
                            border: '1px solid rgba(212, 175, 55, 0.45)',
                            color: '#fbbf24',
                            borderRadius: '4px',
                            padding: '4px 7px',
                            fontSize: '11px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            transition: 'all 0.15s'
                          }}
                        >
                          <Edit size={11} /> Edit
                        </button>

                        <button
                          type="button"
                          title={`Delete this address for "${c.customerName}" (हटाएं)`}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCustomerProfile(c);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            backgroundColor: 'rgba(239, 68, 68, 0.15)',
                            border: '1px solid rgba(239, 68, 68, 0.4)',
                            color: '#ef4444',
                            borderRadius: '4px',
                            padding: '4px 7px',
                            fontSize: '11px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            transition: 'all 0.15s'
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '7px 12px',
              backgroundColor: '#0f172a',
              borderTop: '1px solid rgba(212, 175, 55, 0.25)',
              fontSize: '11px',
              color: '#94a3b8'
            }}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setIsCustDropdownOpen(false);
                  setIsManagePartiesModalOpen(true);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#d4af37',
                  cursor: 'pointer',
                  fontWeight: '700',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 4px'
                }}
              >
                <UserCheck size={12} /> Manage All Parties ({savedCustomers.length})
              </button>
              <span>Click party to auto-fill bill</span>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Floating Item Suggestions Autocomplete Dropdown */}
      {typeof document !== 'undefined' && activeItemDropdownIndex !== null && dropdownPosition && (() => {
        const currentQuery = (items[activeItemDropdownIndex]?.name || '').trim().toLowerCase();
        const matches = itemSuggestions.filter(s => {
          if (!currentQuery) return true;
          return s.name.toLowerCase().includes(currentQuery);
        }).slice(0, 20);

        if (matches.length === 0) return null;

        return createPortal(
          <div
            ref={dropdownRef}
            className="item-suggestions-floating-menu"
            style={{
              position: 'fixed',
              top: `${dropdownPosition.top}px`,
              left: `${dropdownPosition.left}px`,
              width: `${dropdownPosition.width}px`,
              maxHeight: '260px',
              backgroundColor: '#1e293b',
              border: '1.5px solid #d4af37',
              borderRadius: '8px',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.7), 0 4px 12px rgba(0, 0, 0, 0.45)',
              zIndex: 999999,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              fontFamily: 'inherit'
            }}
          >
            {/* Dropdown Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '6px 12px',
              backgroundColor: '#0f172a',
              borderBottom: '1px solid rgba(212, 175, 55, 0.25)',
              fontSize: '11px',
              color: '#94a3b8'
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: '600' }}>
                <span style={{ color: '#d4af37' }}>✨ Suggestions ({matches.length})</span>
                <span>• 🗑️ Delete wrong names</span>
              </span>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); setActiveItemDropdownIndex(null); }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  padding: '0 4px'
                }}
                title="Close suggestions"
              >
                ✕
              </button>
            </div>

            {/* Suggestions List */}
            <div style={{ overflowY: 'auto', flex: 1, padding: '4px 0' }}>
              {matches.map((s, idx) => (
                <div
                  key={idx}
                  className="suggestion-dropdown-item"
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onClick={() => handleSelectItemSuggestion(activeItemDropdownIndex, s)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '7px 12px',
                    cursor: 'pointer',
                    borderBottom: idx === matches.length - 1 ? 'none' : '1px solid rgba(255, 255, 255, 0.05)',
                    transition: 'background-color 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'rgba(212, 175, 55, 0.14)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  {/* Left: Name and Specs */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', overflow: 'hidden', paddingRight: '8px' }}>
                    <span style={{
                      fontSize: '12.5px',
                      fontWeight: '700',
                      color: '#f8fafc',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>
                      {s.name}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', color: '#94a3b8' }}>
                      {s.rate ? <span style={{ color: '#fbbf24', fontWeight: '600' }}>Rate: ₹{formatCurrency(s.rate)}</span> : null}
                      {s.meter ? <span>Cut: {s.meter}m</span> : null}
                      {s.hsn ? <span>HSN: {s.hsn}</span> : null}
                    </div>
                  </div>

                  {/* Right: Edit & Delete Buttons */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                    <button
                      type="button"
                      title={`Edit "${s.name}" (नाम / स्पेलिंग सुधारें)`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingSuggestion({
                          originalName: s.name,
                          name: s.name,
                          rate: (s.rate !== undefined && s.rate !== null) ? s.rate : '',
                          meter: s.meter || '6.20',
                          hsn: s.hsn || '5208',
                          unit: s.unit || 'Pcs'
                        });
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                        backgroundColor: 'rgba(212, 175, 55, 0.15)',
                        border: '1px solid rgba(212, 175, 55, 0.45)',
                        color: '#fbbf24',
                        borderRadius: '4px',
                        padding: '4px 7px',
                        fontSize: '11px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(212, 175, 55, 0.35)';
                        e.currentTarget.style.color = '#ffffff';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(212, 175, 55, 0.15)';
                        e.currentTarget.style.color = '#fbbf24';
                      }}
                    >
                      <Edit size={12} />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      title={`Delete "${s.name}" from suggestions (गलत नाम हटाएं)`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSuggestion(s.name);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                        backgroundColor: 'rgba(239, 68, 68, 0.15)',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                        color: '#ef4444',
                        borderRadius: '4px',
                        padding: '4px 7px',
                        fontSize: '11px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.35)';
                        e.currentTarget.style.color = '#fee2e2';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.15)';
                        e.currentTarget.style.color = '#ef4444';
                      }}
                    >
                      <Trash2 size={12} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Dropdown Footer */}
            <div style={{
              padding: '5px 12px',
              backgroundColor: '#0f172a',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              fontSize: '11px',
              color: '#64748b',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <span>Select to fill row • Delete to remove typo</span>
              <span 
                onClick={() => {
                  setActiveItemDropdownIndex(null);
                  setIsManageNamesModalOpen(true);
                }}
                style={{ color: '#d4af37', cursor: 'pointer', textDecoration: 'underline' }}
              >
                Manage all ({itemSuggestions.length})
              </span>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Manage Item Names & Typo Cleanup Modal */}
      {isManageNamesModalOpen && (
        <div className="modal-backdrop" style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 999999,
          padding: '20px'
        }}>
          <div className="glass-card" style={{
            width: '100%',
            maxWidth: '680px',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#0f172a',
            border: '1.5px solid #d4af37',
            borderRadius: '10px',
            overflow: 'hidden',
            padding: '0'
          }}>
            {/* Modal Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '16px 20px',
              borderBottom: '1px solid rgba(212, 175, 55, 0.25)',
              backgroundColor: '#1e293b'
            }}>
              <div>
                <h3 className="brand-heading text-gold" style={{ margin: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={18} className="text-amber-500" />
                  Manage Saved Item Names (नाम सूची प्रबंधन)
                </h3>
                <p style={{ margin: '3px 0 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
                  गलत या स्पेलिंग मिस्टेक वाले नाम यहां से हमेशा के लिए Delete करें ताकि वे बिल में बार-बार न आएं।
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setIsManageNamesModalOpen(false)}
                style={{ padding: '4px 8px' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, overflow: 'hidden' }}>
              {/* Search & Tabs */}
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    value={manageNamesSearch}
                    onChange={(e) => setManageNamesSearch(e.target.value)}
                    placeholder="Search item names / नाम खोजें..."
                    style={{ paddingLeft: '32px', fontSize: '0.88rem' }}
                  />
                  {manageNamesSearch && (
                    <button
                      type="button"
                      onClick={() => setManageNamesSearch('')}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Tabs */}
                <div style={{ display: 'flex', backgroundColor: '#1e293b', borderRadius: '6px', padding: '3px', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
                  <button
                    type="button"
                    onClick={() => setManageNamesTab('active')}
                    style={{
                      border: 'none',
                      borderRadius: '4px',
                      padding: '5px 12px',
                      fontSize: '0.8rem',
                      fontWeight: manageNamesTab === 'active' ? '700' : '500',
                      backgroundColor: manageNamesTab === 'active' ? '#d4af37' : 'transparent',
                      color: manageNamesTab === 'active' ? '#000000' : '#94a3b8',
                      cursor: 'pointer'
                    }}
                  >
                    Active Names ({itemSuggestions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setManageNamesTab('deleted')}
                    style={{
                      border: 'none',
                      borderRadius: '4px',
                      padding: '5px 12px',
                      fontSize: '0.8rem',
                      fontWeight: manageNamesTab === 'deleted' ? '700' : '500',
                      backgroundColor: manageNamesTab === 'deleted' ? '#ef4444' : 'transparent',
                      color: manageNamesTab === 'deleted' ? '#ffffff' : '#94a3b8',
                      cursor: 'pointer'
                    }}
                  >
                    Deleted / Hidden ({deletedItemSuggestions.size})
                  </button>
                </div>
              </div>

              {/* Items List */}
              <div style={{
                flex: 1,
                overflowY: 'auto',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '6px',
                backgroundColor: '#1e293b50',
                padding: '6px'
              }}>
                {manageNamesTab === 'active' ? (
                  (() => {
                    const filtered = itemSuggestions.filter(s => 
                      !manageNamesSearch || s.name.toLowerCase().includes(manageNamesSearch.trim().toLowerCase())
                    );
                    if (filtered.length === 0) {
                      return (
                        <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '0.9rem' }}>
                          No active item names found matching "{manageNamesSearch}".
                        </div>
                      );
                    }
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {filtered.map((s, idx) => (
                          <div
                            key={idx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 12px',
                              borderRadius: '4px',
                              backgroundColor: 'rgba(255, 255, 255, 0.03)',
                              border: '1px solid rgba(255, 255, 255, 0.05)'
                            }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ fontSize: '0.9rem', fontWeight: '600', color: '#f8fafc' }}>
                                {s.name}
                              </span>
                              <div style={{ display: 'flex', gap: '8px', fontSize: '0.75rem', color: '#94a3b8' }}>
                                {s.rate ? <span style={{ color: '#fbbf24' }}>Rate: ₹{formatCurrency(s.rate)}</span> : null}
                                {s.meter ? <span>Cut: {s.meter}m</span> : null}
                                {s.hsn ? <span>HSN: {s.hsn}</span> : null}
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => setEditingSuggestion({
                                  originalName: s.name,
                                  name: s.name,
                                  rate: (s.rate !== undefined && s.rate !== null) ? s.rate : '',
                                  meter: s.meter || '6.20',
                                  hsn: s.hsn || '5208',
                                  unit: s.unit || 'Pcs'
                                })}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  backgroundColor: 'rgba(212, 175, 55, 0.18)',
                                  border: '1px solid rgba(212, 175, 55, 0.45)',
                                  color: '#fbbf24',
                                  padding: '4px 10px',
                                  fontSize: '0.78rem',
                                  fontWeight: '700'
                                }}
                              >
                                <Edit size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => handleDeleteSuggestion(s.name)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  backgroundColor: 'rgba(239, 68, 68, 0.18)',
                                  border: '1px solid rgba(239, 68, 68, 0.45)',
                                  color: '#ef4444',
                                  padding: '4px 10px',
                                  fontSize: '0.78rem',
                                  fontWeight: '700'
                                }}
                              >
                                <Trash2 size={13} /> Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()
                ) : (
                  (() => {
                    const deletedArray = Array.from(deletedItemSuggestions).filter(s =>
                      !manageNamesSearch || s.toLowerCase().includes(manageNamesSearch.trim().toLowerCase())
                    );
                    if (deletedArray.length === 0) {
                      return (
                        <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '0.9rem' }}>
                          No deleted items. When you delete a wrong name, it appears here and you can restore it if needed.
                        </div>
                      );
                    }
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {deletedArray.map((deletedKey, idx) => (
                          <div
                            key={idx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 12px',
                              borderRadius: '4px',
                              backgroundColor: 'rgba(239, 68, 68, 0.05)',
                              border: '1px solid rgba(239, 68, 68, 0.2)'
                            }}
                          >
                            <span style={{ fontSize: '0.9rem', color: '#cbd5e1', textDecoration: 'line-through' }}>
                              {deletedKey}
                            </span>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => handleRestoreSuggestion(deletedKey)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                backgroundColor: 'rgba(16, 185, 129, 0.18)',
                                border: '1px solid rgba(16, 185, 129, 0.45)',
                                color: '#10b981',
                                padding: '4px 10px',
                                fontSize: '0.78rem',
                                fontWeight: '700'
                              }}
                            >
                              <RotateCcw size={13} /> Restore (वापस लाएं)
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })()
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 20px',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              backgroundColor: '#1e293b',
              fontSize: '0.8rem',
              color: '#94a3b8'
            }}>
              <span>
                💡 All deletions are saved permanently in the database and will not appear in bills.
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setIsManageNamesModalOpen(false)}
              >
                Done / बंद करें
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Item Suggestion Modal (स्पेलिंग या नाम सुधारें) */}
      {editingSuggestion && (
        <div className="modal-backdrop" style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999999,
          padding: '20px'
        }}>
          <div className="glass-card" style={{
            width: '100%',
            maxWidth: '540px',
            backgroundColor: '#0f172a',
            border: '2px solid #d4af37',
            borderRadius: '10px',
            overflow: 'hidden',
            padding: '0',
            boxShadow: '0 20px 40px rgba(0,0,0,0.8)'
          }}>
            {/* Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '14px 18px',
              backgroundColor: '#1e293b',
              borderBottom: '1px solid rgba(212, 175, 55, 0.3)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Edit size={18} className="text-amber-500" />
                <h3 className="brand-heading text-gold" style={{ margin: 0, fontSize: '1.15rem' }}>
                  Edit Item Name / नाम सुधारें
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditingSuggestion(null)}
                style={{ padding: '3px 8px' }}
              >
                <X size={15} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveEditedSuggestion} style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.85rem', color: '#94a3b8' }}>
                  Original Name (पुराना नाम):
                </label>
                <div style={{ padding: '8px 12px', backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)', borderRadius: '6px', color: '#fca5a5', fontSize: '0.9rem' }}>
                  {editingSuggestion.originalName}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.85rem', color: '#fbbf24', fontWeight: '600' }}>
                  Corrected Item Name / सही नाम (स्पेलिंग सही करें): *
                </label>
                <input
                  type="text"
                  value={editingSuggestion.name}
                  onChange={(e) => setEditingSuggestion({ ...editingSuggestion, name: e.target.value })}
                  placeholder="Enter corrected item name..."
                  required
                  autoFocus
                  style={{
                    padding: '10px 12px',
                    fontSize: '0.95rem',
                    backgroundColor: '#1e293b',
                    borderColor: '#d4af37',
                    fontWeight: '600',
                    color: '#f8fafc'
                  }}
                />
              </div>

              <div className="grid-3" style={{ gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Meter (कट/मीटर):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingSuggestion.meter}
                    onChange={(e) => setEditingSuggestion({ ...editingSuggestion, meter: e.target.value })}
                    placeholder="6.20"
                    style={{ padding: '8px 10px', fontSize: '0.85rem', textAlign: 'center' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Default Rate (₹):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingSuggestion.rate}
                    onChange={(e) => setEditingSuggestion({ ...editingSuggestion, rate: e.target.value })}
                    placeholder="Rate"
                    style={{ padding: '8px 10px', fontSize: '0.85rem', textAlign: 'right' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.8rem', color: '#94a3b8' }}>
                    HSN Code:
                  </label>
                  <input
                    type="text"
                    value={editingSuggestion.hsn}
                    onChange={(e) => setEditingSuggestion({ ...editingSuggestion, hsn: e.target.value })}
                    placeholder="5208"
                    style={{ padding: '8px 10px', fontSize: '0.85rem', textAlign: 'center' }}
                  />
                </div>
              </div>

              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                💡 <em>Save karne par purana galat naam suggestions se hat jayega aur naya sahi naam save ho jayega.</em>
              </p>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingSuggestion(null)}
                >
                  Cancel / रद्द करें
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Check size={14} /> Save & Correct / सेव करें
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Parties & Addresses Modal (ग्राहक व पार्टी पते प्रबंधन) */}
      {isManagePartiesModalOpen && (
        <div className="modal-backdrop" style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.82)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 999999,
          padding: '20px'
        }}>
          <div className="glass-card" style={{
            width: '100%',
            maxWidth: '780px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#0f172a',
            border: '2px solid #d4af37',
            borderRadius: '10px',
            overflow: 'hidden',
            padding: '0',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.9)'
          }}>
            {/* Modal Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '14px 20px',
              backgroundColor: '#1e293b',
              borderBottom: '1px solid rgba(212, 175, 55, 0.3)'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <UserCheck size={20} className="text-amber-400" />
                  <h3 className="brand-heading text-gold" style={{ margin: 0, fontSize: '1.2rem' }}>
                    Manage Parties & Addresses (ग्राहक व पार्टी पते)
                  </h3>
                </div>
                <p style={{ margin: '3px 0 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                  एक ही नाम के अलग-अलग पते (Branches/Godown), नए पते जोड़ें, पुराने बदलें या हटाएं
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setIsManagePartiesModalOpen(false)}
                style={{ padding: '4px 8px' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Subheader Controls */}
            <div style={{
              padding: '14px 20px',
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              backgroundColor: 'rgba(30, 41, 59, 0.4)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                  <input
                    type="text"
                    value={managePartiesSearch}
                    onChange={(e) => setManagePartiesSearch(e.target.value)}
                    placeholder="Search party by name, address or phone..."
                    style={{
                      width: '100%',
                      padding: '7px 10px 7px 32px',
                      fontSize: '0.85rem',
                      backgroundColor: '#1e293b',
                      border: '1px solid rgba(255, 255, 255, 0.15)',
                      borderRadius: '6px',
                      color: '#f8fafc'
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setPartyModalData({
                    isEdit: false,
                    customerName: customerName || '',
                    customerAddress: '',
                    customerPhone: '',
                    customerEmail: '',
                    customerGSTIN: '',
                    branchTag: ''
                  })}
                  style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '7px 14px' }}
                >
                  <Plus size={15} /> + Add New Party / Address (नया पार्टी व पता)
                </button>
              </div>

              {/* Tabs */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setManagePartiesTab('active')}
                  style={{
                    backgroundColor: managePartiesTab === 'active' ? '#d4af37' : '#1e293b',
                    color: managePartiesTab === 'active' ? '#0f172a' : '#cbd5e1',
                    border: '1px solid ' + (managePartiesTab === 'active' ? '#d4af37' : 'rgba(255, 255, 255, 0.1)'),
                    borderRadius: '6px',
                    padding: '5px 12px',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Active Parties & Addresses ({savedCustomers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setManagePartiesTab('deleted')}
                  style={{
                    backgroundColor: managePartiesTab === 'deleted' ? '#ef4444' : '#1e293b',
                    color: managePartiesTab === 'deleted' ? '#ffffff' : '#cbd5e1',
                    border: '1px solid ' + (managePartiesTab === 'deleted' ? '#ef4444' : 'rgba(255, 255, 255, 0.1)'),
                    borderRadius: '6px',
                    padding: '5px 12px',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Deleted / Hidden ({deletedCustomerProfiles.size})
                </button>
              </div>
            </div>

            {/* Modal Body / Parties List */}
            <div style={{ overflowY: 'auto', flex: 1, padding: '16px 20px', maxHeight: '55vh' }}>
              {managePartiesTab === 'active' ? (
                (() => {
                  const filtered = savedCustomers.filter(c => {
                    if (!managePartiesSearch) return true;
                    const q = managePartiesSearch.trim().toLowerCase();
                    return (
                      (c.customerName && c.customerName.toLowerCase().includes(q)) ||
                      (c.customerAddress && c.customerAddress.toLowerCase().includes(q)) ||
                      (c.customerPhone && c.customerPhone.includes(q)) ||
                      (c.customerGSTIN && c.customerGSTIN.toLowerCase().includes(q))
                    );
                  });

                  if (filtered.length === 0) {
                    return (
                      <div style={{ padding: '36px 16px', textAlign: 'center', color: '#94a3b8' }}>
                        <p style={{ margin: 0, fontSize: '0.95rem' }}>No parties found matching "{managePartiesSearch}".</p>
                        <p style={{ margin: '6px 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                          Click "+ Add New Party / Address" above to create one.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {filtered.map((c, idx) => {
                        const sameNameMatches = savedCustomers.filter(other =>
                          other.customerName && c.customerName && other.customerName.trim().toLowerCase() === c.customerName.trim().toLowerCase()
                        );
                        const isMultiple = sameNameMatches.length > 1;

                        return (
                          <div
                            key={c.id || idx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '12px 14px',
                              borderRadius: '6px',
                              backgroundColor: '#1e293b',
                              border: isMultiple ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid rgba(255, 255, 255, 0.08)',
                              gap: '12px'
                            }}
                          >
                            {/* Party Info Left */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.95rem', fontWeight: '700', color: '#f8fafc' }}>
                                  {c.customerName || 'Unnamed Party'}
                                </span>
                                {isMultiple && (
                                  <span style={{
                                    fontSize: '0.7rem',
                                    backgroundColor: 'rgba(245, 158, 11, 0.2)',
                                    color: '#fbbf24',
                                    border: '1px solid rgba(245, 158, 11, 0.4)',
                                    borderRadius: '4px',
                                    padding: '1px 6px',
                                    fontWeight: '600'
                                  }}>
                                    ⚡ Multiple Addresses / Branches
                                  </span>
                                )}
                                {c.branchTag && (
                                  <span style={{
                                    fontSize: '0.7rem',
                                    backgroundColor: 'rgba(56, 189, 248, 0.15)',
                                    color: '#38bdf8',
                                    border: '1px solid rgba(56, 189, 248, 0.35)',
                                    borderRadius: '4px',
                                    padding: '1px 6px'
                                  }}>
                                    {c.branchTag}
                                  </span>
                                )}
                              </div>

                              {/* Address */}
                              <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontSize: '0.85rem',
                                color: c.customerAddress ? '#fbbf24' : '#64748b',
                                backgroundColor: 'rgba(0, 0, 0, 0.25)',
                                padding: '4px 8px',
                                borderRadius: '4px'
                              }}>
                                <MapPin size={13} style={{ flexShrink: 0, color: c.customerAddress ? '#fbbf24' : '#64748b' }} />
                                <span style={{ wordBreak: 'break-word' }}>
                                  {c.customerAddress || 'No address specified (पता नहीं दिया गया)'}
                                </span>
                              </div>

                              {/* Phone, GSTIN, Email */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '0.8rem', color: '#94a3b8', flexWrap: 'wrap' }}>
                                {c.customerPhone && (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <Phone size={12} className="text-cyan-400" /> {c.customerPhone}
                                  </span>
                                )}
                                {c.customerGSTIN && (
                                  <span style={{ color: '#a78bfa', fontWeight: '600' }}>
                                    GSTIN: {c.customerGSTIN}
                                  </span>
                                )}
                                {c.customerEmail && (
                                  <span style={{ color: '#64748b' }}>
                                    ✉️ {c.customerEmail}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Actions Right */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => {
                                  handleSelectSavedCustomer(c);
                                  setIsManagePartiesModalOpen(false);
                                }}
                                style={{
                                  backgroundColor: 'rgba(16, 185, 129, 0.2)',
                                  border: '1px solid rgba(16, 185, 129, 0.5)',
                                  color: '#10b981',
                                  padding: '5px 10px',
                                  fontSize: '0.78rem',
                                  fontWeight: '700',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title="Fill this customer & address into current bill"
                              >
                                <Check size={13} /> Use in Bill
                              </button>

                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => {
                                  setPartyModalData({
                                    isEdit: true,
                                    originalKey: c.key,
                                    id: c.id,
                                    customerName: c.customerName,
                                    customerAddress: c.customerAddress,
                                    customerPhone: c.customerPhone,
                                    customerEmail: c.customerEmail,
                                    customerGSTIN: c.customerGSTIN,
                                    branchTag: c.branchTag || ''
                                  });
                                }}
                                style={{
                                  backgroundColor: 'rgba(212, 175, 55, 0.15)',
                                  border: '1px solid rgba(212, 175, 55, 0.45)',
                                  color: '#fbbf24',
                                  padding: '5px 10px',
                                  fontSize: '0.78rem',
                                  fontWeight: '700',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title="Edit this party name, address or details"
                              >
                                <Edit size={13} /> Edit (बदलें)
                              </button>

                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => handleDeleteCustomerProfile(c)}
                                style={{
                                  backgroundColor: 'rgba(239, 68, 68, 0.15)',
                                  border: '1px solid rgba(239, 68, 68, 0.4)',
                                  color: '#ef4444',
                                  padding: '5px 9px',
                                  fontSize: '0.78rem',
                                  fontWeight: '700',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title="Delete this address / profile from saved suggestions"
                              >
                                <Trash2 size={13} /> Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              ) : (
                (() => {
                  const deletedArray = Array.from(deletedCustomerProfiles).filter(k =>
                    !managePartiesSearch || k.toLowerCase().includes(managePartiesSearch.trim().toLowerCase())
                  );

                  if (deletedArray.length === 0) {
                    return (
                      <div style={{ padding: '36px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.9rem' }}>
                        No deleted party profiles. When you delete a wrong name or obsolete address, it appears here and you can restore it anytime.
                      </div>
                    );
                  }

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {deletedArray.map((deletedKey, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 14px',
                            borderRadius: '6px',
                            backgroundColor: 'rgba(239, 68, 68, 0.06)',
                            border: '1px solid rgba(239, 68, 68, 0.25)',
                            gap: '12px'
                          }}
                        >
                          <span style={{ fontSize: '0.85rem', color: '#cbd5e1', textDecoration: 'line-through', wordBreak: 'break-all' }}>
                            {deletedKey.replace(':::', ' | ')}
                          </span>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleRestoreCustomerProfile(deletedKey)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              backgroundColor: 'rgba(16, 185, 129, 0.18)',
                              border: '1px solid rgba(16, 185, 129, 0.45)',
                              color: '#10b981',
                              padding: '5px 12px',
                              fontSize: '0.78rem',
                              fontWeight: '700',
                              flexShrink: 0
                            }}
                          >
                            <RotateCcw size={13} /> Restore (वापस लाएं)
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })()
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 20px',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              backgroundColor: '#1e293b',
              fontSize: '0.8rem',
              color: '#94a3b8'
            }}>
              <span>
                💡 All edits, additions, and deletions are saved permanently in the database.
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setIsManagePartiesModalOpen(false)}
              >
                Done / बंद करें
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Customer Party & Address Modal (नया पार्टी व पता जोड़ें या सुधारें) */}
      {partyModalData && (
        <div className="modal-backdrop" style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999999,
          padding: '20px'
        }}>
          <div className="glass-card" style={{
            width: '100%',
            maxWidth: '560px',
            backgroundColor: '#0f172a',
            border: '2px solid #d4af37',
            borderRadius: '10px',
            overflow: 'hidden',
            padding: '0',
            boxShadow: '0 25px 50px rgba(0,0,0,0.9)'
          }}>
            {/* Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '14px 18px',
              backgroundColor: '#1e293b',
              borderBottom: '1px solid rgba(212, 175, 55, 0.3)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {partyModalData.isEdit ? (
                  <Edit size={18} className="text-amber-500" />
                ) : (
                  <Plus size={18} className="text-emerald-500" />
                )}
                <h3 className="brand-heading text-gold" style={{ margin: 0, fontSize: '1.15rem' }}>
                  {partyModalData.isEdit ? 'Edit Party & Address (पार्टी व पता बदलें)' : 'Add New Party & Address (नया पार्टी व पता)'}
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPartyModalData(null)}
                style={{ padding: '3px 8px' }}
              >
                <X size={15} />
              </button>
            </div>

            {/* Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveCustomerProfile(partyModalData);
              }}
              style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}
            >
              <div style={{
                padding: '8px 12px',
                backgroundColor: 'rgba(212, 175, 55, 0.1)',
                border: '1px solid rgba(212, 175, 55, 0.25)',
                borderRadius: '6px',
                fontSize: '0.8rem',
                color: '#fbbf24',
                lineHeight: '1.4'
              }}>
                💡 <strong>Same name के अलग-अलग पते (Branches/Godown):</strong> यदि ग्राहक/पार्टी का पता बदल गया है या एक ही पार्टी के कई गोदाम/ब्रांच हैं, तो यहाँ नया पता जोड़ें या पुराना पता सुधारें।
              </div>

              {/* Party Name */}
              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.85rem', color: '#fbbf24', fontWeight: '600' }}>
                  Party / Customer Name (ग्राहक/पार्टी का नाम): *
                </label>
                <input
                  type="text"
                  value={partyModalData.customerName || ''}
                  onChange={(e) => setPartyModalData({ ...partyModalData, customerName: e.target.value })}
                  placeholder="e.g. MOOLCHAND MILL PVT. LTD."
                  required
                  autoFocus
                  style={{
                    padding: '9px 12px',
                    fontSize: '0.95rem',
                    backgroundColor: '#1e293b',
                    borderColor: '#d4af37',
                    fontWeight: '600',
                    color: '#f8fafc',
                    width: '100%',
                    borderRadius: '6px'
                  }}
                />
              </div>

              {/* Billing Address */}
              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.85rem', color: '#fbbf24', fontWeight: '600' }}>
                  Billing Address / Location (बिलिंग पता / लोकेशन): *
                </label>
                <textarea
                  rows="3"
                  value={partyModalData.customerAddress || ''}
                  onChange={(e) => setPartyModalData({ ...partyModalData, customerAddress: e.target.value })}
                  placeholder="e.g. Hadapsar Warehouse, Surat Bypass, Pune - 411028"
                  required
                  style={{
                    padding: '8px 12px',
                    fontSize: '0.9rem',
                    backgroundColor: '#1e293b',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    color: '#f8fafc',
                    width: '100%',
                    borderRadius: '6px',
                    resize: 'vertical',
                    fontFamily: 'inherit'
                  }}
                />
              </div>

              {/* Phone & GSTIN Grid */}
              <div className="grid-2" style={{ gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Phone / Mobile Number:
                  </label>
                  <input
                    type="text"
                    value={partyModalData.customerPhone || ''}
                    onChange={(e) => setPartyModalData({ ...partyModalData, customerPhone: e.target.value })}
                    placeholder="+91 98765 43210"
                    style={{ padding: '8px 10px', fontSize: '0.85rem', width: '100%', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Customer GSTIN:
                  </label>
                  <input
                    type="text"
                    value={partyModalData.customerGSTIN || ''}
                    onChange={(e) => setPartyModalData({ ...partyModalData, customerGSTIN: e.target.value.toUpperCase() })}
                    placeholder="27AANCM3785C1Z7"
                    style={{ padding: '8px 10px', fontSize: '0.85rem', textTransform: 'uppercase', width: '100%', borderRadius: '6px' }}
                  />
                </div>
              </div>

              {/* Email & Branch Tag Grid */}
              <div className="grid-2" style={{ gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Email Address:
                  </label>
                  <input
                    type="email"
                    value={partyModalData.customerEmail || ''}
                    onChange={(e) => setPartyModalData({ ...partyModalData, customerEmail: e.target.value })}
                    placeholder="party@email.com"
                    style={{ padding: '8px 10px', fontSize: '0.85rem', width: '100%', borderRadius: '6px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.8rem', color: '#94a3b8' }}>
                    Branch / Location Tag (optional):
                  </label>
                  <input
                    type="text"
                    value={partyModalData.branchTag || ''}
                    onChange={(e) => setPartyModalData({ ...partyModalData, branchTag: e.target.value })}
                    placeholder="e.g. Pune Warehouse / Surat Branch"
                    style={{ padding: '8px 10px', fontSize: '0.85rem', width: '100%', borderRadius: '6px' }}
                  />
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPartyModalData(null)}
                >
                  Cancel / रद्द करें
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Check size={14} /> {partyModalData.isEdit ? 'Save & Update / सुरक्षित करें' : 'Add Party / सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
