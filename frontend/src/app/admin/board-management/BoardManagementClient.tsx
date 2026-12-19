'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AdminNavbar from '@/components/AdminNavbar';
import { STATE_BASE_OPTIONS } from '@/lib/stateBaseCodes';
import {
  createBoardAppointment,
  deleteBoardOffice,
  deleteBoardRole,
  getBoardManagementData,
  saveBoardOffice,
  saveBoardRole,
  searchBoardMembers,
  updateBoardAppointmentStatus,
} from '@/app/actions';

type Office = { id: string; name: string; code: string; category: string; description: string | null };
type Permission = { id: string; name: string; description: string | null };
type AccessRole = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isSystem: boolean;
  permissions: Permission[];
};
type Member = {
  id: string;
  fullName: string;
  email: string;
  role: string;
  stateBaseCode: string | null;
  stateBaseName: string | null;
};
type Appointment = {
  id: string;
  startDate: string;
  endDate: string | null;
  status: string;
  scopeType: string;
  stateBaseCode: string | null;
  user: Member & { memberStatus: string };
  office: { id: string; name: string; code: string };
  role: { id: string; name: string; code: string };
};
type Catalog = { offices: Office[]; roles: AccessRole[]; permissions: Permission[]; appointments: Appointment[] };

const fieldStyle = {
  width: '100%',
  padding: '10px 12px',
  border: '1px solid #cbd5e1',
  borderRadius: '7px',
  marginTop: '5px',
} as const;
const buttonStyle = {
  padding: '10px 15px',
  border: 0,
  borderRadius: '7px',
  color: 'white',
  background: '#003366',
  cursor: 'pointer',
  fontWeight: 600,
} as const;

export default function BoardManagementClient({ adminRole, chapterCode }: { adminRole: string; chapterCode: string }) {
  const router = useRouter();
  const isSuperAdmin = adminRole === 'SUPER_ADMIN';
  const isChapterAdmin = adminRole === 'STATE_ADMIN';
  const handleNavbarTab = (tab: string) => {
    if (tab !== 'board-management') {
      router.push('/admin');
    }
  };
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageIsError, setMessageIsError] = useState(false);
  const [officeId, setOfficeId] = useState('');
  const [officeForm, setOfficeForm] = useState({ name: '', code: '', category: 'EXECUTIVE', description: '' });
  const [roleId, setRoleId] = useState('');
  const [roleForm, setRoleForm] = useState({ name: '', code: '', description: '', permissionNames: [] as string[] });
  const [memberSearch, setMemberSearch] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [hasSearchedMembers, setHasSearchedMembers] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [appointmentMessage, setAppointmentMessage] = useState('');
  const [appointmentMessageIsError, setAppointmentMessageIsError] = useState(false);
  const [appointmentForm, setAppointmentForm] = useState({
    officeId: '',
    roleId: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    scopeType: isChapterAdmin ? 'CHAPTER' : 'NATIONAL',
    stateBaseCode: isChapterAdmin ? chapterCode : '',
  });

  const loadCatalog = useCallback(async () => {
    const result = await getBoardManagementData();
    if (result.success && result.data) {
      setCatalog(result.data as Catalog);
    } else {
      setMessage(result.message || 'Unable to load board management data.');
      setMessageIsError(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const runMutation = async (operation: () => Promise<{ success: boolean; data?: unknown; message?: string }>, successMessage: string) => {
    setBusy(true);
    setMessage('');
    setMessageIsError(false);
    try {
      const result = await operation();
      if (!result.success) {
        setMessage(result.message || 'The operation failed.');
        setMessageIsError(true);
        return false;
      }
      setMessage(successMessage);
      await loadCatalog();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The operation failed.');
      setMessageIsError(true);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submitOffice = async (event: FormEvent) => {
    event.preventDefault();
    const saved = await runMutation(
      () => saveBoardOffice(officeForm, officeId || undefined),
      officeId ? 'Office updated.' : 'Office created.',
    );
    if (saved) {
      setOfficeId('');
      setOfficeForm({ name: '', code: '', category: 'EXECUTIVE', description: '' });
    }
  };

  const submitRole = async (event: FormEvent) => {
    event.preventDefault();
    const saved = await runMutation(
      () => saveBoardRole(roleForm, roleId || undefined),
      roleId ? 'Access role updated.' : 'Access role created.',
    );
    if (saved) {
      setRoleId('');
      setRoleForm({ name: '', code: '', description: '', permissionNames: [] });
    }
  };

  const findMembers = async (event: FormEvent) => {
    event.preventDefault();
    setMessage('');
    setMessageIsError(false);
    setAppointmentMessage('');
    setAppointmentMessageIsError(false);
    setMembers([]);
    setSelectedMemberId('');
    setHasSearchedMembers(false);
    const trimmedSearch = memberSearch.trim();
    if (trimmedSearch.length < 2) {
      setAppointmentMessage('Enter at least 2 characters to search active, approved members.');
      setAppointmentMessageIsError(true);
      return;
    }
    setSearchingMembers(true);
    try {
      const result = await searchBoardMembers(trimmedSearch);
      setHasSearchedMembers(true);
      if (result.success) {
        const found = (result.data || []) as Member[];
        setMembers(found);
        if (found.length === 0) {
          setAppointmentMessage('No active, approved members matched your search.');
          setAppointmentMessageIsError(true);
        } else {
          setAppointmentMessage(`Found ${found.length} matching member${found.length === 1 ? '' : 's'}. Select one below.`);
          setAppointmentMessageIsError(false);
        }
      } else {
        setAppointmentMessage(result.message || 'Unable to search members.');
        setAppointmentMessageIsError(true);
      }
    } catch (error) {
      setHasSearchedMembers(true);
      setAppointmentMessage(error instanceof Error ? error.message : 'Unable to search members.');
      setAppointmentMessageIsError(true);
    } finally {
      setSearchingMembers(false);
    }
  };

  const submitAppointment = async (event: FormEvent) => {
    event.preventDefault();
    setAppointmentMessage('');
    setAppointmentMessageIsError(false);
    if (!selectedMemberId) {
      setAppointmentMessage('Search for and select an existing active, approved member first.');
      setAppointmentMessageIsError(true);
      return;
    }
    setBusy(true);
    setMessage('');
    setMessageIsError(false);
    try {
      const result = await createBoardAppointment({
        userId: selectedMemberId,
        officeId: appointmentForm.officeId,
        roleId: appointmentForm.roleId,
        startDate: appointmentForm.startDate,
        ...(appointmentForm.endDate ? { endDate: appointmentForm.endDate } : {}),
        scopeType: appointmentForm.scopeType,
        ...(appointmentForm.scopeType === 'CHAPTER' ? { stateBaseCode: appointmentForm.stateBaseCode } : {}),
      });
      if (!result.success) {
        const errorText = result.message || 'Unable to create appointment.';
        setAppointmentMessage(errorText);
        setAppointmentMessageIsError(true);
        setMessage(errorText);
        setMessageIsError(true);
        return;
      }
      setAppointmentMessage('Appointment created.');
      setAppointmentMessageIsError(false);
      setMessage('Appointment created.');
      setMessageIsError(false);
      setSelectedMemberId('');
      setMembers([]);
      setHasSearchedMembers(false);
      setMemberSearch('');
      setAppointmentForm((current) => ({ ...current, endDate: '' }));
      await loadCatalog();
    } catch (error) {
      const errorText = error instanceof Error ? error.message : 'Unable to create appointment.';
      setAppointmentMessage(errorText);
      setAppointmentMessageIsError(true);
      setMessage(errorText);
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  };

  const updateAppointment = async (appointment: Appointment, status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED') => {
    const confirmed = status !== 'REVOKED' || window.confirm('Revoke this appointment? Its history will be retained.');
    if (!confirmed) return;
    await runMutation(
      () => updateBoardAppointmentStatus(appointment.id, status),
      `Appointment ${status.toLowerCase()}.`,
    );
  };

  if (!isSuperAdmin && !isChapterAdmin) {
    return (
      <div className="admin-dashboard">
        <AdminNavbar activeTab="board-management" setActiveTab={handleNavbarTab} galleryImages={[]} boardMembers={[]} summary={{ alumni: 0, ambassadors: 0, reunions: 0, messages: 0 }} />
        <div className="admin-content-wrapper"><div className="content-card"><h2>Administrator access required</h2></div></div>
      </div>
    );
  }

  return (
    <div className="admin-dashboard">
      <AdminNavbar activeTab="board-management" setActiveTab={handleNavbarTab} galleryImages={[]} boardMembers={[]} adminRole={adminRole} summary={{ alumni: 0, ambassadors: 0, reunions: 0, messages: 0 }} />
      <main className="admin-content-wrapper">
        <div className="content-card">
          <h1 style={{ color: '#003366', marginTop: 0 }}>Board & Access Management</h1>
          <p>{isSuperAdmin
            ? 'Manage organizational offices, permission-based access roles, and member appointments.'
            : `Manage board appointments in your assigned chapter (${chapterCode}). Offices and access roles are maintained by the Super Administrator.`} Appointees must already have an active, approved member account.</p>
          {message && <div role={messageIsError ? 'alert' : 'status'} style={{ padding: 12, margin: '16px 0', borderRadius: 8, background: messageIsError ? '#fee2e2' : '#dcfce7', color: '#1f2937' }}>{message}</div>}
          {loading && <p>Loading board records…</p>}
          {!loading && !catalog && <p>Board management data could not be loaded.</p>}

          {catalog && (
            <>
              <section style={{ marginTop: 30 }}>
                <h2>Offices</h2>
                {isSuperAdmin && <form onSubmit={submitOffice} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, padding: 18, background: '#f8fafc', borderRadius: 10 }}>
                  <label>Office name<input style={fieldStyle} required maxLength={120} value={officeForm.name} onChange={(event) => setOfficeForm({ ...officeForm, name: event.target.value })} /></label>
                  <label>Code<input style={fieldStyle} required maxLength={24} value={officeForm.code} onChange={(event) => setOfficeForm({ ...officeForm, code: event.target.value.toUpperCase() })} /></label>
                  <label>Category<select style={fieldStyle} value={officeForm.category} onChange={(event) => setOfficeForm({ ...officeForm, category: event.target.value })}>{['EXECUTIVE', 'BOARD_OF_TRUSTEES', 'COUNCIL', 'PATRON', 'OTHER'].map((category) => <option key={category}>{category}</option>)}</select></label>
                  <label>Description<input style={fieldStyle} maxLength={500} value={officeForm.description} onChange={(event) => setOfficeForm({ ...officeForm, description: event.target.value })} /></label>
                  <button disabled={busy} style={{ ...buttonStyle, alignSelf: 'end' }}>{officeId ? 'Save office' : 'Add office'}</button>
                  {officeId && <button type="button" style={{ ...buttonStyle, background: '#64748b', alignSelf: 'end' }} onClick={() => { setOfficeId(''); setOfficeForm({ name: '', code: '', category: 'EXECUTIVE', description: '' }); }}>Cancel edit</button>}
                </form>}
                <div style={{ overflowX: 'auto', marginTop: 12 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['Office', 'Code', 'Category', ...(isSuperAdmin ? ['Actions'] : [])].map((heading) => <th key={heading} style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid #ddd' }}>{heading}</th>)}</tr></thead>
                    <tbody>{catalog.offices.map((office) => <tr key={office.id}>
                      <td style={{ padding: 10 }}>{office.name}</td><td>{office.code}</td><td>{office.category}</td>
                      {isSuperAdmin && <td style={{ padding: 10, whiteSpace: 'nowrap' }}>
                        <button style={buttonStyle} onClick={() => { setOfficeId(office.id); setOfficeForm({ name: office.name, code: office.code, category: office.category, description: office.description || '' }); }}>Edit</button>{' '}
                        <button disabled={busy} style={{ ...buttonStyle, background: '#b91c1c' }} onClick={() => { if (window.confirm(`Delete ${office.name}? Offices with appointment history cannot be deleted.`)) void runMutation(() => deleteBoardOffice(office.id), 'Office deleted.'); }}>Delete</button>
                      </td>}
                    </tr>)}</tbody>
                  </table>
                </div>
              </section>

              <section style={{ marginTop: 36 }}>
                <h2>{isSuperAdmin ? 'Access roles & permissions' : 'Chapter-eligible access roles'}</h2>
                {isSuperAdmin && <form onSubmit={submitRole} style={{ padding: 18, background: '#f8fafc', borderRadius: 10 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <label>Role name<input style={fieldStyle} required maxLength={120} value={roleForm.name} onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })} /></label>
                    <label>Code<input style={fieldStyle} required maxLength={32} value={roleForm.code} onChange={(event) => setRoleForm({ ...roleForm, code: event.target.value.toUpperCase() })} /></label>
                    <label>Description<input style={fieldStyle} maxLength={500} value={roleForm.description} onChange={(event) => setRoleForm({ ...roleForm, description: event.target.value })} /></label>
                  </div>
                  <h3>Grant only the required permissions</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8 }}>
                    {catalog.permissions.map((permission) => <label key={permission.id} style={{ display: 'flex', gap: 8, alignItems: 'start', padding: 8, background: 'white', borderRadius: 6 }}>
                      <input type="checkbox" checked={roleForm.permissionNames.includes(permission.name)} onChange={(event) => setRoleForm({
                        ...roleForm,
                        permissionNames: event.target.checked
                          ? [...roleForm.permissionNames, permission.name]
                          : roleForm.permissionNames.filter((name) => name !== permission.name),
                      })} />
                      <span><strong>{permission.name}</strong><br /><small>{permission.description}</small></span>
                    </label>)}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    <button disabled={busy} style={buttonStyle}>{roleId ? 'Save role' : 'Create role'}</button>
                    {roleId && <button type="button" style={{ ...buttonStyle, background: '#64748b' }} onClick={() => { setRoleId(''); setRoleForm({ name: '', code: '', description: '', permissionNames: [] }); }}>Cancel edit</button>}
                  </div>
                </form>}
                <div style={{ overflowX: 'auto', marginTop: 12 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['Role', 'Code', 'Permissions', ...(isSuperAdmin ? ['Actions'] : [])].map((heading) => <th key={heading} style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid #ddd' }}>{heading}</th>)}</tr></thead>
                    <tbody>{catalog.roles.map((role) => <tr key={role.id}>
                      <td style={{ padding: 10 }}>{role.name}{role.isSystem ? ' (system)' : ''}</td><td>{role.code}</td><td>{role.permissions.length}</td>
                      {isSuperAdmin && <td style={{ padding: 10, whiteSpace: 'nowrap' }}>
                        {!role.isSystem && <><button style={buttonStyle} onClick={() => { setRoleId(role.id); setRoleForm({ name: role.name, code: role.code, description: role.description || '', permissionNames: role.permissions.map(({ name }) => name) }); }}>Edit</button>{' '}
                        <button disabled={busy} style={{ ...buttonStyle, background: '#b91c1c' }} onClick={() => { if (window.confirm(`Delete ${role.name}? Roles with appointment history cannot be deleted.`)) void runMutation(() => deleteBoardRole(role.id), 'Access role deleted.'); }}>Delete</button></>}
                      </td>}
                    </tr>)}</tbody>
                  </table>
                </div>
              </section>

              <section style={{ marginTop: 36 }}>
                <h2>Appoint a member</h2>
                <form onSubmit={findMembers} style={{ display: 'flex', gap: 10, maxWidth: 650 }}>
                  <input style={fieldStyle} required minLength={2} placeholder="Search active members by name or email" value={memberSearch} onChange={(event) => { setMemberSearch(event.target.value); setHasSearchedMembers(false); }} />
                  <button disabled={searchingMembers || busy} style={buttonStyle}>{searchingMembers ? 'Searching…' : 'Search'}</button>
                </form>
                {appointmentMessage && (
                  <div
                    role={appointmentMessageIsError ? 'alert' : 'status'}
                    style={{
                      padding: '10px 12px',
                      marginTop: 12,
                      borderRadius: 8,
                      background: appointmentMessageIsError ? '#fee2e2' : '#dcfce7',
                      color: appointmentMessageIsError ? '#991b1b' : '#166534',
                      fontSize: 14,
                    }}
                  >
                    {appointmentMessage}
                  </div>
                )}
                {!selectedMemberId && hasSearchedMembers && members.length === 0 && (
                  <p style={{ color: '#64748b', fontSize: 13, marginTop: 8 }}>
                    Only active, approved Alumni or Ambassador accounts{isChapterAdmin ? ` in chapter ${chapterCode}` : ''} appear here.
                  </p>
                )}
                <form onSubmit={submitAppointment} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginTop: 14, padding: 18, background: '#f8fafc', borderRadius: 10 }}>
                  {members.length > 0 && <label style={{ display: 'block' }}>Select member
                    <select style={fieldStyle} value={selectedMemberId} required onChange={(event) => setSelectedMemberId(event.target.value)}>
                      <option value="">Choose an active, approved member</option>
                      {members.map((member) => <option key={member.id} value={member.id}>{member.fullName} — {member.email} ({member.role})</option>)}
                    </select>
                  </label>}
                  <label>Office<select style={fieldStyle} required value={appointmentForm.officeId} onChange={(event) => setAppointmentForm({ ...appointmentForm, officeId: event.target.value })}><option value="">Select office</option>{catalog.offices.map((office) => <option key={office.id} value={office.id}>{office.name}</option>)}</select></label>
                  <label>Access role<select style={fieldStyle} required value={appointmentForm.roleId} onChange={(event) => setAppointmentForm({ ...appointmentForm, roleId: event.target.value })}><option value="">Select role</option>{catalog.roles.map((role) => <option key={role.id} value={role.id}>{role.name} ({role.permissions.length} permissions)</option>)}</select></label>
                  {!isChapterAdmin && <label>Scope<select style={fieldStyle} value={appointmentForm.scopeType} onChange={(event) => setAppointmentForm({ ...appointmentForm, scopeType: event.target.value, stateBaseCode: '' })}><option value="NATIONAL">National</option><option value="CHAPTER">Chapter</option></select></label>}
                  {appointmentForm.scopeType === 'CHAPTER' && (isChapterAdmin
                    ? <label>Assigned chapter<input style={fieldStyle} value={chapterCode} readOnly /></label>
                    : <label>Chapter<select style={fieldStyle} required value={appointmentForm.stateBaseCode} onChange={(event) => setAppointmentForm({ ...appointmentForm, stateBaseCode: event.target.value })}><option value="">Select chapter</option>{STATE_BASE_OPTIONS.filter(({ code }) => code !== 'NAT').map(({ name, code }) => <option key={code} value={code}>{name} ({code})</option>)}</select></label>)}
                  <label>Start date<input style={fieldStyle} type="date" required value={appointmentForm.startDate} onChange={(event) => setAppointmentForm({ ...appointmentForm, startDate: event.target.value })} /></label>
                  <label>End date (optional)<input style={fieldStyle} type="date" min={appointmentForm.startDate} value={appointmentForm.endDate} onChange={(event) => setAppointmentForm({ ...appointmentForm, endDate: event.target.value })} /></label>
                  <button disabled={busy} style={{ ...buttonStyle, alignSelf: 'end' }}>{busy ? 'Creating…' : 'Create appointment'}</button>
                </form>
                {!selectedMemberId && (
                  <p style={{ color: '#475569', fontSize: 13, marginTop: 8 }}>
                    Step 1: Search and select a member above. Step 2: Fill in the office, role, scope, and dates, then click Create appointment.
                  </p>
                )}
                <p style={{ color: '#475569', fontSize: 13 }}>An appointment adds system permissions to the selected member account; it does not create login credentials or send an invitation.</p>
              </section>

              <section style={{ marginTop: 36 }}>
                <h2>Appointments</h2>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 850 }}><thead><tr>{['Member', 'Office', 'Access role', 'Scope', 'Tenure', 'Status', 'Actions'].map((heading) => <th key={heading} style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid #ddd' }}>{heading}</th>)}</tr></thead>
                    <tbody>{catalog.appointments.map((appointment) => <tr key={appointment.id}>
                      <td style={{ padding: 10 }}>{appointment.user.fullName}<br /><small>{appointment.user.email}</small></td>
                      <td>{appointment.office.name}</td><td>{appointment.role.name}</td>
                      <td>{appointment.scopeType === 'NATIONAL' ? 'National' : appointment.stateBaseCode}</td>
                      <td>{new Date(appointment.startDate).toLocaleDateString()} – {appointment.endDate ? new Date(appointment.endDate).toLocaleDateString() : 'No end date'}</td>
                      <td>{appointment.status}</td>
                      <td style={{ padding: 10, whiteSpace: 'nowrap' }}>
                        {appointment.status !== 'ACTIVE' && <button disabled={busy} style={buttonStyle} onClick={() => void updateAppointment(appointment, 'ACTIVE')}>Activate</button>}{' '}
                        {appointment.status === 'ACTIVE' && <button disabled={busy} style={{ ...buttonStyle, background: '#b45309' }} onClick={() => void updateAppointment(appointment, 'SUSPENDED')}>Suspend</button>}{' '}
                        {appointment.status !== 'REVOKED' && <button disabled={busy} style={{ ...buttonStyle, background: '#b91c1c' }} onClick={() => void updateAppointment(appointment, 'REVOKED')}>Revoke</button>}
                      </td>
                    </tr>)}</tbody>
                  </table>
                  {catalog.appointments.length === 0 && <p>No appointments have been created.</p>}
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
