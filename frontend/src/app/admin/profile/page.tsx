"use client";

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Camera,
  CheckCircle2,
  CreditCard,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Save,
  Shield,
  User,
  X,
} from 'lucide-react';
import AdminNavbar from '@/components/AdminNavbar';
import IDCard from '@/components/IDCard';
import { getAdminUserProfile, updateAdminProfile } from '@/app/actions';
import { getUploadError, MEMBER_IMAGE_TYPES } from '@/lib/upload-validation';
import '../admin.css';

interface AdminProfile {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string | null;
  residentialAddress?: string | null;
  occupation?: string | null;
  schoolAttended?: string | null;
  organization?: string | null;
  yearOfGraduation?: number | string | null;
  ambassadorType?: string | null;
  passportPhoto?: string | null;
  identityNumber?: string | null;
  role: string;
  userType: string;
  stateBaseCode?: string | null;
  stateBaseName?: string | null;
  isApproved?: boolean;
  isVerified?: boolean;
  memberStatus?: string;
  createdAt?: string;
}

export default function AdminProfilePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showIDCard, setShowIDCard] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phoneNumber: '',
    residentialAddress: '',
    occupation: '',
    passportPhoto: '',
  });

  const handleNavbarTab = (tab: string) => {
    if (tab !== 'overview') {
      router.push('/admin');
    } else {
      router.push('/admin');
    }
  };

  const syncForm = (data: AdminProfile) => {
    setForm({
      fullName: data.fullName || '',
      email: data.email || '',
      phoneNumber: data.phoneNumber || '',
      residentialAddress: data.residentialAddress || '',
      occupation: data.occupation || '',
      passportPhoto: data.passportPhoto || '',
    });
  };

  const loadProfile = async () => {
    setLoading(true);
    setError('');
    const result = await getAdminUserProfile();
    if (result.success && result.data?.id) {
      const data = result.data as AdminProfile;
      setProfile(data);
      syncForm(data);
    } else {
      setError(result.error || 'Unable to load your profile.');
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadProfile();
  }, []);

  const handlePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const validationError = getUploadError(file, MEMBER_IMAGE_TYPES, 2 * 1024 * 1024, 'Passport photo');
    if (validationError) {
      setNotice({ text: validationError, isError: true });
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setForm((current) => ({ ...current, passportPhoto: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profile) return;
    setSaving(true);
    setNotice(null);

    const requestedChanges: Record<string, string> = {};
    if (form.fullName.trim() && form.fullName.trim() !== (profile.fullName || '').trim()) {
      requestedChanges.fullName = form.fullName.trim();
    }
    if (form.email.trim() && form.email.trim().toLowerCase() !== (profile.email || '').trim().toLowerCase()) {
      requestedChanges.email = form.email.trim();
    }

    const result = await updateAdminProfile({
      phoneNumber: form.phoneNumber.trim(),
      residentialAddress: form.residentialAddress.trim(),
      occupation: form.occupation.trim(),
      passportPhoto: form.passportPhoto || undefined,
      ...(Object.keys(requestedChanges).length ? { requestedChanges } : {}),
    });

    setSaving(false);

    if (!result.success) {
      setNotice({ text: result.error || 'Unable to update profile.', isError: true });
      return;
    }

    setNotice({
      text: result.message || 'Profile updated successfully.',
      isError: false,
    });
    setIsEditing(false);
    await loadProfile();
  };

  const roleLabel = (profile?.role || 'ADMIN').replace(/_/g, ' ');
  const isVerified = Boolean(profile?.isVerified || profile?.isApproved);
  const memberType = profile?.userType === 'ambassador' ? 'ambassador' : 'alumni';

  return (
    <div className="admin-dashboard">
      <AdminNavbar
        activeTab="overview"
        setActiveTab={handleNavbarTab}
        galleryImages={[]}
        boardMembers={[]}
        adminRole={profile?.role}
        summary={{ alumni: 0, ambassadors: 0, reunions: 0, messages: 0 }}
      />

      <main className="admin-content-wrapper">
        <div className="content-card" style={{ maxWidth: 1040, margin: '0 auto' }}>
          {/* Header */}
          <div className="overview-header">
            <div>
              <div className="overview-eyebrow">
                <Shield size={13} />
                <span>{roleLabel}</span>
              </div>
              <h1 className="overview-title">Administrator Profile</h1>
              <p className="overview-subtitle">
                Review and update your personal contact details, occupation, and passport photo.
              </p>
            </div>
            <div className="overview-header-actions">
              <Link href="/admin" className="overview-refresh-btn">
                <ArrowLeft size={15} /> Back to Admin Panel
              </Link>
              {!loading && profile && !isEditing && (
                <button
                  type="button"
                  onClick={() => {
                    syncForm(profile);
                    setNotice(null);
                    setIsEditing(true);
                  }}
                  className="overview-quick-link primary"
                >
                  <Edit3 size={15} /> Edit Profile
                </button>
              )}
            </div>
          </div>

          {notice && (
            <div
              role={notice.isError ? 'alert' : 'status'}
              className={`corr-alert ${notice.isError ? 'error' : 'success'}`}
              style={{ marginTop: 20 }}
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

          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
              Loading your administrator profile...
            </div>
          ) : error || !profile ? (
            <div style={{ textAlign: 'center', padding: '50px 20px' }}>
              <h2 style={{ color: '#0f172a', marginBottom: 8 }}>Unable to Load Profile</h2>
              <p style={{ color: '#64748b', marginBottom: 20 }}>{error || 'No profile data returned.'}</p>
              <button type="button" onClick={() => void loadProfile()} className="overview-quick-link primary">
                Retry
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22, marginTop: 24 }}>
              {/* Profile Hero Card */}
              <section
                style={{
                  display: 'flex',
                  gap: 24,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  padding: 24,
                  borderRadius: 14,
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                }}
              >
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  {(isEditing ? form.passportPhoto : profile.passportPhoto) ? (
                    <img
                      src={isEditing ? form.passportPhoto : profile.passportPhoto!}
                      alt={profile.fullName}
                      style={{
                        width: 112,
                        height: 112,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: '4px solid #003366',
                        background: '#ffffff',
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 112,
                        height: 112,
                        borderRadius: '50%',
                        background: '#003366',
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '2rem',
                        fontWeight: 700,
                      }}
                    >
                      {(profile.fullName || 'A').charAt(0).toUpperCase()}
                    </div>
                  )}
                  {isEditing && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Change passport photo"
                      style={{
                        position: 'absolute',
                        bottom: 2,
                        right: 2,
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        border: '2px solid #ffffff',
                        background: '#003366',
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Camera size={16} />
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    style={{ display: 'none' }}
                  />
                </div>

                <div style={{ flex: 1, minWidth: 240 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                    <h2 style={{ margin: 0, fontSize: '1.5rem', color: '#0f172a' }}>{profile.fullName}</h2>
                    <span className={`overview-pill ${isVerified ? 'green' : 'amber'}`}>
                      {isVerified ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <BadgeCheck size={12} /> Active
                        </span>
                      ) : (
                        'Pending'
                      )}
                    </span>
                    <span className="overview-pill blue">{roleLabel}</span>
                  </div>
                  <p style={{ margin: 0, color: '#475569', fontSize: '0.92rem' }}>
                    {profile.email} · {profile.stateBaseName || profile.stateBaseCode || 'National Base'}
                  </p>
                  {profile.identityNumber && (
                    <p style={{ margin: '8px 0 0 0', fontSize: '0.84rem', color: '#003366', fontWeight: 700, fontFamily: 'monospace' }}>
                      ID: {profile.identityNumber}
                    </p>
                  )}
                </div>

                {profile.identityNumber && profile.passportPhoto && !isEditing && (
                  <button
                    type="button"
                    onClick={() => setShowIDCard(true)}
                    className="overview-refresh-btn"
                  >
                    <CreditCard size={15} /> View ID Card
                  </button>
                )}
              </section>

              {/* Edit Form or Read-Only Details */}
              {isEditing ? (
                <form onSubmit={handleSave} className="corr-composer">
                  <div className="corr-composer-head">
                    <div>
                      <h2>Edit Profile Information</h2>
                      <p>
                        Phone, address, occupation, and passport photo update immediately. Name or email changes are submitted as a profile update request.
                      </p>
                    </div>
                  </div>

                  <div className="corr-form-grid">
                    <label className="corr-field">
                      <span>Full Name</span>
                      <input
                        type="text"
                        required
                        value={form.fullName}
                        onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                      />
                    </label>

                    <label className="corr-field">
                      <span>Email Address</span>
                      <input
                        type="email"
                        required
                        value={form.email}
                        onChange={(event) => setForm({ ...form, email: event.target.value })}
                      />
                    </label>

                    <label className="corr-field">
                      <span>Phone Number</span>
                      <input
                        type="tel"
                        placeholder="e.g., 0803 000 0000"
                        value={form.phoneNumber}
                        onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })}
                      />
                    </label>

                    <label className="corr-field">
                      <span>Occupation</span>
                      <input
                        type="text"
                        placeholder="e.g., Legal Practitioner"
                        value={form.occupation}
                        onChange={(event) => setForm({ ...form, occupation: event.target.value })}
                      />
                    </label>

                    <label className="corr-field corr-col-span-2">
                      <span>Residential Address</span>
                      <textarea
                        rows={3}
                        placeholder="Enter your current residential address"
                        value={form.residentialAddress}
                        onChange={(event) => setForm({ ...form, residentialAddress: event.target.value })}
                      />
                    </label>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setIsEditing(false);
                        syncForm(profile);
                      }}
                      className="overview-refresh-btn"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="overview-quick-link primary"
                    >
                      <Save size={15} /> {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              ) : (
                <section className="overview-panel">
                  <div className="overview-panel-head">
                    <div>
                      <h3>Account &amp; Personal Information</h3>
                      <p>Your active NPAE administrator account record</p>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: 20,
                      padding: 24,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 12 }}>
                      <User size={18} color="#003366" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>FULL NAME</div>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{profile.fullName || 'Not provided'}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 12 }}>
                      <Mail size={18} color="#003366" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>EMAIL ADDRESS</div>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{profile.email}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 12 }}>
                      <Phone size={18} color="#003366" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>PHONE NUMBER</div>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{profile.phoneNumber || 'Not provided'}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 12 }}>
                      <Briefcase size={18} color="#003366" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>OCCUPATION</div>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{profile.occupation || 'Not provided'}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 12 }}>
                      <MapPin size={18} color="#003366" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>RESIDENTIAL ADDRESS</div>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{profile.residentialAddress || 'Not provided'}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 12 }}>
                      <CheckCircle2 size={18} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>ASSIGNED BASE</div>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>
                          {profile.stateBaseName || profile.stateBaseCode || 'National Base'}
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </main>

      {showIDCard && profile?.identityNumber && profile?.passportPhoto && (
        <div className="modal-overlay" onClick={() => setShowIDCard(false)}>
          <div className="modal-content" style={{ maxWidth: 500 }} onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              onClick={() => setShowIDCard(false)}
              aria-label="Close ID Card"
            >
              ×
            </button>
            <h2 style={{ color: '#003366', textAlign: 'center', marginBottom: 20 }}>Your NPAE ID Card</h2>
            <IDCard
              memberType={memberType}
              fullName={profile.fullName}
              identityNumber={profile.identityNumber}
              passportPhoto={profile.passportPhoto}
              chapterCode={profile.stateBaseCode || 'NAT'}
              schoolOrOrg={profile.schoolAttended || profile.organization || 'NPAE'}
            />
          </div>
        </div>
      )}
    </div>
  );
}
