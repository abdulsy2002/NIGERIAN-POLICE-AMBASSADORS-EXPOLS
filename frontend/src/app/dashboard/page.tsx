"use client";

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BadgeCheck,
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  GraduationCap,
  Headset,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  Save,
  ShieldCheck,
  Ticket,
  User,
  X,
} from 'lucide-react';
import {
  getCurrentUser,
  logoutUser,
  getUserBroadcasts,
  getUserReunions,
  updateCurrentUser,
} from '@/app/actions';
import IDCard from '@/components/IDCard';
import { getUploadError, MEMBER_IMAGE_TYPES } from '@/lib/upload-validation';

export default function UserDashboard() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [broadcasts, setBroadcasts] = useState<any[]>([]);
  const [broadcastsLoading, setBroadcastsLoading] = useState(true);
  const [reunions, setReunions] = useState<any[]>([]);
  const [reunionsLoading, setReunionsLoading] = useState(true);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState<any>({});
  const [updateMessage, setUpdateMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [showIDCard, setShowIDCard] = useState(false);
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void fetchUserData();
  }, []);

  const syncForm = (result: any) => {
    setProfileForm({
      fullName: result.fullName || '',
      email: result.email || '',
      phoneNumber: result.phoneNumber || '',
      residentialAddress: result.residentialAddress || '',
      schoolAttended: result.schoolAttended || '',
      stateBaseCode: result.stateBaseCode || '',
      occupation: result.occupation || '',
      passportPhoto: result.passportPhoto || '',
    });
  };

  const fetchUserData = async () => {
    const result = await getCurrentUser();
    if (result) {
      setUser(result);
      syncForm(result);
      await Promise.all([
        fetchBroadcasts(result.stateBaseCode),
        fetchReunions(result.email),
      ]);
    } else {
      router.push('/login');
    }
    setLoading(false);
  };

  const fetchReunions = async (email: string) => {
    setReunionsLoading(true);
    const result: any = await getUserReunions(email);
    if (result.success) {
      setReunions(result.data);
    }
    setReunionsLoading(false);
  };

  const fetchBroadcasts = async (stateBaseCode: string) => {
    setBroadcastsLoading(true);
    const result: any = await getUserBroadcasts(stateBaseCode);
    if (result.success) {
      setBroadcasts(result.data);
    }
    setBroadcastsLoading(false);
  };

  const handleLogout = async () => {
    await logoutUser();
    router.push('/login');
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdating(true);
    setUpdateMessage(null);

    const requestedChanges: Record<string, string> = {};
    if (profileForm.fullName.trim() !== (user.fullName || '').trim()) {
      requestedChanges.fullName = profileForm.fullName;
    }
    if (profileForm.email.trim().toLowerCase() !== (user.email || '').trim().toLowerCase()) {
      requestedChanges.email = profileForm.email;
    }
    if (user.userType === 'alumni' && profileForm.schoolAttended.trim() !== (user.schoolAttended || '').trim()) {
      requestedChanges.schoolAttended = profileForm.schoolAttended;
    }

    const res = await updateCurrentUser({
      phoneNumber: profileForm.phoneNumber,
      residentialAddress: profileForm.residentialAddress,
      occupation: profileForm.occupation,
      passportPhoto: profileForm.passportPhoto,
      requestedChanges,
    });
    if (res.success) {
      setUpdateMessage({ text: res.message || 'Profile saved successfully!', isError: false });
      setIsEditingProfile(false);
      await fetchUserData();
    } else {
      setUpdateMessage({ text: res.error || 'Unable to save profile changes.', isError: true });
    }
    setIsUpdating(false);
    setTimeout(() => setUpdateMessage(null), 5000);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const error = getUploadError(file, MEMBER_IMAGE_TYPES, 2 * 1024 * 1024, 'Passport photo');
      if (error) {
        setUpdateMessage({ text: error, isError: true });
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfileForm((current: any) => ({ ...current, passportPhoto: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', fontFamily: 'Poppins, sans-serif' }}>
        <div style={{ textAlign: 'center', color: '#475569' }}>
          <Clock size={36} style={{ margin: '0 auto 12px', color: '#003366' }} />
          <p style={{ fontSize: '1.05rem', fontWeight: 500 }}>Loading your member dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', padding: 20 }}>
        <div style={{ textAlign: 'center', background: '#ffffff', padding: 36, borderRadius: 14, border: '1px solid #e2e8f0', maxWidth: 420 }}>
          <h2 style={{ color: '#0f172a', marginBottom: 8 }}>Unable to load profile</h2>
          <p style={{ color: '#64748b', marginBottom: 20 }}>Please try again or sign in again.</p>
          <button
            onClick={() => void fetchUserData()}
            style={{ padding: '10px 20px', background: '#003366', color: '#ffffff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const isVerified = user.userType === 'alumni' ? user.isVerified : user.isApproved;
  const identityNumber = user.identityNumber;
  const paidReunions = reunions.filter((r) => r.paymentStatus === 'paid').length;
  const firstName = (user.fullName || 'Member').split(' ')[0];

  const cardStyle: React.CSSProperties = {
    background: '#ffffff',
    borderRadius: 14,
    border: '1px solid #e2e8f0',
    boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
    overflow: 'hidden',
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: 8,
    border: '1px solid #cbd5e1',
    marginTop: 5,
    fontSize: '0.9rem',
    fontFamily: 'inherit',
    color: '#0f172a',
    background: '#ffffff',
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', fontFamily: 'Poppins, sans-serif', paddingBottom: 48 }}>
      {/* Executive Navy Header */}
      <header style={{ background: 'linear-gradient(135deg, #00264d 0%, #003366 60%, #004e92 100%)', color: '#ffffff', borderBottom: '4px solid #f4b400' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '26px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {user.passportPhoto ? (
              <img
                src={user.passportPhoto}
                alt={user.fullName}
                style={{ width: 60, height: 60, borderRadius: '50%', objectFit: 'cover', border: '3px solid rgba(255,255,255,0.85)', flexShrink: 0 }}
              />
            ) : (
              <div style={{ width: 60, height: 60, borderRadius: '50%', background: 'rgba(255,255,255,0.16)', border: '2px solid rgba(255,255,255,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', fontWeight: 700, flexShrink: 0 }}>
                {firstName.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700 }}>Welcome back, {firstName}</h1>
                <span style={{ padding: '2px 10px', borderRadius: 999, background: 'rgba(244,180,0,0.2)', color: '#fde68a', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {user.userType}
                </span>
              </div>
              <p style={{ margin: '4px 0 0 0', opacity: 0.88, fontSize: '0.88rem' }}>
                {user.stateBaseName || user.stateBaseCode || 'National Base'} · EX-POLS Member Portal
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Link href="/reunion" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, background: 'rgba(255,255,255,0.14)', color: '#ffffff', fontSize: '0.84rem', fontWeight: 600, textDecoration: 'none' }}>
              <Ticket size={15} /> Reunion
            </Link>
            <Link href="/payment" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, background: 'rgba(255,255,255,0.14)', color: '#ffffff', fontSize: '0.84rem', fontWeight: 600, textDecoration: 'none' }}>
              <CreditCard size={15} /> Payments
            </Link>
            <Link href="/support" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, background: 'rgba(255,255,255,0.14)', color: '#ffffff', fontSize: '0.84rem', fontWeight: 600, textDecoration: 'none' }}>
              <Headset size={15} /> Support
            </Link>
            <button
              onClick={handleLogout}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', background: '#dc2626', color: '#ffffff', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: '0.84rem', fontWeight: 600, fontFamily: 'inherit' }}
            >
              <LogOut size={15} /> Logout
            </button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1200, margin: '28px auto 0', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* Pending Verification Banner */}
        {!isVerified && (
          <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', padding: '14px 18px', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
            <Clock size={22} style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ fontSize: '0.94rem' }}>Account Pending Verification</strong>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.86rem' }}>
                Your profile is currently under review by our admin team. You will receive an email once approved.
              </p>
            </div>
          </div>
        )}

        {/* Alert Message */}
        {updateMessage && (
          <div
            role={updateMessage.isError ? 'alert' : 'status'}
            style={{
              padding: '12px 16px',
              borderRadius: 10,
              background: updateMessage.isError ? '#fef2f2' : '#ecfdf5',
              border: `1px solid ${updateMessage.isError ? '#fecaca' : '#a7f3d0'}`,
              color: updateMessage.isError ? '#991b1b' : '#065f46',
              fontSize: '0.9rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>{updateMessage.text}</span>
            <button onClick={() => setUpdateMessage(null)} style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex' }}>
              <X size={16} />
            </button>
          </div>
        )}

        {/* KPI Summary Strip */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <div style={{ ...cardStyle, borderTop: '3px solid #003366', padding: '18px 20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Membership</span>
              <ShieldCheck size={18} color="#003366" />
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: isVerified ? '#065f46' : '#92400e' }}>
              {isVerified ? 'Verified' : 'Pending'}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>
              Account status: {user.memberStatus || 'ACTIVE'}
            </div>
          </div>

          <div style={{ ...cardStyle, borderTop: '3px solid #059669', padding: '18px 20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Official ID</span>
              <BadgeCheck size={18} color="#059669" />
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a', fontFamily: 'monospace' }}>
              {identityNumber || 'Pending'}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>
              {user.stateBaseCode || 'NAT'} Chapter
            </div>
          </div>

          <div style={{ ...cardStyle, borderTop: '3px solid #d97706', padding: '18px 20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Reunions</span>
              <Ticket size={18} color="#d97706" />
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#0f172a' }}>{reunions.length}</div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>
              {paidReunions} paid registration{paidReunions === 1 ? '' : 's'}
            </div>
          </div>

          <div style={{ ...cardStyle, borderTop: '3px solid #4338ca', padding: '18px 20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Announcements</span>
              <Megaphone size={18} color="#4338ca" />
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#0f172a' }}>{broadcasts.length}</div>
            <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>
              Updates for your chapter
            </div>
          </div>
        </section>

        {/* Main Grid: Profile + Identity */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 22, alignItems: 'start' }}>
          {/* Profile Card */}
          <div style={cardStyle}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: '#0f172a' }}>My Profile</h2>
                <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>Personal contact and account details</p>
              </div>
              {!isEditingProfile && (
                <button
                  onClick={() => {
                    syncForm(user);
                    setIsEditingProfile(true);
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px', background: '#003366', color: '#ffffff', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600, fontFamily: 'inherit' }}
                >
                  <Edit3 size={14} /> Edit Profile
                </button>
              )}
            </div>

            <div style={{ padding: 22 }}>
              {isEditingProfile ? (
                <form onSubmit={handleProfileUpdate} style={{ display: 'grid', gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 4 }}>
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" ref={fileInputRef} onChange={handlePhotoUpload} style={{ display: 'none' }} />
                    <div onClick={() => fileInputRef.current?.click()} style={{ cursor: 'pointer', position: 'relative', flexShrink: 0 }}>
                      {profileForm.passportPhoto ? (
                        <img src={profileForm.passportPhoto} alt="Passport" style={{ width: 84, height: 84, borderRadius: '50%', objectFit: 'cover', border: '3px solid #003366' }} />
                      ) : (
                        <div style={{ width: 84, height: 84, borderRadius: '50%', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                          <User size={30} />
                        </div>
                      )}
                      <div style={{ position: 'absolute', bottom: 0, right: 0, background: '#003366', color: '#ffffff', borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #ffffff' }}>
                        <Camera size={14} />
                      </div>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                      <strong style={{ color: '#0f172a', display: 'block', marginBottom: 2 }}>Passport Photo</strong>
                      Click the avatar to upload a new JPEG, PNG, or WebP photo (max 2 MB).
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.82rem', color: '#334155', fontWeight: 600 }}>Phone Number (Instant)</label>
                    <input type="text" value={profileForm.phoneNumber} onChange={(e) => setProfileForm({ ...profileForm, phoneNumber: e.target.value })} style={inputStyle} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.82rem', color: '#334155', fontWeight: 600 }}>Residential Address (Instant)</label>
                    <input type="text" value={profileForm.residentialAddress} onChange={(e) => setProfileForm({ ...profileForm, residentialAddress: e.target.value })} style={inputStyle} />
                  </div>
                  {user.userType === 'ambassador' && (
                    <div>
                      <label style={{ fontSize: '0.82rem', color: '#334155', fontWeight: 600 }}>Occupation (Instant)</label>
                      <input type="text" value={profileForm.occupation} onChange={(e) => setProfileForm({ ...profileForm, occupation: e.target.value })} style={inputStyle} />
                    </div>
                  )}

                  <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: 12, marginTop: 4 }}>
                    <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '0 0 12px 0' }}>
                      Changes below require administrator approval before updating your record.
                    </p>
                    <div style={{ display: 'grid', gap: 12 }}>
                      <div>
                        <label style={{ fontSize: '0.82rem', color: '#334155', fontWeight: 600 }}>Full Name</label>
                        <input type="text" value={profileForm.fullName} onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })} style={inputStyle} />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.82rem', color: '#334155', fontWeight: 600 }}>Email Address</label>
                        <input type="email" value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} style={inputStyle} />
                      </div>
                      {user.userType === 'alumni' && (
                        <div>
                          <label style={{ fontSize: '0.82rem', color: '#334155', fontWeight: 600 }}>School Attended</label>
                          <input type="text" value={profileForm.schoolAttended} onChange={(e) => setProfileForm({ ...profileForm, schoolAttended: e.target.value })} style={inputStyle} />
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingProfile(false);
                        syncForm(user);
                      }}
                      style={{ flex: 1, padding: '10px', background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontFamily: 'inherit' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isUpdating}
                      style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px', background: '#003366', color: '#ffffff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontFamily: 'inherit', opacity: isUpdating ? 0.7 : 1 }}
                    >
                      <Save size={15} /> {isUpdating ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ display: 'grid', gap: 14 }}>
                  {[
                    { icon: <User size={16} color="#003366" />, label: 'Full Name', value: user.fullName },
                    { icon: <Mail size={16} color="#003366" />, label: 'Email Address', value: user.email },
                    { icon: <Phone size={16} color="#003366" />, label: 'Phone Number', value: user.phoneNumber || 'Not provided' },
                    { icon: <MapPin size={16} color="#003366" />, label: 'Residential Address', value: user.residentialAddress || 'Not provided' },
                    ...(user.userType === 'alumni'
                      ? [{ icon: <GraduationCap size={16} color="#003366" />, label: 'School Attended', value: user.schoolAttended || 'Not provided' }]
                      : [{ icon: <Briefcase size={16} color="#003366" />, label: 'Occupation', value: user.occupation || 'Not provided' }]),
                  ].map((item) => (
                    <div key={item.label} style={{ display: 'flex', gap: 12, padding: '10px 12px', borderRadius: 10, background: '#f8fafc', border: '1px solid #f1f5f9' }}>
                      <div style={{ marginTop: 2, flexShrink: 0 }}>{item.icon}</div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{item.label}</div>
                        <div style={{ fontSize: '0.92rem', fontWeight: 600, color: '#0f172a', marginTop: 2, wordBreak: 'break-word' }}>{item.value}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Identity Card Section */}
          <div style={cardStyle}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: '#0f172a' }}>Identity &amp; Membership</h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>Your official EX-POLS digital identity</p>
            </div>

            <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
              {identityNumber ? (
                <div style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)', border: '1px solid #bfdbfe', borderRadius: 12, padding: 22, textAlign: 'center' }}>
                  <p style={{ margin: 0, color: '#1d4ed8', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Official Identity Number
                  </p>
                  <p style={{ margin: '8px 0 0 0', color: '#003366', fontSize: '1.5rem', fontWeight: 800, fontFamily: 'monospace', letterSpacing: '0.04em' }}>
                    {identityNumber}
                  </p>
                </div>
              ) : (
                <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 12, padding: 22, textAlign: 'center', color: '#64748b' }}>
                  <p style={{ margin: 0, fontWeight: 600, color: '#334155' }}>Identity Number Pending</p>
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem' }}>
                    Your ID number will be issued automatically once an administrator approves your account.
                  </p>
                </div>
              )}

              <div style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: '#f8fafc', borderRadius: 10, border: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: '0.86rem', fontWeight: 600, color: '#334155' }}>Verification Status</span>
                  <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 700, background: isVerified ? '#dcfce7' : '#fef3c7', color: isVerified ? '#166534' : '#92400e', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {isVerified ? <><CheckCircle2 size={12} /> Verified</> : <><Clock size={12} /> Pending</>}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: '#f8fafc', borderRadius: 10, border: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: '0.86rem', fontWeight: 600, color: '#334155' }}>Account Status</span>
                  <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 700, background: user.memberStatus === 'ACTIVE' ? '#dcfce7' : '#fef3c7', color: user.memberStatus === 'ACTIVE' ? '#166534' : '#92400e' }}>
                    {user.memberStatus || 'ACTIVE'}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', background: '#f8fafc', borderRadius: 10, border: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: '0.86rem', fontWeight: 600, color: '#334155' }}>Assigned Chapter</span>
                  <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#003366' }}>
                    {user.stateBaseName || user.stateBaseCode || 'National Base'}
                  </span>
                </div>
              </div>

              {identityNumber && user.passportPhoto && (
                <button
                  onClick={() => setShowIDCard(true)}
                  style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '11px 16px', background: '#003366', color: '#ffffff', border: 'none', borderRadius: 9, cursor: 'pointer', fontSize: '0.88rem', fontWeight: 600, fontFamily: 'inherit', marginTop: 4 }}
                >
                  <CreditCard size={16} /> View Digital ID Card
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Reunion Registrations */}
        <section style={cardStyle}>
          <div style={{ padding: '18px 22px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: '#0f172a' }}>My Reunion Registrations</h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>Event registrations and payment confirmation</p>
            </div>
            <Link href="/reunion" style={{ fontSize: '0.84rem', fontWeight: 600, color: '#003366', textDecoration: 'none' }}>
              Register for Reunion →
            </Link>
          </div>

          <div style={{ padding: 22 }}>
            {reunionsLoading ? (
              <p style={{ textAlign: 'center', color: '#64748b', margin: '12px 0' }}>Loading registrations...</p>
            ) : reunions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px 16px', color: '#64748b', background: '#f8fafc', borderRadius: 10, border: '1px dashed #cbd5e1' }}>
                <Ticket size={28} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                <p style={{ margin: 0, fontWeight: 600, color: '#334155' }}>No reunion registrations yet</p>
                <Link href="/reunion" style={{ display: 'inline-block', marginTop: 8, color: '#003366', fontWeight: 600, fontSize: '0.88rem' }}>
                  Register Now →
                </Link>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {reunions.map((reg) => (
                  <div
                    key={reg.id ?? reg._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                      border: '1px solid #e2e8f0',
                      borderRadius: 10,
                      padding: '16px 18px',
                      background: '#ffffff',
                    }}
                  >
                    <div>
                      <h3 style={{ margin: 0, color: '#0f172a', fontSize: '0.98rem', fontWeight: 700 }}>{reg.attendanceType}</h3>
                      <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Calendar size={13} /> Registered {new Date(reg.createdAt).toLocaleDateString('en-NG')}
                      </p>
                      {reg.paymentReference && (
                        <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.8rem', fontFamily: 'monospace' }}>
                          Ref: {reg.paymentReference}
                        </p>
                      )}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ display: 'inline-block', padding: '4px 12px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 700, background: reg.paymentStatus === 'paid' ? '#dcfce7' : '#fef3c7', color: reg.paymentStatus === 'paid' ? '#166534' : '#92400e' }}>
                        {reg.paymentStatus === 'paid' ? 'PAID' : 'PENDING'}
                      </span>
                      {reg.amountPaid && (
                        <p style={{ margin: '6px 0 0 0', fontWeight: 700, color: '#0f172a', fontSize: '0.95rem' }}>
                          ₦{Number(reg.amountPaid).toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Announcements */}
        <section style={cardStyle}>
          <div style={{ padding: '18px 22px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: '#0f172a' }}>Announcements &amp; Updates</h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>Official broadcasts from EX-POLS leadership</p>
            </div>
            <span style={{ background: '#dbeafe', color: '#1e40af', padding: '4px 10px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 700 }}>
              {broadcasts.length}
            </span>
          </div>

          <div style={{ padding: 22 }}>
            {broadcastsLoading ? (
              <p style={{ textAlign: 'center', color: '#64748b', margin: '12px 0' }}>Loading announcements...</p>
            ) : broadcasts.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 16px', color: '#64748b', background: '#f8fafc', borderRadius: 10, border: '1px dashed #cbd5e1' }}>
                <Megaphone size={28} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                <p style={{ margin: 0, fontWeight: 600, color: '#334155' }}>No announcements yet</p>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem' }}>Check back later for updates from the admin team.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {broadcasts.map((broadcast) => (
                  <article
                    key={broadcast.id ?? broadcast._id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderLeft: '4px solid #003366',
                      borderRadius: 10,
                      padding: '18px 20px',
                      background: '#ffffff',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
                      <h3 style={{ margin: 0, color: '#0f172a', fontSize: '1.02rem', fontWeight: 700, flex: 1 }}>
                        {broadcast.subject}
                      </h3>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ padding: '3px 10px', background: '#eff6ff', color: '#1e40af', borderRadius: 999, fontSize: '0.74rem', fontWeight: 600 }}>
                          {broadcast.sentTo}
                        </span>
                        <span style={{ padding: '3px 10px', background: '#f1f5f9', color: '#475569', borderRadius: 999, fontSize: '0.74rem', fontWeight: 600 }}>
                          {new Date(broadcast.createdAt).toLocaleDateString('en-NG', { year: 'numeric', month: 'short', day: 'numeric' })}
                        </span>
                      </div>
                    </div>

                    <div style={{ color: '#334155', lineHeight: 1.65, whiteSpace: 'pre-wrap', fontSize: '0.92rem' }}>
                      {broadcast.message}
                    </div>

                    <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9', fontSize: '0.78rem', color: '#64748b' }}>
                      Sent by <strong>{broadcast.sentBy}</strong> · {new Date(broadcast.createdAt).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Digital ID Card Modal */}
      {showIDCard && identityNumber && user.passportPhoto && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 20 }}
          onClick={() => setShowIDCard(false)}
        >
          <div
            style={{ background: '#ffffff', borderRadius: 14, padding: 28, maxWidth: 500, width: '100%', position: 'relative' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowIDCard(false)}
              aria-label="Close ID Card"
              style={{ position: 'absolute', top: 14, right: 14, width: 34, height: 34, borderRadius: '50%', border: 'none', background: '#f1f5f9', color: '#475569', fontSize: '1.2rem', cursor: 'pointer' }}
            >
              ×
            </button>
            <h2 style={{ color: '#003366', textAlign: 'center', margin: '0 0 18px 0', fontSize: '1.2rem' }}>Your NPAE ID Card</h2>
            <IDCard
              memberType={user.userType === 'ambassador' ? 'ambassador' : 'alumni'}
              fullName={user.fullName}
              identityNumber={identityNumber}
              passportPhoto={user.passportPhoto}
              chapterCode={user.stateBaseCode || 'NAT'}
              schoolOrOrg={user.userType === 'alumni' ? user.schoolAttended : user.organization}
            />
          </div>
        </div>
      )}
    </div>
  );
}
