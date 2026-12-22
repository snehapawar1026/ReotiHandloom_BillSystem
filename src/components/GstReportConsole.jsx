import React, { useState, useMemo, useEffect } from 'react';
import { 
  Calculator, 
  FileText, 
  Printer, 
  Download, 
  ArrowLeft, 
  Calendar, 
  Search, 
  Filter, 
  CheckCircle2, 
  AlertCircle, 
  TrendingUp, 
  Building2, 
  Layers, 
  Sparkles,
  HelpCircle,
  Eye,
  RefreshCw,
  FileSpreadsheet,
  Package
} from 'lucide-react';
import { formatCurrency } from '../utils';

export default function GstReportConsole({ 
  invoices = [], 
  allInvoices = [], 
  settings = {}, 
  onBackToHome, 
  onViewInvoice 
}) {
  // 1. Direct fetch fallback to guarantee live SQLite data
  const [dbInvoices, setDbInvoices] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchLiveInvoices = () => {
    setIsLoading(true);
    fetch('/api/data?mode=reoti_gst')
      .then(res => res.json())
      .then(data => {
        if (data.invoices && data.invoices.length > 0) {
          setDbInvoices(data.invoices);
        } else if (data.allInvoices && data.allInvoices.length > 0) {
          setDbInvoices(data.allInvoices.filter(inv => inv.storeMode === 'reoti' || inv.storeMode === 'reoti_cn'));
        }
        setIsLoading(false);
      })
      .catch(err => {
        console.error('Failed to load live GST invoices:', err);
        setIsLoading(false);
      });
  };

  useEffect(() => {
    fetchLiveInvoices();
  }, []);

  // Filter invoices to Reoti Handloom GST registered invoices only
  const rawList = dbInvoices.length > 0 ? dbInvoices : (invoices.length > 0 ? invoices : allInvoices);
  const reotiGstInvoices = useMemo(() => {
    return rawList.filter(inv => {
      const mode = inv.storeMode || '';
      const invNo = inv.invoiceNo || '';
      // Filter out non-reoti or retail without GST
      if (mode === 'reoti' || mode === 'reoti_cn' || invNo.startsWith('RH-') || invNo.startsWith('RH-CN-')) {
        if (mode === 'reoti_retail') return false;
        // Skip dummy/test opening balance if no items or 0 tax
        if (invNo === 'RH-2025-JS01') return false;
        return true;
      }
      return false;
    });
  }, [rawList]);

  // Available Months discovered from data
  const availableMonths = useMemo(() => {
    const monthSet = new Set();
    reotiGstInvoices.forEach(inv => {
      if (inv.date && inv.date.length >= 7) {
        monthSet.add(inv.date.substring(0, 7)); // 'YYYY-MM'
      }
    });

    // Ensure current month is present
    const now = new Date();
    const currMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    monthSet.add(currMonthStr);

    return Array.from(monthSet).sort().reverse();
  }, [reotiGstInvoices]);

  // Selected Month filter state (default to latest available or current month)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const [filterType, setFilterType] = useState('all'); // 'all' | 'sales' | 'credit_notes' | 'b2b' | 'b2c' | 'intra' | 'inter'
  const [searchQuery, setSearchQuery] = useState('');
  const [showCalculatorModal, setShowCalculatorModal] = useState(false);

  // Quick Calculator state
  const [calcAmount, setCalcAmount] = useState('10000');
  const [calcIsInclusive, setCalcIsInclusive] = useState(false);
  const [calcIsInterState, setCalcIsInterState] = useState(false);

  // Helper to extract clean tax & saree quantity numbers from an invoice
  const getInvoiceTaxDetails = (inv) => {
    const isCN = inv.isCreditNote || inv.storeMode === 'reoti_cn' || (inv.invoiceNo && inv.invoiceNo.includes('CN'));
    const mult = isCN ? -1 : 1;

    // Items and saree quantity fallback
    const items = inv.items || [];
    let itemsTaxable = 0;
    let itemsQty = 0;
    items.forEach(it => {
      itemsTaxable += parseFloat(it.taxable || (parseFloat(it.rate || 0) * parseFloat(it.qty || 1)) || 0);
      itemsQty += parseFloat(it.qty || 0);
    });

    // Determine total sarees (Pcs)
    const totalSarees = parseFloat(
      (inv.totalQuantity !== undefined && inv.totalQuantity !== null && inv.totalQuantity !== '')
        ? inv.totalQuantity 
        : (itemsQty > 0 ? itemsQty : 1)
    );

    const grandTotal = parseFloat(inv.grandTotal || 0);
    const taxableValue = parseFloat(inv.taxableValue !== undefined && inv.taxableValue !== null ? inv.taxableValue : (itemsTaxable > 0 ? itemsTaxable : (inv.subtotal || grandTotal)));
    
    // Check Interstate: customer GSTIN starting other than '23' OR isInterState flag true
    const gstin = (inv.customerGSTIN || '').trim().toUpperCase();
    const hasGstin = gstin.length >= 2;
    const isInterState = inv.isInterState || (hasGstin && gstin.substring(0, 2) !== '23');

    let cgst = parseFloat(inv.totalCGST !== undefined && inv.totalCGST !== null ? inv.totalCGST : 0);
    let sgst = parseFloat(inv.totalSGST !== undefined && inv.totalSGST !== null ? inv.totalSGST : 0);
    let igst = parseFloat(inv.totalIGST !== undefined && inv.totalIGST !== null ? inv.totalIGST : 0);

    // If explicit taxes are 0 but this is a GST invoice with taxable value
    if (cgst === 0 && sgst === 0 && igst === 0 && taxableValue > 0) {
      if (isInterState) {
        igst = parseFloat((taxableValue * 0.05).toFixed(2));
      } else {
        cgst = parseFloat((taxableValue * 0.025).toFixed(2));
        sgst = parseFloat((taxableValue * 0.025).toFixed(2));
      }
    }

    const totalTax = cgst + sgst + igst;

    return {
      isCN,
      mult,
      totalSarees,
      taxableValue,
      cgst,
      sgst,
      igst,
      totalTax,
      grandTotal,
      hasGstin,
      isInterState,
      gstin
    };
  };

  // Month-by-Month summary for the Annual Overview
  const monthlySummaries = useMemo(() => {
    const map = {};
    availableMonths.forEach(m => {
      map[m] = {
        month: m,
        salesCount: 0,
        cnCount: 0,
        sarees: 0,
        grossSarees: 0,
        cnSarees: 0,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalTax: 0,
        grandTotal: 0,
        b2bCount: 0,
        b2cCount: 0
      };
    });

    reotiGstInvoices.forEach(inv => {
      if (!inv.date) return;
      const m = inv.date.substring(0, 7);
      if (!map[m]) {
        map[m] = {
          month: m,
          salesCount: 0,
          cnCount: 0,
          sarees: 0,
          grossSarees: 0,
          cnSarees: 0,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          totalTax: 0,
          grandTotal: 0,
          b2bCount: 0,
          b2cCount: 0
        };
      }

      const d = getInvoiceTaxDetails(inv);
      if (d.isCN) {
        map[m].cnCount += 1;
        map[m].cnSarees += d.totalSarees;
      } else {
        map[m].salesCount += 1;
        map[m].grossSarees += d.totalSarees;
        if (d.hasGstin) map[m].b2bCount += 1;
        else map[m].b2cCount += 1;
      }

      map[m].sarees += d.mult * d.totalSarees;
      map[m].taxable += d.mult * d.taxableValue;
      map[m].cgst += d.mult * d.cgst;
      map[m].sgst += d.mult * d.sgst;
      map[m].igst += d.mult * d.igst;
      map[m].totalTax += d.mult * d.totalTax;
      map[m].grandTotal += d.mult * d.grandTotal;
    });

    return Object.values(map).sort((a, b) => b.month.localeCompare(a.month));
  }, [reotiGstInvoices, availableMonths]);

  // Invoices filtered by selected month
  const monthInvoices = useMemo(() => {
    if (selectedMonth === 'all') return reotiGstInvoices;
    return reotiGstInvoices.filter(inv => inv.date && inv.date.startsWith(selectedMonth));
  }, [reotiGstInvoices, selectedMonth]);

  // Filtered invoices according to UI filters & search
  const displayedInvoices = useMemo(() => {
    return monthInvoices.filter(inv => {
      const d = getInvoiceTaxDetails(inv);

      // Filter by type
      if (filterType === 'sales' && d.isCN) return false;
      if (filterType === 'credit_notes' && !d.isCN) return false;
      if (filterType === 'b2b' && !d.hasGstin) return false;
      if (filterType === 'b2c' && d.hasGstin) return false;
      if (filterType === 'intra' && d.isInterState) return false;
      if (filterType === 'inter' && !d.isInterState) return false;

      // Filter by search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const no = (inv.invoiceNo || '').toLowerCase();
        const party = (inv.customerName || '').toLowerCase();
        const phone = (inv.customerPhone || '').toLowerCase();
        const gstin = (inv.customerGSTIN || '').toLowerCase();
        return no.includes(q) || party.includes(q) || phone.includes(q) || gstin.includes(q);
      }

      return true;
    }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [monthInvoices, filterType, searchQuery]);

  // Financial & Saree Stats for Selected Month
  const currentMonthStats = useMemo(() => {
    let salesCount = 0;
    let cnCount = 0;
    let grossSarees = 0;
    let cnSarees = 0;

    let grossTaxable = 0;
    let cnTaxable = 0;
    let salesCgst = 0;
    let salesSgst = 0;
    let salesIgst = 0;
    let cnCgst = 0;
    let cnSgst = 0;
    let cnIgst = 0;
    let grossGrandTotal = 0;
    let cnGrandTotal = 0;

    let b2bTaxable = 0;
    let b2bTax = 0;
    let b2bCount = 0;
    let b2bSarees = 0;

    let b2cTaxable = 0;
    let b2cTax = 0;
    let b2cCount = 0;
    let b2cSarees = 0;

    let intraTaxable = 0;
    let intraSarees = 0;
    let interTaxable = 0;
    let interSarees = 0;

    monthInvoices.forEach(inv => {
      const d = getInvoiceTaxDetails(inv);
      if (d.isCN) {
        cnCount += 1;
        cnSarees += d.totalSarees;
        cnTaxable += d.taxableValue;
        cnCgst += d.cgst;
        cnSgst += d.sgst;
        cnIgst += d.igst;
        cnGrandTotal += d.grandTotal;
      } else {
        salesCount += 1;
        grossSarees += d.totalSarees;
        grossTaxable += d.taxableValue;
        salesCgst += d.cgst;
        salesSgst += d.sgst;
        salesIgst += d.igst;
        grossGrandTotal += d.grandTotal;

        if (d.hasGstin) {
          b2bCount += 1;
          b2bSarees += d.totalSarees;
          b2bTaxable += d.taxableValue;
          b2bTax += d.totalTax;
        } else {
          b2cCount += 1;
          b2cSarees += d.totalSarees;
          b2cTaxable += d.taxableValue;
          b2cTax += d.totalTax;
        }

        if (d.isInterState) {
          interTaxable += d.taxableValue;
          interSarees += d.totalSarees;
        } else {
          intraTaxable += d.taxableValue;
          intraSarees += d.totalSarees;
        }
      }
    });

    const netSarees = grossSarees - cnSarees;
    const netTaxable = grossTaxable - cnTaxable;
    const netCgst = salesCgst - cnCgst;
    const netSgst = salesSgst - cnSgst;
    const netIgst = salesIgst - cnIgst;
    const netTaxPayable = netCgst + netSgst + netIgst;
    const netGrandTotal = grossGrandTotal - cnGrandTotal;

    return {
      salesCount,
      cnCount,
      grossSarees,
      cnSarees,
      netSarees,
      grossTaxable,
      cnTaxable,
      netTaxable,
      salesCgst,
      salesSgst,
      salesIgst,
      cnCgst,
      cnSgst,
      cnIgst,
      netCgst,
      netSgst,
      netIgst,
      netTaxPayable,
      grossGrandTotal,
      netGrandTotal,
      b2bCount,
      b2bSarees,
      b2bTaxable,
      b2bTax,
      b2cCount,
      b2cSarees,
      b2cTaxable,
      b2cTax,
      intraTaxable,
      intraSarees,
      interTaxable,
      interSarees
    };
  }, [monthInvoices]);

  // Format Month Display (e.g. '2026-11' => 'November 2026')
  const formatMonthTitle = (monthStr) => {
    if (!monthStr || monthStr === 'all') return 'All Months (Complete FY)';
    const [year, month] = monthStr.split('-');
    const date = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
    return date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  };

  // Export CSV for CA / Accountant
  const handleExportCSV = () => {
    const headers = [
      'Type',
      'Invoice No',
      'Date',
      'Customer Name',
      'Customer Phone',
      'Customer GSTIN',
      'POS State',
      'Total Sarees (Pcs)',
      'Taxable Value (₹)',
      'CGST @ 2.5% (₹)',
      'SGST @ 2.5% (₹)',
      'IGST @ 5% (₹)',
      'Total Tax (₹)',
      'Grand Total (₹)'
    ];

    const rows = monthInvoices.map(inv => {
      const d = getInvoiceTaxDetails(inv);
      return [
        d.isCN ? 'Credit Note' : 'Sales Bill',
        `"${inv.invoiceNo || ''}"`,
        `"${inv.date || ''}"`,
        `"${(inv.customerName || '').replace(/"/g, '""')}"`,
        `"${inv.customerPhone || ''}"`,
        `"${d.gstin}"`,
        d.isInterState ? 'Inter-State (Outside MP)' : 'Intra-State (MP-23)',
        (d.mult * d.totalSarees),
        (d.mult * d.taxableValue).toFixed(2),
        (d.mult * d.cgst).toFixed(2),
        (d.mult * d.sgst).toFixed(2),
        (d.mult * d.igst).toFixed(2),
        (d.mult * d.totalTax).toFixed(2),
        (d.mult * d.grandTotal).toFixed(2)
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Reoti_Handloom_GST_Register_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Quick Calculator computed values
  const quickCalc = useMemo(() => {
    const amt = parseFloat(calcAmount) || 0;
    if (amt <= 0) return { base: 0, cgst: 0, sgst: 0, igst: 0, tax: 0, total: 0 };

    if (calcIsInclusive) {
      // Amount includes 5% GST: Base = Amt / 1.05
      const base = parseFloat((amt / 1.05).toFixed(2));
      const tax = parseFloat((amt - base).toFixed(2));
      if (calcIsInterState) {
        return { base, cgst: 0, sgst: 0, igst: tax, tax, total: amt };
      } else {
        const half = parseFloat((tax / 2).toFixed(2));
        return { base, cgst: half, sgst: tax - half, igst: 0, tax, total: amt };
      }
    } else {
      // Amount is pre-tax: Tax = Base * 0.05
      const base = amt;
      const tax = parseFloat((base * 0.05).toFixed(2));
      if (calcIsInterState) {
        return { base, cgst: 0, sgst: 0, igst: tax, tax, total: parseFloat((base + tax).toFixed(2)) };
      } else {
        const half = parseFloat((tax / 2).toFixed(2));
        return { base, cgst: half, sgst: tax - half, igst: 0, tax, total: parseFloat((base + tax).toFixed(2)) };
      }
    }
  }, [calcAmount, calcIsInclusive, calcIsInterState]);

  return (
    <div className="gst-console-wrapper" style={{ color: 'var(--text-main, #f3f4f6)', paddingBottom: '60px' }}>
      
      {/* 1. Header Bar */}
      <div className="d-flex justify-between align-center mb-4 flex-wrap gap-3 pb-3 border-bottom no-print">
        <div className="d-flex align-center gap-3">
          <button 
            className="btn btn-secondary d-flex align-center gap-2" 
            onClick={onBackToHome}
            style={{ fontWeight: '600', padding: '9px 16px' }}
          >
            <ArrowLeft size={18} /> Home / Stores
          </button>
          
          <div className="d-flex align-center gap-3">
            <img 
              src="/logo.jpg" 
              alt="Reoti Handloom" 
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '50%',
                objectFit: 'cover',
                border: '2px solid var(--accent-gold)'
              }}
            />
            <div>
              <div className="d-flex align-center gap-2">
                <h1 className="brand-heading text-gold mb-0" style={{ fontSize: '1.5rem', fontWeight: '800' }}>
                  Reoti Handloom
                </h1>
                <span className="badge" style={{ backgroundColor: 'rgba(217, 119, 6, 0.2)', color: 'var(--accent-gold)', border: '1px solid rgba(217, 119, 6, 0.4)', fontSize: '0.72rem', padding: '3px 8px' }}>
                  GSTIN: {settings.shopGSTIN || '23BDFPA9843J1ZJ'}
                </span>
                <span className="badge" style={{ backgroundColor: 'rgba(16, 185, 129, 0.2)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.4)', fontSize: '0.72rem', padding: '3px 8px' }}>
                  HSN 5208 @ 5%
                </span>
              </div>
              <p className="text-muted mb-0" style={{ fontSize: '0.82rem' }}>
                मासिक GST गणना व टैक्स रिटर्न कंसोल | Monthly GST Tax Calculation & Return Desk
              </p>
            </div>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="d-flex align-center gap-2 flex-wrap">
          <button 
            className="btn btn-secondary d-flex align-center gap-2"
            onClick={() => setShowCalculatorModal(true)}
            style={{ padding: '8px 14px', fontSize: '0.85rem', borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
          >
            <Calculator size={16} /> 5% GST कैलकुलेटर
          </button>

          <button 
            className="btn btn-secondary d-flex align-center gap-2"
            onClick={handleExportCSV}
            style={{ padding: '8px 14px', fontSize: '0.85rem' }}
          >
            <FileSpreadsheet size={16} /> CA Excel/CSV Export
          </button>

          <button 
            className="btn btn-primary d-flex align-center gap-2"
            onClick={() => window.print()}
            style={{ padding: '8px 16px', fontSize: '0.85rem', fontWeight: '600' }}
          >
            <Printer size={16} /> Print Monthly Tax Report
          </button>

          <button 
            className="btn btn-secondary p-2" 
            title="Refresh Data"
            onClick={fetchLiveInvoices}
            disabled={isLoading}
          >
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* 2. Month Selector & Period Bar */}
      <div className="glass-card mb-4 p-3 d-flex justify-between align-center flex-wrap gap-3 no-print" style={{
        background: 'var(--bg-sidebar)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)'
      }}>
        <div className="d-flex align-center gap-2 flex-wrap">
          <span className="d-flex align-center gap-1" style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--accent-gold)' }}>
            <Calendar size={18} /> महीना चुनें (Select Month):
          </span>
          <div className="d-flex gap-2 flex-wrap">
            {availableMonths.map(m => (
              <button
                key={m}
                onClick={() => setSelectedMonth(m)}
                className={`btn ${selectedMonth === m ? 'btn-primary' : 'btn-secondary'}`}
                style={{
                  padding: '6px 14px',
                  fontSize: '0.84rem',
                  fontWeight: selectedMonth === m ? '700' : '500',
                  borderRadius: '20px'
                }}
              >
                {formatMonthTitle(m)}
              </button>
            ))}
            <button
              onClick={() => setSelectedMonth('all')}
              className={`btn ${selectedMonth === 'all' ? 'btn-primary' : 'btn-secondary'}`}
              style={{
                padding: '6px 14px',
                fontSize: '0.84rem',
                fontWeight: selectedMonth === 'all' ? '700' : '500',
                borderRadius: '20px'
              }}
            >
              All FY Months
            </button>
          </div>
        </div>

        <div className="d-flex align-center gap-3">
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Selected Period: <strong style={{ color: '#fff' }}>{formatMonthTitle(selectedMonth)}</strong>
          </span>
          <span className="badge" style={{ backgroundColor: 'rgba(245, 158, 11, 0.2)', color: '#f59e0b', fontWeight: '700', fontSize: '0.82rem', padding: '4px 10px', borderRadius: '12px' }}>
            {monthInvoices.length} Bills | {currentMonthStats.netSarees} साड़ियां (Pcs)
          </span>
        </div>
      </div>

      {/* 3. Top Key Metric Cards (KPIs) for Selected Month */}
      <div className="d-grid gap-3 mb-4 no-print" style={{
        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))'
      }}>
        {/* TOTAL SAREES / QUANTITY KPI CARD */}
        <div className="glass-card p-3" style={{
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.25) 100%)',
          border: '1px solid #f59e0b',
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 4px 15px rgba(245, 158, 11, 0.15)'
        }}>
          <div className="d-flex justify-between align-center">
            <span style={{ fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: '800', color: '#fbbf24' }}>
              कुल साड़ियां (Total Sarees)
            </span>
            <span className="badge" style={{ fontSize: '0.68rem', backgroundColor: '#f59e0b', color: '#000', fontWeight: '900' }}>
              Pcs
            </span>
          </div>
          <div className="brand-heading text-gold my-1" style={{ fontSize: '1.75rem', fontWeight: '900' }}>
            {currentMonthStats.netSarees} <span style={{ fontSize: '1rem', fontWeight: '700' }}>साड़ियां</span>
          </div>
          <div className="d-flex justify-between" style={{ fontSize: '0.75rem', color: '#fef3c7' }}>
            <span>बिक्री: {currentMonthStats.grossSarees} Pcs</span>
            {currentMonthStats.cnSarees > 0 && (
              <span style={{ color: '#ef4444', fontWeight: '800' }}>-वापसी: {currentMonthStats.cnSarees} Pcs</span>
            )}
          </div>
        </div>

        {/* Net Taxable Turnover */}
        <div className="glass-card p-3" style={{
          background: 'var(--bg-sidebar)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <span className="text-muted" style={{ fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: '600' }}>
            कर-योग्य बिक्री (Taxable)
          </span>
          <div className="brand-heading text-gold my-1" style={{ fontSize: '1.5rem', fontWeight: '800' }}>
            {formatCurrency(currentMonthStats.netTaxable)}
          </div>
          <div className="d-flex justify-between" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            <span>Gross: {formatCurrency(currentMonthStats.grossTaxable)}</span>
            {currentMonthStats.cnTaxable > 0 && (
              <span style={{ color: '#ef4444' }}>-CN: {formatCurrency(currentMonthStats.cnTaxable)}</span>
            )}
          </div>
        </div>

        {/* CGST @ 2.5% */}
        <div className="glass-card p-3" style={{
          background: 'var(--bg-sidebar)',
          border: '1px solid rgba(59, 130, 246, 0.3)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div className="d-flex justify-between align-center">
            <span style={{ fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: '600', color: '#60a5fa' }}>
              CGST @ 2.5% (केन्द्रीय)
            </span>
            <span className="badge" style={{ fontSize: '0.68rem', backgroundColor: 'rgba(59, 130, 246, 0.2)', color: '#60a5fa' }}>Intra MP</span>
          </div>
          <div className="my-1" style={{ fontSize: '1.5rem', fontWeight: '800', color: '#60a5fa' }}>
            {formatCurrency(currentMonthStats.netCgst)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            MP राज्य के अंदर 2.5%
          </div>
        </div>

        {/* SGST @ 2.5% */}
        <div className="glass-card p-3" style={{
          background: 'var(--bg-sidebar)',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div className="d-flex justify-between align-center">
            <span style={{ fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: '600', color: '#34d399' }}>
              SGST @ 2.5% (राज्य)
            </span>
            <span className="badge" style={{ fontSize: '0.68rem', backgroundColor: 'rgba(16, 185, 129, 0.2)', color: '#34d399' }}>Intra MP</span>
          </div>
          <div className="my-1" style={{ fontSize: '1.5rem', fontWeight: '800', color: '#34d399' }}>
            {formatCurrency(currentMonthStats.netSgst)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            MP राज्य के अंदर 2.5%
          </div>
        </div>

        {/* IGST @ 5% */}
        <div className="glass-card p-3" style={{
          background: 'var(--bg-sidebar)',
          border: '1px solid rgba(168, 85, 247, 0.3)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div className="d-flex justify-between align-center">
            <span style={{ fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: '600', color: '#c084fc' }}>
              IGST @ 5.0% (एकीकृत)
            </span>
            <span className="badge" style={{ fontSize: '0.68rem', backgroundColor: 'rgba(168, 85, 247, 0.2)', color: '#c084fc' }}>Inter-State</span>
          </div>
          <div className="my-1" style={{ fontSize: '1.5rem', fontWeight: '800', color: '#c084fc' }}>
            {formatCurrency(currentMonthStats.netIgst)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            बाहर राज्यों की बिक्री पर 5%
          </div>
        </div>

        {/* Total Net GST Payable */}
        <div className="glass-card p-3" style={{
          background: 'linear-gradient(135deg, rgba(217, 119, 6, 0.15) 0%, rgba(245, 158, 11, 0.25) 100%)',
          border: '2px solid var(--accent-gold)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 4px 20px rgba(217, 119, 6, 0.25)'
        }}>
          <div className="d-flex justify-between align-center">
            <span style={{ fontSize: '0.82rem', textTransform: 'uppercase', fontWeight: '800', color: 'var(--accent-gold)' }}>
              कुल शुद्ध GST (GSTR-3B)
            </span>
            <span className="badge" style={{ fontSize: '0.68rem', backgroundColor: 'var(--accent-gold)', color: '#000', fontWeight: '800' }}>
              PAYABLE
            </span>
          </div>
          <div className="brand-heading text-gold my-1" style={{ fontSize: '1.65rem', fontWeight: '900' }}>
            {formatCurrency(currentMonthStats.netTaxPayable)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#fef3c7' }}>
            CGST + SGST + IGST देयता
          </div>
        </div>
      </div>

      {/* 4. Tax Distribution Breakdown & GSTR-1 Classification */}
      <div className="d-grid gap-4 mb-4 no-print" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
        
        {/* Place of Supply Classification (Intra vs Inter) */}
        <div className="glass-card p-4" style={{
          background: 'var(--bg-sidebar)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)'
        }}>
          <h3 className="brand-heading text-gold mb-3 d-flex align-center gap-2" style={{ fontSize: '1.05rem' }}>
            <Building2 size={18} /> राज्य अनुसार टैक्स व साड़ियां (Place of Supply)
          </h3>
          <div className="d-flex flex-column gap-3">
            <div className="d-flex justify-between align-center p-2" style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '8px' }}>
              <div>
                <strong style={{ fontSize: '0.9rem', color: '#60a5fa' }}>Intra-State (मध्य प्रदेश के अंदर)</strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  CGST 2.5% + SGST 2.5% | <span style={{ color: '#f59e0b', fontWeight: '700' }}>{currentMonthStats.intraSarees} साड़ियां</span>
                </div>
              </div>
              <div className="text-right">
                <div style={{ fontWeight: '700', fontSize: '0.95rem' }}>{formatCurrency(currentMonthStats.intraTaxable)}</div>
                <div style={{ fontSize: '0.78rem', color: '#34d399' }}>टैक्स: {formatCurrency(currentMonthStats.netCgst + currentMonthStats.netSgst)}</div>
              </div>
            </div>

            <div className="d-flex justify-between align-center p-2" style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '8px' }}>
              <div>
                <strong style={{ fontSize: '0.9rem', color: '#c084fc' }}>Inter-State (अन्य राज्य - बाहर)</strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  IGST @ 5.0% | <span style={{ color: '#f59e0b', fontWeight: '700' }}>{currentMonthStats.interSarees} साड़ियां</span>
                </div>
              </div>
              <div className="text-right">
                <div style={{ fontWeight: '700', fontSize: '0.95rem' }}>{formatCurrency(currentMonthStats.interTaxable)}</div>
                <div style={{ fontSize: '0.78rem', color: '#c084fc' }}>टैक्स: {formatCurrency(currentMonthStats.netIgst)}</div>
              </div>
            </div>

            {currentMonthStats.cnCount > 0 && (
              <div className="d-flex justify-between align-center p-2" style={{ background: 'rgba(239, 68, 68, 0.08)', borderRadius: '8px', borderLeft: '3px solid #ef4444' }}>
                <div>
                  <strong style={{ fontSize: '0.9rem', color: '#f87171' }}>Credit Notes Reversal ({currentMonthStats.cnCount} वापसी)</strong>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Reoti Credit Note | <span style={{ color: '#ef4444', fontWeight: '700' }}>-{currentMonthStats.cnSarees} साड़ियां</span>
                  </div>
                </div>
                <div className="text-right">
                  <div style={{ fontWeight: '700', fontSize: '0.95rem', color: '#ef4444' }}>-{formatCurrency(currentMonthStats.cnTaxable)}</div>
                  <div style={{ fontSize: '0.78rem', color: '#f87171' }}>टैक्स वापसी: -{formatCurrency(currentMonthStats.cnCgst + currentMonthStats.cnSgst + currentMonthStats.cnIgst)}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* B2B vs B2C GSTR-1 Breakdown */}
        <div className="glass-card p-4" style={{
          background: 'var(--bg-sidebar)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)'
        }}>
          <h3 className="brand-heading text-gold mb-3 d-flex align-center gap-2" style={{ fontSize: '1.05rem' }}>
            <Layers size={18} /> GSTR-1 पार्टी वर्गीकरण (B2B vs B2C)
          </h3>
          <div className="d-flex flex-column gap-3">
            <div className="d-flex justify-between align-center p-2" style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '8px' }}>
              <div>
                <div className="d-flex align-center gap-2">
                  <strong style={{ fontSize: '0.9rem', color: '#38bdf8' }}>B2B रजिस्टर्ड पार्टियां</strong>
                  <span className="badge" style={{ fontSize: '0.7rem', backgroundColor: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8' }}>
                    {currentMonthStats.b2bCount} Bills | {currentMonthStats.b2bSarees} साड़ियां
                  </span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>जिन पार्टियों का GSTIN नंबर दर्ज है</div>
              </div>
              <div className="text-right">
                <div style={{ fontWeight: '700', fontSize: '0.95rem' }}>{formatCurrency(currentMonthStats.b2bTaxable)}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--accent-gold)' }}>टैक्स: {formatCurrency(currentMonthStats.b2bTax)}</div>
              </div>
            </div>

            <div className="d-flex justify-between align-center p-2" style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '8px' }}>
              <div>
                <div className="d-flex align-center gap-2">
                  <strong style={{ fontSize: '0.9rem', color: '#fbbf24' }}>B2C उपभोक्ता (Unregistered)</strong>
                  <span className="badge" style={{ fontSize: '0.7rem', backgroundColor: 'rgba(251, 191, 36, 0.2)', color: '#fbbf24' }}>
                    {currentMonthStats.b2cCount} Bills | {currentMonthStats.b2cSarees} साड़ियां
                  </span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>बिना GSTIN वाले खुदरा ग्राहक / रिटेल</div>
              </div>
              <div className="text-right">
                <div style={{ fontWeight: '700', fontSize: '0.95rem' }}>{formatCurrency(currentMonthStats.b2cTaxable)}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--accent-gold)' }}>टैक्स: {formatCurrency(currentMonthStats.b2cTax)}</div>
              </div>
            </div>

            <div className="p-2" style={{ background: 'rgba(16, 185, 129, 0.05)', borderRadius: '8px', borderLeft: '3px solid #10b981' }}>
              <div style={{ fontSize: '0.82rem', color: '#34d399', fontWeight: '700' }}>
                ✓ कुल योग: {formatCurrency(currentMonthStats.netGrandTotal)} ({currentMonthStats.netSarees} साड़ियां)
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {currentMonthStats.salesCount} सेल्स बिल {currentMonthStats.cnCount > 0 ? `+ ${currentMonthStats.cnCount} क्रेडिट नोट` : ''}
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* 5. Month-by-Month Annual Tax & Saree History Table */}
      <div className="glass-card mb-4 p-4 no-print" style={{
        background: 'var(--bg-sidebar)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)'
      }}>
        <div className="d-flex justify-between align-center mb-3 flex-wrap gap-2">
          <h3 className="brand-heading text-gold mb-0" style={{ fontSize: '1.15rem' }}>
            📅 वित्तीय वर्ष माहवार GST व साड़ियां विवरण (Monthly GST & Saree History)
          </h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Click any month row to filter details
          </span>
        </div>

        <div className="table-responsive">
          <table className="table w-full" style={{ fontSize: '0.86rem' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '10px 12px', textAlign: 'left' }}>महीना (Month)</th>
                <th style={{ padding: '10px 12px', textAlign: 'center' }}>सेल्स बिल</th>
                <th style={{ padding: '10px 12px', textAlign: 'center' }}>क्रेडिट नोट</th>
                <th style={{ padding: '10px 12px', textAlign: 'center', color: '#f59e0b', fontWeight: '800' }}>कुल साड़ियां (Pcs)</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>कर-योग्य राशि (Taxable)</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', color: '#60a5fa' }}>CGST (2.5%)</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', color: '#34d399' }}>SGST (2.5%)</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', color: '#c084fc' }}>IGST (5%)</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', color: 'var(--accent-gold)' }}>कुल टैक्स (Total GST)</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>कुल बिल योग</th>
                <th style={{ padding: '10px 12px', textAlign: 'center' }}>एक्शन</th>
              </tr>
            </thead>
            <tbody>
              {monthlySummaries.map(m => {
                const isSelected = selectedMonth === m.month;
                return (
                  <tr 
                    key={m.month}
                    style={{
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                      background: isSelected ? 'rgba(217, 119, 6, 0.12)' : 'transparent',
                      cursor: 'pointer'
                    }}
                    onClick={() => setSelectedMonth(m.month)}
                  >
                    <td style={{ padding: '10px 12px', fontWeight: isSelected ? '800' : '600', color: isSelected ? 'var(--accent-gold)' : '#fff' }}>
                      {formatMonthTitle(m.month)} {isSelected && '✓'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <span className="badge" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>{m.salesCount}</span>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      {m.cnCount > 0 ? (
                        <span className="badge" style={{ backgroundColor: 'rgba(239, 68, 68, 0.2)', color: '#ef4444' }}>{m.cnCount}</span>
                      ) : '-'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <span className="badge" style={{ backgroundColor: 'rgba(245, 158, 11, 0.18)', color: '#f59e0b', fontWeight: '800', fontSize: '0.84rem' }}>
                        {m.sarees} Pcs
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '600' }}>
                      {formatCurrency(m.taxable)}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', color: '#60a5fa' }}>
                      {formatCurrency(m.cgst)}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', color: '#34d399' }}>
                      {formatCurrency(m.sgst)}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', color: '#c084fc' }}>
                      {formatCurrency(m.igst)}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: 'var(--accent-gold)' }}>
                      {formatCurrency(m.totalTax)}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '600' }}>
                      {formatCurrency(m.grandTotal)}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <button 
                        className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ padding: '3px 10px', fontSize: '0.75rem' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMonth(m.month);
                        }}
                      >
                        {isSelected ? 'Active' : 'View'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Invoice Register Table for Selected Month */}
      <div className="glass-card p-4 no-print" style={{
        background: 'var(--bg-sidebar)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)'
      }}>
        {/* Table Filters & Search */}
        <div className="d-flex justify-between align-center mb-3 flex-wrap gap-3">
          <div>
            <h3 className="brand-heading text-gold mb-0" style={{ fontSize: '1.15rem' }}>
              📜 {formatMonthTitle(selectedMonth)} - बिल रजिस्टर ({displayedInvoices.length} Invoices | {currentMonthStats.netSarees} साड़ियां)
            </h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Complete itemized tax & saree break-up for GST filing
            </span>
          </div>

          <div className="d-flex align-center gap-2 flex-wrap">
            {/* Search Input */}
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="form-control"
                placeholder="पार्टी, बिल नंबर, GSTIN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: '32px', fontSize: '0.84rem', width: '210px' }}
              />
            </div>

            {/* Filter Pills */}
            <div className="d-flex gap-1">
              {[
                { id: 'all', label: 'All' },
                { id: 'sales', label: 'Sales' },
                { id: 'credit_notes', label: 'Credit Notes' },
                { id: 'b2b', label: 'B2B (GSTIN)' },
                { id: 'b2c', label: 'B2C' }
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setFilterType(f.id)}
                  className={`btn btn-sm ${filterType === f.id ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Invoices List Table */}
        <div className="table-responsive">
          <table className="table w-full" style={{ fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '10px 10px', textAlign: 'left' }}>बिल नं. / दिनांक</th>
                <th style={{ padding: '10px 10px', textAlign: 'left' }}>पार्टी / ग्राहक का नाम</th>
                <th style={{ padding: '10px 10px', textAlign: 'left' }}>GSTIN / State</th>
                <th style={{ padding: '10px 10px', textAlign: 'center', color: '#f59e0b', fontWeight: '800' }}>साड़ियां / Qty</th>
                <th style={{ padding: '10px 10px', textAlign: 'right' }}>कर-योग्य (Taxable)</th>
                <th style={{ padding: '10px 10px', textAlign: 'right', color: '#60a5fa' }}>CGST 2.5%</th>
                <th style={{ padding: '10px 10px', textAlign: 'right', color: '#34d399' }}>SGST 2.5%</th>
                <th style={{ padding: '10px 10px', textAlign: 'right', color: '#c084fc' }}>IGST 5.0%</th>
                <th style={{ padding: '10px 10px', textAlign: 'right', color: 'var(--accent-gold)' }}>कुल टैक्स</th>
                <th style={{ padding: '10px 10px', textAlign: 'right' }}>कुल राशि (Total)</th>
                <th style={{ padding: '10px 10px', textAlign: 'center' }}>एक्शन</th>
              </tr>
            </thead>
            <tbody>
              {displayedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    कोई बिल रिकॉर्ड नहीं मिला (No invoices found for this filter/month).
                  </td>
                </tr>
              ) : (
                displayedInvoices.map((inv, idx) => {
                  const d = getInvoiceTaxDetails(inv);
                  return (
                    <tr 
                      key={inv.id || inv.invoiceNo || idx}
                      style={{
                        borderBottom: '1px solid rgba(255,255,255,0.05)',
                        background: d.isCN ? 'rgba(239, 68, 68, 0.04)' : 'transparent'
                      }}
                    >
                      <td style={{ padding: '10px 10px' }}>
                        <div style={{ fontWeight: '700', color: d.isCN ? '#f87171' : 'var(--accent-gold)' }}>
                          {inv.invoiceNo}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          {inv.date}
                        </div>
                      </td>

                      <td style={{ padding: '10px 10px' }}>
                        <div style={{ fontWeight: '600' }}>{inv.customerName || 'Cash Sale'}</div>
                        {inv.customerPhone && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{inv.customerPhone}</div>
                        )}
                      </td>

                      <td style={{ padding: '10px 10px' }}>
                        {d.hasGstin ? (
                          <div>
                            <span className="badge" style={{ backgroundColor: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', fontSize: '0.72rem', letterSpacing: '0.5px' }}>
                              {d.gstin}
                            </span>
                            <div style={{ fontSize: '0.72rem', color: '#60a5fa', marginTop: '2px' }}>
                              B2B ({d.isInterState ? 'Inter-State' : 'MP-23'})
                            </div>
                          </div>
                        ) : (
                          <span className="badge" style={{ backgroundColor: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                            B2C (Unregistered)
                          </span>
                        )}
                      </td>

                      {/* SAREES / QTY COLUMN */}
                      <td style={{ padding: '10px 10px', textAlign: 'center' }}>
                        <span className="badge" style={{
                          backgroundColor: d.isCN ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.18)',
                          color: d.isCN ? '#ef4444' : '#f59e0b',
                          fontWeight: '800',
                          fontSize: '0.82rem',
                          padding: '3px 8px',
                          borderRadius: '8px'
                        }}>
                          {d.isCN ? '-' : ''}{d.totalSarees} Pcs
                        </span>
                      </td>

                      <td style={{ padding: '10px 10px', textAlign: 'right', fontWeight: '600', color: d.isCN ? '#ef4444' : '#fff' }}>
                        {d.isCN ? '-' : ''}{formatCurrency(d.taxableValue)}
                      </td>

                      <td style={{ padding: '10px 10px', textAlign: 'right', color: '#60a5fa' }}>
                        {d.cgst > 0 ? `${d.isCN ? '-' : ''}${formatCurrency(d.cgst)}` : '-'}
                      </td>

                      <td style={{ padding: '10px 10px', textAlign: 'right', color: '#34d399' }}>
                        {d.sgst > 0 ? `${d.isCN ? '-' : ''}${formatCurrency(d.sgst)}` : '-'}
                      </td>

                      <td style={{ padding: '10px 10px', textAlign: 'right', color: '#c084fc' }}>
                        {d.igst > 0 ? `${d.isCN ? '-' : ''}${formatCurrency(d.igst)}` : '-'}
                      </td>

                      <td style={{ padding: '10px 10px', textAlign: 'right', fontWeight: '700', color: d.isCN ? '#ef4444' : 'var(--accent-gold)' }}>
                        {d.isCN ? '-' : ''}{formatCurrency(d.totalTax)}
                      </td>

                      <td style={{ padding: '10px 10px', textAlign: 'right', fontWeight: '700', color: d.isCN ? '#ef4444' : '#fff' }}>
                        {d.isCN ? '-' : ''}{formatCurrency(d.grandTotal)}
                      </td>

                      <td style={{ padding: '10px 10px', textAlign: 'center' }}>
                        {onViewInvoice && (
                          <button
                            className="btn btn-secondary btn-sm"
                            title="View / Print Bill"
                            onClick={() => onViewInvoice(inv)}
                            style={{ padding: '4px 8px' }}
                          >
                            <Eye size={14} /> View Bill
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {displayedInvoices.length > 0 && (
              <tfoot>
                <tr style={{ background: 'rgba(217, 119, 6, 0.08)', borderTop: '2px solid var(--accent-gold)', fontWeight: '800' }}>
                  <td colSpan={3} style={{ padding: '12px 10px' }}>
                    कुल योग (Selected Filter Total)
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'center', color: '#f59e0b', fontSize: '0.95rem', fontWeight: '900' }}>
                    {currentMonthStats.netSarees} Pcs
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                    {formatCurrency(currentMonthStats.netTaxable)}
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right', color: '#60a5fa' }}>
                    {formatCurrency(currentMonthStats.netCgst)}
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right', color: '#34d399' }}>
                    {formatCurrency(currentMonthStats.netSgst)}
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right', color: '#c084fc' }}>
                    {formatCurrency(currentMonthStats.netIgst)}
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right', color: 'var(--accent-gold)' }}>
                    {formatCurrency(currentMonthStats.netTaxPayable)}
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                    {formatCurrency(currentMonthStats.netGrandTotal)}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* 7. Dedicated Print Layout for CA / Government Return (Rendered on window.print()) */}
      <div className="print-only" style={{ display: 'none', padding: '20px', color: '#000', background: '#fff', fontFamily: 'serif' }}>
        <style dangerouslySetInnerHTML={{ __html: `
          @media print {
            .no-print { display: none !important; }
            .print-only { display: block !important; }
            body { background: #fff !important; color: #000 !important; }
          }
        ` }} />

        {/* Print Header */}
        <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: '12px', marginBottom: '16px' }}>
          <h1 style={{ margin: '0 0 4px 0', fontSize: '24px', textTransform: 'uppercase', letterSpacing: '1px' }}>
            Reoti Handloom
          </h1>
          <p style={{ margin: '2px 0', fontSize: '13px' }}>
            73, Laxmibai Marg, Maheshwar, Madhya Pradesh - 451224 | Phone: +91 9617444445
          </p>
          <p style={{ margin: '2px 0', fontSize: '14px', fontWeight: 'bold' }}>
            GSTIN: {settings.shopGSTIN || '23BDFPA9843J1ZJ'} | State: Madhya Pradesh (Code 23)
          </p>
          <h2 style={{ margin: '10px 0 0 0', fontSize: '17px', textDecoration: 'underline' }}>
            MONTHLY GST RETURN COMPUTATION & TAX LIABILITY STATEMENT
          </h2>
          <div style={{ fontSize: '13px', marginTop: '4px', fontStyle: 'italic' }}>
            Tax Period: {formatMonthTitle(selectedMonth)} | Total Sarees Dispatched: {currentMonthStats.netSarees} Pcs (Generated: {new Date().toLocaleDateString('en-IN')})
          </div>
        </div>

        {/* Print Table 1: GSTR-3B Tax Summary */}
        <h3 style={{ fontSize: '14px', margin: '14px 0 6px 0', textTransform: 'uppercase' }}>
          1. GSTR-3B Tax Liability Computation (टैक्स देनदारी सारांश)
        </h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginBottom: '16px' }} border="1">
          <thead>
            <tr style={{ background: '#f0f0f0' }}>
              <th style={{ padding: '6px' }}>Nature of Supply</th>
              <th style={{ padding: '6px', textAlign: 'center' }}>Sarees (Pcs)</th>
              <th style={{ padding: '6px', textAlign: 'right' }}>Total Taxable Value (₹)</th>
              <th style={{ padding: '6px', textAlign: 'right' }}>Central Tax - CGST (₹)</th>
              <th style={{ padding: '6px', textAlign: 'right' }}>State Tax - SGST (₹)</th>
              <th style={{ padding: '6px', textAlign: 'right' }}>Integrated Tax - IGST (₹)</th>
              <th style={{ padding: '6px', textAlign: 'right' }}>Total Tax (₹)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ padding: '6px' }}>Intra-State Outward Supplies (Within MP @ 5%)</td>
              <td style={{ padding: '6px', textAlign: 'center', fontWeight: 'bold' }}>{currentMonthStats.intraSarees}</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>{currentMonthStats.intraTaxable.toFixed(2)}</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>{currentMonthStats.netCgst.toFixed(2)}</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>{currentMonthStats.netSgst.toFixed(2)}</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>0.00</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>{(currentMonthStats.netCgst + currentMonthStats.netSgst).toFixed(2)}</td>
            </tr>
            <tr>
              <td style={{ padding: '6px' }}>Inter-State Outward Supplies (Outside MP @ 5%)</td>
              <td style={{ padding: '6px', textAlign: 'center', fontWeight: 'bold' }}>{currentMonthStats.interSarees}</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>{currentMonthStats.interTaxable.toFixed(2)}</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>0.00</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>0.00</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>{currentMonthStats.netIgst.toFixed(2)}</td>
              <td style={{ padding: '6px', textAlign: 'right' }}>{currentMonthStats.netIgst.toFixed(2)}</td>
            </tr>
            {currentMonthStats.cnCount > 0 && (
              <tr>
                <td style={{ padding: '6px', fontStyle: 'italic', color: '#c00' }}>Less: Credit Notes Issued (विक्रय वापसी)</td>
                <td style={{ padding: '6px', textAlign: 'center', color: '#c00', fontWeight: 'bold' }}>-{currentMonthStats.cnSarees}</td>
                <td style={{ padding: '6px', textAlign: 'right', color: '#c00' }}>-{currentMonthStats.cnTaxable.toFixed(2)}</td>
                <td style={{ padding: '6px', textAlign: 'right', color: '#c00' }}>-{currentMonthStats.cnCgst.toFixed(2)}</td>
                <td style={{ padding: '6px', textAlign: 'right', color: '#c00' }}>-{currentMonthStats.cnSgst.toFixed(2)}</td>
                <td style={{ padding: '6px', textAlign: 'right', color: '#c00' }}>-{currentMonthStats.cnIgst.toFixed(2)}</td>
                <td style={{ padding: '6px', textAlign: 'right', color: '#c00' }}>-{(currentMonthStats.cnCgst + currentMonthStats.cnSgst + currentMonthStats.cnIgst).toFixed(2)}</td>
              </tr>
            )}
            <tr style={{ background: '#f7f7f7', fontWeight: 'bold' }}>
              <td style={{ padding: '7px' }}>NET TOTAL (शुद्ध कुल योग)</td>
              <td style={{ padding: '7px', textAlign: 'center', fontSize: '13px' }}>{currentMonthStats.netSarees} Pcs</td>
              <td style={{ padding: '7px', textAlign: 'right' }}>{currentMonthStats.netTaxable.toFixed(2)}</td>
              <td style={{ padding: '7px', textAlign: 'right' }}>{currentMonthStats.netCgst.toFixed(2)}</td>
              <td style={{ padding: '7px', textAlign: 'right' }}>{currentMonthStats.netSgst.toFixed(2)}</td>
              <td style={{ padding: '7px', textAlign: 'right' }}>{currentMonthStats.netIgst.toFixed(2)}</td>
              <td style={{ padding: '7px', textAlign: 'right' }}>{currentMonthStats.netTaxPayable.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>

        {/* Print Table 2: Itemized Bill Register */}
        <h3 style={{ fontSize: '14px', margin: '14px 0 6px 0', textTransform: 'uppercase' }}>
          2. Monthly Bill-wise Register ({monthInvoices.length} Bills | {currentMonthStats.netSarees} Sarees)
        </h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }} border="1">
          <thead>
            <tr style={{ background: '#f0f0f0' }}>
              <th style={{ padding: '5px' }}>Date</th>
              <th style={{ padding: '5px' }}>Bill No.</th>
              <th style={{ padding: '5px' }}>Customer Name</th>
              <th style={{ padding: '5px' }}>GSTIN</th>
              <th style={{ padding: '5px', textAlign: 'center' }}>Sarees (Pcs)</th>
              <th style={{ padding: '5px', textAlign: 'right' }}>Taxable (₹)</th>
              <th style={{ padding: '5px', textAlign: 'right' }}>CGST (₹)</th>
              <th style={{ padding: '5px', textAlign: 'right' }}>SGST (₹)</th>
              <th style={{ padding: '5px', textAlign: 'right' }}>IGST (₹)</th>
              <th style={{ padding: '5px', textAlign: 'right' }}>Total (₹)</th>
            </tr>
          </thead>
          <tbody>
            {monthInvoices.map((inv, i) => {
              const d = getInvoiceTaxDetails(inv);
              return (
                <tr key={i}>
                  <td style={{ padding: '4px' }}>{inv.date}</td>
                  <td style={{ padding: '4px', fontWeight: 'bold' }}>{inv.invoiceNo}</td>
                  <td style={{ padding: '4px' }}>{inv.customerName || 'Cash Sale'}</td>
                  <td style={{ padding: '4px' }}>{d.gstin || 'B2C'}</td>
                  <td style={{ padding: '4px', textAlign: 'center', fontWeight: 'bold' }}>{(d.mult * d.totalSarees)}</td>
                  <td style={{ padding: '4px', textAlign: 'right' }}>{(d.mult * d.taxableValue).toFixed(2)}</td>
                  <td style={{ padding: '4px', textAlign: 'right' }}>{d.cgst > 0 ? (d.mult * d.cgst).toFixed(2) : '-'}</td>
                  <td style={{ padding: '4px', textAlign: 'right' }}>{d.sgst > 0 ? (d.mult * d.sgst).toFixed(2) : '-'}</td>
                  <td style={{ padding: '4px', textAlign: 'right' }}>{d.igst > 0 ? (d.mult * d.igst).toFixed(2) : '-'}</td>
                  <td style={{ padding: '4px', textAlign: 'right', fontWeight: 'bold' }}>{(d.mult * d.grandTotal).toFixed(2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Signature Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '40px', paddingRight: '20px', paddingLeft: '20px' }}>
          <div>
            <p style={{ margin: '0', fontSize: '12px' }}>Verified By: Accountant / CA</p>
            <p style={{ margin: '20px 0 0 0', fontSize: '12px' }}>Signature: _______________________</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ margin: '0', fontSize: '12px', fontWeight: 'bold' }}>For Reoti Handloom</p>
            <p style={{ margin: '30px 0 0 0', fontSize: '12px' }}>Authorized Signatory</p>
          </div>
        </div>
      </div>

      {/* 8. Quick 5% GST Calculator Modal */}
      {showCalculatorModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div className="glass-card" style={{
            background: 'var(--bg-app, #121826)',
            border: '2px solid var(--accent-gold)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '480px',
            padding: '24px',
            boxShadow: '0 20px 50px rgba(0,0,0,0.5)'
          }}>
            <div className="d-flex justify-between align-center mb-3">
              <div className="d-flex align-center gap-2">
                <Calculator size={22} color="var(--accent-gold)" />
                <h3 className="brand-heading text-gold mb-0" style={{ fontSize: '1.25rem' }}>
                  Handloom 5% GST कैलकुलेटर
                </h3>
              </div>
              <button 
                className="btn btn-secondary btn-sm"
                onClick={() => setShowCalculatorModal(false)}
                style={{ padding: '4px 8px' }}
              >
                ✕
              </button>
            </div>

            <p className="text-muted" style={{ fontSize: '0.84rem', marginBottom: '16px' }}>
              Instant tax calculation for Maheshwari Handloom (HSN 5208 @ 5% GST).
            </p>

            <div className="d-flex flex-column gap-3 mb-4">
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
                  राशि दर्ज करें (Enter Amount in ₹):
                </label>
                <input
                  type="number"
                  className="form-control w-full"
                  value={calcAmount}
                  onChange={(e) => setCalcAmount(e.target.value)}
                  style={{ fontSize: '1.2rem', fontWeight: '700', padding: '10px 14px' }}
                  placeholder="e.g. 25000"
                  autoFocus
                />
              </div>

              {/* Tax Type: Exclusive vs Inclusive */}
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
                  गणना का प्रकार (Calculation Mode):
                </label>
                <div className="d-flex gap-2">
                  <button
                    className={`btn w-full ${!calcIsInclusive ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setCalcIsInclusive(false)}
                    style={{ fontSize: '0.82rem', padding: '8px' }}
                  >
                    + 5% GST जोड़ें (Exclusive)
                  </button>
                  <button
                    className={`btn w-full ${calcIsInclusive ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setCalcIsInclusive(true)}
                    style={{ fontSize: '0.82rem', padding: '8px' }}
                  >
                    टैक्स अलग करें (Inclusive)
                  </button>
                </div>
              </div>

              {/* Intra vs Inter-State */}
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
                  बिक्री का स्थान (Location of Supply):
                </label>
                <div className="d-flex gap-2">
                  <button
                    className={`btn w-full ${!calcIsInterState ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setCalcIsInterState(false)}
                    style={{ fontSize: '0.82rem', padding: '8px' }}
                  >
                    MP अंदर (CGST+SGST 2.5%)
                  </button>
                  <button
                    className={`btn w-full ${calcIsInterState ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setCalcIsInterState(true)}
                    style={{ fontSize: '0.82rem', padding: '8px' }}
                  >
                    बाहर राज्य (IGST 5.0%)
                  </button>
                </div>
              </div>

              {/* Results Breakdown Box */}
              <div style={{
                background: 'rgba(217, 119, 6, 0.1)',
                border: '1px solid var(--accent-gold)',
                borderRadius: '12px',
                padding: '16px',
                marginTop: '10px'
              }}>
                <div className="d-flex justify-between py-1" style={{ fontSize: '0.9rem' }}>
                  <span className="text-muted">मूल राशि (Taxable Value):</span>
                  <strong>{formatCurrency(quickCalc.base)}</strong>
                </div>

                {!calcIsInterState ? (
                  <>
                    <div className="d-flex justify-between py-1" style={{ fontSize: '0.9rem', color: '#60a5fa' }}>
                      <span>CGST (2.5%):</span>
                      <strong>{formatCurrency(quickCalc.cgst)}</strong>
                    </div>
                    <div className="d-flex justify-between py-1" style={{ fontSize: '0.9rem', color: '#34d399' }}>
                      <span>SGST (2.5%):</span>
                      <strong>{formatCurrency(quickCalc.sgst)}</strong>
                    </div>
                  </>
                ) : (
                  <div className="d-flex justify-between py-1" style={{ fontSize: '0.9rem', color: '#c084fc' }}>
                    <span>IGST (5.0%):</span>
                    <strong>{formatCurrency(quickCalc.igst)}</strong>
                  </div>
                )}

                <div className="d-flex justify-between py-1" style={{ fontSize: '0.9rem', color: 'var(--accent-gold)', fontWeight: '700' }}>
                  <span>कुल टैक्स (Total 5% GST):</span>
                  <strong>{formatCurrency(quickCalc.tax)}</strong>
                </div>

                <div className="d-flex justify-between pt-2 mt-2" style={{ borderTop: '1px solid rgba(217, 119, 6, 0.3)', fontSize: '1.15rem', fontWeight: '800' }}>
                  <span>कुल बिल राशि (Final Total):</span>
                  <span className="text-gold">{formatCurrency(quickCalc.total)}</span>
                </div>
              </div>
            </div>

            <button 
              className="btn btn-secondary w-full"
              onClick={() => setShowCalculatorModal(false)}
              style={{ padding: '10px' }}
            >
              बंद करें (Close)
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
