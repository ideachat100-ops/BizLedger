import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  Bell,
  CheckCircle2,
  XCircle,
  Clock,
  Users,
  Sparkles,
  LogOut,
  ExternalLink,
  Image as ImageIcon,
  X,
  User,
  Lock,
  RefreshCw
} from 'lucide-react';
import { formatMoney } from '../i18n';

const ADMIN_TOKEN_KEY = 'bizledger_admin_token';

async function adminFetch(path, options = {}) {
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };
  const res = await fetch(path, {
    ...options,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Admin request failed');
  }
  return data;
}

function playNotificationBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Browser autoplay policy may block audio before interaction
  }
}

export default function AdminPortal() {
  const [admin, setAdmin] = useState(null);
  const [booting, setBooting] = useState(true);

  // Login form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  // Dashboard data
  const [stats, setStats] = useState({
    pendingCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
    totalUsers: 0,
    activeSubs: 0
  });
  const [payments, setPayments] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [viewingSlip, setViewingSlip] = useState(null);
  const [actionBusyId, setActionBusyId] = useState(null);

  // Live Notifications
  const [sseConnected, setSseConnected] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const knownPendingIdsRef = useRef(new Set());
  const initializedRef = useRef(false);

  const loadOverview = useCallback(async () => {
    try {
      const data = await adminFetch('/api/admin/overview');
      setStats(data.stats);
      const list = data.payments || [];
      setPayments(list);

      const pendingList = list.filter((p) => p.status === 'pending');
      if (initializedRef.current) {
        for (const p of pendingList) {
          if (!knownPendingIdsRef.current.has(p.id)) {
            playNotificationBeep();
            setToast({
              id: p.id,
              business_name: p.business_name,
              full_name: p.full_name,
              plan_label: p.plan_label,
              amount: p.amount,
              payment: p
            });
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            toastTimerRef.current = setTimeout(() => setToast(null), 8000);
          }
        }
      }
      knownPendingIdsRef.current = new Set(pendingList.map((p) => p.id));
      initializedRef.current = true;
    } catch (err) {
      console.error(err);
    }
  }, []);

  // Restore admin session
  useEffect(() => {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY);
    if (!token) {
      setBooting(false);
      return;
    }
    adminFetch('/api/admin/me')
      .then((data) => {
        setAdmin(data.admin);
        return loadOverview();
      })
      .catch(() => {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        setAdmin(null);
      })
      .finally(() => setBooting(false));
  }, [loadOverview]);

  // Connect to Real-Time Admin Notifications Stream (SSE)
  useEffect(() => {
    if (!admin) return;
    const token = localStorage.getItem(ADMIN_TOKEN_KEY);
    if (!token) return;

    const es = new EventSource(`/api/admin/notifications/stream?token=${encodeURIComponent(token)}`);

    es.addEventListener('connected', () => {
      setSseConnected(true);
    });

    es.addEventListener('new_payment', (e) => {
      try {
        const payload = JSON.parse(e.data);
        playNotificationBeep();
        setNotifications((prev) => [{ ...payload, read: false }, ...prev.slice(0, 19)]);
        setToast(payload);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setToast(null), 8000);
        loadOverview();
      } catch {
        // ignore
      }
    });

    es.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [admin, loadOverview]);

  // Polling fallback (for serverless hosts like Vercel where SSE cannot stay open)
  useEffect(() => {
    if (!admin) return;
    const interval = setInterval(() => {
      loadOverview();
    }, 5000);
    return () => clearInterval(interval);
  }, [admin, loadOverview]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const data = await adminFetch('/api/admin/login', {
        method: 'POST',
        body: { username, password }
      });
      localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
      setAdmin(data.admin);
      await loadOverview();
    } catch (err) {
      setLoginError(err.message || 'Invalid credentials');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdmin(null);
    setPayments([]);
  };

  const handleApprove = async (paymentId) => {
    setActionBusyId(paymentId);
    try {
      await adminFetch(`/api/admin/payments/${paymentId}/approve`, {
        method: 'POST',
        body: { adminNote: 'Verified and approved by Admin.' }
      });
      setViewingSlip(null);
      await loadOverview();
    } catch (err) {
      alert(err.message);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleReject = async (paymentId) => {
    const reason = window.prompt(
      'Enter rejection reason (shown to the user):',
      'Payment slip could not be verified. Please upload a clearer slip.'
    );
    if (reason === null) return;
    setActionBusyId(paymentId);
    try {
      await adminFetch(`/api/admin/payments/${paymentId}/reject`, {
        method: 'POST',
        body: { adminNote: reason }
      });
      setViewingSlip(null);
      await loadOverview();
    } catch (err) {
      alert(err.message);
    } finally {
      setActionBusyId(null);
    }
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300 text-sm">
        Loading Admin Portal...
      </div>
    );
  }

  // ADMIN LOGIN SCREEN
  if (!admin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-8 animate-fade-in">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-600/30">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-center text-slate-900">BizLedger Admin</h1>
          <p className="text-xs text-center text-slate-500 mt-1 mb-6">
            Sign in to review and approve subscription payments
          </p>

          {loginError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Username</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter admin username"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
            >
              {loginBusy ? 'Signing in...' : 'Sign In to Admin Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredPayments = payments.filter((p) => (filter === 'all' ? true : p.status === filter));

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Live Toast Notification Popup */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm w-full bg-slate-900 text-white rounded-2xl shadow-2xl border border-indigo-500/40 p-4 animate-fade-in">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5 text-white animate-bounce" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                New Payment Slip Received!
              </p>
              <p className="text-sm font-bold text-white truncate mt-0.5">{toast.business_name}</p>
              <p className="text-xs text-slate-300 mt-0.5">
                {toast.plan_label} • {formatMoney(toast.amount, 'Rs.')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter('pending');
                  if (toast.payment) setViewingSlip(toast.payment);
                  setToast(null);
                }}
                className="mt-2.5 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold cursor-pointer"
              >
                Review &amp; Approve Now
              </button>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900">BizLedger Admin Portal</h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Signed in as <strong>{admin.username}</strong></span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      sseConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  {sseConnected ? 'Live Notifications Active' : 'Connecting...'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadOverview}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifDropdown(!showNotifDropdown);
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                }}
                className="relative p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                title="Payment Notifications"
              >
                <Bell className="w-4 h-4" />
                {stats.pendingCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center shadow-xs">
                    {stats.pendingCount}
                  </span>
                )}
              </button>

              {showNotifDropdown && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                    <span className="text-xs font-bold text-slate-800">
                      Approval Notifications ({stats.pendingCount} pending)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotifDropdown(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {payments.filter((p) => p.status === 'pending').length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        No pending payment approvals.
                      </div>
                    ) : (
                      payments
                        .filter((p) => p.status === 'pending')
                        .map((p) => (
                          <div
                            key={p.id}
                            onClick={() => {
                              setViewingSlip(p);
                              setShowNotifDropdown(false);
                            }}
                            className="p-3.5 hover:bg-indigo-50/50 cursor-pointer transition"
                          >
                            <p className="text-xs font-bold text-slate-900">{p.business_name}</p>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              {p.plan_label} • {formatMoney(p.amount, 'Rs.')}
                            </p>
                            <p className="text-[10px] text-indigo-600 font-semibold mt-1">
                              Click to review slip &amp; approve →
                            </p>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-slate-700 hover:text-rose-600 text-xs font-semibold transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Admin Body */}
      <main className="max-w-7xl mx-auto p-4 sm:p-8 space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-amber-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Pending Approvals
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-amber-600">{stats.pendingCount}</div>
            <p className="text-xs text-slate-500 mt-1">Awaiting slip verification</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Approved Payments
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-emerald-600">{stats.approvedCount}</div>
            <p className="text-xs text-slate-500 mt-1">Verified subscriptions</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Subscriptions
              </span>
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-indigo-600">{stats.activeSubs}</div>
            <p className="text-xs text-slate-500 mt-1">Currently active businesses</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Businesses
              </span>
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-slate-900">{stats.totalUsers}</div>
            <p className="text-xs text-slate-500 mt-1">Registered accounts</p>
          </div>
        </div>

        {/* Payments Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Subscription Payment Slips</h2>
              <p className="text-xs text-slate-500">
                Inspect uploaded slips and approve to activate user accounts immediately.
              </p>
            </div>

            <div className="inline-flex bg-slate-200/70 p-1 rounded-xl text-xs font-semibold">
              {[
                { id: 'pending', label: `Pending (${stats.pendingCount})` },
                { id: 'approved', label: `Approved (${stats.approvedCount})` },
                { id: 'rejected', label: `Rejected (${stats.rejectedCount})` },
                { id: 'all', label: 'All' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id)}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    filter === t.id
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <div className="p-14 text-center text-sm text-slate-400">
              No payment requests in this category.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredPayments.map((p) => (
                <div
                  key={p.id}
                  className="p-5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <button
                      type="button"
                      onClick={() => setViewingSlip(p)}
                      className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center hover:ring-2 hover:ring-indigo-500/40 transition cursor-pointer"
                      title="Click to inspect payment slip"
                    >
                      {p.slip_url.endsWith('.pdf') ? (
                        <ImageIcon className="w-6 h-6 text-indigo-600" />
                      ) : (
                        <img
                          src={p.slip_url}
                          alt="Payment slip"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </button>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold text-slate-900">{p.business_name}</h3>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-bold">
                          {p.plan_label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                            p.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : p.status === 'rejected'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 mt-1">
                        {p.full_name} ({p.email}) • {p.business_category}
                      </p>

                      <p className="text-xs text-slate-500 mt-1">
                        Amount: <strong className="text-slate-800">{formatMoney(p.amount, 'Rs.')}</strong> •
                        Submitted: {p.created_at}
                        {p.notes && <> • Ref: {p.notes}</>}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewingSlip(p)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      View Slip
                    </button>

                    {p.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={actionBusyId === p.id}
                          onClick={() => handleApprove(p.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {actionBusyId === p.id ? 'Approving...' : 'Approve'}
                        </button>

                        <button
                          type="button"
                          disabled={actionBusyId === p.id}
                          onClick={() => handleReject(p.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Slip Viewer & Approval Lightbox Modal */}
      {viewingSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {viewingSlip.business_name} — {viewingSlip.plan_label}
                </h3>
                <p className="text-xs text-slate-500">
                  {viewingSlip.full_name} ({viewingSlip.email}) • {formatMoney(viewingSlip.amount, 'Rs.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingSlip(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {viewingSlip.notes && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <strong>User Reference Note:</strong> {viewingSlip.notes}
                </div>
              )}

              {viewingSlip.slip_url.endsWith('.pdf') ? (
                <a
                  href={viewingSlip.slip_url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 p-8 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold text-sm"
                >
                  <ExternalLink className="w-4 h-4" /> Open Uploaded PDF Slip
                </a>
              ) : (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={viewingSlip.slip_url}
                    alt="Uploaded Payment Slip"
                    className="w-full max-h-[420px] object-contain"
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <a
                  href={viewingSlip.slip_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open full resolution
                </a>

                {viewingSlip.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionBusyId === viewingSlip.id}
                      onClick={() => handleReject(viewingSlip.id)}
                      className="px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={actionBusyId === viewingSlip.id}
                      onClick={() => handleApprove(viewingSlip.id)}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Approve &amp; Activate
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
