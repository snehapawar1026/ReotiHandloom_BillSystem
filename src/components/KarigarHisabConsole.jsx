import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Plus,
  Search,
  Edit3,
  Trash2,
  Printer,
  Download,
  Eye,
  Users,
  CheckCircle2,
  Wallet,
  ShoppingBag,
  Sparkles,
  Calendar,
  Phone,
  MapPin,
  Archive,
  History,
  RefreshCw
} from 'lucide-react';
import html2pdf from 'html2pdf.js/dist/html2pdf.min.js';
import { formatCurrency, formatDisplayDate } from '../utils';
import { DEFAULT_SETTINGS } from '../constants';

const STORAGE_PROFILES_KEY = 'rh_karigar_profiles';
const STORAGE_ENTRIES_KEY = 'rh_karigar_entries';

function parseDDMMYYYYToISO(raw) {
  const s = (raw || '').trim();
  if (!s) return '';
  let d, m, y;
  const slashMatch = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    d = parseInt(slashMatch[1], 10);
    m = parseInt(slashMatch[2], 10);
    y = parseInt(slashMatch[3], 10);
    if (slashMatch[3].length === 2) y += 2000;
  } else if (/^\d{8}$/.test(s)) {
    d = parseInt(s.slice(0, 2), 10);
    m = parseInt(s.slice(2, 4), 10);
    y = parseInt(s.slice(4, 8), 10);
  } else {
    return null;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  const testDate = new Date(y, m - 1, d);
  if (testDate.getFullYear() !== y || testDate.getMonth() !== m - 1 || testDate.getDate() !== d) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function DateInputDDMMYYYY({ value = '', onChange, required = false, deferSync = false, style = {} }) {
  const [text, setText] = useState(() => formatDisplayDate(value));
  const pickerRef = useRef(null);
  const inputRef = useRef(null);
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setText(formatDisplayDate(value));
    }
  }, [value]);

  const handleTextChange = (e) => {
    const raw = e.target.value;
    const prev = text;
    const isAdding = raw.length > prev.length;

    // Allow only digits and / or -
    let next = raw.replace(/[^\d/-]/g, '');

    if (isAdding) {
      // If user pasted 8 digits like 12112026 -> 12/11/2026
      if (/^\d{8}$/.test(next)) {
        next = `${next.slice(0, 2)}/${next.slice(2, 4)}/${next.slice(4, 8)}`;
      } else if (/^\d{2}$/.test(next)) {
        // Auto-insert / right after typing 2-digit dd
        next = `${next}/`;
      } else if (/^\d{2}[/-]\d{2}$/.test(next)) {
        // Auto-insert / right after typing 2-digit mm
        next = `${next.slice(0, 2)}/${next.slice(3, 5)}/`;
      }
    }

    if (next.length > 10) {
      next = next.slice(0, 10);
    }

    setText(next);

    if (!next.trim() && !required) {
      if (!deferSync) onChange('');
      return;
    }

    if (!deferSync && /^\d{2}[/-]\d{2}[/-]\d{4}$/.test(next)) {
      const iso = parseDDMMYYYYToISO(next);
      if (iso) {
        onChange(iso);
      }
    }
  };

  const commitText = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      if (required) {
        setText(formatDisplayDate(value));
      } else {
        onChange('');
      }
      return;
    }
    const iso = parseDDMMYYYYToISO(trimmed);
    if (iso) {
      if (iso !== value) {
        onChange(iso);
      }
      setText(formatDisplayDate(iso));
    } else {
      setText(formatDisplayDate(value));
    }
  };

  const handleFocus = () => {
    isFocusedRef.current = true;
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    commitText();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitText();
      inputRef.current?.blur();
    }
  };

  const openNativePicker = () => {
    const el = pickerRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // fallback below
      }
    }
    el.focus();
    el.click();
  };


  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '100%' }}>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        maxLength={10}
        value={text}
        onChange={handleTextChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder="dd/mm/yyyy"
        required={required}
        style={{ paddingRight: '28px', width: '100%', ...style }}
      />
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value || ''}
        onChange={(e) => {
          const iso = e.target.value;
          onChange(iso);
          setText(formatDisplayDate(iso));
        }}
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          width: '26px',
          height: '100%',
          opacity: 0,
          pointerEvents: 'none'
        }}
      />
      <button
        type="button"
        onClick={openNativePicker}
        title="Pick date from calendar"
        style={{
          position: 'absolute',
          right: '6px',
          background: 'none',
          border: 'none',
          color: 'var(--text-muted)',
          cursor: 'pointer',
          padding: 0,
          display: 'inline-flex',
          alignItems: 'center'
        }}
      >
        <Calendar size={14} />
      </button>
    </div>
  );
}

export default function KarigarHisabConsole({ onBackToHome }) {
  const [profiles, setProfiles] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_PROFILES_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [entries, setEntries] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ENTRIES_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [dbStatus, setDbStatus] = useState('Syncing...');
  const [selectedKarigarId, setSelectedKarigarId] = useState('');
  const [karigarSearch, setKarigarSearch] = useState('');
  const [viewMode, setViewMode] = useState('sheet'); // 'sheet' | 'all_summary'
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'purchase' | 'yarn_sale' | 'payment'
  const [viewCycleId, setViewCycleId] = useState('active'); // 'active' | 'all_history' | <closedCycleId>

  // Add / Edit Karigar Modal state
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);
  const [isNewCycleModalOpen, setIsNewCycleModalOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({
    id: '',
    name: '',
    phone: '',
    address: '',
    openingBalance: '',
    openingType: 'payable',
    notes: ''
  });

  const todayStr = new Date().toISOString().split('T')[0];

  const [cycleForm, setCycleForm] = useState({
    periodType: 'weekly',
    oldCycleLabel: '',
    closeEndDate: todayStr,
    newCycleLabel: '',
    newStartDate: todayStr,
    carryForward: true
  });

  // Quick New Entry Row (Goods: open Purchase/Sale selector)
  const [newGoodsRow, setNewGoodsRow] = useState({
    date: todayStr,
    entryType: 'purchase', // 'purchase' | 'yarn_sale'
    description: 'Saree',
    qty: '',
    unit: 'Pcs',
    rate: '',
    amount: ''
  });

  // Quick New Payment / Advance Row
  const [newPayRow, setNewPayRow] = useState({
    date: todayStr,
    description: 'Payment',
    paymentMode: 'Cash',
    isAdvance: false,
    amount: ''
  });

  const saveTimersRef = useRef({});

  // Sync with SQLite DB on mount
  useEffect(() => {
    fetch('/api/karigar')
      .then(res => res.json())
      .then(data => {
        const dbProf = Array.isArray(data.profiles) ? data.profiles : [];
        const dbEnt = Array.isArray(data.entries) ? data.entries : [];

        if (dbProf.length > 0 || dbEnt.length > 0) {
          setProfiles(dbProf);
          setEntries(dbEnt);
          localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(dbProf));
          localStorage.setItem(STORAGE_ENTRIES_KEY, JSON.stringify(dbEnt));
        } else if (profiles.length > 0 || entries.length > 0) {
          fetch('/api/karigar/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ profiles, entries })
          }).catch(() => {});
        }
        setDbStatus('🟢 SQLite Database Synced');
      })
      .catch(() => {
        setDbStatus('🟠 Offline Mode (localStorage)');
      });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(profiles));
    } catch {
      // ignore storage quota errors
    }
  }, [profiles]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ENTRIES_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage quota errors
    }
  }, [entries]);

  useEffect(() => {
    if (profiles.length > 0) {
      if (!selectedKarigarId || !profiles.some(p => p.id === selectedKarigarId)) {
        setSelectedKarigarId(profiles[0].id);
      }
    } else {
      setSelectedKarigarId('');
    }
  }, [profiles, selectedKarigarId]);

  useEffect(() => {
    setViewCycleId('active');
    setFromDate('');
    setToDate('');
    setTypeFilter('all');
  }, [selectedKarigarId]);

  const persistEntryToDb = (entryObj) => {
    fetch('/api/karigar/entry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entry: entryObj })
    })
      .then(() => setDbStatus('🟢 SQLite Database Synced'))
      .catch(() => setDbStatus('🟠 Offline Mode (localStorage)'));
  };

  const scheduleEntryDbSave = (entryObj) => {
    if (!entryObj || !entryObj.id) return;
    if (saveTimersRef.current[entryObj.id]) {
      clearTimeout(saveTimersRef.current[entryObj.id]);
    }
    saveTimersRef.current[entryObj.id] = setTimeout(() => {
      persistEntryToDb(entryObj);
      delete saveTimersRef.current[entryObj.id];
    }, 350);
  };

  // Compute summary metrics for any karigar (defaults to Active Sheet cycle so archived sheets never double-count)
  const computeKarigarStats = (profile, list, cycleOverride = null) => {
    const targetCycleId = profile?.activeCycleId || 'cycle_1';
    const kEntries = cycleOverride?.entriesAlreadyFiltered
      ? list
      : list.filter(e => {
          if (e.karigarId !== profile.id) return false;
          if (cycleOverride?.cycleId === 'all_history') return true;
          const compareCycleId = cycleOverride?.cycleId || targetCycleId;
          return (e.cycleId || 'cycle_1') === compareCycleId;
        });

    const openingRaw = parseFloat(
      cycleOverride ? cycleOverride.openingBalance : profile?.openingBalance
    ) || 0;
    const openingType = cycleOverride ? cycleOverride.openingType : profile?.openingType;
    const openingSigned = openingType === 'advance' ? -Math.abs(openingRaw) : Math.abs(openingRaw);

    let totalPurchase = 0;
    let totalPurchaseQty = 0;
    let totalYarnSale = 0;
    let totalYarnQty = 0;
    let totalPaid = 0;
    let totalAdvanceMarked = 0;

    kEntries.forEach(e => {
      const amt = parseFloat(e.amount) || 0;
      const qty = parseFloat(e.qty) || 0;
      if (e.entryType === 'purchase') {
        totalPurchase += amt;
        totalPurchaseQty += qty;
      } else if (e.entryType === 'yarn_sale') {
        totalYarnSale += amt;
        totalYarnQty += qty;
      } else if (e.entryType === 'payment') {
        totalPaid += amt;
        if (e.isAdvance) totalAdvanceMarked += amt;
      }
    });

    const netGoodsPayable = openingSigned + totalPurchase - totalYarnSale;
    const netClosing = netGoodsPayable - totalPaid;

    return {
      openingSigned,
      totalPurchase,
      totalPurchaseQty,
      totalYarnSale,
      totalYarnQty,
      totalPaid,
      totalAdvanceMarked,
      netGoodsPayable,
      netClosing,
      count: kEntries.length
    };
  };

  const karigarDirectory = useMemo(() => {
    return profiles
      .map(p => ({
        ...p,
        stats: computeKarigarStats(p, entries)
      }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [profiles, entries]);

  const filteredDirectory = useMemo(() => {
    if (!karigarSearch.trim()) return karigarDirectory;
    const q = karigarSearch.trim().toLowerCase();
    return karigarDirectory.filter(k =>
      (k.name && k.name.toLowerCase().includes(q)) ||
      (k.phone && k.phone.includes(q)) ||
      (k.address && k.address.toLowerCase().includes(q))
    );
  }, [karigarDirectory, karigarSearch]);

  const overallTotals = useMemo(() => {
    return karigarDirectory.reduce((acc, k) => {
      acc.purchase += k.stats.totalPurchase;
      acc.yarnSale += k.stats.totalYarnSale;
      acc.paid += k.stats.totalPaid;
      if (k.stats.netClosing > 0) acc.totalPayable += k.stats.netClosing;
      if (k.stats.netClosing < 0) acc.totalAdvance += Math.abs(k.stats.netClosing);
      return acc;
    }, { purchase: 0, yarnSale: 0, paid: 0, totalPayable: 0, totalAdvance: 0 });
  }, [karigarDirectory]);

  const selectedKarigar = useMemo(
    () => profiles.find(p => p.id === selectedKarigarId) || null,
    [profiles, selectedKarigarId]
  );

  // Active & archived sheet metadata for the selected Karigar
  const activeCycleId = selectedKarigar?.activeCycleId || 'cycle_1';
  const closedCycles = useMemo(
    () => (Array.isArray(selectedKarigar?.closedCycles) ? selectedKarigar.closedCycles : []),
    [selectedKarigar]
  );
  const activeCycleNumber = closedCycles.length + 1;
  const activeCycleLabel = selectedKarigar?.activeCycleLabel || (closedCycles.length === 0 ? 'Current Sheet' : `Sheet #${activeCycleNumber}`);

  const viewedClosedCycle = useMemo(() => {
    if (viewCycleId === 'active' || viewCycleId === 'all_history') return null;
    return closedCycles.find(c => c.id === viewCycleId) || null;
  }, [viewCycleId, closedCycles]);

  const isViewingAllHistory = viewCycleId === 'all_history';
  const isViewingArchivedCycle = Boolean(viewedClosedCycle);
  const isViewingActiveCycle = !isViewingAllHistory && !isViewingArchivedCycle;

  const viewedOpeningBalance = useMemo(() => {
    if (!selectedKarigar) return 0;
    if (isViewingArchivedCycle && viewedClosedCycle) {
      return parseFloat(viewedClosedCycle.openingBalance) || 0;
    }
    if (isViewingAllHistory && closedCycles.length > 0) {
      return parseFloat(closedCycles[0].openingBalance) || 0;
    }
    return parseFloat(selectedKarigar.openingBalance) || 0;
  }, [selectedKarigar, isViewingArchivedCycle, viewedClosedCycle, isViewingAllHistory, closedCycles]);

  const viewedOpeningType = useMemo(() => {
    if (!selectedKarigar) return 'payable';
    if (isViewingArchivedCycle && viewedClosedCycle) {
      return viewedClosedCycle.openingType || 'payable';
    }
    if (isViewingAllHistory && closedCycles.length > 0) {
      return closedCycles[0].openingType || 'payable';
    }
    return selectedKarigar.openingType || 'payable';
  }, [selectedKarigar, isViewingArchivedCycle, viewedClosedCycle, isViewingAllHistory, closedCycles]);

  const viewedCycleLabel = useMemo(() => {
    if (!selectedKarigar) return '';
    if (isViewingAllHistory) return 'All Time Combined History';
    if (isViewingArchivedCycle && viewedClosedCycle) return viewedClosedCycle.label;
    return activeCycleLabel;
  }, [selectedKarigar, isViewingAllHistory, isViewingArchivedCycle, viewedClosedCycle, activeCycleLabel]);

  // All entries in the selected Karigar's Active Sheet (unfiltered by From/To date, for exact Cycle Closing)
  const activeCycleAllEntries = useMemo(() => {
    if (!selectedKarigar) return [];
    return entries
      .filter(e => e.karigarId === selectedKarigar.id && (e.cycleId || 'cycle_1') === activeCycleId)
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));
  }, [entries, selectedKarigar, activeCycleId]);

  const activeCycleLiveStats = useMemo(() => {
    if (!selectedKarigar) return null;
    return computeKarigarStats(selectedKarigar, activeCycleAllEntries, {
      entriesAlreadyFiltered: true,
      openingBalance: selectedKarigar.openingBalance,
      openingType: selectedKarigar.openingType
    });
  }, [selectedKarigar, activeCycleAllEntries]);

  // All entries for currently viewed cycle/sheet of selected karigar (date-filtered)
  const selectedKarigarEntries = useMemo(() => {
    if (!selectedKarigar) return [];
    return entries
      .filter(e => {
        if (e.karigarId !== selectedKarigar.id) return false;
        if (!isViewingAllHistory) {
          const targetId = isViewingArchivedCycle && viewedClosedCycle ? viewedClosedCycle.id : activeCycleId;
          if ((e.cycleId || 'cycle_1') !== targetId) return false;
        }
        if (fromDate && e.date && e.date < fromDate) return false;
        if (toDate && e.date && e.date > toDate) return false;
        return true;
      })
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));
  }, [entries, selectedKarigar, isViewingAllHistory, isViewingArchivedCycle, viewedClosedCycle, activeCycleId, fromDate, toDate]);

  const selectedStats = useMemo(() => {
    if (!selectedKarigar) return null;
    return computeKarigarStats(selectedKarigar, selectedKarigarEntries, {
      entriesAlreadyFiltered: true,
      openingBalance: viewedOpeningBalance,
      openingType: viewedOpeningType
    });
  }, [selectedKarigar, selectedKarigarEntries, viewedOpeningBalance, viewedOpeningType]);

  // Chronological sheet rows with running balance (plus optional type filter for display)
  const sheetRowsWithBalance = useMemo(() => {
    if (!selectedKarigar) return [];
    let running = viewedOpeningType === 'advance' ? -Math.abs(viewedOpeningBalance) : Math.abs(viewedOpeningBalance);
    const withBal = selectedKarigarEntries.map(e => {
      const amt = parseFloat(e.amount) || 0;
      if (e.entryType === 'purchase') running += amt;
      else running -= amt;
      return { ...e, runningBalance: running };
    });
    if (typeFilter === 'all') return withBal;
    return withBal.filter(r => r.entryType === typeFilter);
  }, [selectedKarigar, selectedKarigarEntries, viewedOpeningBalance, viewedOpeningType, typeFilter]);

  // Handlers: Karigar Profile CRUD
  const openAddKarigarModal = () => {
    setProfileForm({
      id: '',
      name: '',
      phone: '',
      address: '',
      openingBalance: '',
      openingType: 'payable',
      notes: ''
    });
    setIsProfileModalOpen(true);
  };

  const openEditKarigarModal = (profile) => {
    setProfileForm({
      id: profile.id,
      name: profile.name || '',
      phone: profile.phone || '',
      address: profile.address || '',
      openingBalance: profile.openingBalance ? String(profile.openingBalance) : '',
      openingType: profile.openingType || 'payable',
      notes: profile.notes || ''
    });
    setIsProfileModalOpen(true);
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const cleanName = profileForm.name.trim();
    if (!cleanName) {
      alert('Please enter Karigar / Weaver Name.');
      return;
    }
    const duplicate = profiles.find(
      p => p.id !== profileForm.id && p.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      alert(`Karigar "${cleanName}" already exists!`);
      return;
    }

    const savedProfile = {
      ...(profiles.find(p => p.id === profileForm.id) || {}),
      id: profileForm.id || `kar_${Date.now()}`,
      name: cleanName,
      phone: profileForm.phone.trim(),
      address: profileForm.address.trim(),
      openingBalance: parseFloat(profileForm.openingBalance) || 0,
      openingType: profileForm.openingType || 'payable',
      notes: profileForm.notes.trim(),
      updatedAt: new Date().toISOString()
    };

    setProfiles(prev => {
      const exists = prev.some(p => p.id === savedProfile.id);
      return exists ? prev.map(p => (p.id === savedProfile.id ? savedProfile : p)) : [...prev, savedProfile];
    });
    setSelectedKarigarId(savedProfile.id);
    setIsProfileModalOpen(false);

    fetch('/api/karigar/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: savedProfile })
    })
      .then(() => setDbStatus('🟢 SQLite Database Synced'))
      .catch(() => setDbStatus('🟠 Offline Mode (localStorage)'));
  };

  const handleDeleteProfile = (profile) => {
    const ok = window.confirm(
      `Delete Karigar "${profile.name}" and all their hisab entries? (Data is safely archived in SQLite deleted archive.)`
    );
    if (!ok) return;

    setProfiles(prev => prev.filter(p => p.id !== profile.id));
    setEntries(prev => prev.filter(ent => ent.karigarId !== profile.id));

    fetch('/api/karigar/profile', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: profile.id })
    })
      .then(() => setDbStatus('🟢 SQLite Database Synced'))
      .catch(() => setDbStatus('🟠 Offline Mode (localStorage)'));
  };

  // Handlers: Close Current Hisab Cycle & Start New Sheet (Weekly / Monthly / Custom) — ZERO DATA LOSS
  const buildDefaultCycleLabel = (periodType, nextNum, startDateISO) => {
    const disp = formatDisplayDate(startDateISO || todayStr);
    if (periodType === 'weekly') return `Weekly Sheet #${nextNum} (From ${disp})`;
    if (periodType === 'monthly') {
      const dObj = new Date(`${startDateISO || todayStr}T00:00:00`);
      const mName = !isNaN(dObj.getTime())
        ? dObj.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
        : disp;
      return `Monthly Sheet #${nextNum} (${mName})`;
    }
    return `Hisab Sheet #${nextNum} (From ${disp})`;
  };

  const openNewCycleModal = () => {
    if (!selectedKarigar) return;
    const nextNum = closedCycles.length + 2;
    const defaultOldLabel = selectedKarigar.activeCycleLabel
      ? `${selectedKarigar.activeCycleLabel} (Closed ${formatDisplayDate(todayStr)})`
      : `Sheet #${closedCycles.length + 1} (Up to ${formatDisplayDate(todayStr)})`;
    setCycleForm({
      periodType: 'weekly',
      oldCycleLabel: defaultOldLabel,
      closeEndDate: todayStr,
      newCycleLabel: buildDefaultCycleLabel('weekly', nextNum, todayStr),
      newStartDate: todayStr,
      carryForward: true
    });
    setIsNewCycleModalOpen(true);
  };

  const handleStartNewCycle = (e) => {
    e.preventDefault();
    if (!selectedKarigar || !activeCycleLiveStats) return;

    const nextNum = closedCycles.length + 2;
    const closingSigned = Math.round((activeCycleLiveStats.netClosing || 0) * 100) / 100;
    const closedRecord = {
      id: activeCycleId,
      label: cycleForm.oldCycleLabel.trim() || `Sheet #${closedCycles.length + 1} (Up to ${formatDisplayDate(todayStr)})`,
      prevActiveLabel: selectedKarigar.activeCycleLabel || '',
      prevActiveType: selectedKarigar.activeCycleType || '',
      startDate: selectedKarigar.activeCycleStartDate || (activeCycleAllEntries[0]?.date || ''),
      endDate: cycleForm.closeEndDate || todayStr,
      openingBalance: parseFloat(selectedKarigar.openingBalance) || 0,
      openingType: selectedKarigar.openingType || 'payable',
      carryForward: Boolean(cycleForm.carryForward),
      entryCount: activeCycleAllEntries.length,
      totalPurchase: activeCycleLiveStats.totalPurchase,
      totalYarnSale: activeCycleLiveStats.totalYarnSale,
      totalPaid: activeCycleLiveStats.totalPaid,
      closingSigned,
      closedAt: new Date().toISOString()
    };

    const nextCycleId = `cycle_${nextNum}_${Date.now().toString(36)}`;
    const updatedProfile = {
      ...selectedKarigar,
      openingBalance: cycleForm.carryForward ? Math.round(Math.abs(closingSigned) * 100) / 100 : 0,
      openingType: cycleForm.carryForward ? (closingSigned < 0 ? 'advance' : 'payable') : 'payable',
      activeCycleId: nextCycleId,
      activeCycleLabel: cycleForm.newCycleLabel.trim() || buildDefaultCycleLabel(cycleForm.periodType, nextNum, cycleForm.newStartDate),
      activeCycleType: cycleForm.periodType,
      activeCycleStartDate: cycleForm.newStartDate || todayStr,
      closedCycles: [...closedCycles, closedRecord],
      updatedAt: new Date().toISOString()
    };

    setProfiles(prev => prev.map(p => (p.id === updatedProfile.id ? updatedProfile : p)));
    setViewCycleId('active');
    setFromDate('');
    setToDate('');
    setTypeFilter('all');
    setIsNewCycleModalOpen(false);

    fetch('/api/karigar/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: updatedProfile })
    })
      .then(() => setDbStatus('🟢 SQLite Database Synced'))
      .catch(() => setDbStatus('🟠 Offline Mode (localStorage)'));
  };

  // Handler: Reopen / Bring Back Last Closed Sheet as Active (Zero Data Loss)
  const handleReopenLastClosedCycle = () => {
    if (!selectedKarigar || closedCycles.length === 0) return;
    const lastClosed = closedCycles[closedCycles.length - 1];
    const currentNewCount = activeCycleAllEntries.length;

    const msg = currentNewCount === 0
      ? `"${lastClosed.label}" ko wapas Active Sheet banana hai? Purane sabhi rows aur original Opening Balance wapas aa jayenge (kuch bhi delete nahi hoga).`
      : `"${lastClosed.label}" ko wapas Active Sheet banana hai?\n\nAbhi ki "${activeCycleLabel}" ki ${currentNewCount} nayi entries bhi "${lastClosed.label}" mein merge ho jayengi aur original Opening Balance wapas aa jayega. Kuch bhi delete nahi hoga.`;
    if (!window.confirm(msg)) return;

    const updatedEntriesToPersist = currentNewCount > 0
      ? activeCycleAllEntries.map(ent => ({ ...ent, cycleId: lastClosed.id }))
      : [];
    if (updatedEntriesToPersist.length > 0) {
      const movedIds = new Set(updatedEntriesToPersist.map(m => m.id));
      setEntries(prev => prev.map(ent => (movedIds.has(ent.id) ? { ...ent, cycleId: lastClosed.id } : ent)));
    }

    const updatedProfile = {
      ...selectedKarigar,
      openingBalance: parseFloat(lastClosed.openingBalance) || 0,
      openingType: lastClosed.openingType || 'payable',
      activeCycleId: lastClosed.id,
      activeCycleLabel: lastClosed.prevActiveLabel || '',
      activeCycleType: lastClosed.prevActiveType || '',
      activeCycleStartDate: lastClosed.startDate || '',
      closedCycles: closedCycles.slice(0, -1),
      updatedAt: new Date().toISOString()
    };

    setProfiles(prev => prev.map(p => (p.id === updatedProfile.id ? updatedProfile : p)));
    setViewCycleId('active');
    setFromDate('');
    setToDate('');
    setTypeFilter('all');

    Promise.all([
      fetch('/api/karigar/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: updatedProfile })
      }),
      ...updatedEntriesToPersist.map(moved =>
        fetch('/api/karigar/entry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ entry: moved })
        })
      )
    ])
      .then(() => setDbStatus('🟢 SQLite Database Synced'))
      .catch(() => setDbStatus('🟠 Offline Mode (localStorage)'));
  };

  // Handlers: Add Goods Entry (Purchase or Sale)
  const handleNewGoodsQtyRate = (field, val) => {
    const next = { ...newGoodsRow, [field]: val };
    const q = parseFloat(next.qty);
    const r = parseFloat(next.rate);
    if (!isNaN(q) && !isNaN(r) && q > 0 && r > 0) {
      next.amount = String(Math.round(q * r * 100) / 100);
    }
    setNewGoodsRow(next);
  };

  const handleAddGoodsRow = (e) => {
    e.preventDefault();
    if (!selectedKarigar) return;
    const amt = parseFloat(newGoodsRow.amount);
    if (isNaN(amt) || amt <= 0) {
      alert('Please enter Amount (₹) or Qty × Rate.');
      return;
    }

    const newEntry = {
      id: `ke_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      karigarId: selectedKarigar.id,
      cycleId: activeCycleId,
      entryType: newGoodsRow.entryType, // 'purchase' | 'yarn_sale'
      date: newGoodsRow.date || todayStr,
      description: newGoodsRow.description.trim(),
      qty: newGoodsRow.qty !== '' ? parseFloat(newGoodsRow.qty) : '',
      unit: newGoodsRow.unit || (newGoodsRow.entryType === 'yarn_sale' ? 'Patti' : 'Pcs'),
      rate: newGoodsRow.rate !== '' ? parseFloat(newGoodsRow.rate) : '',
      amount: amt,
      paymentMode: '',
      isAdvance: false,
      note: '',
      createdAt: Date.now()
    };

    setEntries(prev => [...prev, newEntry]);
    persistEntryToDb(newEntry);

    setNewGoodsRow(prev => ({
      ...prev,
      description: prev.entryType === 'yarn_sale' ? 'Cotton Yarn' : 'Saree',
      qty: '',
      rate: '',
      amount: ''
    }));
  };

  // Handler: Add Payment / Advance Row
  const handleAddPaymentRow = (e) => {
    e.preventDefault();
    if (!selectedKarigar) return;
    const amt = parseFloat(newPayRow.amount);
    if (isNaN(amt) || amt <= 0) {
      alert('Please enter Payment / Advance Amount (₹).');
      return;
    }

    const newEntry = {
      id: `ke_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      karigarId: selectedKarigar.id,
      cycleId: activeCycleId,
      entryType: 'payment',
      date: newPayRow.date || todayStr,
      description: newPayRow.description.trim() || (newPayRow.isAdvance ? 'Advance Given' : 'Payment Paid'),
      qty: '',
      unit: '',
      rate: '',
      amount: amt,
      paymentMode: newPayRow.paymentMode || 'Cash',
      isAdvance: Boolean(newPayRow.isAdvance),
      note: '',
      createdAt: Date.now()
    };

    setEntries(prev => [...prev, newEntry]);
    persistEntryToDb(newEntry);

    setNewPayRow(prev => ({
      ...prev,
      description: 'Payment',
      isAdvance: false,
      amount: ''
    }));
  };

  // Handler: Direct Inline Row Editing inside the Sheet
  const handleInlineRowChange = (rowId, field, value, immediate = false) => {
    let updatedTarget = null;
    setEntries(prev => prev.map(ent => {
      if (ent.id !== rowId) return ent;
      const next = { ...ent, [field]: value };

      if (field === 'entryType') {
        const currDesc = (ent.description || '').trim();
        if (value === 'yarn_sale') {
          if (!ent.unit || ent.unit === 'Pcs') next.unit = 'Patti';
          if (!currDesc || currDesc.toLowerCase() === 'saree') next.description = 'Cotton Yarn';
        } else if (value === 'purchase') {
          if (!ent.unit || ent.unit === 'Patti') next.unit = 'Pcs';
          if (!currDesc || currDesc.toLowerCase() === 'cotton yarn') next.description = 'Saree';
        }
      }

      if (field === 'qty' || field === 'rate') {
        const q = parseFloat(next.qty);
        const r = parseFloat(next.rate);
        if (!isNaN(q) && !isNaN(r) && q > 0 && r > 0) {
          next.amount = Math.round(q * r * 100) / 100;
        }
      }

      if (field === 'amount') {
        next.amount = value === '' ? '' : (parseFloat(value) || 0);
      }

      updatedTarget = next;
      return next;
    }));

    if (updatedTarget) {
      if (immediate) {
        persistEntryToDb(updatedTarget);
      } else {
        scheduleEntryDbSave(updatedTarget);
      }
    }
  };

  const handleRowBlurSave = (rowId) => {
    const found = entries.find(e => e.id === rowId);
    if (found) {
      if (saveTimersRef.current[rowId]) {
        clearTimeout(saveTimersRef.current[rowId]);
        delete saveTimersRef.current[rowId];
      }
      persistEntryToDb({ ...found, amount: parseFloat(found.amount) || 0 });
    }
  };

  const handleDeleteEntry = (ent) => {
    if (!window.confirm(`Delete this ₹${ent.amount || 0} entry (${formatDisplayDate(ent.date)})?`)) return;
    setEntries(prev => prev.filter(x => x.id !== ent.id));

    fetch('/api/karigar/entry', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: ent.id })
    })
      .then(() => setDbStatus('🟢 SQLite Database Synced'))
      .catch(() => setDbStatus('🟠 Offline Mode (localStorage)'));
  };

  // Exports & Print
  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = () => {
    if (!selectedKarigar) return;
    const srcEl = document.getElementById('karigar-hisab-print-sheet');
    if (!srcEl) return;

    const clone = srcEl.cloneNode(true);
    clone.classList.remove('karigar-print-only');
    clone.style.display = 'block';
    clone.style.width = '764px';

    const pageNodes = clone.querySelectorAll('.karigar-a4-page');
    pageNodes.forEach((p, idx) => {
      p.style.width = '764px';
      p.style.minHeight = '1050px';
      p.style.height = 'auto';
      p.style.backgroundColor = '#fdfaf2';
      p.style.color = '#1e293b';
      p.style.border = '3px double #b45309';
      p.style.padding = '14px 18px';
      p.style.boxSizing = 'border-box';
      p.style.display = 'flex';
      p.style.flexDirection = 'column';
      p.style.justifyContent = 'space-between';
      if (idx > 0) {
        p.style.pageBreakBefore = 'always';
      }
    });

    const wrapper = document.createElement('div');
    wrapper.style.position = 'fixed';
    wrapper.style.left = '-9999px';
    wrapper.style.top = '0';
    wrapper.appendChild(clone);
    document.body.appendChild(wrapper);

    const safeCycle = viewedCycleLabel ? `_${viewedCycleLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '')}` : '';
    const opt = {
      margin: 4,
      filename: `Reoti_Karigar_Hisab_${selectedKarigar.name.replace(/\s+/g, '_')}${safeCycle}_${todayStr}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'] }
    };
    html2pdf().set(opt).from(clone).save().finally(() => {
      document.body.removeChild(wrapper);
    });
  };

  const handleExportCSV = () => {
    if (viewMode === 'all_summary') {
      const headers = ['Karigar Name', 'Phone', 'Address', 'Opening Balance', 'Saree Purchase (Rs)', 'Yarn/Bana Sale (Rs)', 'Net Goods (Rs)', 'Paid/Advance (Rs)', 'Closing Balance (Rs)', 'Status'];
      const rows = [
        headers.join(','),
        ...karigarDirectory.map(k => {
          const bal = k.stats.netClosing;
          const status = bal > 0 ? 'Payable (Dena Hai)' : (bal < 0 ? 'Advance with Karigar' : 'Settled');
          return [
            `"${k.name}"`,
            `"${k.phone || ''}"`,
            `"${k.address || ''}"`,
            k.stats.openingSigned,
            k.stats.totalPurchase,
            k.stats.totalYarnSale,
            k.stats.netGoodsPayable,
            k.stats.totalPaid,
            Math.abs(bal),
            `"${status}"`
          ].join(',');
        })
      ];
      const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Reoti_All_Karigars_Hisab_${todayStr}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (!selectedKarigar) return;
    const headers = ['Date', 'Type', 'Item / Description', 'Qty', 'Unit', 'Rate', 'Amount (Rs)', 'Payment Mode', 'Advance?'];
    const rows = [
      headers.join(','),
      ...selectedKarigarEntries.map(e => [
        `"${e.date || ''}"`,
        `"${e.entryType === 'purchase' ? 'Purchase' : (e.entryType === 'yarn_sale' ? 'Sale (Yarn/Bana)' : 'Paid / Advance')}"`,
        `"${e.description || ''}"`,
        e.qty || '',
        `"${e.unit || ''}"`,
        e.rate || '',
        e.amount || 0,
        `"${e.paymentMode || ''}"`,
        e.isAdvance ? 'Yes' : 'No'
      ].join(','))
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeCycle = viewedCycleLabel ? `_${viewedCycleLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '')}` : '';
    a.download = `Reoti_Karigar_${selectedKarigar.name.replace(/\s+/g, '_')}${safeCycle}_${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderBalanceLabel = (netClosing) => {
    if (netClosing > 0) {
      return {
        text: `${formatCurrency(netClosing)} Dena Hai`,
        sub: 'Payable to Karigar (बाकी देना है)',
        color: '#ef4444',
        bg: 'rgba(239, 68, 68, 0.14)',
        border: 'rgba(239, 68, 68, 0.4)'
      };
    }
    if (netClosing < 0) {
      return {
        text: `${formatCurrency(Math.abs(netClosing))} Advance`,
        sub: 'Advance with Karigar (एडवांस पड़ा है)',
        color: '#22d3ee',
        bg: 'rgba(6, 182, 212, 0.14)',
        border: 'rgba(6, 182, 212, 0.4)'
      };
    }
    return {
      text: '₹0.00 Settled',
      sub: 'Hisab Clear (हिसाब बराबर)',
      color: '#10b981',
      bg: 'rgba(16, 185, 129, 0.14)',
      border: 'rgba(16, 185, 129, 0.4)'
    };
  };

  const renderRoyalKarigarPages = (isPreview = false) => {
    if (!selectedKarigar || !selectedStats) return null;
    const formatEnglishBalance = (bal) => {
      if (bal > 0) {
        return {
          text: `${formatCurrency(bal)} Payable`,
          shortText: `${formatCurrency(bal)} Payable`,
          sub: 'Net Balance Payable to Weaver',
          color: '#b91c1c',
          bg: '#fef2f2',
          border: '#dc2626'
        };
      }
      if (bal < 0) {
        return {
          text: `${formatCurrency(Math.abs(bal))} Advance`,
          shortText: `${formatCurrency(Math.abs(bal))} Adv`,
          sub: 'Advance Balance with Weaver',
          color: '#0e7490',
          bg: '#ecfeff',
          border: '#0891b2'
        };
      }
      return {
        text: '₹0.00 Settled',
        shortText: '₹0.00 Settled',
        sub: 'Account Settled',
        color: '#047857',
        bg: '#ecfdf5',
        border: '#059669'
      };
    };

    const closingInfo = formatEnglishBalance(selectedStats.netClosing);
    const hasOpeningRow = selectedStats.openingSigned !== 0;
    const totalRows = sheetRowsWithBalance.length;

    // Uniform typography across ALL pages based on total entries in the account
    let tblFont = '0.76rem';
    let cellPad = '3.8px 5px';
    let badgeFont = '0.67rem';
    if (totalRows <= 12) {
      tblFont = '0.88rem'; cellPad = '7px 7px'; badgeFont = '0.75rem';
    } else if (totalRows <= 22) {
      tblFont = '0.82rem'; cellPad = '5.2px 6px'; badgeFont = '0.71rem';
    } else if (totalRows <= 28) {
      tblFont = '0.79rem'; cellPad = '4.4px 5.5px'; badgeFont = '0.69rem';
    } else if (totalRows <= 34) {
      tblFont = '0.77rem'; cellPad = '3.9px 5px'; badgeFont = '0.68rem';
    }

    // Fill Page 1 cleanly down to the bottom margin before continuing onto Page 2 (Back Page)
    const FIRST_PAGE_SINGLE_MAX = hasOpeningRow ? 34 : 35;
    const FIRST_PAGE_SPLIT_CAP = hasOpeningRow ? 38 : 39;
    const NEXT_PAGE_CAP = 38;
    const pageChunks = [];
    if (totalRows <= FIRST_PAGE_SINGLE_MAX) {
      pageChunks.push({ rows: sheetRowsWithBalance, startIdx: 0 });
    } else {
      pageChunks.push({ rows: sheetRowsWithBalance.slice(0, FIRST_PAGE_SPLIT_CAP), startIdx: 0 });
      for (let i = FIRST_PAGE_SPLIT_CAP; i < totalRows; i += NEXT_PAGE_CAP) {
        pageChunks.push({ rows: sheetRowsWithBalance.slice(i, i + NEXT_PAGE_CAP), startIdx: i });
      }
    }
    const totalPages = pageChunks.length;

    return pageChunks.map((chunk, pageIdx) => {
      const isFirstPage = pageIdx === 0;
      const isLastPage = pageIdx === totalPages - 1;
      const pageMinH = isPreview ? '1090px' : '278mm';

      return (
        <div
          key={pageIdx}
          className="karigar-a4-page"
          style={{
            fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
            color: '#1e293b',
            backgroundColor: '#fdfaf2',
            border: '3px double #b45309',
            borderRadius: '4px',
            padding: isPreview ? '14px 18px' : '5mm 7mm',
            boxSizing: 'border-box',
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: pageMinH,
            width: '100%',
            maxWidth: isPreview ? '794px' : '202mm',
            margin: isPreview ? '0 auto 20px auto' : '0 auto',
            boxShadow: isPreview ? '0 10px 30px rgba(0,0,0,0.45)' : 'none',
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact'
          }}
        >
          {/* Inner Gold Border Frame */}
          <div style={{
            position: 'absolute',
            top: '3px',
            left: '3px',
            right: '3px',
            bottom: '3px',
            border: '1.5px solid #d4af37',
            borderRadius: '3px',
            pointerEvents: 'none',
            zIndex: 0
          }} />

          {/* Subtle Centered Watermark */}
          <div style={{
            position: 'absolute',
            top: '52%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: '250px',
            height: '250px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 0
          }}>
            <img src="/logo.jpg" alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', opacity: 0.04 }} />
          </div>

          {/* TOP CONTENT: Header + Weaver Box + Summary + Table */}
          <div style={{ position: 'relative', zIndex: 1 }}>
            {isFirstPage ? (
              <>
                {/* Royal Reoti Handloom Header */}
                <div style={{
                  backgroundColor: '#fffef9',
                  color: '#4a2c11',
                  borderRadius: '6px',
                  padding: '7px 10px',
                  display: 'grid',
                  gridTemplateColumns: '1.45fr 1fr',
                  gap: '10px',
                  alignItems: 'center',
                  border: '1px solid #b45309',
                  boxShadow: '0 2px 6px rgba(180,83,9,0.08)',
                  marginBottom: '6px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <img
                      src="/logo.jpg"
                      alt="Reoti Handloom"
                      style={{
                        height: '58px',
                        width: '58px',
                        objectFit: 'contain',
                        borderRadius: '8px',
                        border: '1px solid #b45309',
                        backgroundColor: '#ffffff',
                        padding: '2px',
                        flexShrink: 0
                      }}
                    />
                    <div>
                      <h1 style={{ fontSize: '1.42rem', color: '#78350f', fontWeight: '800', margin: 0, lineHeight: '1.05', fontFamily: 'Georgia, serif' }}>
                        {DEFAULT_SETTINGS.shopName}
                      </h1>
                      <div style={{
                        backgroundColor: '#fef3c7',
                        color: '#78350f',
                        border: '1px solid #f59e0b',
                        padding: '1.5px 7px',
                        borderRadius: '14px',
                        fontSize: '0.65rem',
                        fontWeight: '700',
                        marginTop: '2px',
                        display: 'inline-block'
                      }}>
                        ✨ Something "MORE" In Maheshwari Handloom
                      </div>
                      <p style={{ margin: '2px 0 0 0', fontSize: '0.72rem', fontWeight: '600', color: '#451a03', lineHeight: '1.15' }}>
                        Manufacturer of Maheshwari Handloom Sarees, Dress Materials, &amp; Dupattas
                      </p>
                    </div>
                  </div>

                  <div style={{
                    backgroundColor: '#fef7e6',
                    border: '1px solid #f59e0b',
                    borderRadius: '6px',
                    padding: '5px 9px',
                    fontSize: '0.70rem',
                    color: '#451a03',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px'
                  }}>
                    <div style={{ borderBottom: '1px solid #fed7aa', paddingBottom: '1.5px', fontWeight: '600' }}>
                      📍 {DEFAULT_SETTINGS.shopAddress}
                    </div>
                    <div style={{ borderBottom: '1px solid #fed7aa', paddingBottom: '1.5px', fontWeight: '700' }}>
                      📞 {DEFAULT_SETTINGS.shopPhone}
                    </div>
                    <div style={{ borderBottom: '1px solid #fed7aa', paddingBottom: '1.5px' }}>
                      ✉️ {DEFAULT_SETTINGS.shopEmail}
                    </div>
                    <div style={{ fontWeight: '800', color: '#78350f' }}>
                      🏛️ GSTIN: {DEFAULT_SETTINGS.shopGSTIN}
                    </div>
                  </div>
                </div>

                {/* Statement Title Banner */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '6px',
                  backgroundColor: '#fef3c7',
                  border: '1px solid #f59e0b',
                  borderRadius: '5px',
                  padding: '4px 10px',
                  marginBottom: '6px'
                }}>
                  <div style={{ fontSize: '0.92rem', fontWeight: '800', color: '#78350f', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    WEAVER ACCOUNT STATEMENT
                    {(closedCycles.length > 0 || isViewingArchivedCycle || isViewingAllHistory) && viewedCycleLabel && (
                      <span style={{ fontSize: '0.72rem', fontWeight: '700', color: '#92400e', marginLeft: '8px', textTransform: 'none', letterSpacing: 0 }}>
                        ({viewedCycleLabel})
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '12px', fontSize: '0.74rem', color: '#451a03', fontWeight: '600' }}>
                    <span>Statement Date: <strong>{formatDisplayDate(todayStr)}</strong></span>
                    <span>Entries: <strong>{totalRows}</strong></span>
                    {totalPages > 1 && <span>Page: <strong>1 of {totalPages}</strong></span>}
                  </div>
                </div>

                {/* Proper Party / Weaver Details Box (Same style as Reoti Bill "Billed To / Purchased From") */}
                <div style={{
                  padding: '5px 10px',
                  border: '1px solid #d4af37',
                  borderRadius: '5px',
                  backgroundColor: '#fffef9',
                  marginBottom: '6px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px'
                }}>
                  <div>
                    <div style={{ fontSize: '0.62rem', fontWeight: '800', color: '#78350f', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid #fde68a', paddingBottom: '1px', marginBottom: '2px' }}>
                      Weaver / Karigar Account Details:
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '800', color: '#1e293b' }}>
                      {selectedKarigar.name}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '14px', fontSize: '0.74rem', color: '#451a03', fontWeight: '600' }}>
                    {selectedKarigar.phone && <span>Phone: <strong>{selectedKarigar.phone}</strong></span>}
                    {selectedKarigar.address && <span>Address: <strong>{selectedKarigar.address}</strong></span>}
                    {selectedStats.openingSigned !== 0 && (
                      <span>
                        Opening Balance: <strong>{formatCurrency(Math.abs(selectedStats.openingSigned))} ({selectedStats.openingSigned > 0 ? 'Payable' : 'Advance'})</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Vibrant 4-Box Summary Strip (Professional English) */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '6px',
                  marginBottom: '7px'
                }}>
                  <div style={{ backgroundColor: '#fffbeb', border: '1.5px solid #f59e0b', borderRadius: '5px', padding: '5px 8px' }}>
                    <div style={{ fontSize: '0.60rem', color: '#92400e', fontWeight: '800', letterSpacing: '0.3px' }}>TOTAL GOODS PURCHASED</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '900', color: '#b45309', marginTop: '1px' }}>
                      {formatCurrency(selectedStats.totalPurchase)}
                    </div>
                    <div style={{ fontSize: '0.61rem', color: '#78350f', fontWeight: '600' }}>
                      {selectedStats.totalPurchaseQty > 0 ? `${selectedStats.totalPurchaseQty} Pcs Sarees Received` : 'Sarees Purchased'}
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#faf5ff', border: '1.5px solid #a855f7', borderRadius: '5px', padding: '5px 8px' }}>
                    <div style={{ fontSize: '0.60rem', color: '#6b21a8', fontWeight: '800', letterSpacing: '0.3px' }}>YARN / MATERIAL ISSUED</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '900', color: '#7e22ce', marginTop: '1px' }}>
                      −{formatCurrency(selectedStats.totalYarnSale)}
                    </div>
                    <div style={{ fontSize: '0.61rem', color: '#581c87', fontWeight: '600' }}>
                      {selectedStats.totalYarnQty > 0 ? `${selectedStats.totalYarnQty} Qty Cotton Yarn / Bana` : 'Cotton Yarn Sale'}
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#ecfdf5', border: '1.5px solid #10b981', borderRadius: '5px', padding: '5px 8px' }}>
                    <div style={{ fontSize: '0.60rem', color: '#065f46', fontWeight: '800', letterSpacing: '0.3px' }}>TOTAL AMOUNT PAID</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '900', color: '#047857', marginTop: '1px' }}>
                      −{formatCurrency(selectedStats.totalPaid)}
                    </div>
                    <div style={{ fontSize: '0.61rem', color: '#065f46', fontWeight: '600' }}>
                      {selectedStats.totalAdvanceMarked > 0 ? `Includes Adv: ${formatCurrency(selectedStats.totalAdvanceMarked)}` : 'Cash / UPI / Bank Payments'}
                    </div>
                  </div>

                  <div style={{
                    backgroundColor: closingInfo.bg,
                    border: `2px solid ${closingInfo.border}`,
                    borderRadius: '5px',
                    padding: '5px 8px'
                  }}>
                    <div style={{ fontSize: '0.60rem', color: '#1e293b', fontWeight: '800', letterSpacing: '0.3px' }}>CLOSING BALANCE</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: '900', marginTop: '1px', color: closingInfo.color }}>
                      {closingInfo.text}
                    </div>
                    <div style={{ fontSize: '0.60rem', color: '#334155', fontWeight: '600' }}>{closingInfo.sub}</div>
                  </div>
                </div>
              </>
            ) : (
              /* Page 2+ Continuation Header (Back Page) */
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#fef3c7',
                border: '1px solid #b45309',
                borderRadius: '6px',
                padding: '6px 10px',
                marginBottom: '7px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <img src="/logo.jpg" alt="Reoti Handloom" style={{ width: '28px', height: '28px', borderRadius: '4px', border: '1px solid #b45309' }} />
                  <div>
                    <div style={{ fontWeight: '800', fontSize: '0.9rem', color: '#78350f' }}>
                      {DEFAULT_SETTINGS.shopName} — Weaver Account Statement
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#451a03', fontWeight: '600' }}>
                      Weaver: <strong>{selectedKarigar.name}</strong> {selectedKarigar.phone ? `• Phone: ${selectedKarigar.phone}` : ''} {selectedKarigar.address ? `• ${selectedKarigar.address}` : ''}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: '0.76rem', fontWeight: '800', color: '#78350f' }}>
                  Page {pageIdx + 1} of {totalPages}
                </div>
              </div>
            )}

            {/* Royal Colored Statement Table */}
            <table style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: tblFont,
              lineHeight: '1.2',
              backgroundColor: '#ffffff'
            }}>
              <thead>
                <tr style={{ backgroundColor: '#f7f1e1', color: '#78350f' }}>
                  <th style={{ border: '1px solid #d4af37', borderBottom: '2px solid #b45309', padding: cellPad, textAlign: 'center', width: '28px', fontWeight: '800' }}>#</th>
                  <th style={{ border: '1px solid #d4af37', borderBottom: '2px solid #b45309', padding: cellPad, textAlign: 'left', width: '78px', fontWeight: '800' }}>Date</th>
                  <th style={{ border: '1px solid #d4af37', borderBottom: '2px solid #b45309', padding: cellPad, textAlign: 'left', width: '116px', fontWeight: '800' }}>Voucher Type</th>
                  <th style={{ border: '1px solid #d4af37', borderBottom: '2px solid #b45309', padding: cellPad, textAlign: 'left', fontWeight: '800' }}>Particulars / Item</th>
                  <th style={{ border: '1px solid #d4af37', borderBottom: '2px solid #b45309', padding: cellPad, textAlign: 'center', width: '60px', fontWeight: '800' }}>Qty</th>
                  <th style={{ border: '1px solid #d4af37', borderBottom: '2px solid #b45309', padding: cellPad, textAlign: 'right', width: '60px', fontWeight: '800' }}>Rate</th>
                  <th style={{ border: '1px solid #d4af37', borderBottom: '2px solid #b45309', padding: cellPad, textAlign: 'right', width: '88px', fontWeight: '800' }}>Amount (₹)</th>
                  <th style={{ border: '1px solid #d4af37', borderBottom: '2px solid #b45309', padding: cellPad, textAlign: 'right', width: '110px', fontWeight: '800' }}>Balance</th>
                </tr>
              </thead>
              <tbody>
                {isFirstPage && hasOpeningRow && (() => {
                  const opBalInfo = formatEnglishBalance(selectedStats.openingSigned);
                  return (
                    <tr style={{ backgroundColor: '#fffbeb' }}>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, textAlign: 'center', color: '#92400e', fontWeight: '800' }}>B/F</td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, whiteSpace: 'nowrap', color: '#78350f', fontWeight: '700' }}>
                        {selectedKarigar.activeCycleStartDate && isViewingActiveCycle ? formatDisplayDate(selectedKarigar.activeCycleStartDate) : '—'}
                      </td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, whiteSpace: 'nowrap' }}>
                        <span style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '1px 6px', borderRadius: '4px', fontSize: badgeFont, fontWeight: '800', display: 'inline-block' }}>
                          Opening B/F
                        </span>
                      </td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, color: '#78350f', fontWeight: '700' }}>
                        Opening Balance Brought Forward (Previous Hisab)
                      </td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, textAlign: 'center', color: '#64748b' }}>—</td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, textAlign: 'right', color: '#64748b' }}>—</td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, textAlign: 'right', fontWeight: '800', color: opBalInfo.color, whiteSpace: 'nowrap' }}>
                        {opBalInfo.shortText}
                      </td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, textAlign: 'right', fontWeight: '800', color: opBalInfo.color, whiteSpace: 'nowrap' }}>
                        {opBalInfo.shortText}
                      </td>
                    </tr>
                  );
                })()}
                {chunk.rows.map((row, rIdx) => {
                  const globalIdx = chunk.startIdx + rIdx;
                  const isPayment = row.entryType === 'payment';
                  const isPurchase = row.entryType === 'purchase';
                  const typeLabel = isPurchase
                    ? 'Saree Purchase'
                    : (isPayment ? `${row.isAdvance ? 'Advance' : 'Paid'} (${row.paymentMode || 'Cash'})` : 'Yarn Issued');
                  const badgeBg = isPurchase ? '#fef3c7' : (isPayment ? (row.isAdvance ? '#cffafe' : '#d1fae5') : '#f3e8ff');
                  const badgeColor = isPurchase ? '#92400e' : (isPayment ? (row.isAdvance ? '#0e7490' : '#065f46') : '#6b21a8');
                  const amtPrefix = isPurchase ? '+' : '−';
                  const rBalInfo = formatEnglishBalance(row.runningBalance);

                  return (
                    <tr key={row.id} style={{ backgroundColor: globalIdx % 2 === 1 ? '#fcfaf4' : '#ffffff' }}>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, textAlign: 'center', color: '#64748b', fontWeight: '600' }}>{globalIdx + 1}</td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, whiteSpace: 'nowrap', color: '#0f172a', fontWeight: '600' }}>{formatDisplayDate(row.date)}</td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, whiteSpace: 'nowrap' }}>
                        <span style={{
                          backgroundColor: badgeBg,
                          color: badgeColor,
                          padding: '1px 6px',
                          borderRadius: '4px',
                          fontSize: badgeFont,
                          fontWeight: '800',
                          display: 'inline-block'
                        }}>
                          {typeLabel}
                        </span>
                      </td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, color: '#0f172a', fontWeight: '600' }}>
                        {row.description || (isPayment ? 'Payment' : '')}
                      </td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, textAlign: 'center', color: '#334155', whiteSpace: 'nowrap' }}>
                        {!isPayment && row.qty ? `${row.qty} ${row.unit || ''}` : '—'}
                      </td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, textAlign: 'right', color: '#334155', whiteSpace: 'nowrap' }}>
                        {!isPayment && row.rate ? `₹${row.rate}` : '—'}
                      </td>
                      <td style={{ border: '1px solid #e6dcc5', padding: cellPad, textAlign: 'right', fontWeight: '800', color: badgeColor, whiteSpace: 'nowrap' }}>
                        {amtPrefix}{formatCurrency(row.amount)}
                      </td>
                      <td style={{
                        border: '1px solid #e6dcc5',
                        padding: cellPad,
                        textAlign: 'right',
                        fontWeight: '800',
                        color: rBalInfo.color,
                        whiteSpace: 'nowrap'
                      }}>
                        {rBalInfo.shortText}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* BOTTOM ANCHOR: Continued note OR Final Statement Summary + Signatory */}
          <div style={{ position: 'relative', zIndex: 1, marginTop: 'auto', paddingTop: '6px' }}>
            {!isLastPage ? (
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderTop: '1.5px solid #b45309',
                paddingTop: '5px',
                fontSize: '0.74rem',
                color: '#78350f',
                fontWeight: '700'
              }}>
                <span>{DEFAULT_SETTINGS.shopName} — Weaver Account Statement ({selectedKarigar.name})</span>
                <span>Continued on Page {pageIdx + 2} (Back Page) →</span>
              </div>
            ) : (
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: '12px',
                borderTop: '2px solid #b45309',
                paddingTop: '7px'
              }}>
                <div style={{
                  flex: 1,
                  backgroundColor: '#fef7e6',
                  border: '1px solid #f59e0b',
                  borderRadius: '6px',
                  padding: '6px 10px',
                  fontSize: '0.74rem',
                  color: '#451a03'
                }}>
                  <div style={{ fontWeight: '800', color: '#78350f', marginBottom: '2px', fontSize: '0.76rem', textTransform: 'uppercase' }}>
                    ✨ Account Statement Summary — {selectedKarigar.name}
                  </div>
                  <div style={{ fontWeight: '600', lineHeight: '1.35' }}>
                    {selectedStats.openingSigned !== 0 && (
                      <span>
                        Opening: <strong>{formatCurrency(Math.abs(selectedStats.openingSigned))} ({selectedStats.openingSigned > 0 ? 'Payable' : 'Adv'})</strong> •{' '}
                      </span>
                    )}
                    Goods Purchased: <strong style={{ color: '#b45309' }}>{formatCurrency(selectedStats.totalPurchase)}</strong>
                    {' '}− Yarn Issued: <strong style={{ color: '#7e22ce' }}>{formatCurrency(selectedStats.totalYarnSale)}</strong>
                    {' '}− Amount Paid: <strong style={{ color: '#047857' }}>{formatCurrency(selectedStats.totalPaid)}</strong>
                    {' '}= <strong style={{ fontSize: '0.84rem', color: closingInfo.color }}>{closingInfo.text}</strong>
                  </div>
                </div>

                <div style={{ textAlign: 'center', minWidth: '155px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: '700', color: '#78350f' }}>
                    For <strong>{DEFAULT_SETTINGS.shopName}</strong>
                  </div>
                  <img
                    src="/signature.png"
                    alt="Authorized Signature"
                    style={{
                      height: '42px',
                      width: 'auto',
                      objectFit: 'contain',
                      margin: '2px 0'
                    }}
                  />
                  <div style={{ borderTop: '1px solid #b45309', width: '90%', paddingTop: '2px', fontSize: '0.70rem', color: '#78350f', fontWeight: '700' }}>
                    Authorized Signatory
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      );
    });
  };

  return (
    <div className="d-flex flex-column gap-5 animate-fade-in">
      {/* Top Workspace Header */}
      <div className="glass-card d-flex justify-between align-center flex-wrap gap-3 no-print" style={{ padding: '16px 20px' }}>
        <div className="d-flex align-center gap-3">
          <button className="btn btn-secondary btn-sm" onClick={onBackToHome}>
            <ArrowLeft size={16} /> Switch Store / Home
          </button>
          <img
            src="/logo.jpg"
            alt="Reoti Handloom"
            style={{ width: '44px', height: '44px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #06b6d4' }}
          />
          <div>
            <h1 className="brand-heading" style={{ fontSize: '1.45rem', color: '#22d3ee', margin: 0 }}>
              Reoti Karigar Hisab (कारीगर हिसाब / बुनकर खाता)
            </h1>
            <div className="d-flex align-center gap-3 flex-wrap" style={{ fontSize: '0.8rem' }}>
              <span className="text-muted">Date-Wise Editable Voucher Sheet: Saree Purchase, Cotton Yarn Sale & Paid / Advance</span>
              <span style={{ color: dbStatus.includes('🟢') ? '#10b981' : '#f59e0b', fontWeight: '600' }}>
                {dbStatus}
              </span>
            </div>
          </div>
        </div>

        <div className="d-flex gap-2 flex-wrap align-center">
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'sheet' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewMode('sheet')}
          >
            📋 Karigar Sheet
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'all_summary' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewMode('all_summary')}
          >
            <Users size={15} /> All Karigars ({profiles.length})
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
            <Download size={15} /> CSV
          </button>
          {selectedKarigar && viewMode !== 'all_summary' && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsPrintPreviewOpen(true)} style={{ borderColor: '#f59e0b', color: '#f59e0b' }}>
                <Eye size={15} /> Preview Sheet
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadPDF}>
                <Download size={15} /> PDF
              </button>
              <button type="button" className="btn btn-emerald btn-sm" onClick={handlePrint}>
                <Printer size={15} /> Print Sheet
              </button>
            </>
          )}
        </div>
      </div>

      {/* Overall Summary Strip (All Karigars) */}
      <div className="grid-4 no-print" style={{ gap: '14px' }}>
        <div className="glass-card" style={{ padding: '14px 16px' }}>
          <div className="text-muted" style={{ fontSize: '0.78rem' }}>All Karigars Purchase</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#f59e0b' }}>{formatCurrency(overallTotals.purchase)}</div>
        </div>
        <div className="glass-card" style={{ padding: '14px 16px' }}>
          <div className="text-muted" style={{ fontSize: '0.78rem' }}>Cotton Yarn / Bana Sale</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#a855f7' }}>{formatCurrency(overallTotals.yarnSale)}</div>
        </div>
        <div className="glass-card" style={{ padding: '14px 16px' }}>
          <div className="text-muted" style={{ fontSize: '0.78rem' }}>Total Paid / Advance</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#10b981' }}>{formatCurrency(overallTotals.paid)}</div>
        </div>
        <div className="glass-card" style={{ padding: '14px 16px', border: '1px solid rgba(239,68,68,0.35)' }}>
          <div className="text-muted" style={{ fontSize: '0.78rem' }}>Net Payable / Advance</div>
          <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#ef4444' }}>
            Dena: {formatCurrency(overallTotals.totalPayable)}
          </div>
          {overallTotals.totalAdvance > 0 && (
            <div style={{ fontSize: '0.78rem', fontWeight: '700', color: '#22d3ee' }}>
              Adv Jama: {formatCurrency(overallTotals.totalAdvance)}
            </div>
          )}
        </div>
      </div>

      {/* ALL KARIGARS MASTER SUMMARY VIEW */}
      {viewMode === 'all_summary' ? (
        <div className="glass-card table-container">
          <div className="d-flex justify-between align-center p-4 border-bottom flex-wrap gap-3">
            <div>
              <h3 className="brand-heading text-gold" style={{ margin: 0 }}>All Karigars Master Hisab Summary</h3>
              <p className="text-muted" style={{ fontSize: '0.82rem', margin: 0 }}>
                Click any Karigar row to open their editable date-wise sheet.
              </p>
            </div>
            <button type="button" className="btn btn-emerald btn-sm" onClick={openAddKarigarModal}>
              <Plus size={16} /> Add New Karigar
            </button>
          </div>
          <table className="custom-table">
            <thead>
              <tr>
                <th>Karigar Name</th>
                <th>Contact / Village</th>
                <th className="text-right">Opening</th>
                <th className="text-right" style={{ color: '#f59e0b' }}>Purchase (खरीदी)</th>
                <th className="text-right" style={{ color: '#a855f7' }}>Sale (Yarn / Bana)</th>
                <th className="text-right">Net Goods</th>
                <th className="text-right" style={{ color: '#10b981' }}>Paid / Advance</th>
                <th className="text-right">Final Hisab</th>
                <th className="text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody>
              {karigarDirectory.map(k => {
                const balInfo = renderBalanceLabel(k.stats.netClosing);

  return (
                  <tr
                    key={k.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setSelectedKarigarId(k.id);
                      setViewMode('sheet');
                    }}
                  >
                    <td>
                      <strong style={{ color: 'var(--accent-gold)', fontSize: '0.96rem' }}>{k.name}</strong>
                      <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                        {k.stats.count} active entries
                        {Array.isArray(k.closedCycles) && k.closedCycles.length > 0 && (
                          <span style={{ color: '#22d3ee', marginLeft: '6px' }}>• {k.closedCycles.length} saved sheet{k.closedCycles.length > 1 ? 's' : ''}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.82rem' }}>{k.phone || '-'}</div>
                      <div className="text-muted" style={{ fontSize: '0.74rem' }}>{k.address || ''}</div>
                    </td>
                    <td className="text-right">{k.stats.openingSigned !== 0 ? formatCurrency(k.stats.openingSigned) : '—'}</td>
                    <td className="text-right" style={{ color: '#f59e0b', fontWeight: '700' }}>{formatCurrency(k.stats.totalPurchase)}</td>
                    <td className="text-right" style={{ color: '#a855f7', fontWeight: '700' }}>{formatCurrency(k.stats.totalYarnSale)}</td>
                    <td className="text-right" style={{ fontWeight: '600' }}>{formatCurrency(k.stats.netGoodsPayable)}</td>
                    <td className="text-right" style={{ color: '#10b981', fontWeight: '700' }}>{formatCurrency(k.stats.totalPaid)}</td>
                    <td className="text-right">
                      <span
                        className="badge"
                        style={{ backgroundColor: balInfo.bg, color: balInfo.color, border: `1px solid ${balInfo.border}`, fontWeight: '800', padding: '4px 10px' }}
                      >
                        {balInfo.text}
                      </span>
                    </td>
                    <td className="text-right no-print" onClick={(e) => e.stopPropagation()}>
                      <div className="d-flex gap-1 justify-end">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditKarigarModal(k)}>
                          <Edit3 size={13} />
                        </button>
                        <button type="button" className="btn btn-rose btn-sm" onClick={() => handleDeleteProfile(k)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {karigarDirectory.length === 0 && (
                <tr>
                  <td colSpan={9} className="text-center text-muted" style={{ padding: '28px' }}>
                    No Karigar added yet. Click "+ Add New Karigar" to create your first weaver sheet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* MAIN SPLIT WORKSPACE: LEFT KARIGAR LIST + RIGHT BILL-STYLE EDITABLE SHEET */
        <div className="d-flex gap-5 flex-wrap w-full" style={{ alignItems: 'flex-start' }}>
          {/* LEFT PANEL: Per-Person Karigar Directory */}
          <div className="glass-card d-flex flex-column gap-3 no-print" style={{ flex: '0 0 275px', width: '275px', padding: '16px' }}>
            <div className="d-flex justify-between align-center">
              <h3 className="brand-heading text-gold" style={{ fontSize: '1.05rem', margin: 0 }}>
                Karigars ({profiles.length})
              </h3>
              <button type="button" className="btn btn-emerald btn-sm" onClick={openAddKarigarModal} style={{ fontWeight: '700' }}>
                <Plus size={15} /> Add Karigar
              </button>
            </div>

            <div style={{ position: 'relative' }}>
              <Search size={15} className="text-muted" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search karigar name / phone..."
                value={karigarSearch}
                onChange={(e) => setKarigarSearch(e.target.value)}
                style={{ paddingLeft: '32px', fontSize: '0.85rem' }}
              />
            </div>

            <div className="d-flex flex-column gap-2" style={{ maxHeight: '640px', overflowY: 'auto' }}>
              {filteredDirectory.map(k => {
                const isSelected = k.id === selectedKarigarId;
                const balInfo = renderBalanceLabel(k.stats.netClosing);

  return (
                  <div
                    key={k.id}
                    onClick={() => setSelectedKarigarId(k.id)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      border: isSelected ? '2px solid #22d3ee' : '1px solid var(--border-color)',
                      background: isSelected ? 'rgba(6, 182, 212, 0.1)' : 'rgba(255,255,255,0.02)',
                      transition: 'all 0.2s'
                    }}
                  >
                    <div className="d-flex justify-between align-center gap-2">
                      <strong style={{ fontSize: '0.95rem', color: isSelected ? '#22d3ee' : 'var(--text-primary)' }}>
                        {k.name}
                      </strong>
                      <div className="d-flex gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 5px' }}
                          onClick={() => openEditKarigarModal(k)}
                          title="Edit karigar details"
                        >
                          <Edit3 size={11} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-rose btn-sm"
                          style={{ padding: '2px 5px' }}
                          onClick={() => handleDeleteProfile(k)}
                          title="Delete karigar"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                    {(k.phone || k.address) && (
                      <div className="text-muted" style={{ fontSize: '0.73rem', marginTop: '2px' }}>
                        {k.phone ? `📞 ${k.phone}` : ''} {k.address ? `• ${k.address}` : ''}
                      </div>
                    )}
                    <div className="d-flex justify-between align-center mt-2" style={{ fontSize: '0.74rem' }}>
                      <span className="text-muted">
                        {k.stats.count} rows{Array.isArray(k.closedCycles) && k.closedCycles.length > 0 ? ` • ${k.closedCycles.length} saved` : ''}
                      </span>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '6px',
                          fontWeight: '700',
                          backgroundColor: balInfo.bg,
                          color: balInfo.color
                        }}
                      >
                        {balInfo.text}
                      </span>
                    </div>
                  </div>
                );
              })}
              {filteredDirectory.length === 0 && (
                <div className="text-center text-muted" style={{ padding: '20px 10px', fontSize: '0.84rem' }}>
                  {profiles.length === 0
                    ? 'Click "+ Add Karigar" to start maintaining weaver hisab (e.g. Sandip Bhaiya, Saddam Bhaiya).'
                    : 'No karigar matches your search.'}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: Selected Karigar Bill-Style Sheet */}
          <div style={{ flex: '1 1 680px', minWidth: '320px' }} className="d-flex flex-column gap-4">
            {!selectedKarigar ? (
              <div className="glass-card text-center" style={{ padding: '50px 24px' }}>
                <Users size={48} style={{ color: '#22d3ee', marginBottom: '12px' }} />
                <h2 className="brand-heading text-gold">Select or Add a Karigar</h2>
                <p className="text-muted" style={{ maxWidth: '480px', margin: '8px auto 18px auto', fontSize: '0.9rem' }}>
                  Maintain per-karigar Saree Purchases, Cotton Yarn / Bana Sales, and Cash/Bank Payments & Advances in a Bill-style editable date-wise sheet.
                </p>
                <button type="button" className="btn btn-emerald" onClick={openAddKarigarModal} style={{ fontWeight: '700' }}>
                  <Plus size={18} /> Add First Karigar (कारीगर जोड़ें)
                </button>
              </div>
            ) : (
              <>
              <div id="karigar-hisab-printable" className="d-flex flex-column gap-4 karigar-screen-only">
                {/* Karigar Header, Sheet Cycle Switcher & Date Filter */}
                <div className="glass-card d-flex flex-column gap-3" style={{ padding: '16px 20px' }}>
                  <div className="d-flex justify-between align-center flex-wrap gap-3">
                    <div>
                      <div style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--accent-gold)', fontWeight: '700' }}>
                        Reoti Handloom — Karigar Hisab Sheet
                      </div>
                      <div className="d-flex align-center gap-2 flex-wrap">
                        <h2 className="brand-heading" style={{ fontSize: '1.55rem', margin: '2px 0 4px 0', color: '#22d3ee' }}>
                          {selectedKarigar.name}
                        </h2>
                        <span
                          className="badge"
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: '700',
                            backgroundColor: isViewingActiveCycle ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.18)',
                            color: isViewingActiveCycle ? '#10b981' : '#fbbf24',
                            border: isViewingActiveCycle ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid rgba(245, 158, 11, 0.45)',
                            padding: '3px 9px'
                          }}
                        >
                          {isViewingActiveCycle ? `🟢 Active: ${activeCycleLabel}` : `📁 ${viewedCycleLabel}`}
                        </span>
                      </div>
                      <div className="d-flex gap-3 flex-wrap text-muted" style={{ fontSize: '0.82rem' }}>
                        {selectedKarigar.phone && (
                          <span className="d-flex align-center gap-1"><Phone size={13} /> {selectedKarigar.phone}</span>
                        )}
                        {selectedKarigar.address && (
                          <span className="d-flex align-center gap-1"><MapPin size={13} /> {selectedKarigar.address}</span>
                        )}
                        {selectedStats && selectedStats.openingSigned !== 0 && (
                          <span style={{ color: 'var(--accent-gold)', fontWeight: '700' }}>
                            Opening Balance (B/F): {formatCurrency(Math.abs(selectedStats.openingSigned))} ({selectedStats.openingSigned > 0 ? 'Payable' : 'Advance'})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="d-flex gap-2 align-end flex-wrap no-print">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={openNewCycleModal}
                        style={{
                          background: 'linear-gradient(135deg, rgba(6,182,212,0.22), rgba(16,185,129,0.22))',
                          border: '1px solid #22d3ee',
                          color: '#22d3ee',
                          fontWeight: '700',
                          padding: '7px 12px'
                        }}
                        title="Save current sheet safely without deleting anything & start a fresh Weekly/Monthly sheet"
                      >
                        <RefreshCw size={14} /> Close &amp; Start New Sheet
                      </button>
                      <div>
                        <label style={{ fontSize: '0.72rem', display: 'block' }} className="text-muted">Filter Type</label>
                        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ fontSize: '0.8rem', padding: '5px 8px' }}>
                          <option value="all">All Entries</option>
                          <option value="purchase">Purchase Only</option>
                          <option value="yarn_sale">Sale (Yarn/Bana) Only</option>
                          <option value="payment">Paid / Advance Only</option>
                        </select>
                      </div>
                      <div style={{ width: '132px' }}>
                        <label style={{ fontSize: '0.72rem', display: 'block' }} className="text-muted">From Date</label>
                        <DateInputDDMMYYYY value={fromDate} onChange={setFromDate} style={{ fontSize: '0.8rem', padding: '5px 26px 5px 8px' }} />
                      </div>
                      <div style={{ width: '132px' }}>
                        <label style={{ fontSize: '0.72rem', display: 'block' }} className="text-muted">To Date</label>
                        <DateInputDDMMYYYY value={toDate} onChange={setToDate} style={{ fontSize: '0.8rem', padding: '5px 26px 5px 8px' }} />
                      </div>
                      {(fromDate || toDate || typeFilter !== 'all') && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setFromDate(''); setToDate(''); setTypeFilter('all'); }}>
                          Reset
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Sheet Cycle / Period Switcher */}
                  {closedCycles.length > 0 && (
                    <div
                      className="d-flex align-center gap-2 flex-wrap no-print"
                      style={{
                        borderTop: '1px dashed rgba(212, 175, 55, 0.35)',
                        paddingTop: '10px'
                      }}
                    >
                      <span className="text-muted d-flex align-center gap-1" style={{ fontSize: '0.76rem', fontWeight: '700' }}>
                        <History size={13} style={{ color: 'var(--accent-gold)' }} /> Sheets / Periods:
                      </span>
                      <button
                        type="button"
                        className={`btn btn-sm ${isViewingActiveCycle ? 'btn-emerald' : 'btn-secondary'}`}
                        onClick={() => setViewCycleId('active')}
                        style={{ fontSize: '0.75rem', padding: '4px 10px', fontWeight: '700' }}
                      >
                        🟢 {activeCycleLabel} ({activeCycleAllEntries.length})
                      </button>
                      {[...closedCycles].reverse().map(cyc => {
                        const cycCount = entries.filter(e => e.karigarId === selectedKarigar.id && (e.cycleId || 'cycle_1') === cyc.id).length;
                        const isThis = viewCycleId === cyc.id;
                        return (
                          <button
                            key={cyc.id}
                            type="button"
                            className={`btn btn-sm ${isThis ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setViewCycleId(cyc.id)}
                            style={{
                              fontSize: '0.75rem',
                              padding: '4px 10px',
                              borderColor: isThis ? 'var(--accent-gold)' : undefined
                            }}
                            title={`Closed ${cyc.endDate ? formatDisplayDate(cyc.endDate) : ''}`}
                          >
                            <Archive size={12} /> {cyc.label} ({cycCount})
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        className={`btn btn-sm ${isViewingAllHistory ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setViewCycleId('all_history')}
                        style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                      >
                        📚 All Time Combined ({entries.filter(e => e.karigarId === selectedKarigar.id).length})
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={handleReopenLastClosedCycle}
                        style={{
                          fontSize: '0.75rem',
                          padding: '4px 10px',
                          marginLeft: 'auto',
                          borderColor: 'rgba(245, 158, 11, 0.5)',
                          color: '#fbbf24'
                        }}
                        title={`Bring "${closedCycles[closedCycles.length - 1]?.label}" back as Active Sheet`}
                      >
                        🔓 Reopen Last Closed Sheet
                      </button>
                    </div>
                  )}
                </div>

                {/* Per-Karigar KPI Cards */}
                {selectedStats && (() => {
                  const balInfo = renderBalanceLabel(selectedStats.netClosing);

  return (
                    <div className="grid-4" style={{ gap: '12px' }}>
                      <div className="glass-card" style={{ padding: '14px', borderTop: '3px solid #f59e0b' }}>
                        <div className="d-flex justify-between align-center">
                          <span className="text-muted" style={{ fontSize: '0.78rem' }}>Total Purchase (खरीदी)</span>
                          <ShoppingBag size={16} style={{ color: '#f59e0b' }} />
                        </div>
                        <div style={{ fontSize: '1.3rem', fontWeight: '800', color: '#f59e0b', marginTop: '4px' }}>
                          {formatCurrency(selectedStats.totalPurchase)}
                        </div>
                        <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                          {selectedStats.totalPurchaseQty > 0 ? `${selectedStats.totalPurchaseQty} Pcs` : 'Saree Purchase'}
                        </div>
                      </div>

                      <div className="glass-card" style={{ padding: '14px', borderTop: '3px solid #a855f7' }}>
                        <div className="d-flex justify-between align-center">
                          <span className="text-muted" style={{ fontSize: '0.78rem' }}>Total Sale (Yarn / Bana)</span>
                          <Sparkles size={16} style={{ color: '#a855f7' }} />
                        </div>
                        <div style={{ fontSize: '1.3rem', fontWeight: '800', color: '#c084fc', marginTop: '4px' }}>
                          -{formatCurrency(selectedStats.totalYarnSale)}
                        </div>
                        <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                          {selectedStats.totalYarnQty > 0 ? `${selectedStats.totalYarnQty} qty` : 'Cotton Yarn / Bana'}
                        </div>
                      </div>

                      <div className="glass-card" style={{ padding: '14px', borderTop: '3px solid #10b981' }}>
                        <div className="d-flex justify-between align-center">
                          <span className="text-muted" style={{ fontSize: '0.78rem' }}>Paid / Advance (दे दिया)</span>
                          <Wallet size={16} style={{ color: '#10b981' }} />
                        </div>
                        <div style={{ fontSize: '1.3rem', fontWeight: '800', color: '#10b981', marginTop: '4px' }}>
                          -{formatCurrency(selectedStats.totalPaid)}
                        </div>
                        <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                          {selectedStats.totalAdvanceMarked > 0 ? `Advance: ${formatCurrency(selectedStats.totalAdvanceMarked)}` : 'Cash / Bank Paid'}
                        </div>
                      </div>

                      <div className="glass-card" style={{ padding: '14px', border: `2px solid ${balInfo.border}`, background: balInfo.bg }}>
                        <div className="d-flex justify-between align-center">
                          <span style={{ fontSize: '0.78rem', fontWeight: '700', color: balInfo.color }}>Final Closing Hisab</span>
                          <CheckCircle2 size={16} style={{ color: balInfo.color }} />
                        </div>
                        <div style={{ fontSize: '1.3rem', fontWeight: '900', color: balInfo.color, marginTop: '4px' }}>
                          {balInfo.text}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: balInfo.color, opacity: 0.9 }}>
                          {balInfo.sub}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* BILL-STYLE QUICK ENTRY BAR (Only on Active Sheet; Archived/All History shows safe banner) */}
                {!isViewingActiveCycle ? (
                  <div
                    className="glass-card d-flex justify-between align-center flex-wrap gap-3 no-print"
                    style={{
                      padding: '14px 18px',
                      border: '1px solid rgba(245, 158, 11, 0.5)',
                      background: 'rgba(245, 158, 11, 0.08)'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: '800', color: '#fbbf24', fontSize: '0.94rem' }}>
                        📁 Viewing {isViewingAllHistory ? 'All Time Combined History' : `Saved / Closed Sheet: ${viewedCycleLabel}`}
                      </div>
                      <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                        Sabhi purani entries 100% safe &amp; database mein saved hain. Aap is sheet ko Preview, Print ya PDF export kar sakte hain. Nayi entry add karne ke liye Active Sheet par wapas jayein.
                      </div>
                    </div>
                    <div className="d-flex gap-2 flex-wrap">
                      {isViewingArchivedCycle && viewedClosedCycle && viewedClosedCycle.id === closedCycles[closedCycles.length - 1]?.id && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={handleReopenLastClosedCycle}
                          style={{
                            fontWeight: '700',
                            backgroundColor: 'rgba(245, 158, 11, 0.2)',
                            border: '1px solid #f59e0b',
                            color: '#fbbf24'
                          }}
                        >
                          🔓 Reopen This Sheet (Wapas Active Karein)
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-emerald btn-sm"
                        onClick={() => setViewCycleId('active')}
                        style={{ fontWeight: '700' }}
                      >
                        ↩ Back to Active Sheet ({activeCycleLabel})
                      </button>
                    </div>
                  </div>
                ) : (
                <div className="glass-card d-flex flex-column gap-3 no-print" style={{ padding: '14px 16px' }}>
                  {/* Row A: Open Purchase / Sale Entry */}
                  <form onSubmit={handleAddGoodsRow} className="d-flex gap-2 flex-wrap align-end">
                    <div style={{ flex: '0 0 135px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '600', display: 'block', marginBottom: '3px' }}>Date *</label>
                      <DateInputDDMMYYYY
                        value={newGoodsRow.date}
                        onChange={(iso) => setNewGoodsRow({ ...newGoodsRow, date: iso })}
                        required
                      />
                    </div>

                    <div style={{ flex: '0 0 185px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '700', display: 'block', marginBottom: '3px', color: 'var(--accent-gold)' }}>
                        Sale / Purchase *
                      </label>
                      <select
                        value={newGoodsRow.entryType}
                        onChange={(e) => {
                          const t = e.target.value;
                          setNewGoodsRow(prev => {
                            const currDesc = (prev.description || '').trim();
                            const isDefaultDesc = !currDesc || currDesc.toLowerCase() === 'saree' || currDesc.toLowerCase() === 'cotton yarn';
                            return {
                              ...prev,
                              entryType: t,
                              unit: t === 'yarn_sale' ? 'Patti' : 'Pcs',
                              description: isDefaultDesc ? (t === 'yarn_sale' ? 'Cotton Yarn' : 'Saree') : prev.description
                            };
                          });
                        }}
                        style={{
                          fontWeight: '700',
                          color: newGoodsRow.entryType === 'purchase' ? '#f59e0b' : '#c084fc',
                          borderColor: newGoodsRow.entryType === 'purchase' ? 'rgba(245,158,11,0.5)' : 'rgba(168,85,247,0.5)'
                        }}
                      >
                        <option value="purchase">Purchase (Saree)</option>
                        <option value="yarn_sale">Sale (Cotton Yarn)</option>
                      </select>
                    </div>

                    <div style={{ flex: '1 1 170px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '600', display: 'block', marginBottom: '3px' }}>
                        Item Name / Description
                      </label>
                      <input
                        type="text"
                        placeholder={newGoodsRow.entryType === 'purchase' ? 'e.g. Zari Checks Saree, 2 Shaded...' : 'e.g. Cotton Yarn, Bana, 2 Patti...'}
                        value={newGoodsRow.description}
                        onChange={(e) => setNewGoodsRow({ ...newGoodsRow, description: e.target.value })}
                      />
                    </div>

                    <div style={{ flex: '0 0 72px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '600', display: 'block', marginBottom: '3px' }}>Qty</label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Opt"
                        value={newGoodsRow.qty}
                        onChange={(e) => handleNewGoodsQtyRate('qty', e.target.value)}
                      />
                    </div>

                    <div style={{ flex: '0 0 80px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '600', display: 'block', marginBottom: '3px' }}>Unit</label>
                      <select
                        value={newGoodsRow.unit}
                        onChange={(e) => setNewGoodsRow({ ...newGoodsRow, unit: e.target.value })}
                      >
                        <option value="Pcs">Pcs</option>
                        <option value="Patti">Patti</option>
                        <option value="Kg">Kg</option>
                        <option value="Cone">Cone</option>
                        <option value="Bundle">Bundle</option>
                      </select>
                    </div>

                    <div style={{ flex: '0 0 88px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '600', display: 'block', marginBottom: '3px' }}>Rate (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Opt"
                        value={newGoodsRow.rate}
                        onChange={(e) => handleNewGoodsQtyRate('rate', e.target.value)}
                      />
                    </div>

                    <div style={{ flex: '0 0 125px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '700', display: 'block', marginBottom: '3px', color: newGoodsRow.entryType === 'purchase' ? '#f59e0b' : '#c084fc' }}>
                        Amount (₹) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Direct ₹"
                        value={newGoodsRow.amount}
                        onChange={(e) => setNewGoodsRow({ ...newGoodsRow, amount: e.target.value })}
                        required
                        style={{ fontWeight: '800' }}
                      />
                    </div>

                    <button
                      type="submit"
                      className="btn"
                      style={{
                        fontWeight: '700',
                        backgroundColor: newGoodsRow.entryType === 'purchase' ? '#f59e0b' : '#a855f7',
                        borderColor: newGoodsRow.entryType === 'purchase' ? '#f59e0b' : '#a855f7',
                        color: newGoodsRow.entryType === 'purchase' ? '#000' : '#fff'
                      }}
                    >
                      <Plus size={16} /> Add {newGoodsRow.entryType === 'purchase' ? 'Purchase' : 'Sale'}
                    </button>
                  </form>

                  {/* Row B: Quick Payment / Advance Entry */}
                  <form
                    onSubmit={handleAddPaymentRow}
                    className="d-flex gap-2 flex-wrap align-end"
                    style={{ borderTop: '1px dashed rgba(16, 185, 129, 0.35)', paddingTop: '10px' }}
                  >
                    <div style={{ flex: '0 0 135px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '600', display: 'block', marginBottom: '3px', color: '#10b981' }}>Pay Date *</label>
                      <DateInputDDMMYYYY
                        value={newPayRow.date}
                        onChange={(iso) => setNewPayRow({ ...newPayRow, date: iso })}
                        required
                      />
                    </div>

                    <div style={{ flex: '1 1 180px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '600', display: 'block', marginBottom: '3px', color: '#10b981' }}>
                        Payment / Advance Note
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Cash Paid, SBI Transfer, Advance..."
                        value={newPayRow.description}
                        onChange={(e) => setNewPayRow({ ...newPayRow, description: e.target.value })}
                      />
                    </div>

                    <div style={{ flex: '0 0 125px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '600', display: 'block', marginBottom: '3px' }}>Mode</label>
                      <select
                        value={newPayRow.paymentMode}
                        onChange={(e) => setNewPayRow({ ...newPayRow, paymentMode: e.target.value })}
                      >
                        <option value="Cash">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Cheque">Cheque</option>
                      </select>
                    </div>

                    <div style={{ flex: '0 0 auto', paddingBottom: '7px' }}>
                      <label className="d-flex align-center gap-2" style={{ cursor: 'pointer', fontSize: '0.8rem', fontWeight: '700', color: '#22d3ee', margin: 0 }}>
                        <input
                          type="checkbox"
                          checked={newPayRow.isAdvance}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setNewPayRow(prev => {
                              const curr = (prev.description || '').trim();
                              const isDefault = !curr || curr.toLowerCase() === 'payment' || curr.toLowerCase() === 'advance';
                              return {
                                ...prev,
                                isAdvance: checked,
                                description: isDefault ? (checked ? 'Advance' : 'Payment') : prev.description
                              };
                            });
                          }}
                          style={{ width: 'auto' }}
                        />
                        Advance (एडवांस)
                      </label>
                    </div>

                    <div style={{ flex: '0 0 130px' }}>
                      <label style={{ fontSize: '0.74rem', fontWeight: '700', display: 'block', marginBottom: '3px', color: '#10b981' }}>
                        Paid / Adv (₹) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={newPayRow.amount}
                        onChange={(e) => setNewPayRow({ ...newPayRow, amount: e.target.value })}
                        required
                        style={{ fontWeight: '800' }}
                      />
                    </div>

                    <button type="submit" className="btn btn-emerald" style={{ fontWeight: '700' }}>
                      <Plus size={16} /> Add Paid / Advance
                    </button>
                  </form>
                </div>
                )}

                {/* BILL-STYLE UNIFIED DATE-WISE EDITABLE SHEET TABLE */}
                <div className="glass-card table-container">
                  <div className="d-flex justify-between align-center p-3 border-bottom flex-wrap gap-2">
                    <div className="d-flex align-center gap-2">
                      <h3 className="brand-heading text-gold" style={{ fontSize: '1.05rem', margin: 0 }}>
                        Hisab Sheet (Voucher Rows — Date Wise)
                      </h3>
                      <span className="text-muted no-print" style={{ fontSize: '0.76rem' }}>
                        (Har row me Date, Sale/Purchase, Item, Qty, Rate ya direct Amount seedhe edit kar sakte hain)
                      </span>
                    </div>
                    <span className="badge badge-gold" style={{ fontSize: '0.75rem' }}>
                      {sheetRowsWithBalance.length} Rows
                    </span>
                  </div>

                  <table className="custom-table" style={{ fontSize: '0.86rem' }}>
                    <thead>
                      <tr>
                        <th style={{ width: '36px' }}>#</th>
                        <th style={{ width: '132px' }}>Date</th>
                        <th style={{ width: '148px' }}>Sale / Purchase</th>
                        <th>Item Name / Particulars</th>
                        <th style={{ width: '76px' }}>Qty</th>
                        <th style={{ width: '90px' }}>Rate (₹)</th>
                        <th className="text-right" style={{ width: '126px' }}>Amount (₹)</th>
                        <th className="text-right" style={{ width: '125px' }}>Running Hisab</th>
                        <th className="text-center no-print" style={{ width: '48px' }}>Del</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedStats && selectedStats.openingSigned !== 0 && (() => {
                        const opInfo = renderBalanceLabel(selectedStats.openingSigned);
                        return (
                          <tr style={{ backgroundColor: 'rgba(245, 158, 11, 0.08)' }}>
                            <td style={{ fontWeight: '800', color: 'var(--accent-gold)' }}>B/F</td>
                            <td className="text-muted" style={{ fontSize: '0.8rem' }}>
                              {selectedKarigar.activeCycleStartDate && isViewingActiveCycle ? formatDisplayDate(selectedKarigar.activeCycleStartDate) : '—'}
                            </td>
                            <td>
                              <span className="badge badge-gold" style={{ fontSize: '0.72rem', fontWeight: '700' }}>
                                Opening B/F
                              </span>
                            </td>
                            <td style={{ fontWeight: '700', color: 'var(--accent-gold)' }}>
                              Opening Balance Carried Forward (Previous Hisab)
                            </td>
                            <td className="text-muted">—</td>
                            <td className="text-muted">—</td>
                            <td className="text-right" style={{ fontWeight: '800', color: opInfo.color }}>
                              {opInfo.text}
                            </td>
                            <td className="text-right" style={{ fontWeight: '800', color: opInfo.color, whiteSpace: 'nowrap' }}>
                              {opInfo.text}
                            </td>
                            <td className="text-center no-print text-muted" style={{ fontSize: '0.72rem' }}>—</td>
                          </tr>
                        );
                      })()}
                      {sheetRowsWithBalance.map((row, idx) => {
                        const isPayment = row.entryType === 'payment';
                        const isPurchase = row.entryType === 'purchase';
                        const balInfo = renderBalanceLabel(row.runningBalance);
                        const rowAccent = isPurchase ? '#f59e0b' : (isPayment ? '#10b981' : '#c084fc');


  return (
                          <tr key={row.id}>
                            <td className="text-muted" style={{ fontWeight: '700' }}>{idx + 1}</td>

                            {/* Editable Date (dd/mm/yyyy) */}
                            <td>
                              <DateInputDDMMYYYY
                                value={row.date || ''}
                                onChange={(iso) => handleInlineRowChange(row.id, 'date', iso, true)}
                                required
                                deferSync
                                style={{ fontSize: '0.8rem', padding: '5px 24px 5px 6px' }}
                              />
                            </td>

                            {/* Open Type Field: 2 options (Purchase / Sale) for goods, or Payment/Advance selector */}
                            <td>
                              {isPayment ? (
                                <div className="d-flex flex-column gap-1">
                                  <select
                                    value={row.paymentMode || 'Cash'}
                                    onChange={(e) => handleInlineRowChange(row.id, 'paymentMode', e.target.value, true)}
                                    style={{
                                      fontSize: '0.78rem',
                                      padding: '4px 6px',
                                      fontWeight: '700',
                                      color: '#10b981',
                                      borderColor: 'rgba(16, 185, 129, 0.45)'
                                    }}
                                  >
                                    <option value="Cash">Paid: Cash</option>
                                    <option value="UPI">Paid: UPI</option>
                                    <option value="Bank Transfer">Paid: Bank</option>
                                    <option value="Cheque">Paid: Cheque</option>
                                  </select>
                                  <label className="d-flex align-center gap-1" style={{ fontSize: '0.7rem', color: '#22d3ee', cursor: 'pointer', margin: 0 }}>
                                    <input
                                      type="checkbox"
                                      checked={Boolean(row.isAdvance)}
                                      onChange={(e) => handleInlineRowChange(row.id, 'isAdvance', e.target.checked, true)}
                                      style={{ width: 'auto' }}
                                    />
                                    Advance
                                  </label>
                                </div>
                              ) : (
                                <select
                                  value={row.entryType}
                                  onChange={(e) => handleInlineRowChange(row.id, 'entryType', e.target.value, true)}
                                  style={{
                                    fontSize: '0.8rem',
                                    padding: '5px 6px',
                                    fontWeight: '700',
                                    color: rowAccent,
                                    borderColor: isPurchase ? 'rgba(245, 158, 11, 0.45)' : 'rgba(168, 85, 247, 0.45)'
                                  }}
                                >
                                  <option value="purchase">Purchase</option>
                                  <option value="yarn_sale">Sale (Yarn/Bana)</option>
                                </select>
                              )}
                            </td>

                            {/* Editable Item / Particulars */}
                            <td>
                              <input
                                type="text"
                                value={row.description || ''}
                                placeholder={isPayment ? 'Payment / Advance note...' : (isPurchase ? 'Saree item name...' : 'Cotton yarn / bana...')}
                                onChange={(e) => handleInlineRowChange(row.id, 'description', e.target.value, false)}
                                onBlur={() => handleRowBlurSave(row.id)}
                                style={{ fontSize: '0.84rem', padding: '5px 8px', width: '100%' }}
                              />
                            </td>

                            {/* Editable Qty (or blank for payment) */}
                            <td>
                              {isPayment ? (
                                <span className="text-muted" style={{ fontSize: '0.75rem' }}>—</span>
                              ) : (
                                <div className="d-flex flex-column gap-1">
                                  <input
                                    type="number"
                                    step="0.01"
                                    placeholder="-"
                                    value={row.qty !== undefined && row.qty !== null ? row.qty : ''}
                                    onChange={(e) => handleInlineRowChange(row.id, 'qty', e.target.value, false)}
                                    onBlur={() => handleRowBlurSave(row.id)}
                                    style={{ fontSize: '0.8rem', padding: '4px 6px', width: '100%' }}
                                  />
                                  <span className="text-muted" style={{ fontSize: '0.68rem', textAlign: 'center' }}>{row.unit || 'Pcs'}</span>
                                </div>
                              )}
                            </td>

                            {/* Editable Rate (or blank for payment) */}
                            <td>
                              {isPayment ? (
                                <span className="text-muted" style={{ fontSize: '0.75rem' }}>—</span>
                              ) : (
                                <input
                                  type="number"
                                  step="0.01"
                                  placeholder="-"
                                  value={row.rate !== undefined && row.rate !== null ? row.rate : ''}
                                  onChange={(e) => handleInlineRowChange(row.id, 'rate', e.target.value, false)}
                                  onBlur={() => handleRowBlurSave(row.id)}
                                  style={{ fontSize: '0.8rem', padding: '4px 6px', width: '100%' }}
                                />
                              )}
                            </td>

                            {/* Editable Direct Amount */}
                            <td className="text-right">
                              <input
                                type="number"
                                step="0.01"
                                value={row.amount !== undefined && row.amount !== null ? row.amount : ''}
                                onChange={(e) => handleInlineRowChange(row.id, 'amount', e.target.value, false)}
                                onBlur={() => handleRowBlurSave(row.id)}
                                style={{
                                  fontSize: '0.9rem',
                                  padding: '5px 7px',
                                  width: '100%',
                                  textAlign: 'right',
                                  fontWeight: '800',
                                  color: rowAccent
                                }}
                              />
                              <div style={{ fontSize: '0.68rem', color: rowAccent, marginTop: '2px', opacity: 0.85 }}>
                                {isPurchase ? '+ Purchase' : (isPayment ? (row.isAdvance ? '− Advance' : '− Paid') : '− Yarn Sale')}
                              </div>
                            </td>

                            {/* Running Balance */}
                            <td className="text-right" style={{ fontWeight: '800', color: balInfo.color, whiteSpace: 'nowrap' }}>
                              {balInfo.text}
                            </td>

                            {/* Delete */}
                            <td className="text-center no-print">
                              <button
                                type="button"
                                className="btn btn-rose btn-sm"
                                style={{ padding: '4px 7px' }}
                                onClick={() => handleDeleteEntry(row)}
                                title="Delete row"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {sheetRowsWithBalance.length === 0 && (
                        <tr>
                          <td colSpan={9} className="text-center text-muted" style={{ padding: '26px' }}>
                            No entries yet for {selectedKarigar.name}. Use the bar above to add Purchase, Sale (Yarn/Bana), or Paid / Advance!
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Final Step-by-Step Hisab Box */}
                {selectedStats && (
                  <div className="glass-card" style={{ padding: '16px 20px', border: '1px solid var(--accent-gold)' }}>
                    <h4 className="brand-heading text-gold" style={{ fontSize: '1rem', marginBottom: '10px' }}>
                      Final Hisab Calculation ({selectedKarigar.name})
                    </h4>
                    <div className="d-flex justify-between align-center flex-wrap gap-3" style={{ fontSize: '0.92rem' }}>
                      <div className="d-flex gap-4 flex-wrap align-center">
                        {selectedStats.openingSigned !== 0 && (
                          <span>
                            Opening (B/F):{' '}
                            <strong style={{ color: 'var(--accent-gold)' }}>
                              {formatCurrency(Math.abs(selectedStats.openingSigned))} ({selectedStats.openingSigned > 0 ? 'Payable' : 'Advance'})
                            </strong>
                          </span>
                        )}
                        <span>Purchase: <strong style={{ color: '#f59e0b' }}>{formatCurrency(selectedStats.totalPurchase)}</strong></span>
                        <span>− Sale (Yarn/Bana): <strong style={{ color: '#c084fc' }}>{formatCurrency(selectedStats.totalYarnSale)}</strong></span>
                        <span>= Net Goods: <strong>{formatCurrency(selectedStats.netGoodsPayable)}</strong></span>
                        <span>− Paid / Adv: <strong style={{ color: '#10b981' }}>{formatCurrency(selectedStats.totalPaid)}</strong></span>
                      </div>
                      <div style={{ fontSize: '1.15rem', fontWeight: '900', color: renderBalanceLabel(selectedStats.netClosing).color }}>
                        = {renderBalanceLabel(selectedStats.netClosing).text}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* PRINT-ONLY ROYAL MULTI-PAGE REOTI HANDLOOM SHEET */}
              <div id="karigar-hisab-print-sheet" className="karigar-print-only">
                {renderRoyalKarigarPages(false)}
              </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal: Royal Sheet Print Preview */}
      {isPrintPreviewOpen && selectedKarigar && createPortal(
        <div className="modal-overlay no-print" style={{ zIndex: 9999 }} onClick={() => setIsPrintPreviewOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '860px', width: '96%', maxHeight: '92vh' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header d-flex justify-between align-center">
              <h3 className="brand-heading text-gold d-flex align-center gap-2" style={{ margin: 0 }}>
                <Eye size={18} /> Reoti Karigar Hisab — Royal Print Preview ({selectedKarigar.name})
              </h3>
              <div className="d-flex gap-2 align-center">
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadPDF}>
                  <Download size={14} /> Download PDF
                </button>
                <button
                  type="button"
                  className="btn btn-emerald btn-sm"
                  onClick={() => {
                    setIsPrintPreviewOpen(false);
                    setTimeout(() => window.print(), 100);
                  }}
                >
                  <Printer size={14} /> Print Now
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsPrintPreviewOpen(false)}>✕</button>
              </div>
            </div>
            <div className="modal-body" style={{ backgroundColor: '#1e293b', padding: '20px', overflowY: 'auto' }}>
              {renderRoyalKarigarPages(true)}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal: Add / Edit Karigar Profile */}
      {isProfileModalOpen && createPortal(
        <div className="modal-overlay no-print" style={{ zIndex: 9999 }} onClick={() => setIsProfileModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '500px', width: '92%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header d-flex justify-between align-center">
              <h3 className="brand-heading text-gold d-flex align-center gap-2" style={{ margin: 0 }}>
                <Users size={18} /> {profileForm.id ? 'Edit Karigar Details' : 'Add New Karigar (कारीगर जोड़ें)'}
              </h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsProfileModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleSaveProfile} style={{ padding: '20px' }} className="d-flex flex-column gap-3">
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                  Karigar / Weaver Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Sandip Bhaiya, Saddam Bhaiya"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  required
                  autoFocus
                />
              </div>

              <div className="grid-2" style={{ gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                    Phone Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 98260xxxxx"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                    Village / Address
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Maheshwar"
                    value={profileForm.address}
                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid-2" style={{ gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                    Old / Opening Balance (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00 (Optional)"
                    value={profileForm.openingBalance}
                    onChange={(e) => setProfileForm({ ...profileForm, openingBalance: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.82rem', fontWeight: '600', display: 'block', marginBottom: '4px' }}>
                    Opening Balance Type
                  </label>
                  <select
                    value={profileForm.openingType}
                    onChange={(e) => setProfileForm({ ...profileForm, openingType: e.target.value })}
                  >
                    <option value="payable">Payable (Karigar ko Dena Hai)</option>
                    <option value="advance">Advance (Karigar ke paas Advance)</option>
                  </select>
                </div>
              </div>

              <div className="d-flex justify-end gap-2 mt-2">
                <button type="button" className="btn btn-secondary" onClick={() => setIsProfileModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-emerald" style={{ fontWeight: '700' }}>
                  💾 Save Karigar
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal: Close Current Sheet & Start New Cycle (Weekly / Monthly / Custom) */}
      {isNewCycleModalOpen && selectedKarigar && activeCycleLiveStats && createPortal(
        <div className="modal-overlay no-print" style={{ zIndex: 9999 }} onClick={() => setIsNewCycleModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '560px', width: '94%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header d-flex justify-between align-center">
              <h3 className="brand-heading text-gold d-flex align-center gap-2" style={{ margin: 0 }}>
                <RefreshCw size={18} /> Close Sheet &amp; Start New Hisab (Weekly / Monthly)
              </h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsNewCycleModalOpen(false)}>✕</button>
            </div>

            <form onSubmit={handleStartNewCycle} style={{ padding: '20px' }} className="d-flex flex-column gap-3">
              {/* Zero Data Loss Guarantee + Current Summary */}
              <div style={{
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                borderRadius: '8px',
                padding: '10px 14px',
                fontSize: '0.82rem'
              }}>
                <div style={{ fontWeight: '800', color: '#10b981', marginBottom: '4px' }}>
                  🛡️ Purana Hisab Bilkul Delete Nahi Hoga!
                </div>
                <div className="text-muted" style={{ fontSize: '0.78rem', lineHeight: '1.4' }}>
                  Abhi ke <strong>{activeCycleAllEntries.length} rows</strong> permanently saved rahenge ("Sheets / Periods" me kabhi bhi dekh, edit ya print kar sakte hain). Naya sheet <strong>0 rows</strong> se cleanly start hoga.
                </div>
                <div className="d-flex justify-between align-center flex-wrap gap-2 mt-2" style={{ borderTop: '1px dashed rgba(16,185,129,0.3)', paddingTop: '6px', fontSize: '0.8rem' }}>
                  <span>Purchase: <strong style={{ color: '#f59e0b' }}>{formatCurrency(activeCycleLiveStats.totalPurchase)}</strong></span>
                  <span>Sale: <strong style={{ color: '#c084fc' }}>{formatCurrency(activeCycleLiveStats.totalYarnSale)}</strong></span>
                  <span>Paid: <strong style={{ color: '#10b981' }}>{formatCurrency(activeCycleLiveStats.totalPaid)}</strong></span>
                  <span>
                    Closing:{' '}
                    <strong style={{ color: renderBalanceLabel(activeCycleLiveStats.netClosing).color }}>
                      {renderBalanceLabel(activeCycleLiveStats.netClosing).text}
                    </strong>
                  </span>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                  1. Purani Sheet ka Naam (Archive Name — jo save hogi)
                </label>
                <input
                  type="text"
                  value={cycleForm.oldCycleLabel}
                  onChange={(e) => setCycleForm({ ...cycleForm, oldCycleLabel: e.target.value })}
                  placeholder="e.g. Sheet #1 (Up to 22/12/2026)"
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                  2. Naya Cycle Type Chunein (Weekly / Monthly / Custom)
                </label>
                <div className="d-flex gap-2">
                  {[
                    { id: 'weekly', label: '📅 Weekly' },
                    { id: 'monthly', label: '🗓️ Monthly' },
                    { id: 'custom', label: '✨ Custom' }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`btn btn-sm ${cycleForm.periodType === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ flex: 1, fontWeight: '700' }}
                      onClick={() => {
                        const nextNum = closedCycles.length + 2;
                        setCycleForm(prev => ({
                          ...prev,
                          periodType: opt.id,
                          newCycleLabel: buildDefaultCycleLabel(opt.id, nextNum, prev.newStartDate)
                        }));
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid-2" style={{ gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Nayi Sheet ka Naam *
                  </label>
                  <input
                    type="text"
                    value={cycleForm.newCycleLabel}
                    onChange={(e) => setCycleForm({ ...cycleForm, newCycleLabel: e.target.value })}
                    placeholder="e.g. Weekly Sheet #2"
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '4px' }}>
                    Nayi Sheet Start Date
                  </label>
                  <DateInputDDMMYYYY
                    value={cycleForm.newStartDate}
                    onChange={(iso) => {
                      const nextNum = closedCycles.length + 2;
                      setCycleForm(prev => ({
                        ...prev,
                        newStartDate: iso,
                        closeEndDate: iso,
                        newCycleLabel: buildDefaultCycleLabel(prev.periodType, nextNum, iso)
                      }));
                    }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: '700', display: 'block', marginBottom: '6px' }}>
                  3. Closing Balance ka Kya Karna Hai?
                </label>
                <div className="d-flex flex-column gap-2">
                  <label
                    className="d-flex align-center gap-2"
                    style={{
                      padding: '9px 12px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      border: cycleForm.carryForward ? '1.5px solid #22d3ee' : '1px solid var(--border-color)',
                      background: cycleForm.carryForward ? 'rgba(6, 182, 212, 0.1)' : 'transparent',
                      margin: 0
                    }}
                  >
                    <input
                      type="radio"
                      name="carryForwardChoice"
                      checked={cycleForm.carryForward}
                      onChange={() => setCycleForm({ ...cycleForm, carryForward: true })}
                      style={{ width: 'auto' }}
                    />
                    <div style={{ fontSize: '0.82rem' }}>
                      <strong style={{ color: '#22d3ee' }}>
                        Carry Forward Closing Balance ({renderBalanceLabel(activeCycleLiveStats.netClosing).text})
                      </strong>
                      <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                        Recommended: Nayi sheet mein Opening Balance (B/F) ban kar aage judega.
                      </div>
                    </div>
                  </label>

                  <label
                    className="d-flex align-center gap-2"
                    style={{
                      padding: '9px 12px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      border: !cycleForm.carryForward ? '1.5px solid #10b981' : '1px solid var(--border-color)',
                      background: !cycleForm.carryForward ? 'rgba(16, 185, 129, 0.1)' : 'transparent',
                      margin: 0
                    }}
                  >
                    <input
                      type="radio"
                      name="carryForwardChoice"
                      checked={!cycleForm.carryForward}
                      onChange={() => setCycleForm({ ...cycleForm, carryForward: false })}
                      style={{ width: 'auto' }}
                    />
                    <div style={{ fontSize: '0.82rem' }}>
                      <strong style={{ color: '#10b981' }}>Start Fresh from ₹0.00 (Nil Opening Balance)</strong>
                      <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                        Tab use karein jab purana hisab ₹0 par settle/clear ho gaya ho.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              <div className="d-flex justify-end gap-2 mt-2">
                <button type="button" className="btn btn-secondary" onClick={() => setIsNewCycleModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-emerald" style={{ fontWeight: '700' }}>
                  ✅ Save Old Sheet &amp; Start New Sheet
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
