import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  Shield,
  Building2,
  Smartphone,
  CheckCircle2,
  Check,
  Copy,
  Lock,
  Upload,
  Wifi,
  Globe,
  Clock,
  XCircle,
  ExternalLink,
  RefreshCw,
  FileText
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiFetch } from '../api';
import { BUSINESS_CATEGORIES, formatMoney } from '../i18n';

const PLANS = [
  {
    id: '3m',
    label: '3 Months',
    subtitle: 'Quarterly Plan',
    price: 6000,
    badge: null,
    perMonth: 'Rs. 2,000 / mo'
  },
  {
    id: '6m',
    label: '6 Months',
    subtitle: 'Half-Year Plan',
    price: 11000,
    badge: 'Popular',
    perMonth: 'Rs. 1,833 / mo'
  },
  {
    id: '1y',
    label: '1 Year',
    subtitle: 'Annual Plan',
    price: 20000,
    badge: 'Best Value',
    perMonth: 'Rs. 1,667 / mo'
  }
];

export default function SettingsPage({
  user,
  onUserUpdated,
  initialTab = 'subscription'
}) {
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Subscription state (3m / 6m / 1y + Payment Slip upload)
  const [selectedPlan, setSelectedPlan] = useState('3m');
  const [slipFile, setSlipFile] = useState(null);
  const [slipPreview, setSlipPreview] = useState(null);
  const [paymentNotes, setPaymentNotes] = useState('');
  const [subBusy, setSubBusy] = useState(false);
  const [subFeedback, setSubFeedback] = useState({ type: '', text: '' });
  const [paymentHistory, setPaymentHistory] = useState([]);
  const [refreshingStatus, setRefreshingStatus] = useState(false);

  const loadPaymentHistory = useCallback(async () => {
    try {
      const data = await apiFetch('/api/auth/subscription/requests');
      setPaymentHistory(data.requests || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (tab === 'subscription') {
      loadPaymentHistory();
    }
  }, [tab, loadPaymentHistory]);

  const handleRefreshStatus = async () => {
    setRefreshingStatus(true);
    try {
      const [meData] = await Promise.all([apiFetch('/api/auth/me'), loadPaymentHistory()]);
      if (meData.user) onUserUpdated(meData.user);
    } catch {
      // ignore
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleSlipSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSlipFile(file);
    setSlipPreview(file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
  };

  const handleSubmitPaymentSlip = async (e) => {
    e.preventDefault();
    setSubFeedback({ type: '', text: '' });

    if (!slipFile) {
      setSubFeedback({ type: 'error', text: 'Please upload your payment slip image or PDF.' });
      return;
    }

    setSubBusy(true);
    try {
      const fd = new FormData();
      fd.append('planId', selectedPlan);
      fd.append('notes', paymentNotes.trim());
      fd.append('paymentSlip', slipFile);

      const data = await apiFetch('/api/auth/subscription/submit-payment', {
        method: 'POST',
        body: fd
      });

      if (data.user) onUserUpdated(data.user);
      setSlipFile(null);
      setSlipPreview(null);
      setPaymentNotes('');
      setSubFeedback({
        type: 'success',
        text: 'Payment slip submitted successfully! Our admin has been notified and will approve your subscription shortly.'
      });
      await loadPaymentHistory();
    } catch (err) {
      setSubFeedback({ type: 'error', text: err.message || 'Failed to submit payment slip.' });
    } finally {
      setSubBusy(false);
    }
  };

  // Profile state
  const [profileForm, setProfileForm] = useState({
    fullName: user.full_name || '',
    businessName: user.business_name || '',
    businessCategory: user.business_category || BUSINESS_CATEGORIES[0],
    businessPhone: user.business_phone || '',
    businessAddress: user.business_address || '',
    currency: user.currency || 'Rs.'
  });
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');

  // Password state
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });

  // QR Code / Mobile App URL state
  const [networkInfo, setNetworkInfo] = useState({
    currentUrl: window.location.origin,
    lanUrl: window.location.origin
  });
  const [useLanUrl, setUseLanUrl] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch('/api/system/network')
      .then((data) => {
        setNetworkInfo(data);
        const isLocalhost =
          window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        setUseLanUrl(isLocalhost && Boolean(data.lanUrl));
      })
      .catch(() => {});
  }, []);

  const qrUrl = useLanUrl ? networkInfo.lanUrl : window.location.origin;

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileBusy(true);
    setProfileMsg('');
    try {
      const data = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: profileForm
      });
      onUserUpdated(data.user);
      setProfileMsg('Business profile updated successfully!');
    } catch (err) {
      setProfileMsg(err.message);
    } finally {
      setProfileBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwMsg({ type: '', text: '' });
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwMsg({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setPwBusy(true);
    try {
      await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: {
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword
        }
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwMsg({ type: 'success', text: 'Password updated successfully!' });
    } catch (err) {
      setPwMsg({ type: 'error', text: err.message });
    } finally {
      setPwBusy(false);
    }
  };

  const handleCopyUrl = () => {
    navigator.clipboard?.writeText(qrUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const navItems = [
    { id: 'subscription', label: 'Subscription', icon: CreditCard },
    { id: 'profile', label: 'Business Profile', icon: Building2 },
    { id: 'security', label: 'Security & Password', icon: Shield },
    { id: 'mobile', label: 'Mobile App (QR Code)', icon: Smartphone }
  ];

  const isActiveSub = user.subscription_status === 'active';
  const latestReq = paymentHistory[0] || user.latest_payment_request;
  const hasPending = latestReq?.status === 'pending';

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Settings</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage your subscription plan, business profile, account password, and mobile app access.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Settings Vertical Nav */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-2 space-y-1 shadow-xs">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Settings Main Content */}
        <div className="lg:col-span-3 space-y-6">
          {/* 1. SUBSCRIPTION TAB */}
          {tab === 'subscription' && (
            <>
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-100">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Business Subscription</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Choose your subscription duration and upload your payment slip for admin approval.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-start">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${
                        isActiveSub
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : hasPending
                            ? 'bg-sky-50 text-sky-700 border border-sky-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isActiveSub
                            ? 'bg-emerald-500'
                            : hasPending
                              ? 'bg-sky-500 animate-pulse'
                              : 'bg-amber-500'
                        }`}
                      />
                      {isActiveSub
                        ? 'Active Plan'
                        : hasPending
                          ? 'Pending Approval'
                          : 'Inactive'}
                    </span>

                    <button
                      type="button"
                      onClick={handleRefreshStatus}
                      disabled={refreshingStatus}
                      className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition cursor-pointer"
                      title="Refresh subscription status"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Active Subscription Banner */}
                {isActiveSub && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-bold text-emerald-900">Your subscription is active!</p>
                      <p className="text-xs text-emerald-700 mt-0.5">
                        You have full access to create projects, add expenses with bill photos, and print sales bills.
                        {user.subscription_expires_at && (
                          <> Valid until <strong>{user.subscription_expires_at.slice(0, 10)}</strong>.</>
                        )}
                      </p>
                    </div>
                  </div>
                )}

                {/* Pending Approval Banner */}
                {hasPending && !isActiveSub && (
                  <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 flex items-start gap-3">
                    <Clock className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-bold text-sky-900">Payment Slip Under Review</p>
                      <p className="text-xs text-sky-700 mt-0.5">
                        Your <strong>{latestReq.plan_label}</strong> payment slip has been sent to the Admin. Once approved, your account will unlock automatically. Click the refresh icon above to check status.
                      </p>
                    </div>
                  </div>
                )}

                {/* Rejected Banner */}
                {latestReq?.status === 'rejected' && !isActiveSub && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-bold text-rose-900">Previous Payment Slip Rejected</p>
                      <p className="text-xs text-rose-700 mt-0.5">
                        {latestReq.admin_note || 'Please upload a clear, valid payment slip below.'}
                      </p>
                    </div>
                  </div>
                )}

                {subFeedback.text && (
                  <div
                    className={`p-3.5 rounded-xl text-sm font-medium border ${
                      subFeedback.type === 'error'
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {subFeedback.text}
                  </div>
                )}

                <form onSubmit={handleSubmitPaymentSlip} className="space-y-6">
                  {/* Step 1: Select Duration (3 Months, 6 Months, 1 Year) */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                      Step 1 — Select Subscription Duration
                    </label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {PLANS.map((plan) => {
                        const selected = selectedPlan === plan.id;
                        return (
                          <div
                            key={plan.id}
                            onClick={() => setSelectedPlan(plan.id)}
                            className={`rounded-2xl border-2 p-4 cursor-pointer transition relative ${
                              selected
                                ? 'border-indigo-600 bg-indigo-50/40 shadow-xs'
                                : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {plan.badge && (
                              <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider">
                                {plan.badge}
                              </span>
                            )}
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm font-bold text-slate-900">{plan.label}</span>
                              {selected && <CheckCircle2 className="w-4 h-4 text-indigo-600" />}
                            </div>
                            <p className="text-[11px] text-slate-500 mb-3">{plan.subtitle}</p>
                            <div className="text-xl font-extrabold text-slate-900">
                              {formatMoney(plan.price, 'Rs.')}
                            </div>
                            <p className="text-[11px] font-medium text-indigo-600 mt-1">
                              {plan.perMonth}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Upload Payment Slip */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Step 2 — Upload Payment Slip *
                    </label>
                    <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-2xl p-6 cursor-pointer bg-slate-50/70 transition">
                      {slipPreview ? (
                        <img
                          src={slipPreview}
                          alt="Payment slip preview"
                          className="max-h-48 rounded-xl object-contain mb-3 border border-slate-200"
                        />
                      ) : slipFile ? (
                        <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-2">
                          <FileText className="w-6 h-6" />
                        </div>
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-2">
                          <Upload className="w-6 h-6" />
                        </div>
                      )}
                      <span className="text-sm font-semibold text-slate-700">
                        {slipFile ? slipFile.name : 'Click to upload Bank / Transfer Payment Slip'}
                      </span>
                      <span className="text-xs text-slate-400 mt-1">
                        Supports JPG, PNG, WebP, or PDF (Max 10MB)
                      </span>
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleSlipSelect}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Optional Reference Note */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Transaction Reference / Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={paymentNotes}
                      onChange={(e) => setPaymentNotes(e.target.value)}
                      placeholder="e.g. Commercial Bank transfer ref #884920"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={subBusy}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-indigo-600/20 transition cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      {subBusy ? 'Submitting...' : 'Submit Payment Slip for Approval'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Submission History */}
              {paymentHistory.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
                  <h4 className="text-sm font-bold text-slate-900 mb-4">Payment Submission History</h4>
                  <div className="divide-y divide-slate-100">
                    {paymentHistory.map((item) => (
                      <div
                        key={item.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {item.plan_label}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                                item.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : item.status === 'rejected'
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {formatMoney(item.amount, 'Rs.')} • Submitted {item.created_at}
                            {item.admin_note ? ` • Note: ${item.admin_note}` : ''}
                          </p>
                        </div>
                        <a
                          href={item.slip_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> View Slip
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* 2. BUSINESS PROFILE TAB */}
          {tab === 'profile' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
              <h3 className="text-lg font-bold text-slate-900 mb-1">Business Profile</h3>
              <p className="text-xs text-slate-500 mb-5">
                These details appear automatically on all your printed customer sales bills.
              </p>

              {profileMsg && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
                  {profileMsg}
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Owner Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={profileForm.fullName}
                      onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Business Name
                    </label>
                    <input
                      type="text"
                      required
                      value={profileForm.businessName}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, businessName: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Business Category
                    </label>
                    <select
                      value={profileForm.businessCategory}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, businessCategory: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    >
                      {BUSINESS_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Currency Symbol
                    </label>
                    <select
                      value={profileForm.currency}
                      onChange={(e) => setProfileForm({ ...profileForm, currency: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    >
                      <option value="Rs.">Rs. (Sri Lankan Rupee)</option>
                      <option value="LKR">LKR</option>
                      <option value="$">$ (USD)</option>
                      <option value="€">€ (EUR)</option>
                      <option value="£">£ (GBP)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Business Phone (for Bills)
                    </label>
                    <input
                      type="text"
                      value={profileForm.businessPhone}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, businessPhone: e.target.value })
                      }
                      placeholder="07X XXX XXXX"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Business Address (for Bills)
                    </label>
                    <input
                      type="text"
                      value={profileForm.businessAddress}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, businessAddress: e.target.value })
                      }
                      placeholder="Harbor Road, Negombo"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={profileBusy}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
                >
                  {profileBusy ? 'Saving...' : 'Save Changes'}
                </button>
              </form>
            </div>
          )}

          {/* 3. CHANGE PASSWORD TAB */}
          {tab === 'security' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Change Password</h3>
                  <p className="text-xs text-slate-500">
                    Keep your business ledger secure with a strong password.
                  </p>
                </div>
              </div>

              {pwMsg.text && (
                <div
                  className={`mb-4 p-3 rounded-xl text-sm font-medium border ${
                    pwMsg.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  {pwMsg.text}
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Current Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    New Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Confirm New Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={pwForm.confirmPassword}
                    onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={pwBusy}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
                >
                  {pwBusy ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </div>
          )}

          {/* 4. MOBILE APP QR CODE TAB */}
          {tab === 'mobile' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
              <div className="flex flex-col md:flex-row gap-8 items-center">
                <div className="flex flex-col items-center p-6 rounded-2xl bg-gradient-to-b from-indigo-50 to-white border border-indigo-200/80 shrink-0">
                  <div className="p-4 bg-white rounded-2xl shadow-sm border border-slate-100">
                    <QRCodeSVG
                      value={qrUrl}
                      size={200}
                      level="H"
                      includeMargin={false}
                      fgColor="#0f172a"
                    />
                  </div>
                  <span className="mt-3 text-xs font-bold text-indigo-700">
                    Scan with Phone Camera
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono mt-1 max-w-[220px] truncate">
                    {qrUrl}
                  </span>
                </div>

                <div className="flex-1 space-y-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      Get BizLedger on Your Phone
                    </h3>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                      Scan this QR code with your phone camera to open BizLedger and install it directly as a full-screen mobile app on Android or iPhone.
                    </p>
                  </div>

                  {networkInfo.lanUrl && networkInfo.lanUrl !== window.location.origin && (
                    <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs">
                      <button
                        type="button"
                        onClick={() => setUseLanUrl(true)}
                        className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          useLanUrl ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        <Wifi className="w-3.5 h-3.5" /> Local Wi-Fi URL
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseLanUrl(false)}
                        className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          !useLanUrl ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5" /> Browser URL
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={qrUrl}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono text-slate-700"
                    />
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
                      <h4 className="text-xs font-bold text-slate-800 mb-1">Android (Chrome)</h4>
                      <p className="text-xs text-slate-500">
                        Scan QR → tap the &quot;Install App&quot; banner or Menu → &quot;Install app&quot;.
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
                      <h4 className="text-xs font-bold text-slate-800 mb-1">iPhone (Safari)</h4>
                      <p className="text-xs text-slate-500">
                        Open in Safari → tap Share (↑) → select &quot;Add to Home Screen&quot;.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
