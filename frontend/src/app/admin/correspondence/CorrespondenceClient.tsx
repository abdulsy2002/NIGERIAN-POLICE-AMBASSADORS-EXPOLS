'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  FileX2,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import AdminNavbar from '@/components/AdminNavbar';
import ConfirmAction from '@/components/ConfirmAction';
import DataTable from '@/components/DataTable';
import {
  createCorrespondenceDocument,
  getBoardManagementData,
  getCorrespondenceDocuments,
  transitionCorrespondenceDocument,
} from '@/app/actions';
import '../admin.css';

interface Office {
  id: string;
  name: string;
  code: string;
  category?: string;
}

interface CorrespondenceDoc {
  id: string;
  referenceNumber: string;
  verificationCode: string;
  type: 'LETTER' | 'MEMO' | string;
  subject: string;
  content: string;
  recipient?: string | null;
  fromName: string;
  fromDesignation: string;
  status: 'DRAFT' | 'PENDING' | 'APPROVED' | 'ISSUED' | 'REVOKED' | string;
  chapterCode?: string;
  issuedAt?: string | null;
  createdAt: string;
  issuingOffice?: {
    id: string;
    name: string;
    code: string;
  } | null;
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  DRAFT: { label: 'Draft', className: 'neutral' },
  PENDING: { label: 'Pending Review', className: 'amber' },
  APPROVED: { label: 'Approved', className: 'blue' },
  ISSUED: { label: 'Issued', className: 'green' },
  REVOKED: { label: 'Revoked', className: 'rose' },
};

function formatDocDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function CorrespondenceClient({
  adminRole,
  adminName = '',
}: {
  adminRole: string;
  adminName?: string;
}) {
  const router = useRouter();

  const [docs, setDocs] = useState<CorrespondenceDoc[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(true);

  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [previewDoc, setPreviewDoc] = useState<CorrespondenceDoc | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [form, setForm] = useState({
    type: 'LETTER' as 'LETTER' | 'MEMO',
    issuingOfficeId: '',
    recipient: '',
    subject: '',
    content: '',
    fromName: adminName,
  });

  const handleNavbarTab = (tab: string) => {
    if (tab !== 'correspondence') {
      router.push('/admin');
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    const [docsResult, catalogResult] = await Promise.all([
      getCorrespondenceDocuments(),
      getBoardManagementData(),
    ]);

    if (docsResult.success) {
      setDocs((docsResult.data || []) as CorrespondenceDoc[]);
    } else if (docsResult.error) {
      setNotice({ text: docsResult.error, isError: true });
    }

    if (catalogResult.success) {
      const officeList = ((catalogResult.data as { offices?: Office[] })?.offices || []) as Office[];
      setOffices(officeList);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const submitDocument = async (event: FormEvent, initialStatus: 'DRAFT' | 'PENDING') => {
    event.preventDefault();
    setNotice(null);

    if (!form.issuingOfficeId) {
      setNotice({ text: 'Select an issuing office before saving.', isError: true });
      return;
    }

    setBusy(true);
    const result = await createCorrespondenceDocument({
      type: form.type,
      issuingOfficeId: form.issuingOfficeId,
      recipient: form.recipient.trim() || undefined,
      subject: form.subject.trim(),
      content: form.content.trim(),
      fromName: form.fromName.trim(),
      status: initialStatus,
    });
    setBusy(false);

    if (!result.success) {
      setNotice({ text: result.error || 'Unable to create document.', isError: true });
      return;
    }

    const created = result.data as CorrespondenceDoc;
    setNotice({
      text: `${initialStatus === 'PENDING' ? 'Submitted for approval' : 'Saved draft'}: ${created.referenceNumber}`,
      isError: false,
    });
    setForm((current) => ({
      ...current,
      recipient: '',
      subject: '',
      content: '',
    }));
    await loadData();
  };

  const handleTransition = async (id: string, action: 'submit' | 'approve' | 'issue' | 'revoke') => {
    setNotice(null);
    setBusyDocId(id);
    const result = await transitionCorrespondenceDocument(id, action);
    setBusyDocId(null);

    if (!result.success) {
      setNotice({ text: result.error || 'Unable to update document status.', isError: true });
      return;
    }

    const updated = result.data as CorrespondenceDoc;
    setNotice({
      text: `Document ${updated.referenceNumber} marked as ${updated.status}.`,
      isError: false,
    });
    if (previewDoc?.id === id) {
      setPreviewDoc(updated);
    }
    await loadData();
  };

  const copyVerifyLink = async (verificationCode: string) => {
    const url = `${window.location.origin}/verify/${verificationCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setNotice({ text: `Verification URL: ${url}`, isError: false });
    }
  };

  const stats = useMemo(() => {
    let issued = 0;
    let inProgress = 0;
    let revoked = 0;
    for (const doc of docs) {
      if (doc.status === 'ISSUED') issued += 1;
      else if (doc.status === 'REVOKED') revoked += 1;
      else inProgress += 1;
    }
    return {
      total: docs.length,
      issued,
      inProgress,
      revoked,
    };
  }, [docs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((doc) => {
      if (statusFilter !== 'ALL' && doc.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && doc.type !== typeFilter) return false;
      if (!q) return true;
      return (
        doc.referenceNumber?.toLowerCase().includes(q) ||
        doc.subject?.toLowerCase().includes(q) ||
        (doc.recipient || '').toLowerCase().includes(q) ||
        doc.fromName?.toLowerCase().includes(q) ||
        (doc.issuingOffice?.name || '').toLowerCase().includes(q)
      );
    });
  }, [docs, search, statusFilter, typeFilter]);

  return (
    <div className="admin-dashboard">
      <AdminNavbar
        activeTab="correspondence"
        setActiveTab={handleNavbarTab}
        galleryImages={[]}
        boardMembers={[]}
        adminRole={adminRole}
        summary={{ alumni: 0, ambassadors: 0, reunions: 0, messages: 0 }}
      />

      <main className="admin-content-wrapper">
        <div className="content-card">
          <div className="corr-shell">
            {/* Header */}
            <div className="overview-header">
              <div>
                <div className="overview-eyebrow">
                  <ShieldCheck size={13} />
                  <span>E-OCMS · Official Correspondence Registry</span>
                </div>
                <h1 className="overview-title">Official Correspondence</h1>
                <p className="overview-subtitle">
                  Draft, review, issue, verify, and export official EX-POLS letters and office memoranda.
                </p>
              </div>

              <div className="overview-header-actions">
                <button
                  type="button"
                  onClick={() => void loadData()}
                  disabled={loading}
                  className="overview-refresh-btn"
                >
                  <RefreshCw size={15} className={loading ? 'overview-spin' : ''} />
                  {loading ? 'Loading...' : 'Refresh'}
                </button>
                <button
                  type="button"
                  onClick={() => setComposerOpen((open) => !open)}
                  className="overview-quick-link primary"
                >
                  <FilePlus2 size={15} />
                  {composerOpen ? 'Hide Composer' : 'New Document'}
                </button>
              </div>
            </div>

            {/* Alert Banner */}
            {notice && (
              <div
                role={notice.isError ? 'alert' : 'status'}
                className={`corr-alert ${notice.isError ? 'error' : 'success'}`}
              >
                <span>{notice.text}</span>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="corr-alert-close"
                  aria-label="Dismiss message"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {/* Metrics Strip */}
            <div className="overview-kpi-grid">
              <div className="overview-kpi-card navy">
                <div className="overview-kpi-top">
                  <span className="overview-kpi-label">Total Correspondence</span>
                  <span className="overview-kpi-icon navy"><FileText size={18} /></span>
                </div>
                <div className="overview-kpi-number">{stats.total}</div>
                <div className="overview-kpi-footer">
                  <span>All letters &amp; memoranda</span>
                </div>
              </div>

              <div className="overview-kpi-card emerald">
                <div className="overview-kpi-top">
                  <span className="overview-kpi-label">Officially Issued</span>
                  <span className="overview-kpi-icon emerald"><FileCheck2 size={18} /></span>
                </div>
                <div className="overview-kpi-number">{stats.issued}</div>
                <div className="overview-kpi-footer">
                  <span>Active &amp; QR-verifiable</span>
                </div>
              </div>

              <div className="overview-kpi-card gold">
                <div className="overview-kpi-top">
                  <span className="overview-kpi-label">Draft &amp; Review</span>
                  <span className="overview-kpi-icon gold"><Send size={18} /></span>
                </div>
                <div className="overview-kpi-number">{stats.inProgress}</div>
                <div className="overview-kpi-footer">
                  <span>Draft, pending, or approved</span>
                </div>
              </div>

              <div className="overview-kpi-card indigo">
                <div className="overview-kpi-top">
                  <span className="overview-kpi-label">Revoked</span>
                  <span className="overview-kpi-icon indigo"><FileX2 size={18} /></span>
                </div>
                <div className="overview-kpi-number">{stats.revoked}</div>
                <div className="overview-kpi-footer">
                  <span>Withdrawn from validity</span>
                </div>
              </div>
            </div>

            {/* Composer Panel */}
            {composerOpen && (
              <section className="corr-composer">
                <div className="corr-composer-head">
                  <div>
                    <h2>Compose Official Document</h2>
                    <p>
                      Reference numbers and verification QR codes are generated automatically from the selected office.
                    </p>
                  </div>
                  <div className="corr-type-toggle" role="group" aria-label="Document type">
                    <button
                      type="button"
                      className={`corr-type-btn ${form.type === 'LETTER' ? 'active' : ''}`}
                      onClick={() => setForm({ ...form, type: 'LETTER' })}
                    >
                      Official Letter
                    </button>
                    <button
                      type="button"
                      className={`corr-type-btn ${form.type === 'MEMO' ? 'active' : ''}`}
                      onClick={() => setForm({ ...form, type: 'MEMO' })}
                    >
                      Office Memorandum
                    </button>
                  </div>
                </div>

                <form onSubmit={(event) => void submitDocument(event, 'DRAFT')} className="corr-form">
                  <div className="corr-form-grid">
                    <label className="corr-field">
                      <span>Issuing Office *</span>
                      <select
                        required
                        value={form.issuingOfficeId}
                        onChange={(event) => setForm({ ...form, issuingOfficeId: event.target.value })}
                      >
                        <option value="">Select issuing office...</option>
                        {offices.map((office) => (
                          <option key={office.id} value={office.id}>
                            {office.name} ({office.code})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="corr-field">
                      <span>Recipient {form.type === 'MEMO' ? '(Optional)' : ''}</span>
                      <input
                        type="text"
                        placeholder={
                          form.type === 'MEMO'
                            ? 'e.g., All Executive Council Members'
                            : 'e.g., Commissioner of Police, Kano State Command'
                        }
                        value={form.recipient}
                        onChange={(event) => setForm({ ...form, recipient: event.target.value })}
                      />
                    </label>

                    <label className="corr-field corr-col-span-2">
                      <span>Subject *</span>
                      <input
                        type="text"
                        required
                        placeholder="Enter concise subject heading"
                        value={form.subject}
                        onChange={(event) => setForm({ ...form, subject: event.target.value })}
                      />
                    </label>

                    <label className="corr-field corr-col-span-2">
                      <div className="corr-label-row">
                        <span>Document Body *</span>
                        <small>{form.content.length} characters</small>
                      </div>
                      <textarea
                        required
                        rows={7}
                        placeholder="Write the official correspondence content..."
                        value={form.content}
                        onChange={(event) => setForm({ ...form, content: event.target.value })}
                      />
                    </label>

                    <label className="corr-field">
                      <span>Signatory Name *</span>
                      <input
                        type="text"
                        required
                        placeholder="Full name of authorized signatory"
                        value={form.fromName}
                        onChange={(event) => setForm({ ...form, fromName: event.target.value })}
                      />
                    </label>

                    <div className="corr-form-actions">
                      <button
                        type="submit"
                        disabled={busy}
                        className="overview-refresh-btn"
                      >
                        {busy ? 'Saving...' : 'Save as Draft'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(event) => {
                          const formEl = event.currentTarget.closest('form');
                          if (formEl && !formEl.reportValidity()) return;
                          void submitDocument(event as unknown as FormEvent, 'PENDING');
                        }}
                        className="overview-quick-link primary"
                      >
                        <Send size={14} />
                        {busy ? 'Submitting...' : 'Submit for Approval'}
                      </button>
                    </div>
                  </div>
                </form>
              </section>
            )}

            {/* Registry Table */}
            <section className="overview-section" style={{ marginBottom: 0 }}>
              <div className="corr-toolbar">
                <div>
                  <h3>Document Registry</h3>
                  <p>
                    Showing {filteredDocs.length} of {docs.length} correspondence record{docs.length === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="corr-filters">
                  <div className="overview-search-box">
                    <Search size={15} color="#64748b" />
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search ref, subject, office, signatory..."
                      aria-label="Search correspondence"
                    />
                  </div>

                  <select
                    aria-label="Filter by document type"
                    value={typeFilter}
                    onChange={(event) => setTypeFilter(event.target.value)}
                    className="corr-select"
                  >
                    <option value="ALL">All Types</option>
                    <option value="LETTER">Official Letter</option>
                    <option value="MEMO">Office Memo</option>
                  </select>
                </div>
              </div>

              <div className="corr-status-tabs" role="tablist" aria-label="Filter by status">
                {['ALL', 'DRAFT', 'PENDING', 'APPROVED', 'ISSUED', 'REVOKED'].map((status) => (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === status}
                    className={`corr-status-tab ${statusFilter === status ? 'active' : ''}`}
                    onClick={() => setStatusFilter(status)}
                  >
                    {status === 'ALL' ? 'All' : STATUS_BADGE[status]?.label || status}
                  </button>
                ))}
              </div>

              <DataTable<CorrespondenceDoc>
                dataSource={filteredDocs}
                rowKey="id"
                loading={loading}
                emptyText="No correspondence documents match your current filters"
                columns={[
                  {
                    title: 'Reference',
                    dataIndex: 'referenceNumber',
                    key: 'referenceNumber',
                    render: (ref: string, row: CorrespondenceDoc) => (
                      <div>
                        <span className="overview-code-badge">{ref}</span>
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, fontFamily: 'monospace' }}>
                          Code: {row.verificationCode}
                        </div>
                      </div>
                    ),
                  },
                  {
                    title: 'Subject & Parties',
                    dataIndex: 'subject',
                    key: 'subject',
                    render: (subject: string, row: CorrespondenceDoc) => (
                      <div style={{ maxWidth: 280 }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{subject}</div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                          {row.recipient ? `To: ${row.recipient} · ` : ''}By {row.fromName}
                        </div>
                      </div>
                    ),
                  },
                  {
                    title: 'Type',
                    dataIndex: 'type',
                    key: 'type',
                    render: (type: string) => (
                      <span className={`overview-pill ${type === 'MEMO' ? 'purple' : 'blue'}`}>
                        {type === 'MEMO' ? 'Memo' : 'Letter'}
                      </span>
                    ),
                  },
                  {
                    title: 'Issuing Office',
                    key: 'office',
                    render: (_: unknown, row: CorrespondenceDoc) => (
                      <span style={{ fontSize: 13, color: '#334155' }}>
                        {row.issuingOffice?.name || row.fromDesignation || '—'}
                      </span>
                    ),
                  },
                  {
                    title: 'Status',
                    dataIndex: 'status',
                    key: 'status',
                    render: (status: string) => {
                      const badge = STATUS_BADGE[status] || { label: status, className: 'neutral' };
                      return <span className={`overview-pill ${badge.className}`}>{badge.label}</span>;
                    },
                  },
                  {
                    title: 'Date',
                    key: 'date',
                    render: (_: unknown, row: CorrespondenceDoc) => (
                      <span style={{ fontSize: 12, color: '#64748b', whiteSpace: 'nowrap' }}>
                        {formatDocDate(row.issuedAt || row.createdAt)}
                      </span>
                    ),
                  },
                  {
                    title: 'Actions',
                    key: 'actions',
                    render: (_: unknown, row: CorrespondenceDoc) => {
                      const isRowBusy = busyDocId === row.id;
                      return (
                        <div className="corr-row-actions">
                          <button
                            type="button"
                            className="overview-mini-btn"
                            onClick={() => setPreviewDoc(row)}
                            title="Preview letterhead"
                          >
                            <Eye size={13} /> Preview
                          </button>

                          {row.status === 'DRAFT' && (
                            <button
                              type="button"
                              disabled={isRowBusy}
                              className="overview-mini-btn"
                              onClick={() => void handleTransition(row.id, 'submit')}
                            >
                              Submit
                            </button>
                          )}

                          {row.status === 'PENDING' && (
                            <button
                              type="button"
                              disabled={isRowBusy}
                              className="overview-mini-btn"
                              onClick={() => void handleTransition(row.id, 'approve')}
                            >
                              Approve
                            </button>
                          )}

                          {['DRAFT', 'PENDING', 'APPROVED'].includes(row.status) && (
                            <button
                              type="button"
                              disabled={isRowBusy}
                              className="corr-btn-issue"
                              onClick={() => void handleTransition(row.id, 'issue')}
                            >
                              <CheckCircle2 size={13} /> Issue
                            </button>
                          )}

                          <a
                            href={`/api/documents/${encodeURIComponent(row.id)}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="overview-mini-btn"
                            style={{ textDecoration: 'none' }}
                          >
                            <Download size={13} /> PDF
                          </a>

                          {row.status !== 'REVOKED' && (
                            <ConfirmAction
                              message={`Revoke ${row.referenceNumber}?`}
                              description="The document will be marked invalid on public QR verification."
                              confirmText="Revoke"
                              onConfirm={() => handleTransition(row.id, 'revoke')}
                              disabled={isRowBusy}
                            >
                              <button type="button" disabled={isRowBusy} className="corr-btn-revoke">
                                Revoke
                              </button>
                            </ConfirmAction>
                          )}
                        </div>
                      );
                    },
                  },
                ]}
              />
            </section>
          </div>
        </div>
      </main>

      {/* Official Letterhead Preview Modal */}
      {previewDoc && (
        <div className="modal-overlay" onClick={() => setPreviewDoc(null)}>
          <div className="modal-content corr-preview-modal" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              onClick={() => setPreviewDoc(null)}
              aria-label="Close preview"
            >
              ×
            </button>

            <div className="corr-preview-bar">
              <span className={`overview-pill ${STATUS_BADGE[previewDoc.status]?.className || 'neutral'}`}>
                {STATUS_BADGE[previewDoc.status]?.label || previewDoc.status}
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="overview-mini-btn"
                  onClick={() => void copyVerifyLink(previewDoc.verificationCode)}
                >
                  <Copy size={13} /> {copiedCode ? 'Copied Verify Link' : 'Copy Verify URL'}
                </button>
                <a
                  href={`/api/documents/${encodeURIComponent(previewDoc.id)}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="overview-quick-link primary"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                >
                  <Download size={14} /> Download Official PDF
                </a>
              </div>
            </div>

            <div className="corr-letterhead">
              <div className="corr-letterhead-top">
                <h3>THE NIGERIA POLICE AMBASSADORS</h3>
                <p>FORCE EDUCATION UNIT &nbsp;&nbsp;&nbsp; XPOLE</p>
                <p>THE NIGERIA POLICE (Expols, Kano State Chapter)</p>
              </div>

              <div className="corr-letterhead-meta">
                <span><strong>File Ref:</strong> {previewDoc.referenceNumber}</span>
                <span><strong>Date:</strong> {formatDocDate(previewDoc.issuedAt || previewDoc.createdAt)}</span>
              </div>

              {previewDoc.recipient && (
                <p className="corr-letterhead-recipient">
                  <strong>To:</strong> {previewDoc.recipient}
                </p>
              )}

              <h4 className="corr-letterhead-subject">
                Subject: {previewDoc.subject}
              </h4>

              <div className="corr-letterhead-body">{previewDoc.content}</div>

              <div className="corr-letterhead-sign">
                <div className="corr-sign-line" />
                <strong>{previewDoc.fromName}</strong>
                <span>{previewDoc.issuingOffice?.name || previewDoc.fromDesignation}</span>
              </div>

              <div className="corr-verify-foot">
                <span>Verification Code: <code>{previewDoc.verificationCode}</code></span>
                <a
                  href={`/verify/${encodeURIComponent(previewDoc.verificationCode)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open Verification Page →
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
