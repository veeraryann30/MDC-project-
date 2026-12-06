import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  History as HistoryIcon, Search, Trash2, Filter, Eye, AlertCircle, 
  ShieldCheck, AlertTriangle, ShieldAlert, RefreshCw, X, ArrowUpDown, 
  ChevronLeft, ChevronRight, CheckCircle2, XCircle, ArrowRight,
  MessageSquare, Briefcase, TrendingUp, Mail, Dna, Download, FileJson
} from 'lucide-react';
import { api } from '../services/api';
import { formatDateTime } from '../lib/serverTime';
import ScamResultCard from '../components/common/ScamResultCard';

export default function History({ setActivePage, setScanResult }) {
  const [activeTab, setActiveTab] = useState('MULTI_CHANNEL'); // 'MULTI_CHANNEL' | 'URL_SCANS'
  const [historyItems, setHistoryItems] = useState([]);
  const [scamItems, setScamItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [selectedRecord, setSelectedRecord] = useState(null);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const offset = (currentPage - 1) * pageSize;
      if (activeTab === 'MULTI_CHANNEL') {
        const data = await api.getScamHistory(search, filterClass, 'ALL', pageSize, offset);
        setScamItems(data.items || []);
        setTotal(data.total || 0);
      } else {
        const data = await api.getHistory(search, filterClass, pageSize, offset);
        setHistoryItems(data.items || []);
        setTotal(data.total || 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [activeTab, filterClass, currentPage]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchHistory();
  };

  const handleDeleteItem = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('Delete this audit record?')) return;
    try {
      if (activeTab === 'MULTI_CHANNEL') {
        await api.deleteScamHistoryItem(id);
        setScamItems(prev => prev.filter(i => i.id !== id));
      } else {
        await api.deleteHistoryItem(id);
        setHistoryItems(prev => prev.filter(i => i.id !== id));
      }
      setTotal(prev => Math.max(0, prev - 1));
    } catch (err) {
      alert('Failed to delete item: ' + err.message);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Are you sure you want to purge all records in this view?')) return;
    try {
      if (activeTab === 'MULTI_CHANNEL') {
        await api.clearScamHistory();
        setScamItems([]);
      } else {
        await api.clearAllHistory();
        setHistoryItems([]);
      }
      setTotal(0);
    } catch (err) {
      alert('Failed to clear records: ' + err.message);
    }
  };

  const handleInspectUrlItem = async (item) => {
    try {
      const fullRecord = await api.getHistoryItem(item.id);
      const mapped = {
        id: fullRecord.id,
        url: fullRecord.url,
        domain: fullRecord.domain,
        risk_score: fullRecord.risk_score,
        classification: fullRecord.classification,
        breakdown: {
          final_score: fullRecord.risk_score,
          ml_score: fullRecord.ml_score,
          rule_score: fullRecord.rule_score,
          threat_intel_score: fullRecord.threat_intel_score,
          classification: fullRecord.classification,
          classification_label: fullRecord.classification,
          summary_explanation: `Historical scan performed on ${formatDateTime(fullRecord.created_at, 'an unknown date')}`
        },
        threats_detected: fullRecord.detected_threats || [],
        safe_indicators: [],
        features: fullRecord.features || fullRecord.extracted_features || {},
        details: {},
        created_at: fullRecord.created_at,
        // Unified-engine data (absent on scans recorded before the upgrade)
        verdict: fullRecord.verdict || undefined,
        engine: fullRecord.engine_report || undefined,
        ai_analysis: fullRecord.engine_report?.ai_analysis || undefined,
        intelligence: fullRecord.engine_report?.sources || undefined,
        redirect: fullRecord.engine_report?.redirect || undefined,
        is_qr: fullRecord.scan_type === 'QR',
      };
      setScanResult(mapped);
      setActivePage('results');
    } catch (err) {
      alert('Failed to fetch full record: ' + err.message);
    }
  };

  const handleInspectScamItem = (item) => {
    setSelectedRecord(item);
  };

  const getTierBadge = (tier, score) => {
    const t = (tier || 'LOW').toUpperCase();
    let label = 'Safe';
    let color = 'var(--ctp-safe)';
    if (t === 'CRITICAL' || t === 'HIGH' || t === 'PHISHING' || t === 'MALICIOUS') { label = 'Blocked'; color = 'var(--ctp-danger)'; }
    else if (t === 'UNVERIFIED') { label = 'Unverified'; color = 'var(--ctp-text-muted)'; }
    else if (t === 'MODERATE' || t === 'SUSPICIOUS') { label = 'Flagged'; color = 'var(--ctp-warn)'; }
    return (
      <span className="hist-verdict" style={{ '--v': color }}>
        <i />
        <span>{label}</span>
        <b>{score}</b>
      </span>
    );
  };
  const getChannelIcon = (type) => {
    switch (type) {
      case 'MESSAGE': return <MessageSquare className="w-3.5 h-3.5 text-ctp-accent-text" />;
      case 'JOB': return <Briefcase className="w-3.5 h-3.5 text-ctp-accent-text" />;
      case 'INVESTMENT': return <TrendingUp className="w-3.5 h-3.5 text-ctp-accent-text" />;
      case 'EMAIL': return <Mail className="w-3.5 h-3.5 text-ctp-accent-text" />;
      case 'DNA': return <Dna className="w-3.5 h-3.5 text-ctp-accent-text" />;
      default: return <HistoryIcon className="w-3.5 h-3.5 text-[#64748B]" />;
    }
  };

  const totalPages = Math.ceil(total / pageSize) || 1;

  const tabs = [
    { id: 'MULTI_CHANNEL', label: 'Multi-channel scans' },
    { id: 'URL_SCANS', label: 'URL scans' },
  ];
  const Th = ({ children, right }) => <th className={`py-3 px-4 font-normal ${right ? 'text-right' : ''}`}>{children}</th>;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 select-none font-sans">
      {/* Header */}
      <div className="space-y-5">
        <div>
          <p className="text-[13px] tracking-wide text-ctp-accent-text">Records</p>
          <h1 className="ctp-display mt-2 text-[length:var(--ctp-text-h1)]">Recent activity</h1>
          <p className="mt-3 max-w-2xl text-sm text-ctp-text-2">
            Scans made in this browser. They are saved on this device only: another phone or computer, or cleared browser data, starts a fresh history.
          </p>
        </div>

        <div className="dash-tabs" role="tablist" aria-label="History sections">
          {tabs.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={activeTab === x.id}
              onClick={() => { setActiveTab(x.id); setCurrentPage(1); }}
              className={`dash-tab ${activeTab === x.id ? 'is-on' : ''}`}
            >
              {activeTab === x.id && <motion.span layoutId="hist-tab-bg" className="dash-tab-bg" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <span>{x.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Detail Modal for Selected Multi-Channel Item */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 rounded-2xl bg-ctp-surface border border-ctp-border-strong shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-ctp-border pb-3">
              <div className="flex items-center gap-2">
                {getChannelIcon(selectedRecord.analysis_type)}
                <span className="text-sm font-medium text-ctp-text font-mono">
                  {selectedRecord.analysis_type} forensic record #{selectedRecord.id}
                </span>
              </div>
              <button
                onClick={() => setSelectedRecord(null)}
                className="p-1 rounded-full hover:bg-ctp-surface-2 text-ctp-text-2 hover:text-ctp-text transition"
                aria-label="Close record"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ScamResultCard
              result={selectedRecord}
              originalContent={selectedRecord.content_snippet}
              analysisType={selectedRecord.analysis_type}
            />
          </div>
        </div>
      )}

      {/* One card: toolbar, records, pagination */}
      <div className="hist-card">
        <div className="hist-toolbar">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-ctp-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search snippet, domain or threat"
              aria-label="Search records"
              className="w-full pl-10 pr-4 h-10 rounded-full bg-ctp-bg-2 border border-ctp-border text-sm text-ctp-text placeholder:text-ctp-text-muted outline-none transition-all"
            />
          </form>

          <div className="flex items-center gap-2">
            <select
              value={filterClass}
              onChange={(e) => { setFilterClass(e.target.value); setCurrentPage(1); }}
              aria-label="Filter by category"
              className="h-10 px-4 rounded-full bg-ctp-bg-2 border border-ctp-border text-sm text-ctp-text outline-none cursor-pointer transition-colors"
            >
              <option value="ALL">All categories</option>
              {activeTab === 'MULTI_CHANNEL' ? (
                <>
                  <option value="INVESTMENT">Crypto & financial</option>
                </>
              ) : (
                <>
                  <option value="PHISHING">Phishing only</option>
                  <option value="UNVERIFIED">Unverified only</option>
                  <option value="SUSPICIOUS">Suspicious only</option>
                  <option value="SAFE">Safe only</option>
                </>
              )}
            </select>

            <button
              onClick={handleClearAll}
              className="h-10 w-10 inline-flex items-center justify-center rounded-full bg-ctp-bg-2 hover:bg-ctp-surface-2 border border-ctp-border text-ctp-text-2 hover:text-ctp-danger transition-colors cursor-pointer"
              title="Purge view records"
              aria-label="Purge view records"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {activeTab === 'MULTI_CHANNEL' ? (
            scamItems.length > 0 ? (
              <table className="hist-table">
                <thead>
                  <tr>
                    <Th>Channel</Th>
                    <Th>Payload</Th>
                    <Th>Category</Th>
                    <Th>Verdict</Th>
                    <Th>Time</Th>
                    <Th right>Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {scamItems.map((item) => (
                    <tr key={item.id} onClick={() => handleInspectScamItem(item)} className="group cursor-pointer">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5 text-ctp-text">
                          <span className="w-7 h-7 rounded-full bg-ctp-bg-2 border border-ctp-border flex items-center justify-center">
                            {getChannelIcon(item.analysis_type)}
                          </span>
                          <span>{item.analysis_type}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs truncate text-ctp-text">{item.content_snippet}</td>
                      <td className="py-3.5 px-4 text-ctp-text-2">{item.scam_category}</td>
                      <td className="py-3.5 px-4">{getTierBadge(item.risk_tier, Math.round(item.risk_score))}</td>
                      <td className="py-3.5 px-4 text-ctp-text-muted text-[12px] whitespace-nowrap">{formatDateTime(item.created_at)}</td>
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => handleInspectScamItem(item)} className="hist-act">Inspect</button>
                          <button
                            onClick={(e) => handleDeleteItem(item.id, e)}
                            className="p-1.5 rounded-full text-ctp-text-muted hover:text-ctp-danger transition-colors cursor-pointer"
                            title="Delete"
                            aria-label="Delete record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-16 text-center text-sm text-ctp-text-muted">
                No multi-channel scam analyses found. Submit text via Message, Investment, or Email scanners.
              </div>
            )
          ) : (
            historyItems.length > 0 ? (
              <table className="hist-table">
                <thead>
                  <tr>
                    <Th>URL</Th>
                    <Th>Domain</Th>
                    <Th>Verdict</Th>
                    <Th>Time</Th>
                    <Th right>Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {historyItems.map((item) => (
                    <tr key={item.id} onClick={() => handleInspectUrlItem(item)} className="group cursor-pointer">
                      <td className="py-3.5 px-4 max-w-xs truncate text-ctp-text">{item.url}</td>
                      <td className="py-3.5 px-4 text-ctp-text-2">{item.domain}</td>
                      <td className="py-3.5 px-4">{getTierBadge(item.classification, Math.round(item.risk_score))}</td>
                      <td className="py-3.5 px-4 text-ctp-text-muted text-[12px] whitespace-nowrap">{formatDateTime(item.created_at)}</td>
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => handleInspectUrlItem(item)} className="hist-act">Dossier</button>
                          <button
                            onClick={(e) => handleDeleteItem(item.id, e)}
                            className="p-1.5 rounded-full text-ctp-text-muted hover:text-ctp-danger transition-colors cursor-pointer"
                            title="Delete"
                            aria-label="Delete record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-16 text-center text-sm text-ctp-text-muted">
                No URL scans found. Submit links via URL Threat Scanner.
              </div>
            )
          )}
        </div>

        <div className="hist-foot">
          <span>Page {currentPage} of {totalPages} · {total} {total === 1 ? 'record' : 'records'}</span>
          <div className="flex items-center gap-2">
            <button disabled={currentPage <= 1} onClick={() => setCurrentPage(p => Math.max(1, p - 1))} className="hist-act">Previous</button>
            <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} className="hist-act">Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}