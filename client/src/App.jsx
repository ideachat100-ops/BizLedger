import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  CheckCircle2,
  Settings,
  LogOut,
  TrendingUp,
  Download,
  Menu,
  X
} from 'lucide-react';
import { apiFetch, getToken, setToken } from './api';
import AuthScreen from './components/AuthScreen';
import Dashboard from './components/Dashboard';
import ProjectDetail from './components/ProjectDetail';
import SettingsPage from './components/SettingsPage';
import SubscriptionPromptModal from './components/SubscriptionPromptModal';

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);

  const [view, setView] = useState('dashboard'); // 'dashboard' | 'finished' | 'project' | 'settings'
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [settingsTab, setSettingsTab] = useState('subscription');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [projects, setProjects] = useState([]);
  const [summary, setSummary] = useState({
    total_projects: 0,
    active_projects: 0,
    finished_projects: 0,
    total_expenses: 0,
    total_sales: 0,
    total_profit: 0
  });

  const [showSubPrompt, setShowSubPrompt] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);

  // Listen for PWA install prompt on mobile/desktop
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const loadProjects = useCallback(async () => {
    try {
      const data = await apiFetch('/api/projects');
      setProjects(data.projects || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      console.error('Load projects failed:', err);
    }
  }, []);

  // Restore session on mount & refresh status on window focus
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }

    apiFetch('/api/auth/me')
      .then((data) => {
        setUser(data.user);
        return loadProjects();
      })
      .catch(() => {
        setToken(null);
        setUser(null);
      })
      .finally(() => setBooting(false));

    const onFocus = () => {
      if (!getToken()) return;
      apiFetch('/api/auth/me')
        .then((data) => {
          if (data.user) setUser(data.user);
        })
        .catch(() => {});
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadProjects]);

  const handleAuthSuccess = async (authedUser) => {
    setUser(authedUser);
    setView('dashboard');
    await loadProjects();
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setProjects([]);
    setSelectedProjectId(null);
    setView('dashboard');
  };

  const handleSelectProject = (id) => {
    setSelectedProjectId(id);
    setView('project');
    setMobileMenuOpen(false);
  };

  const handleGoToSubscription = () => {
    setShowSubPrompt(false);
    setSettingsTab('subscription');
    setView('settings');
  };

  const handleInstallPwa = async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-500 flex items-center justify-center shadow-lg animate-pulse">
            <TrendingUp className="w-6 h-6 text-white" />
          </div>
          <p className="text-xs font-medium text-slate-500">Loading BizLedger...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthSuccess={handleAuthSuccess} />;
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'finished', label: 'Finished Projects', icon: CheckCircle2 },
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  const isActiveSub = user.subscription_status === 'active';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="p-5 flex items-center gap-3 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0">
            <TrendingUp className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-slate-900 truncate">
              {user.business_name}
            </h1>
            <p className="text-[11px] font-medium text-slate-500 truncate">
              {user.business_category}
            </p>
          </div>
        </div>

        <nav className="flex-1 p-3.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              view === item.id || (view === 'project' && item.id === 'dashboard');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setSelectedProjectId(null);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.id === 'finished' && summary.finished_projects > 0 && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">
                    {summary.finished_projects}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Subscription Status Pill & Bottom Actions */}
        <div className="p-4 border-t border-slate-100 space-y-3">
          <button
            type="button"
            onClick={() => {
              setSettingsTab('subscription');
              setView('settings');
            }}
            className={`w-full p-3 rounded-xl border text-left transition cursor-pointer ${
              isActiveSub
                ? 'bg-emerald-50/70 border-emerald-200 hover:bg-emerald-50'
                : 'bg-amber-50/80 border-amber-200 hover:bg-amber-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Subscription
              </span>
              <span
                className={`w-2 h-2 rounded-full ${
                  isActiveSub ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </div>
            <p
              className={`text-xs font-bold mt-0.5 ${
                isActiveSub ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isActiveSub ? 'Active Plan' : 'Inactive'}
            </p>
          </button>

          {deferredInstallPrompt && (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Install Mobile App
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2 px-3 rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-slate-600 hover:text-rose-600 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-sky-500 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold text-slate-900 truncate">
              {user.business_name}
            </h1>
            <p className="text-[10px] text-slate-500 truncate">{user.business_category}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 rounded-lg border border-slate-200 text-slate-600"
        >
          {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </header>

      {/* Mobile Dropdown Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1.5 animate-fade-in">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setSelectedProjectId(null);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold ${
                  view === item.id ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
          {deferredInstallPrompt && (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-indigo-600 bg-indigo-50/50"
            >
              <Download className="w-4 h-4" />
              Install Mobile App
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-600"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          {(view === 'dashboard' || view === 'finished') && (
            <Dashboard
              user={user}
              summary={summary}
              projects={projects}
              activeSection={view}
              onSelectProject={handleSelectProject}
              onProjectsChanged={loadProjects}
              onRequireSubscription={() => setShowSubPrompt(true)}
            />
          )}

          {view === 'project' && selectedProjectId && (
            <ProjectDetail
              projectId={selectedProjectId}
              user={user}
              onBack={() => {
                setView('dashboard');
                setSelectedProjectId(null);
                loadProjects();
              }}
              onProjectsChanged={loadProjects}
              onRequireSubscription={() => setShowSubPrompt(true)}
            />
          )}

          {view === 'settings' && (
            <SettingsPage
              user={user}
              onUserUpdated={(updated) => setUser(updated)}
              initialTab={settingsTab}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 grid grid-cols-3 z-30">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id || (view === 'project' && item.id === 'dashboard');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id);
                setSelectedProjectId(null);
              }}
              className={`py-2.5 flex flex-col items-center gap-1 text-[11px] font-semibold ${
                active ? 'text-indigo-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[90px]">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Lightweight Subscription Required Notice Modal (No payment methods shown here) */}
      <SubscriptionPromptModal
        open={showSubPrompt}
        onClose={() => setShowSubPrompt(false)}
        onGoToSubscription={handleGoToSubscription}
      />
    </div>
  );
}
