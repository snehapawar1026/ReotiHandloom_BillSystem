import React, { useState, useEffect } from 'react';
import { 
  Receipt, 
  Layers, 
  TrendingUp, 
  Settings, 
  Sun, 
  Moon, 
  History, 
  FileText,
  ArrowLeft,
  BookOpen,
  Package,
  Calculator
} from 'lucide-react';

import { 
  INITIAL_PRODUCTS, 
  DEFAULT_SETTINGS, 
  INITIAL_INVOICES 
} from './constants';

import { 
  generateInvoiceNum 
} from './utils';

// Import subcomponents
import PosConsole from './components/PosConsole';
import InvoiceList from './components/InvoiceList';
import InventoryManager from './components/InventoryManager';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import SettingsPanel from './components/SettingsPanel';
import PrintInvoiceModal from './components/PrintInvoiceModal';
import PartyLedgerConsole from './components/PartyLedgerConsole';
import ParcelSlipConsole from './components/ParcelSlipConsole';
import GstReportConsole from './components/GstReportConsole';
import KarigarHisabConsole from './components/KarigarHisabConsole';

import './App.css';

export default function App() {
  // 1. Core database states synced with localStorage and SQLite DB API
  const [systemMode, setSystemMode] = useState(() => {
    return localStorage.getItem('rh_system_mode') || null;
  });

  const [invoices, setInvoices] = useState([]);
  const [allInvoices, setAllInvoices] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [dbStatus, setDbStatus] = useState('Connecting...');


  // UI management states
  const [activeTab, setActiveTab] = useState('pos');
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('rh_theme');
    return saved || 'dark';
  });

  // Invoice creator form state
  const [currentInvoice, setCurrentInvoice] = useState(null);
  const [ledgerInitialParty, setLedgerInitialParty] = useState('');
  
  // Invoice selected for displaying printing template
  const [invoiceToView, setInvoiceToView] = useState(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // 2. Load and Sync states with Backend Database & localStorage when systemMode changes
  useEffect(() => {
    if (systemMode) {
      localStorage.setItem('rh_system_mode', systemMode);
      if (systemMode === 'reoti_karigar') return;
    } else {
      localStorage.removeItem('rh_system_mode');
      return;
    }

    // Load initial fallback from localStorage
    const getSettingsKey = (mode) => {
      if (mode === 'reoti' || mode === 'reoti_gst') return 'rh_settings';
      if (mode === 'reoti_cn') return 'rh_cn_settings';
      if (mode === 'reoti_retail') return 'rh_retail_settings';
      if (mode === 'ambekar_pn') return 'ah_pn_settings';
      if (mode === 'ambekar_retail') return 'ah_retail_settings';
      return 'ah_settings';
    };

    const savedSettingsStr = localStorage.getItem(getSettingsKey(systemMode));
    let loadedSettings = savedSettingsStr ? JSON.parse(savedSettingsStr) : ((systemMode === 'reoti' || systemMode === 'reoti_gst') ? DEFAULT_SETTINGS : (systemMode === 'reoti_cn' ? {
      ...DEFAULT_SETTINGS,
      invoicePrefix: 'RH-CN-2026-',
      startingInvoiceNo: 1
    } : (systemMode === 'reoti_retail' ? {
      ...DEFAULT_SETTINGS,
      shopName: 'Reoti Handloom',
      shopGSTIN: '',
      invoicePrefix: 'RH-2026-',
      startingInvoiceNo: 1,
      bankName: 'HDFC',
      bankAccountNo: '99954444444445',
      bankIFSC: 'HDFC0002116',
      bankBranch: 'Maheshwar Branch',
      accountHolderName: 'Reoti Handloom',
      termsConditions: '1. Goods once sold cannot be taken back.\n2. Interest @ 18% will be charged if bill is not settled within 15 days.\n3. All disputes are subject to Maheshwar jurisdiction.'
    } : (systemMode === 'ambekar_pn' ? {
      ...DEFAULT_SETTINGS,
      shopName: 'Ambekar Handloom House',
      shopGSTIN: '',
      invoicePrefix: 'AH-PN-2026-',
      startingInvoiceNo: 1,
      bankName: 'HDFC Bank',
      bankAccountNo: '50100394215668',
      bankIFSC: 'HDFC0002116',
      bankBranch: 'Maheshwar',
      accountHolderName: 'Shivam Ambekar',
      termsConditions: '1. Goods once purchased cannot be returned without prior inspection.\n2. All disputes are subject to Maheshwar jurisdiction.'
    } : (systemMode === 'ambekar_retail' ? {
      ...DEFAULT_SETTINGS,
      shopName: 'Ambekar Handloom House',
      shopGSTIN: '',
      invoicePrefix: 'AH-2026-',
      startingInvoiceNo: 1,
      bankName: 'HDFC Bank',
      bankAccountNo: '50100394215668',
      bankIFSC: 'HDFC0002116',
      bankBranch: 'Maheshwar',
      accountHolderName: 'Shivam Ambekar',
      termsConditions: '1. Goods once sold cannot be taken back.\n2. All disputes are subject to Maheshwar jurisdiction.'
    } : {
      ...DEFAULT_SETTINGS,
      shopName: 'Ambekar Handloom House',
      shopGSTIN: '',
      invoicePrefix: 'AH-2026-',
      startingInvoiceNo: 73,
      bankName: 'HDFC Bank',
      bankAccountNo: '50100394215668',
      bankIFSC: 'HDFC0002116',
      bankBranch: 'Maheshwar',
      accountHolderName: 'Shivam Ambekar',
      termsConditions: '1. Goods once sold cannot be taken back.\n2. All disputes are subject to Maheshwar jurisdiction.'
    })))));

    if (systemMode === 'reoti' || systemMode === 'reoti_cn' || systemMode === 'reoti_retail' || systemMode === 'reoti_gst') {
      loadedSettings = {
        ...loadedSettings,
        shopName: 'Reoti Handloom',
        accountHolderName: 'Reoti Handloom',
        bankName: 'HDFC',
        bankAccountNo: '99954444444445',
        bankIFSC: 'HDFC0002116',
        bankBranch: 'Maheshwar Branch'
      };
    }

    if (systemMode === 'reoti_retail') {
      loadedSettings = { ...loadedSettings, shopGSTIN: '' };
      if (!loadedSettings.startingInvoiceNo || loadedSettings.startingInvoiceNo === 293) {
        loadedSettings = { ...loadedSettings, startingInvoiceNo: 1, invoicePrefix: 'RH-2026-' };
      }
    }

    if (systemMode === 'ambekar' || systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail') {
      loadedSettings = { ...loadedSettings, shopGSTIN: '' };
      if (systemMode === 'ambekar_pn' && (!loadedSettings.invoicePrefix || loadedSettings.invoicePrefix === 'RH-2026-')) {
        loadedSettings = { ...loadedSettings, startingInvoiceNo: 1, invoicePrefix: 'AH-PN-2026-' };
      } else if (systemMode === 'ambekar_retail' && (!loadedSettings.startingInvoiceNo || loadedSettings.startingInvoiceNo === 73 || loadedSettings.startingInvoiceNo === 293)) {
        loadedSettings = { ...loadedSettings, startingInvoiceNo: 1, invoicePrefix: 'AH-2026-' };
      } else if (systemMode === 'ambekar' && (!loadedSettings.startingInvoiceNo || loadedSettings.startingInvoiceNo === 293)) {
        loadedSettings = { ...loadedSettings, startingInvoiceNo: 73, invoicePrefix: 'AH-2026-' };
      }
      if (!loadedSettings.shopName || loadedSettings.shopName === 'Ambekar Handloom') {
        loadedSettings = { ...loadedSettings, shopName: 'Ambekar Handloom House' };
      }
      if (loadedSettings.bankAccountNo === '99954444444445' || !loadedSettings.bankAccountNo || loadedSettings.accountHolderName.includes('Saving')) {
        loadedSettings = {
          ...loadedSettings,
          bankName: 'HDFC Bank',
          bankAccountNo: '50100394215668',
          bankIFSC: 'HDFC0002116',
          bankBranch: 'Maheshwar',
          accountHolderName: 'Shivam Ambekar'
        };
      }
    }

    // Products catalog: reoti_cn shares inventory with reoti, ambekar_pn and ambekar_retail share inventory with ambekar
    const getProductsKey = (mode) => ((mode === 'ambekar' || mode === 'ambekar_pn' || mode === 'ambekar_retail') ? 'ah_products' : 'rh_products');
    const savedProductsStr = localStorage.getItem(getProductsKey(systemMode));
    let loadedProducts = savedProductsStr ? JSON.parse(savedProductsStr) : INITIAL_PRODUCTS;

    const getInvoicesKey = (mode) => {
      if (mode === 'reoti' || mode === 'reoti_gst') return 'rh_invoices';
      if (mode === 'reoti_cn') return 'rh_cn_invoices';
      if (mode === 'reoti_retail') return 'rh_retail_invoices';
      if (mode === 'ambekar_pn') return 'ah_pn_invoices';
      if (mode === 'ambekar_retail') return 'ah_retail_invoices';
      return 'ah_invoices';
    };
    const savedInvoicesStr = localStorage.getItem(getInvoicesKey(systemMode));
    let loadedInvoices = savedInvoicesStr ? JSON.parse(savedInvoicesStr) : [];
    if (systemMode === 'reoti') {
      loadedInvoices = loadedInvoices.filter(inv => !['RH-2026-0001', 'RH-2026-0002', 'RH-2026-0003'].includes(inv.invoiceNo));
    }

    const getLedgerKey = (mode) => `rh_ledger_${mode}`;
    const savedLedgerStr = localStorage.getItem(getLedgerKey(systemMode));
    let loadedLedger = savedLedgerStr ? JSON.parse(savedLedgerStr) : [];

    const jayshreeDefaults = [
      { id: 'ledg_jayshree_1', partyName: 'Jayshree', date: '2025-01-14', vchType: 'Payment', vchNo: '233', particulars: 'SBI - CC-42476655602', debit: 241427, credit: 0, drCr: 'Dr' },
      { id: 'ledg_jayshree_2', partyName: 'Jayshree', date: '2025-02-03', vchType: 'Payment', vchNo: '234', particulars: 'SBI - CC-42476655602', debit: 290877, credit: 0, drCr: 'Dr' },
      { id: 'ledg_jayshree_3', partyName: 'Jayshree', date: '2025-04-17', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 50000, drCr: 'Cr' },
      { id: 'ledg_jayshree_4', partyName: 'Jayshree', date: '2025-04-19', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 100000, drCr: 'Cr' },
      { id: 'ledg_jayshree_5', partyName: 'Jayshree', date: '2025-06-16', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 50000, drCr: 'Cr' },
      { id: 'ledg_jayshree_6', partyName: 'Jayshree', date: '2025-07-15', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 41427, drCr: 'Cr' },
      { id: 'ledg_jayshree_7', partyName: 'Jayshree', date: '2025-08-26', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 90000, drCr: 'Cr' },
      { id: 'ledg_jayshree_8', partyName: 'Jayshree', date: '2025-10-14', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 100000, drCr: 'Cr' },
      { id: 'ledg_jayshree_9', partyName: 'Jayshree', date: '2025-10-22', vchType: 'Payment', vchNo: '258', particulars: 'SBI - CC-42476655602', debit: 137037, credit: 0, drCr: 'Dr' },
      { id: 'ledg_jayshree_10', partyName: 'Jayshree', date: '2025-11-01', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 50000, drCr: 'Cr' },
      { id: 'ledg_jayshree_11', partyName: 'Jayshree', date: '2025-11-10', vchType: 'Payment', vchNo: '261', particulars: 'SBI - CC-42476655602', debit: 176077, credit: 0, drCr: 'Dr' },
      { id: 'ledg_jayshree_12', partyName: 'Jayshree', date: '2025-11-22', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 50000, drCr: 'Cr' },
      { id: 'ledg_jayshree_13', partyName: 'Jayshree', date: '2025-12-30', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 50000, drCr: 'Cr' },
      { id: 'ledg_jayshree_14', partyName: 'Jayshree', date: '2026-02-10', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 50000, drCr: 'Cr' },
      { id: 'ledg_jayshree_15', partyName: 'Jayshree', date: '2026-03-28', vchType: 'Payment', vchNo: '', particulars: 'SBI - CC-42476655602', debit: 0, credit: 120000, drCr: 'Cr' }
    ];

    const mergeJayshree = (list) => {
      const map = new Map();
      if (systemMode === 'reoti') {
        jayshreeDefaults.forEach(item => map.set(item.id, item));
      }
      (list || []).forEach(item => map.set(item.id, item));
      return Array.from(map.values());
    };

    const finalLoadedLedger = mergeJayshree(loadedLedger);

    const buildOfflineAllInvoices = () => {
      if (systemMode === 'reoti' || systemMode === 'reoti_cn' || systemMode === 'reoti_gst') {
        const rhRaw = localStorage.getItem('rh_invoices');
        const cnRaw = localStorage.getItem('rh_cn_invoices');
        const rhList = (rhRaw ? JSON.parse(rhRaw) : []).map(inv => ({ ...inv, storeMode: inv.storeMode || 'reoti' }));
        const cnList = (cnRaw ? JSON.parse(cnRaw) : []).map(inv => ({ ...inv, storeMode: inv.storeMode || 'reoti_cn' }));
        return [...rhList, ...cnList];
      }
      return loadedInvoices.map(inv => ({ ...inv, storeMode: inv.storeMode || systemMode }));
    };

    setSettings(loadedSettings);
    setInventory(loadedProducts);
    setInvoices(loadedInvoices);
    setAllInvoices(buildOfflineAllInvoices());
    setLedgerEntries(finalLoadedLedger);

    // Fetch live data from backend database API
    setDbStatus('Syncing with DB...');
    fetch(`/api/data?mode=${systemMode}`)
      .then(res => res.json())
      .then(data => {
        const rawDbInvoices = (systemMode === 'reoti' ? (data.invoices || []).filter(inv => !['RH-2026-0001', 'RH-2026-0002', 'RH-2026-0003'].includes(inv.invoiceNo)) : (data.invoices || []));
        const dbInvoices = rawDbInvoices.length > 0 ? rawDbInvoices : loadedInvoices;
        const dbAllInvoices = (data.allInvoices && data.allInvoices.length > 0) ? data.allInvoices : dbInvoices;
        const dbInventory = data.inventory && data.inventory.length > 0 ? data.inventory : loadedProducts;
        let dbSettings = data.settings || loadedSettings;
        if (systemMode === 'ambekar' || systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail') {
          dbSettings = { ...dbSettings, shopName: 'Ambekar Handloom House', shopGSTIN: '' };
        }
        if (systemMode === 'reoti_retail') {
          dbSettings = { ...dbSettings, shopName: 'Reoti Handloom', shopGSTIN: '' };
        }
        if (systemMode === 'reoti' || systemMode === 'reoti_cn' || systemMode === 'reoti_retail') {
          if (!dbSettings.bankIFSC || dbSettings.bankIFSC === 'HDFC0002089') {
            dbSettings = { ...dbSettings, bankIFSC: 'HDFC0002116' };
          }
        }

        const rawDbLedger = data.ledgerEntries && data.ledgerEntries.length > 0 ? data.ledgerEntries : finalLoadedLedger;
        const finalDbLedger = mergeJayshree(rawDbLedger);

        setInvoices(dbInvoices);
        setAllInvoices(dbAllInvoices);
        setInventory(dbInventory);
        setSettings(dbSettings);
        setLedgerEntries(finalDbLedger);
        setDbStatus('🟢 MySQL/SQLite Database Synced');




        // Seed backend DB if backend DB has 0 invoices
        if ((!data.invoices || data.invoices.length === 0) && dbInvoices.length > 0) {
          fetch('/api/sync-all', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: systemMode, invoices: dbInvoices, inventory: dbInventory, settings: dbSettings })
          }).catch(console.error);
        }
      })
      .catch(err => {
        console.warn('Backend API offline, fallback to localStorage:', err);
        setDbStatus('🟠 Offline Mode (localStorage)');
      });

    setCurrentInvoice(null);
  }, [systemMode]);

  // 3. Sync states back to active localStorage keys as double-backup
  useEffect(() => {
    if (!systemMode) return;
    const invKey = systemMode === 'reoti' ? 'rh_invoices' : (systemMode === 'reoti_cn' ? 'rh_cn_invoices' : (systemMode === 'reoti_retail' ? 'rh_retail_invoices' : (systemMode === 'ambekar_pn' ? 'ah_pn_invoices' : (systemMode === 'ambekar_retail' ? 'ah_retail_invoices' : 'ah_invoices'))));
    localStorage.setItem(invKey, JSON.stringify(invoices));
  }, [invoices, systemMode]);

  useEffect(() => {
    if (!systemMode) return;
    const prodKey = (systemMode === 'ambekar' || systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail') ? 'ah_products' : 'rh_products';
    localStorage.setItem(prodKey, JSON.stringify(inventory));
  }, [inventory, systemMode]);

  useEffect(() => {
    if (!systemMode) return;
    const setKey = systemMode === 'reoti' ? 'rh_settings' : (systemMode === 'reoti_cn' ? 'rh_cn_settings' : (systemMode === 'reoti_retail' ? 'rh_retail_settings' : (systemMode === 'ambekar_pn' ? 'ah_pn_settings' : (systemMode === 'ambekar_retail' ? 'ah_retail_settings' : 'ah_settings'))));
    localStorage.setItem(setKey, JSON.stringify(settings));
  }, [settings, systemMode]);

  useEffect(() => {
    if (!systemMode) return;
    const ledgerKey = `rh_ledger_${systemMode}`;
    localStorage.setItem(ledgerKey, JSON.stringify(ledgerEntries));
  }, [ledgerEntries, systemMode]);

  useEffect(() => {
    localStorage.setItem('rh_theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);


  // 4. Initialize and Auto-Increment current invoice details
  const handleCreateNewBlankInvoice = (customInvoices = null, customSettings = null, preserveFormDetails = false) => {
    const list = customInvoices || invoices;
    const sett = customSettings || settings;
    const defaultPrefix = systemMode === 'ambekar_pn' ? 'AH-PN-2026-' : ((systemMode === 'ambekar' || systemMode === 'ambekar_retail') ? 'AH-2026-' : (systemMode === 'reoti_cn' ? 'RH-CN-2026-' : 'RH-2026-'));
    const defaultStartNo = (systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail' || systemMode === 'reoti_retail') ? 1 : (systemMode === 'ambekar' ? 73 : (systemMode === 'reoti_cn' ? 1 : 293));
    const prefix = sett?.invoicePrefix || defaultPrefix;
    const startNo = sett?.startingInvoiceNo || defaultStartNo;

    const today = new Date().toISOString().split('T')[0];
    const nextNo = generateInvoiceNum(prefix, list, startNo);

    if (preserveFormDetails && currentInvoice) {
      setCurrentInvoice(prev => ({
        ...prev,
        invoiceNo: nextNo
      }));
    } else {
      setCurrentInvoice({
        invoiceNo: nextNo,
        date: today,
        isCreditNote: systemMode === 'reoti_cn',
        isPurchaseNote: systemMode === 'ambekar_pn',
        originalInvoiceNo: '',
        originalInvoiceDate: '',
        reasonForCN: 'Sales Return',
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        customerAddress: '',
        customerGSTIN: '',
        items: [],
        courierCharges: 0,
        invoiceGstRate: 5,
        paymentMode: 'Cash',
        paymentStatus: 'Paid',
        remarks: '',
        isInterState: false,
        isEditing: false,
        bankDetails: `${sett?.bankName || ''}, A/C: ${sett?.bankAccountNo || ''}, IFSC: ${sett?.bankIFSC || ''}`
      });
    }
  };

  useEffect(() => {
    if (!systemMode || !settings) return;

    // Check if user is currently creating a new bill (not editing an existing saved bill)
    if (!currentInvoice || !currentInvoice.isEditing) {
      const hasUserData = currentInvoice && (
        (Array.isArray(currentInvoice.items) && currentInvoice.items.length > 0) ||
        (currentInvoice.customerName && currentInvoice.customerName.trim() !== '')
      );
      handleCreateNewBlankInvoice(invoices, settings, hasUserData);
    }
  }, [systemMode, invoices, settings]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  // 4. Save/Commit invoice handler with Database Persistence
  const handleSaveInvoice = (invoiceToSave, shouldPrintImmediate = false) => {
    const savedInvoice = { ...invoiceToSave, storeMode: systemMode };
    const exists = invoices.some(inv => inv.invoiceNo === savedInvoice.invoiceNo);
    
    // Safety protection: if bill already exists and user is NOT explicitly in edit mode, warn them!
    if (exists && !savedInvoice.isEditing) {
      const confirmOverwrite = window.confirm(
        `⚠️ बिल नंबर #${savedInvoice.invoiceNo} पहले से सिस्टम में मौजूद है!\n\nक्या आप पुराने बिल को OVERWRITE (बदलना) चाहते हैं?\n\n'Cancel' दबाएं ताकि पुराना बिल सुरक्षित रहे और मिटे नहीं।`
      );
      if (!confirmOverwrite) {
        return; // Abort saving, old bill remains completely intact!
      }
    }

    // Restock items if Credit Note or Purchase Note, or deduct stock if Tax/Retail Invoice (skip for payment/settlement updates)
    const isCN = savedInvoice.isCreditNote || systemMode === 'reoti_cn';
    const isPN = savedInvoice.isPurchaseNote || systemMode === 'ambekar_pn';
    const updatedInventory = savedInvoice.skipInventoryUpdate
      ? inventory
      : inventory.map(product => {
          const itemLine = savedInvoice.items.find(it => it.productId === product.id);
          if (itemLine) {
            const qtyVal = parseFloat(itemLine.qty) || 0;
            return {
              ...product,
              stock: (isCN || isPN) ? product.stock + qtyVal : Math.max(0, product.stock - qtyVal)
            };
          }
          return product;
        });

    const cleanSavedInvoice = { ...savedInvoice };
    delete cleanSavedInvoice.skipInventoryUpdate;

    const finalUpdatedInvoices = exists
      ? invoices.map(inv => inv.invoiceNo === cleanSavedInvoice.invoiceNo ? cleanSavedInvoice : inv)
      : [cleanSavedInvoice, ...invoices];

    setInvoices(finalUpdatedInvoices);
    setAllInvoices(prev => {
      const idx = prev.findIndex(inv => 
        inv.invoiceNo === cleanSavedInvoice.invoiceNo && (inv.storeMode || systemMode) === (cleanSavedInvoice.storeMode || systemMode)
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = cleanSavedInvoice;
        return copy;
      }
      return [cleanSavedInvoice, ...prev];
    });
    if (!savedInvoice.skipInventoryUpdate) {
      setInventory(updatedInventory);
    }

    // Save to Database via Backend API
    fetch('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, invoice: cleanSavedInvoice })
    }).then(() => {
      // Sync shared product inventory only when inventory changed
      if (!savedInvoice.skipInventoryUpdate) {
        const prodMode = (systemMode === 'ambekar' || systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail') ? 'ambekar' : 'reoti';
        fetch('/api/inventory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: prodMode, inventory: updatedInventory })
        });
      }
      setDbStatus('🟢 MySQL/SQLite Database Synced');
    }).catch(err => {
      console.error('Failed to sync invoice with backend DB:', err);
    });

    if (shouldPrintImmediate) {
      setInvoiceToView(cleanSavedInvoice);
      setIsPrintModalOpen(true);
    } else if (!savedInvoice.skipInventoryUpdate) {
      const docLabel = isPN ? 'Purchase Note' : (isCN ? 'Credit Note' : 'Bill');
      alert(`${docLabel} #${cleanSavedInvoice.invoiceNo} saved permanently to Database & Ledger!`);
    }

    handleCreateNewBlankInvoice(finalUpdatedInvoices, settings, false);
  };

  const handleClearInvoice = () => {
    if (window.confirm("Are you sure you want to clear this active billing sheet?")) {
      handleCreateNewBlankInvoice(invoices, settings, false);
    }
  };

  const handleDeleteInvoice = (invoiceNo) => {
    const updated = invoices.filter(inv => inv.invoiceNo !== invoiceNo);
    setInvoices(updated);
    setAllInvoices(prev => prev.filter(inv => !(inv.invoiceNo === invoiceNo && (inv.storeMode || systemMode) === systemMode)));

    fetch('/api/invoices', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, invoiceNo })
    }).catch(console.error);

    if (!currentInvoice || !currentInvoice.isEditing) {
      handleCreateNewBlankInvoice(updated, settings, false);
    }
  };

  const handleEditInvoice = (invoice) => {
    setCurrentInvoice({ ...invoice, isEditing: true });
    setActiveTab('pos');
  };

  // 5. Settings Save handler
  const handleSaveSettings = (updatedSettings) => {
    setSettings(updatedSettings);

    fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, settings: updatedSettings })
    }).catch(console.error);

    handleCreateNewBlankInvoice(invoices, updatedSettings, false);
  };

  // 6. Products DB modifications
  const syncInventoryToDb = (newInv) => {
    const prodMode = (systemMode === 'ambekar' || systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail') ? 'ambekar' : 'reoti';
    fetch('/api/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: prodMode, inventory: newInv })
    }).catch(console.error);
  };

  const handleAddProduct = (newProd) => {
    setInventory(prev => {
      const updated = [newProd, ...prev];
      syncInventoryToDb(updated);
      return updated;
    });
  };

  const handleUpdateProduct = (id, updatedProd) => {
    setInventory(prev => {
      const updated = prev.map(p => p.id === id ? updatedProd : p);
      syncInventoryToDb(updated);
      return updated;
    });
  };

  const handleDeleteProduct = (id) => {
    setInventory(prev => {
      const updated = prev.filter(p => p.id !== id);
      syncInventoryToDb(updated);
      return updated;
    });
  };

  // Ledger Voucher handlers
  const handleSaveLedgerEntry = (newEntry) => {
    setLedgerEntries(prev => {
      const updated = [newEntry, ...prev.filter(e => e.id !== newEntry.id)];
      const ledgerKey = `rh_ledger_${systemMode}`;
      localStorage.setItem(ledgerKey, JSON.stringify(updated));
      return updated;
    });

    fetch('/api/ledger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, entry: newEntry })
    }).then(() => {
      setDbStatus('🟢 MySQL/SQLite Database Synced');
      alert(`✅ Ledger Voucher for "${newEntry.partyName}" saved permanently to Database & Ledger!`);
    }).catch(err => {
      console.error('Ledger sync error:', err);
    });
  };

  const handleDeleteLedgerEntry = (id) => {
    setLedgerEntries(prev => {
      const updated = prev.filter(e => e.id !== id);
      const ledgerKey = `rh_ledger_${systemMode}`;
      localStorage.setItem(ledgerKey, JSON.stringify(updated));
      return updated;
    });

    fetch('/api/ledger', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: systemMode, id })
    }).then(() => {
      setDbStatus('🟢 MySQL/SQLite Database Synced');
      alert("✅ Voucher deleted from Database.");
    }).catch(console.error);
  };


  if (!systemMode) {

    return (
      <div className="home-container d-flex flex-column align-center justify-center w-full" style={{
        minHeight: '100vh',
        background: 'var(--bg-app)',
        padding: '60px 20px',
        fontFamily: 'var(--font-ui)',
        boxSizing: 'border-box'
      }}>
        <div className="text-center mb-5" style={{ maxWidth: '850px' }}>
          <h1 className="brand-heading text-gold mb-2" style={{ fontSize: '3rem', fontWeight: '800', color: 'var(--accent-gold)' }}>
            Handloom Billing Console
          </h1>
          <p className="text-muted" style={{ fontSize: '1.15rem' }}>
            Welcome to the unified handloom digital ledger management system. Select a console below to begin billing or credit note operations.
          </p>
        </div>

        <div className="d-flex gap-4 flex-wrap justify-center w-full" style={{ maxWidth: '1280px', marginTop: '20px' }}>
          {/* Card 1: Reoti Handloom (Tax Invoice) */}
          <div 
            className="glass-card d-flex flex-column align-center justify-between" 
            style={{
              width: '275px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-sidebar)',
              boxShadow: 'var(--shadow-md)',
              transition: 'all 0.3s ease',
              minHeight: '440px',
              boxSizing: 'border-box'
            }} 
            onClick={() => setSystemMode('reoti')}
          >
            <div className="d-flex flex-column align-center">
              <img src="/logo.jpg" alt="Reoti Handloom" style={{
                width: '110px',
                height: '110px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '3px solid var(--accent-gold)',
                boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
                marginBottom: '16px'
              }} />
              <h2 className="brand-heading text-gold mb-2" style={{ fontSize: '1.45rem', color: 'var(--accent-gold)' }}>Reoti Handloom</h2>
              <span className="badge" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(217, 119, 6, 0.15)', color: 'var(--accent-gold)', padding: '4px 10px', borderRadius: '12px', fontWeight: '600' }}>
                GST REGISTERED
              </span>
              <p className="text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.4', marginTop: '14px' }}>
                Complete POS ledger with automated tax calculations (CGST/SGST @ 2.5%, IGST @ 5%), invoice generation, and tax breakdown table.
              </p>
            </div>
            <button className="btn btn-primary w-full mt-4" style={{ padding: '12px', fontWeight: '600' }}>
              Launch Reoti Billing
            </button>
          </div>

          {/* Card 2: Reoti Handloom Retail (Single Saree Bill - Without GST) */}
          <div 
            className="glass-card d-flex flex-column align-center justify-between" 
            style={{
              width: '275px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              border: '1px solid #10b981',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-sidebar)',
              boxShadow: '0 4px 20px rgba(16, 185, 129, 0.15)',
              transition: 'all 0.3s ease',
              minHeight: '440px',
              boxSizing: 'border-box'
            }} 
            onClick={() => setSystemMode('reoti_retail')}
          >
            <div className="d-flex flex-column align-center">
              <div style={{ position: 'relative' }}>
                <img src="/logo.jpg" alt="Reoti Retail" style={{
                  width: '110px',
                  height: '110px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid #10b981',
                  boxShadow: '0 4px 15px rgba(16, 185, 129, 0.25)',
                  marginBottom: '16px'
                }} />
                <span style={{
                  position: 'absolute',
                  bottom: '18px',
                  right: '0',
                  backgroundColor: '#10b981',
                  color: '#fff',
                  fontSize: '0.65rem',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  textTransform: 'uppercase'
                }}>
                  RETAIL
                </span>
              </div>
              <h2 className="brand-heading text-gold mb-2" style={{ fontSize: '1.45rem', color: '#10b981' }}>Reoti Handloom</h2>
              <span className="badge" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#10b981', padding: '4px 10px', borderRadius: '12px', fontWeight: '600' }}>
                WITHOUT GST - RETAIL BILL
              </span>
              <p className="text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.4', marginTop: '14px' }}>
                Single saree & retail billing desk without GST. Bill numbering starts from #0001 with pre-tax subtotals, custom items, and ledger logs.
              </p>
            </div>
            <button className="btn w-full mt-4" style={{ padding: '12px', backgroundColor: '#10b981', borderColor: '#10b981', color: '#fff', fontWeight: '600' }}>
              Launch Retail Billing
            </button>
          </div>

          {/* Card 3: Reoti Credit Note Console */}
          <div 
            className="glass-card d-flex flex-column align-center justify-between" 
            style={{
              width: '275px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              border: '1px solid #ef4444',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-sidebar)',
              boxShadow: '0 4px 20px rgba(239,68,68,0.15)',
              transition: 'all 0.3s ease',
              minHeight: '440px',
              boxSizing: 'border-box'
            }} 
            onClick={() => setSystemMode('reoti_cn')}
          >
            <div className="d-flex flex-column align-center">
              <div style={{ position: 'relative' }}>
                <img src="/logo.jpg" alt="Reoti Credit Note" style={{
                  width: '110px',
                  height: '110px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid #ef4444',
                  boxShadow: '0 4px 15px rgba(239,68,68,0.2)',
                  marginBottom: '16px'
                }} />
                <span style={{
                  position: 'absolute',
                  bottom: '18px',
                  right: '0',
                  backgroundColor: '#ef4444',
                  color: '#fff',
                  fontSize: '0.65rem',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  textTransform: 'uppercase'
                }}>
                  CN
                </span>
              </div>
              <h2 className="brand-heading text-gold mb-2" style={{ fontSize: '1.45rem', color: '#f87171' }}>Reoti Credit Note</h2>
              <span className="badge" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', padding: '4px 10px', borderRadius: '12px', fontWeight: '600' }}>
                GST REGISTERED - CREDIT NOTE
              </span>
              <p className="text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.4', marginTop: '14px' }}>
                Complete POS ledger for Credit Notes with automated tax calculations (CGST/SGST @ 2.5%, IGST @ 5%), original invoice reference, and tax breakdown table.
              </p>
            </div>
            <button className="btn btn-rose w-full mt-4" style={{ padding: '12px', fontWeight: '600', backgroundColor: '#dc2626', borderColor: '#dc2626' }}>
              Launch Credit Note Console
            </button>
          </div>

          {/* Card 4: Reoti Handloom Monthly GST Calculation & Report */}
          <div 
            className="glass-card d-flex flex-column align-center justify-between" 
            style={{
              width: '275px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              border: '1px solid #f59e0b',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-sidebar)',
              boxShadow: '0 4px 20px rgba(245, 158, 11, 0.22)',
              transition: 'all 0.3s ease',
              minHeight: '440px',
              boxSizing: 'border-box'
            }} 
            onClick={() => setSystemMode('reoti_gst')}
          >
            <div className="d-flex flex-column align-center">
              <div style={{ position: 'relative' }}>
                <img src="/logo.jpg" alt="Reoti GST Report" style={{
                  width: '110px',
                  height: '110px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid #f59e0b',
                  boxShadow: '0 4px 15px rgba(245, 158, 11, 0.35)',
                  marginBottom: '16px'
                }} />
                <span style={{
                  position: 'absolute',
                  bottom: '18px',
                  right: '0',
                  backgroundColor: '#f59e0b',
                  color: '#000',
                  fontSize: '0.65rem',
                  fontWeight: '900',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  textTransform: 'uppercase'
                }}>
                  GST CALC
                </span>
              </div>
              <h2 className="brand-heading text-gold mb-2" style={{ fontSize: '1.45rem', color: '#f59e0b' }}>Reoti GST Console</h2>
              <span className="badge" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', padding: '4px 10px', borderRadius: '12px', fontWeight: '700' }}>
                MONTHLY GST CALCULATION
              </span>
              <p className="text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.4', marginTop: '14px' }}>
                Per-month GST calculation desk: automated CGST/SGST @ 2.5%, IGST @ 5%, taxable turnover, Credit Note adjustments, and GSTR-3B/1 returns.
              </p>
            </div>
            <button className="btn w-full mt-4" style={{ padding: '12px', backgroundColor: '#f59e0b', borderColor: '#f59e0b', color: '#000', fontWeight: '700' }}>
              Launch GST Calculator
            </button>
          </div>

          {/* Card 5: Ambekar Handloom Billing */}
          <div 
            className="glass-card d-flex flex-column align-center justify-between" 
            style={{
              width: '275px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-sidebar)',
              boxShadow: 'var(--shadow-md)',
              transition: 'all 0.3s ease',
              minHeight: '440px',
              boxSizing: 'border-box'
            }} 
            onClick={() => setSystemMode('ambekar')}
          >
            <div className="d-flex flex-column align-center">
              <img src="/logo_ambekar.jpg" alt="Ambekar Handloom House" style={{
                width: '110px',
                height: '110px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '3px solid #b45309',
                boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
                marginBottom: '16px'
              }} />
              <h2 className="brand-heading text-gold mb-2" style={{ fontSize: '1.45rem', color: '#b45309' }}>Ambekar Handloom House</h2>
              <span className="badge" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(220, 38, 38, 0.15)', color: '#dc2626', padding: '4px 10px', borderRadius: '12px', fontWeight: '600' }}>
                WITHOUT GST - SALES BILL
              </span>
              <p className="text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.4', marginTop: '14px' }}>
                Retail billing system without tax computations. Generates retail invoices directly with pre-tax subtotals, custom items, and ledger logs.
              </p>
            </div>
            <button className="btn btn-primary w-full mt-4" style={{ padding: '12px', backgroundColor: '#b45309', borderColor: '#b45309', color: '#fff', fontWeight: '600' }}>
              Launch Ambekar Billing
            </button>
          </div>

          {/* Card 4: Ambekar Handloom Retail (Single Saree Bill) */}
          <div 
            className="glass-card d-flex flex-column align-center justify-between" 
            style={{
              width: '275px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              border: '1px solid #ea580c',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-sidebar)',
              boxShadow: '0 4px 20px rgba(234, 88, 12, 0.15)',
              transition: 'all 0.3s ease',
              minHeight: '440px',
              boxSizing: 'border-box'
            }} 
            onClick={() => setSystemMode('ambekar_retail')}
          >
            <div className="d-flex flex-column align-center">
              <div style={{ position: 'relative' }}>
                <img src="/logo_ambekar.jpg" alt="Ambekar Retail" style={{
                  width: '110px',
                  height: '110px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid #ea580c',
                  boxShadow: '0 4px 15px rgba(234, 88, 12, 0.25)',
                  marginBottom: '16px'
                }} />
                <span style={{
                  position: 'absolute',
                  bottom: '18px',
                  right: '0',
                  backgroundColor: '#ea580c',
                  color: '#fff',
                  fontSize: '0.65rem',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  textTransform: 'uppercase'
                }}>
                  RETAIL
                </span>
              </div>
              <h2 className="brand-heading text-gold mb-2" style={{ fontSize: '1.45rem', color: '#ea580c' }}>Ambekar Handloom House</h2>
              <span className="badge" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(234, 88, 12, 0.15)', color: '#ea580c', padding: '4px 10px', borderRadius: '12px', fontWeight: '600' }}>
                WITHOUT GST - RETAIL BILL
              </span>
              <p className="text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.4', marginTop: '14px' }}>
                Single saree & retail billing desk without GST. Bill numbering starts from #0001 with pre-tax subtotals, custom items, and ledger logs.
              </p>
            </div>
            <button className="btn w-full mt-4" style={{ padding: '12px', backgroundColor: '#ea580c', borderColor: '#ea580c', color: '#fff', fontWeight: '600' }}>
              Launch Retail Billing
            </button>
          </div>

          {/* Card 5: Ambekar Purchase Note (Without GST) */}
          <div 
            className="glass-card d-flex flex-column align-center justify-between" 
            style={{
              width: '275px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              border: '1px solid #8b5cf6',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-sidebar)',
              boxShadow: '0 4px 20px rgba(139,92,246,0.15)',
              transition: 'all 0.3s ease',
              minHeight: '440px',
              boxSizing: 'border-box'
            }} 
            onClick={() => setSystemMode('ambekar_pn')}
          >
            <div className="d-flex flex-column align-center">
              <div style={{ position: 'relative' }}>
                <img src="/logo_ambekar.jpg" alt="Ambekar Purchase Note" style={{
                  width: '110px',
                  height: '110px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid #8b5cf6',
                  boxShadow: '0 4px 15px rgba(139,92,246,0.25)',
                  marginBottom: '16px'
                }} />
                <span style={{
                  position: 'absolute',
                  bottom: '18px',
                  right: '0',
                  backgroundColor: '#8b5cf6',
                  color: '#fff',
                  fontSize: '0.65rem',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  textTransform: 'uppercase'
                }}>
                  PN
                </span>
              </div>
              <h2 className="brand-heading text-gold mb-2" style={{ fontSize: '1.45rem', color: '#a855f7' }}>Ambekar Purchase Note</h2>
              <span className="badge" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', padding: '4px 10px', borderRadius: '12px', fontWeight: '600' }}>
                WITHOUT GST - PURCHASE NOTE
              </span>
              <p className="text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.4', marginTop: '14px' }}>
                Record inward purchases from weavers and suppliers, auto-add stock to inventory, and issue purchase notes / vouchers (खरीद नोट).
              </p>
            </div>
            <button className="btn w-full mt-4" style={{ padding: '12px', backgroundColor: '#8b5cf6', borderColor: '#8b5cf6', color: '#fff', fontWeight: '600' }}>
              Launch Purchase Note Console
            </button>
          </div>

          {/* Card 5: Parcel Dispatch Slip & Address Label */}
          <div 
            className="glass-card d-flex flex-column align-center justify-between" 
            style={{
              width: '275px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              border: '1px solid #0284c7',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-sidebar)',
              boxShadow: '0 4px 20px rgba(2, 132, 199, 0.2)',
              transition: 'all 0.3s ease',
              minHeight: '440px',
              boxSizing: 'border-box'
            }} 
            onClick={() => setSystemMode('parcel_slip')}
          >
            <div className="d-flex flex-column align-center">
              <div style={{ position: 'relative' }}>
                <div style={{
                  width: '110px',
                  height: '110px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '3px solid #38bdf8',
                  boxShadow: '0 4px 15px rgba(2, 132, 199, 0.35)',
                  marginBottom: '16px',
                  color: '#ffffff'
                }}>
                  <Package size={52} />
                </div>
                <span style={{
                  position: 'absolute',
                  bottom: '18px',
                  right: '0',
                  backgroundColor: '#0284c7',
                  color: '#fff',
                  fontSize: '0.65rem',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  textTransform: 'uppercase'
                }}>
                  A4 SLIP
                </span>
              </div>
              <h2 className="brand-heading text-gold mb-2" style={{ fontSize: '1.45rem', color: '#38bdf8' }}>Parcel Dispatch Slip</h2>
              <span className="badge" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(2, 132, 199, 0.15)', color: '#38bdf8', padding: '4px 10px', borderRadius: '12px', fontWeight: '600' }}>
                COURIER & PARCEL LABEL
              </span>
              <p className="text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.4', marginTop: '14px' }}>
                Instant A4 shipping address labels & parcel slips. Auto-fetches party addresses from database, formats sender info, and prints high-visibility courier stickers.
              </p>
            </div>
            <button className="btn w-full mt-4" style={{ padding: '12px', backgroundColor: '#0284c7', borderColor: '#0284c7', color: '#fff', fontWeight: '600' }}>
              Launch Parcel Console
            </button>
          </div>

          {/* Card 9: Reoti Karigar Hisab (Weaver Ledger) */}
          <div 
            className="glass-card d-flex flex-column align-center justify-between" 
            style={{
              width: '275px',
              padding: '28px 20px',
              textAlign: 'center',
              cursor: 'pointer',
              border: '1px solid #06b6d4',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-sidebar)',
              boxShadow: '0 4px 20px rgba(6, 182, 212, 0.2)',
              transition: 'all 0.3s ease',
              minHeight: '440px',
              boxSizing: 'border-box'
            }} 
            onClick={() => setSystemMode('reoti_karigar')}
          >
            <div className="d-flex flex-column align-center">
              <div style={{ position: 'relative' }}>
                <img src="/logo.jpg" alt="Reoti Karigar Hisab" style={{
                  width: '110px',
                  height: '110px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '3px solid #06b6d4',
                  boxShadow: '0 4px 15px rgba(6, 182, 212, 0.3)',
                  marginBottom: '16px'
                }} />
                <span style={{
                  position: 'absolute',
                  bottom: '18px',
                  right: '0',
                  backgroundColor: '#06b6d4',
                  color: '#000',
                  fontSize: '0.65rem',
                  fontWeight: '900',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  textTransform: 'uppercase'
                }}>
                  KARIGAR
                </span>
              </div>
              <h2 className="brand-heading text-gold mb-2" style={{ fontSize: '1.45rem', color: '#22d3ee' }}>Reoti Karigar Hisab</h2>
              <span className="badge" style={{ fontSize: '0.75rem', backgroundColor: 'rgba(6, 182, 212, 0.15)', color: '#22d3ee', padding: '4px 10px', borderRadius: '12px', fontWeight: '700' }}>
                WEAVER HISAB • PURCHASE & YARN
              </span>
              <p className="text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.4', marginTop: '14px' }}>
                Per-karigar hisab for Reoti Handloom: Saree Purchases, Cotton Yarn / Bana / Patti Sales, Cash/Bank Payments & Advances, and auto Net Payable.
              </p>
            </div>
            <button className="btn w-full mt-4" style={{ padding: '12px', backgroundColor: '#06b6d4', borderColor: '#06b6d4', color: '#000', fontWeight: '700' }}>
              Launch Karigar Hisab
            </button>
          </div>
        </div>

        <div className="text-muted mt-5" style={{ fontSize: '0.9rem' }}>
          Crafted with care for Maheshwar handloom weavers. © 2026.
        </div>
      </div>
    );
  }

  if (systemMode === 'reoti_gst') {
    return (
      <div className="home-container" style={{
        minHeight: '100vh',
        background: 'var(--bg-app)',
        padding: '24px 30px',
        fontFamily: 'var(--font-ui)',
        boxSizing: 'border-box'
      }}>
        <div style={{ maxWidth: '1440px', margin: '0 auto' }}>
          <GstReportConsole 
            invoices={invoices}
            allInvoices={allInvoices}
            settings={settings}
            onBackToHome={() => setSystemMode(null)}
            onViewInvoice={(inv) => {
              setInvoiceToView(inv);
              setIsPrintModalOpen(true);
            }}
          />
        </div>

        {/* Printable modal scheduler */}
        <PrintInvoiceModal 
          isOpen={isPrintModalOpen}
          invoice={invoiceToView}
          settings={settings}
          onClose={() => {
            setIsPrintModalOpen(false);
            setInvoiceToView(null);
          }}
          hasGST={true}
        />
      </div>
    );
  }

  if (systemMode === 'parcel_slip') {
    return (
      <div className="home-container" style={{
        minHeight: '100vh',
        background: 'var(--bg-app)',
        padding: '24px 30px',
        fontFamily: 'var(--font-ui)',
        boxSizing: 'border-box'
      }}>
        <div style={{ maxWidth: '1360px', margin: '0 auto' }}>
          <ParcelSlipConsole 
            invoices={invoices}
            allInvoices={allInvoices}
            ledgerEntries={ledgerEntries}
            settings={settings}
            systemMode={systemMode}
            onBackToHome={() => setSystemMode(null)}
          />
        </div>
      </div>
    );
  }

  if (systemMode === 'reoti_karigar') {
    return (
      <div className="home-container" style={{
        minHeight: '100vh',
        background: 'var(--bg-app)',
        padding: '24px 30px',
        fontFamily: 'var(--font-ui)',
        boxSizing: 'border-box'
      }}>
        <div style={{ maxWidth: '1440px', margin: '0 auto' }}>
          <KarigarHisabConsole onBackToHome={() => setSystemMode(null)} />
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      
      {/* Sidebar Controls Panel */}
      <aside className="sidebar no-print">
        <div className="sidebar-logo" style={{ cursor: 'pointer' }} onClick={() => setSystemMode(null)}>
          <img src={(systemMode === 'ambekar' || systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail') ? '/logo_ambekar.jpg' : '/logo.jpg'} alt="Store Logo" style={{
            width: '40px',
            height: '40px',
            borderRadius: 'var(--radius-md)',
            objectFit: 'cover',
            border: systemMode === 'reoti_cn' ? '2px solid #ef4444' : (systemMode === 'ambekar_pn' ? '2px solid #8b5cf6' : (systemMode === 'ambekar_retail' ? '2px solid #ea580c' : (systemMode === 'reoti_retail' ? '2px solid #10b981' : 'none')))
          }} />
          <div>
            <h1 className="brand-heading" style={{ fontSize: '1.2rem', lineHeight: '1.1' }}>
              {(systemMode === 'ambekar' || systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail') ? 'अम्बेकर' : 'रेवती'}
            </h1>
            <span style={{ fontSize: '0.7rem', color: systemMode === 'reoti_cn' ? '#f87171' : (systemMode === 'ambekar_pn' ? '#a855f7' : (systemMode === 'ambekar_retail' ? '#ea580c' : (systemMode === 'reoti_retail' ? '#10b981' : 'var(--text-muted)'))), letterSpacing: '0.5px', textTransform: 'uppercase', fontWeight: (systemMode === 'reoti_cn' || systemMode === 'ambekar_pn' || systemMode === 'ambekar_retail' || systemMode === 'reoti_retail') ? 'bold' : 'normal' }}>
              {systemMode === 'reoti' ? 'Reoti Handloom' : (systemMode === 'reoti_cn' ? 'Reoti Credit Note' : (systemMode === 'reoti_retail' ? 'Reoti Retail' : (systemMode === 'ambekar_pn' ? 'Ambekar Purchase Note' : (systemMode === 'ambekar_retail' ? 'Ambekar Retail' : 'Ambekar Handloom'))))}
            </span>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <ul className="nav-menu">
            <li>
              <button 
                className="nav-item w-full"
                onClick={() => setSystemMode(null)}
                style={{ background: 'none', border: 'none', textAlign: 'left', color: 'var(--accent-rose)', fontWeight: 'bold' }}
              >
                <ArrowLeft size={18} /> Switch Store / Home
              </button>
            </li>
            <li style={{ borderBottom: '1px solid var(--border-color)', margin: '4px 0 8px 0', paddingBottom: '4px' }}></li>
            <li>
              <button 
                className={`nav-item w-full ${activeTab === 'pos' ? 'active' : ''}`}
                onClick={() => setActiveTab('pos')}
                style={{ background: 'none', border: 'none', textAlign: 'left' }}
              >
                <Receipt size={18} /> {systemMode === 'reoti_cn' ? 'Credit Note Console' : (systemMode === 'ambekar_pn' ? 'Purchase Note Console' : ((systemMode === 'ambekar_retail' || systemMode === 'reoti_retail') ? 'Retail POS Console' : 'POS Console'))}
              </button>
            </li>
            <li>
              <button 
                className={`nav-item w-full ${activeTab === 'invoices' ? 'active' : ''}`}
                onClick={() => setActiveTab('invoices')}
                style={{ background: 'none', border: 'none', textAlign: 'left' }}
              >
                <History size={18} /> {systemMode === 'reoti_cn' ? 'Credit Note Ledger' : (systemMode === 'ambekar_pn' ? 'Purchase Ledger' : ((systemMode === 'ambekar_retail' || systemMode === 'reoti_retail') ? 'Retail Bill Ledger' : 'Bill Ledger'))}
              </button>
            </li>
            <li>
              <button 
                className={`nav-item w-full ${activeTab === 'ledger' ? 'active' : ''}`}
                onClick={() => setActiveTab('ledger')}
                style={{ background: 'none', border: 'none', textAlign: 'left' }}
              >
                <BookOpen size={18} /> Party Ledger / खाता बही
              </button>
            </li>

            <li>
              <button 
                className={`nav-item w-full ${activeTab === 'inventory' ? 'active' : ''}`}
                onClick={() => setActiveTab('inventory')}
                style={{ background: 'none', border: 'none', textAlign: 'left' }}
              >
                <Layers size={18} /> Stock Catalog
              </button>
            </li>
            <li>
              <button 
                className={`nav-item w-full ${activeTab === 'analytics' ? 'active' : ''}`}
                onClick={() => setActiveTab('analytics')}
                style={{ background: 'none', border: 'none', textAlign: 'left' }}
              >
                <TrendingUp size={18} /> Analytics Reports
              </button>
            </li>
            {(systemMode === 'reoti' || systemMode === 'reoti_cn') && (
              <li>
                <button 
                  className="nav-item w-full"
                  onClick={() => setSystemMode('reoti_gst')}
                  style={{ background: 'none', border: 'none', textAlign: 'left', color: 'var(--accent-gold)', fontWeight: '600' }}
                >
                  <Calculator size={18} /> Monthly GST Report / गणना
                </button>
              </li>
            )}
            <li>
              <button 
                className={`nav-item w-full ${activeTab === 'parcel_slip' ? 'active' : ''}`}
                onClick={() => setActiveTab('parcel_slip')}
                style={{ background: 'none', border: 'none', textAlign: 'left', color: activeTab === 'parcel_slip' ? '#38bdf8' : '' }}
              >
                <Package size={18} /> Parcel Slip / पार्सल स्लिप
              </button>
            </li>
            <li>
              <button 
                className={`nav-item w-full ${activeTab === 'settings' ? 'active' : ''}`}
                onClick={() => setActiveTab('settings')}
                style={{ background: 'none', border: 'none', textAlign: 'left' }}
              >
                <Settings size={18} /> Printer Settings
              </button>
            </li>
          </ul>

          {/* Theme toggler at footer */}
          <div style={{ marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
            <button 
              className="btn btn-secondary w-full" 
              onClick={toggleTheme}
              style={{ fontSize: '0.85rem' }}
            >
              {theme === 'dark' ? (
                <><Sun size={16} /> Light Counter Desk Mode</>
              ) : (
                <><Moon size={16} /> Dark Showroom Mode</>
              )}
            </button>
          </div>
        </nav>
      </aside>

      {/* Main workspace container */}
      <main className="main-content">
        
        {/* Workspace Title Header card */}
        <header className="d-flex justify-between align-center border-bottom pb-3 no-print" style={{ marginBottom: '10px' }}>
          <div>
            <h1 className="brand-heading text-gold" style={{ fontSize: '1.8rem', fontWeight: '700' }}>
              {activeTab === 'pos' && (systemMode === 'reoti_cn' ? 'Create Credit Note (GST Return)' : (systemMode === 'ambekar_pn' ? 'Create Purchase Note (Non-GST)' : ((systemMode === 'ambekar_retail' || systemMode === 'reoti_retail') ? 'Create Retail Sale Invoices' : 'Create Sale Invoices')))}
              {activeTab === 'invoices' && (systemMode === 'reoti_cn' ? 'Credit Notes Archive Ledger' : (systemMode === 'ambekar_pn' ? 'Purchase Notes Archive Ledger' : ((systemMode === 'ambekar_retail' || systemMode === 'reoti_retail') ? 'Retail Invoices Archive Ledger' : 'Invoices Archive Ledger')))}
              {activeTab === 'ledger' && 'Party Ledger Statement (खाता बही)'}
              {activeTab === 'parcel_slip' && 'Parcel & Shipping Dispatch Console (पार्सल स्लिप)'}
              {activeTab === 'inventory' && 'Handloom Stock Warehouse'}
              {activeTab === 'analytics' && 'Operational reports & Trends'}
              {activeTab === 'settings' && 'Configure Business Profile'}
            </h1>

            <p className="text-muted" style={{ fontSize: '0.85rem' }}>
              Logged in: Admin counter desk | Current local workspace: <strong style={{ color: systemMode === 'reoti_cn' ? '#f87171' : (systemMode === 'ambekar_pn' ? '#a855f7' : (systemMode === 'ambekar_retail' ? '#ea580c' : (systemMode === 'reoti_retail' ? '#10b981' : 'var(--text-gold)'))) }}>{systemMode === 'reoti' ? 'Reoti Handloom (Invoice)' : (systemMode === 'reoti_cn' ? 'Reoti Credit Note Console' : (systemMode === 'reoti_retail' ? 'Reoti Handloom (Retail)' : (systemMode === 'ambekar_pn' ? 'Ambekar Purchase Note Console' : (systemMode === 'ambekar_retail' ? 'Ambekar Handloom House (Retail)' : 'Ambekar Handloom House'))))}</strong>
            </p>
          </div>
          
          <div className="text-right d-flex flex-column align-end">
            <span style={{ fontWeight: '600', fontSize: '0.95rem' }}>
              {settings.shopName} {systemMode === 'reoti_cn' && <span style={{ color: '#ef4444', fontSize: '0.8rem' }}>(Credit Note Desk)</span>}
              {systemMode === 'ambekar_pn' && <span style={{ color: '#a855f7', fontSize: '0.8rem' }}>(Purchase Note Desk)</span>}
              {systemMode === 'ambekar_retail' && <span style={{ color: '#ea580c', fontSize: '0.8rem' }}>(Retail Counter)</span>}
              {systemMode === 'reoti_retail' && <span style={{ color: '#10b981', fontSize: '0.8rem' }}>(Retail Counter)</span>}
            </span>
            <span style={{ fontSize: '0.75rem', color: dbStatus.includes('🟢') ? 'var(--accent-emerald, #10b981)' : '#f59e0b', fontWeight: '600', marginTop: '2px' }}>
              {dbStatus}
            </span>
            {settings.shopGSTIN ? (
              <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                GSTIN: <span style={{ textTransform: 'uppercase' }}>{settings.shopGSTIN}</span>
              </span>
            ) : (
              <span style={{ fontSize: '0.8rem', fontWeight: '600', color: systemMode === 'ambekar_pn' ? '#8b5cf6' : (systemMode === 'ambekar_retail' ? '#ea580c' : (systemMode === 'reoti_retail' ? '#10b981' : '#dc2626')) }}>
                {systemMode === 'ambekar_pn' ? 'Non-GST purchase note console' : ((systemMode === 'ambekar_retail' || systemMode === 'reoti_retail') ? 'Non-GST retail billing console' : 'Non-GST billing console')}
              </span>
            )}
          </div>
        </header>

        {/* Dynamic Panels */}
        <div style={{ flexGrow: 1 }} className="no-print">
          {activeTab === 'pos' && (
            <PosConsole 
              inventory={inventory}
              invoices={invoices}
              allInvoices={allInvoices}
              ledgerEntries={ledgerEntries}
              currentInvoice={currentInvoice}
              settings={settings}
              systemMode={systemMode}
              onSaveInvoice={handleSaveInvoice}
              onClearInvoice={handleClearInvoice}
              onUpdateCurrentInvoice={setCurrentInvoice}
              onSaveLedgerEntry={handleSaveLedgerEntry}
              onDeleteLedgerEntry={handleDeleteLedgerEntry}
              onUpdateSettings={handleSaveSettings}
              onDeleteProduct={handleDeleteProduct}
              onUpdateProduct={handleUpdateProduct}
              hasGST={systemMode === 'reoti' || systemMode === 'reoti_cn'}
            />
          )}

          {activeTab === 'invoices' && (
            <InvoiceList 
              invoices={invoices}
              allInvoices={allInvoices}
              systemMode={systemMode}
              onSelectInvoice={(inv) => {
                setInvoiceToView(inv);
                setIsPrintModalOpen(true);
              }}
              onEditInvoice={handleEditInvoice}
              onDeleteInvoice={handleDeleteInvoice}
              onSaveInvoice={handleSaveInvoice}
              onViewInLedger={(inv) => {
                setLedgerInitialParty(inv?.customerName || '');
                setActiveTab('ledger');
              }}
            />
          )}

          {activeTab === 'ledger' && (
            <PartyLedgerConsole 
              invoices={(() => {
                if (systemMode === 'reoti' || systemMode === 'reoti_cn') {
                  const map = new Map();
                  (allInvoices || []).forEach(inv => {
                    const m = inv.storeMode || (inv.invoiceNo && inv.invoiceNo.includes('CN') ? 'reoti_cn' : (inv.invoiceNo && inv.invoiceNo.startsWith('RH-') ? 'reoti' : ''));
                    if (m === 'reoti' || m === 'reoti_cn') {
                      map.set(`${m}_${inv.invoiceNo}`, { ...inv, storeMode: m });
                    }
                  });
                  (invoices || []).forEach(inv => {
                    map.set(`${systemMode}_${inv.invoiceNo}`, { ...inv, storeMode: systemMode });
                  });
                  return Array.from(map.values());
                }
                return invoices;
              })()}
              ledgerEntries={ledgerEntries}
              settings={settings}
              systemMode={systemMode}
              initialParty={ledgerInitialParty}
              onSaveLedgerEntry={handleSaveLedgerEntry}
              onDeleteLedgerEntry={handleDeleteLedgerEntry}
            />
          )}

          {activeTab === 'parcel_slip' && (
            <ParcelSlipConsole 
              invoices={invoices}
              allInvoices={allInvoices}
              ledgerEntries={ledgerEntries}
              settings={settings}
              systemMode={systemMode}
              onBackToHome={() => setSystemMode(null)}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryManager 
              inventory={inventory}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsDashboard 
              invoices={(() => {
                if (systemMode === 'reoti') {
                  const map = new Map();
                  (allInvoices || []).forEach(inv => {
                    const m = inv.storeMode || (inv.invoiceNo && inv.invoiceNo.includes('CN') ? 'reoti_cn' : (inv.invoiceNo && inv.invoiceNo.startsWith('RH-') ? 'reoti' : ''));
                    if (m === 'reoti' || m === 'reoti_cn') {
                      map.set(`${m}_${inv.invoiceNo}`, { ...inv, storeMode: m });
                    }
                  });
                  (invoices || []).forEach(inv => {
                    map.set(`reoti_${inv.invoiceNo}`, { ...inv, storeMode: 'reoti' });
                  });
                  return Array.from(map.values());
                }
                return invoices;
              })()}
              inventory={inventory}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsPanel 
              settings={settings}
              onSave={handleSaveSettings}
            />
          )}
        </div>

        {/* Printable modal scheduler */}
        <PrintInvoiceModal 
          isOpen={isPrintModalOpen}
          invoice={invoiceToView}
          settings={settings}
          onClose={() => {
            setIsPrintModalOpen(false);
            setInvoiceToView(null);
          }}
          hasGST={systemMode === 'reoti' || systemMode === 'reoti_cn'}
        />
      </main>

    </div>
  );
}
