'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  Award,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  FolderCheck,
  GraduationCap,
  Image as ImageIcon,
  LifeBuoy,
  Mail,
  Megaphone,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Ticket,
  UserCheck,
  UserCog,
  Users,
  UserX,
} from 'lucide-react';
import DataTable from '@/components/DataTable';

export type OverviewActiveTab =
  | 'overview'
  | 'alumni'
  | 'ambassadors'
  | 'reunion'
  | 'messages'
  | 'broadcast'
  | 'gallery'
  | 'leadership'
  | 'reunion-settings'
  | 'audit-logs'
  | 'manage-admins'
  | 'board-management'
  | 'support'
  | 'payments'
  | 'payment-settings'
  | 'profile-requests';

interface OverviewBaseRow {
  code: string;
  name: string;
  alumni: number;
  ambassadors: number;
  reunions?: number;
  messages?: number;
}

interface BaseTableRow {
  key: string;
  name: string;
  code: string;
  alumni: number;
  ambassadors: number;
  total: number;
  share: number;
  reunions: number;
  messages: number;
}

export interface AdminOverviewSummary {
  alumni: number;
  ambassadors: number;
  reunions: number;
  messages: number;
  bases: OverviewBaseRow[];
  operations?: {
    pendingAlumni: number;
    pendingAmbassadors: number;
    pendingApprovals: number;
    pendingProfileRequests: number;
    openSupportTickets: number;
    resolvedSupportTickets: number;
    totalSupportTickets: number;
    suspendedMembers: number;
    deletedMembers: number;
  };
  payments?: {
    confirmedCount: number;
    confirmedAmount: number;
    pendingCount: number;
    paidReunions: number;
  };
  engagement?: {
    broadcasts: number;
    galleryImages: number;
    boardMembers: number;
    activeAppointments: number;
    offices: number;
    admins: number;
    documentsTotal: number;
    documentsIssued: number;
  };
  recentRegistrations?: Array<{
    id: string;
    fullName: string;
    email: string;
    role: string;
    isApproved: boolean;
    stateBaseCode?: string | null;
    stateBaseName?: string | null;
    createdAt: string;
  }>;
  recentTickets?: Array<{
    id: string;
    subject: string;
    category: string;
    priority: string;
    status: string;
    stateBaseCode?: string | null;
    createdAt: string;
  }>;
  recentActivity?: Array<{
    id: string;
    action: string;
    actorEmail: string;
    createdAt: string;
  }>;
  scopeCode?: string;
  generatedAt?: string;
}

interface AdminOverviewProps {
  summary: AdminOverviewSummary;
  adminRole: string;
  adminStateBase: string;
  adminStateBaseName: string;
  featureScopeCode: string;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectTab: (tab: OverviewActiveTab) => void;
  onSelectBaseForMembers: (tab: 'alumni' | 'ambassadors', baseCode: string) => void;
}

function formatNaira(amount: number) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

function formatDateTime(value?: string) {
  if (!value) return 'Just now';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleString('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatActionLabel(action: string) {
  return action
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function AdminOverview({
  summary,
  adminRole,
  adminStateBase,
  adminStateBaseName,
  featureScopeCode,
  refreshing,
  onRefresh,
  onSelectTab,
  onSelectBaseForMembers,
}: AdminOverviewProps) {
  const [baseSearch, setBaseSearch] = useState('');

  const isStateAdmin = adminRole === 'STATE_ADMIN';
  const isSuperAdmin = adminRole === 'SUPER_ADMIN';
  const canManageBoard = isSuperAdmin || isStateAdmin;

  const ops = summary.operations ?? {
    pendingAlumni: 0,
    pendingAmbassadors: 0,
    pendingApprovals: 0,
    pendingProfileRequests: 0,
    openSupportTickets: 0,
    resolvedSupportTickets: 0,
    totalSupportTickets: 0,
    suspendedMembers: 0,
    deletedMembers: 0,
  };
  const pay = summary.payments ?? {
    confirmedCount: 0,
    confirmedAmount: 0,
    pendingCount: 0,
    paidReunions: 0,
  };
  const eng = summary.engagement ?? {
    broadcasts: 0,
    galleryImages: 0,
    boardMembers: 0,
    activeAppointments: 0,
    offices: 0,
    admins: 0,
    documentsTotal: 0,
    documentsIssued: 0,
  };

  const totalMembers = (summary.alumni || 0) + (summary.ambassadors || 0);
  const unpaidReunions = Math.max(0, (summary.reunions || 0) - pay.paidReunions);
  const totalAttentionCount =
    ops.pendingApprovals + ops.pendingProfileRequests + ops.openSupportTickets + pay.pendingCount;

  const scopeLabel = isStateAdmin
    ? `${adminStateBaseName || adminStateBase || 'Chapter'} (${adminStateBase || 'CHAPTER'})`
    : featureScopeCode === 'ALL'
      ? 'All Chapters (National Overview)'
      : featureScopeCode === 'NAT'
        ? 'National Base (NAT)'
        : `Chapter Scope (${featureScopeCode})`;

  const baseRows = useMemo(() => {
    const query = baseSearch.trim().toLowerCase();
    return (summary.bases || [])
      .map((base) => {
        const alumniCount = base.alumni || 0;
        const ambCount = base.ambassadors || 0;
        const total = alumniCount + ambCount;
        const share = totalMembers > 0 ? Math.round((total / totalMembers) * 100) : 0;
        return {
          key: base.code,
          name: base.name,
          code: base.code,
          alumni: alumniCount,
          ambassadors: ambCount,
          total,
          share,
          reunions: base.reunions ?? 0,
          messages: base.messages ?? 0,
        };
      })
      .filter((row) => {
        if (!query) return true;
        return row.name.toLowerCase().includes(query) || row.code.toLowerCase().includes(query);
      });
  }, [summary.bases, baseSearch, totalMembers]);

  const recentRegistrations = summary.recentRegistrations ?? [];
  const recentTickets = summary.recentTickets ?? [];
  const recentActivity = summary.recentActivity ?? [];

  const moduleCards: Array<{
    id: string;
    title: string;
    value: string | number;
    subtext: string;
    icon: JSX.Element;
    accent: string;
    tab?: OverviewActiveTab;
    href?: string;
  }> = [
    {
      id: 'alumni',
      title: 'Alumni Directory',
      value: summary.alumni,
      subtext: `${ops.pendingAlumni} pending approval`,
      icon: <GraduationCap size={18} />,
      accent: '#1d4ed8',
      tab: 'alumni',
    },
    {
      id: 'ambassadors',
      title: 'Ambassadors',
      value: summary.ambassadors,
      subtext: `${ops.pendingAmbassadors} pending approval`,
      icon: <Award size={18} />,
      accent: '#7c3aed',
      tab: 'ambassadors',
    },
    {
      id: 'standing',
      title: 'Account Standing',
      value: ops.suspendedMembers,
      subtext: `${ops.deletedMembers} recoverable deleted`,
      icon: <UserX size={18} />,
      accent: '#b45309',
      tab: 'alumni',
    },
    {
      id: 'broadcasts',
      title: 'Broadcasts',
      value: eng.broadcasts,
      subtext: 'Member announcements sent',
      icon: <Megaphone size={18} />,
      accent: '#0369a1',
      tab: 'broadcast',
    },
    {
      id: 'gallery',
      title: 'Media Gallery',
      value: eng.galleryImages,
      subtext: 'Published event photos',
      icon: <ImageIcon size={18} />,
      accent: '#0f766e',
      tab: 'gallery',
    },
    {
      id: 'board-access',
      title: 'Board Appointments',
      value: eng.activeAppointments,
      subtext: `${eng.offices} configured offices`,
      icon: <Building2 size={18} />,
      accent: '#003366',
      href: canManageBoard ? '/admin/board-management' : undefined,
    },
    ...(!isStateAdmin
      ? [
          {
            id: 'leadership',
            title: 'Public Leadership',
            value: eng.boardMembers,
            subtext: 'Executive board profiles',
            icon: <Shield size={18} />,
            accent: '#4338ca',
            tab: 'leadership' as OverviewActiveTab,
          },
        ]
      : []),
    {
      id: 'correspondence',
      title: 'Correspondence',
      value: eng.documentsTotal,
      subtext: `${eng.documentsIssued} issued documents`,
      icon: <FileText size={18} />,
      accent: '#0f172a',
      href: '/admin/correspondence',
    },
    ...(isSuperAdmin
      ? [
          {
            id: 'admins',
            title: 'Administrators',
            value: eng.admins,
            subtext: 'Active portal admin accounts',
            icon: <UserCog size={18} />,
            accent: '#991b1b',
            tab: 'manage-admins' as OverviewActiveTab,
          },
        ]
      : []),
    {
      id: 'settings',
      title: 'Portal Settings',
      value: '2',
      subtext: 'Reunion & payment configuration',
      icon: <Settings size={18} />,
      accent: '#475569',
      tab: 'payment-settings',
    },
  ];

  return (
    <div className="overview-shell">
      {/* 1. Executive Header */}
      <div className="overview-header">
        <div>
          <div className="overview-eyebrow">
            <span className="overview-scope-dot" />
            <span>{scopeLabel}</span>
          </div>
          <h2 className="overview-title">Executive Overview</h2>
          <p className="overview-subtitle">
            Unified view of membership, verification queues, finances, support, governance, and chapter activity.
          </p>
        </div>

        <div className="overview-header-actions">
          {summary.generatedAt && (
            <span className="overview-timestamp">
              <Clock size={14} />
              Updated {formatDateTime(summary.generatedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="overview-refresh-btn"
          >
            <RefreshCw size={15} className={refreshing ? 'overview-spin' : ''} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
          {canManageBoard && (
            <Link href="/admin/board-management" className="overview-quick-link">
              Board &amp; Access <ArrowUpRight size={15} />
            </Link>
          )}
          <Link href="/admin/correspondence" className="overview-quick-link primary">
            Correspondence <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>

      {/* 2. Action Queue Banner */}
      <div className="overview-queue-panel">
        <div className="overview-queue-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {totalAttentionCount > 0 ? (
              <Clock size={16} color="#b45309" />
            ) : (
              <CheckCircle2 size={16} color="#047857" />
            )}
            <span className="overview-queue-title">
              {totalAttentionCount > 0
                ? `${totalAttentionCount} operational item${totalAttentionCount === 1 ? '' : 's'} requiring review`
                : 'All operational queues are caught up'}
            </span>
          </div>
          <span className="overview-queue-hint">Click any queue to review directly</span>
        </div>

        <div className="overview-queue-grid">
          <button
            type="button"
            className={`overview-queue-item ${ops.pendingApprovals > 0 ? 'attention' : ''}`}
            onClick={() =>
              onSelectTab(ops.pendingAlumni === 0 && ops.pendingAmbassadors > 0 ? 'ambassadors' : 'alumni')
            }
          >
            <div className="overview-queue-icon amber">
              <UserCheck size={17} />
            </div>
            <div className="overview-queue-meta">
              <span className="overview-queue-value">{ops.pendingApprovals}</span>
              <span className="overview-queue-label">Pending Approvals</span>
              <span className="overview-queue-sub">
                {ops.pendingAlumni} Alumni · {ops.pendingAmbassadors} Ambassadors
              </span>
            </div>
          </button>

          <button
            type="button"
            className={`overview-queue-item ${ops.pendingProfileRequests > 0 ? 'attention' : ''}`}
            onClick={() => onSelectTab('profile-requests')}
          >
            <div className="overview-queue-icon blue">
              <FolderCheck size={17} />
            </div>
            <div className="overview-queue-meta">
              <span className="overview-queue-value">{ops.pendingProfileRequests}</span>
              <span className="overview-queue-label">Profile Change Requests</span>
              <span className="overview-queue-sub">Awaiting admin review</span>
            </div>
          </button>

          <button
            type="button"
            className={`overview-queue-item ${ops.openSupportTickets > 0 ? 'attention' : ''}`}
            onClick={() => onSelectTab('support')}
          >
            <div className="overview-queue-icon rose">
              <LifeBuoy size={17} />
            </div>
            <div className="overview-queue-meta">
              <span className="overview-queue-value">{ops.openSupportTickets}</span>
              <span className="overview-queue-label">Open Support Tickets</span>
              <span className="overview-queue-sub">{ops.totalSupportTickets} total tickets logged</span>
            </div>
          </button>

          <button
            type="button"
            className={`overview-queue-item ${pay.pendingCount > 0 ? 'attention' : ''}`}
            onClick={() => onSelectTab('payments')}
          >
            <div className="overview-queue-icon slate">
              <CreditCard size={17} />
            </div>
            <div className="overview-queue-meta">
              <span className="overview-queue-value">{pay.pendingCount}</span>
              <span className="overview-queue-label">Pending Payments</span>
              <span className="overview-queue-sub">{pay.confirmedCount} confirmed transactions</span>
            </div>
          </button>
        </div>
      </div>

      {/* 3. Primary KPI Cards */}
      <div className="overview-kpi-grid">
        <div className="overview-kpi-card navy">
          <div className="overview-kpi-top">
            <span className="overview-kpi-label">Active Membership</span>
            <span className="overview-kpi-icon navy">
              <Users size={18} />
            </span>
          </div>
          <div className="overview-kpi-number">{totalMembers.toLocaleString()}</div>
          <div className="overview-kpi-footer">
            <span>
              {summary.alumni.toLocaleString()} Alumni · {summary.ambassadors.toLocaleString()} Ambassadors
            </span>
            <button type="button" className="overview-inline-link" onClick={() => onSelectTab('alumni')}>
              Directory →
            </button>
          </div>
        </div>

        <div className="overview-kpi-card emerald">
          <div className="overview-kpi-top">
            <span className="overview-kpi-label">Confirmed Revenue</span>
            <span className="overview-kpi-icon emerald">
              <CreditCard size={18} />
            </span>
          </div>
          <div className="overview-kpi-number">{formatNaira(pay.confirmedAmount)}</div>
          <div className="overview-kpi-footer">
            <span>
              {pay.confirmedCount} verified · {pay.pendingCount} pending
            </span>
            <button type="button" className="overview-inline-link" onClick={() => onSelectTab('payments')}>
              Ledger →
            </button>
          </div>
        </div>

        <div className="overview-kpi-card gold">
          <div className="overview-kpi-top">
            <span className="overview-kpi-label">Reunion Registrations</span>
            <span className="overview-kpi-icon gold">
              <Ticket size={18} />
            </span>
          </div>
          <div className="overview-kpi-number">{summary.reunions.toLocaleString()}</div>
          <div className="overview-kpi-footer">
            <span>
              {pay.paidReunions} paid · {unpaidReunions} awaiting payment
            </span>
            <button type="button" className="overview-inline-link" onClick={() => onSelectTab('reunion')}>
              Tickets →
            </button>
          </div>
        </div>

        <div className="overview-kpi-card indigo">
          <div className="overview-kpi-top">
            <span className="overview-kpi-label">Inquiries &amp; Support</span>
            <span className="overview-kpi-icon indigo">
              <Mail size={18} />
            </span>
          </div>
          <div className="overview-kpi-number">{summary.messages.toLocaleString()}</div>
          <div className="overview-kpi-footer">
            <span>
              {ops.openSupportTickets} open · {ops.resolvedSupportTickets} resolved tickets
            </span>
            <button type="button" className="overview-inline-link" onClick={() => onSelectTab('messages')}>
              Inbox →
            </button>
          </div>
        </div>
      </div>

      {/* 4. Platform Modules Snapshot ("Everything Overview") */}
      <section className="overview-section">
        <div className="overview-section-head">
          <div>
            <h3>Portal Modules &amp; Operations</h3>
            <p>Live counts and direct navigation across every administrative module.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="overview-chip-btn" onClick={() => onSelectTab('reunion-settings')}>
              Reunion Settings
            </button>
            <button type="button" className="overview-chip-btn" onClick={() => onSelectTab('payment-settings')}>
              Payment Settings
            </button>
          </div>
        </div>

        <div className="overview-modules-grid">
          {moduleCards.map((card) => {
            const content = (
              <>
                <div className="overview-module-top">
                  <span className="overview-module-icon" style={{ color: card.accent, background: `${card.accent}14` }}>
                    {card.icon}
                  </span>
                  <ArrowUpRight size={15} className="overview-module-arrow" />
                </div>
                <div className="overview-module-value">{card.value}</div>
                <div className="overview-module-title">{card.title}</div>
                <div className="overview-module-sub">{card.subtext}</div>
              </>
            );

            if (card.href) {
              return (
                <Link key={card.id} href={card.href} className="overview-module-card">
                  {content}
                </Link>
              );
            }
            if (card.tab) {
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onSelectTab(card.tab!)}
                  className="overview-module-card"
                >
                  {content}
                </button>
              );
            }
            return (
              <div key={card.id} className="overview-module-card static">
                {content}
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Two-Column Operational Feeds */}
      <div className="overview-feeds-grid">
        {/* Recent Registrations */}
        <section className="overview-panel">
          <div className="overview-panel-head">
            <div>
              <h3>Recent Member Registrations</h3>
              <p>Latest active alumni and ambassador sign-ups</p>
            </div>
            <button type="button" className="overview-inline-link" onClick={() => onSelectTab('alumni')}>
              View all →
            </button>
          </div>

          {recentRegistrations.length === 0 ? (
            <div className="overview-empty">No recent registrations in this scope.</div>
          ) : (
            <div className="overview-list">
              {recentRegistrations.map((member) => {
                const targetTab: 'alumni' | 'ambassadors' =
                  member.role === 'AMBASSADOR' ? 'ambassadors' : 'alumni';
                return (
                  <div key={member.id} className="overview-list-row">
                    <div className="overview-list-main">
                      <div className="overview-list-title-row">
                        <span className="overview-list-title">{member.fullName}</span>
                        <span className={`overview-pill ${member.role === 'AMBASSADOR' ? 'purple' : 'blue'}`}>
                          {member.role}
                        </span>
                        <span className="overview-pill neutral">{member.stateBaseCode || 'NAT'}</span>
                      </div>
                      <div className="overview-list-sub">
                        {member.email} · {formatDateTime(member.createdAt)}
                      </div>
                    </div>
                    <div className="overview-list-right">
                      <span className={`overview-pill ${member.isApproved ? 'green' : 'amber'}`}>
                        {member.isApproved ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <BadgeCheck size={12} /> Verified
                          </span>
                        ) : (
                          'Pending'
                        )}
                      </span>
                      <button
                        type="button"
                        className="overview-mini-btn"
                        onClick={() => onSelectTab(targetTab)}
                      >
                        Review
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Stack: Support Queue + Audit Activity */}
        <div className="overview-right-stack">
          <section className="overview-panel">
            <div className="overview-panel-head">
              <div>
                <h3>Active Support Queue</h3>
                <p>Open &amp; in-progress member tickets</p>
              </div>
              <button type="button" className="overview-inline-link" onClick={() => onSelectTab('support')}>
                Open Support →
              </button>
            </div>

            {recentTickets.length === 0 ? (
              <div className="overview-empty">No open support tickets in this scope.</div>
            ) : (
              <div className="overview-list compact">
                {recentTickets.map((ticket) => (
                  <div key={ticket.id} className="overview-list-row">
                    <div className="overview-list-main">
                      <div className="overview-list-title-row">
                        <span className="overview-list-title">{ticket.subject}</span>
                      </div>
                      <div className="overview-list-sub">
                        {ticket.category} · {ticket.stateBaseCode || 'NAT'} · {formatDateTime(ticket.createdAt)}
                      </div>
                    </div>
                    <div className="overview-list-right">
                      <span
                        className={`overview-pill ${
                          ticket.priority === 'high' ? 'rose' : ticket.priority === 'low' ? 'neutral' : 'amber'
                        }`}
                      >
                        {ticket.priority}
                      </span>
                      <span className={`overview-pill ${ticket.status === 'in-progress' ? 'blue' : 'amber'}`}>
                        {ticket.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="overview-panel">
            <div className="overview-panel-head">
              <div>
                <h3>Recent Audit Activity</h3>
                <p>{isStateAdmin ? 'Your latest recorded actions' : 'Latest administrative operations'}</p>
              </div>
              {!isStateAdmin && (
                <button type="button" className="overview-inline-link" onClick={() => onSelectTab('audit-logs')}>
                  Full Audit Log →
                </button>
              )}
            </div>

            {recentActivity.length === 0 ? (
              <div className="overview-empty">No recent audit events recorded.</div>
            ) : (
              <div className="overview-list compact">
                {recentActivity.map((event) => (
                  <div key={event.id} className="overview-list-row">
                    <div className="overview-list-main">
                      <div className="overview-list-title-row">
                        <Activity size={14} color="#003366" />
                        <span className="overview-list-title">{formatActionLabel(event.action)}</span>
                      </div>
                      <div className="overview-list-sub">{event.actorEmail}</div>
                    </div>
                    <span className="overview-time-tag">{formatDateTime(event.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* 6. Chapter Breakdown Table */}
      <section className="overview-section" style={{ marginBottom: 0 }}>
        <div className="overview-section-head">
          <div>
            <h3>Chapter Distribution &amp; Activity</h3>
            <p>
              Showing {baseRows.length} active chapter{baseRows.length === 1 ? '' : 's'} with members, reunions, or
              messages.
            </p>
          </div>
          <div className="overview-search-box">
            <Search size={15} color="#64748b" />
            <input
              type="search"
              value={baseSearch}
              onChange={(event) => setBaseSearch(event.target.value)}
              placeholder="Filter chapter name or code..."
              aria-label="Filter chapter name or code"
            />
          </div>
        </div>

        <DataTable<BaseTableRow>
          dataSource={baseRows}
          rowKey="key"
          columns={[
            {
              title: 'Chapter / Base',
              dataIndex: 'name',
              key: 'name',
              render: (name: string) => <span style={{ fontWeight: 600, color: '#0f172a' }}>{name}</span>,
            },
            {
              title: 'Code',
              dataIndex: 'code',
              key: 'code',
              render: (code: string) => (
                <span className="overview-code-badge">{code}</span>
              ),
            },
            {
              title: 'Alumni',
              dataIndex: 'alumni',
              key: 'alumni',
              render: (val: number) => <span className="overview-num">{val.toLocaleString()}</span>,
            },
            {
              title: 'Ambassadors',
              dataIndex: 'ambassadors',
              key: 'ambassadors',
              render: (val: number) => <span className="overview-num">{val.toLocaleString()}</span>,
            },
            {
              title: 'Total Members',
              dataIndex: 'total',
              key: 'total',
              render: (val: number, row: BaseTableRow) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 130 }}>
                  <span style={{ fontWeight: 700, color: '#003366', minWidth: 28 }} className="overview-num">
                    {val.toLocaleString()}
                  </span>
                  <div className="overview-share-track" title={`${row.share}% of active members`}>
                    <div className="overview-share-fill" style={{ width: `${Math.max(val > 0 ? 6 : 0, row.share)}%` }} />
                  </div>
                </div>
              ),
            },
            {
              title: 'Reunions',
              dataIndex: 'reunions',
              key: 'reunions',
              render: (val: number) => <span className="overview-num">{val.toLocaleString()}</span>,
            },
            {
              title: 'Messages',
              dataIndex: 'messages',
              key: 'messages',
              render: (val: number) => <span className="overview-num">{val.toLocaleString()}</span>,
            },
            {
              title: '',
              key: 'inspect',
              render: (_: unknown, row: BaseTableRow) => (
                <button
                  type="button"
                  className="overview-mini-btn"
                  onClick={() => onSelectBaseForMembers('alumni', row.code)}
                >
                  Inspect
                </button>
              ),
            },
          ]}
          emptyText="No chapter records found"
        />
      </section>
    </div>
  );
}
