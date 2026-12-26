import React, { useState, useMemo } from 'react';
import {
  Plus,
  FolderKanban,
  TrendingDown,
  TrendingUp,
  Wallet,
  Search,
  Calendar,
  ChevronRight,
  CheckCircle2,
  Clock,
  X,
  FileText
} from 'lucide-react';
import { apiFetch } from '../api';
import { formatMoney } from '../i18n';

export default function Dashboard({
  user,
  summary,
  projects,
  activeSection,
  onSelectProject,
  onProjectsChanged,
  onRequireSubscription
}) {
  const [search, setSearch] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [newProject, setNewProject] = useState({
    name: '',
    projectDate: new Date().toISOString().slice(0, 10),
    notes: ''
  });

  const isFinishedView = activeSection === 'finished';

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesTab = isFinishedView ? p.status === 'finished' : p.status !== 'finished';
      if (!matchesTab) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.project_date || '').toLowerCase().includes(q) ||
        (p.notes || '').toLowerCase().includes(q)
      );
    });
  }, [projects, isFinishedView, search]);

  const handleOpenNewProject = () => {
    if (user.subscription_status !== 'active') {
      onRequireSubscription();
      return;
    }
    setError('');
    setNewProject({
      name: '',
      projectDate: new Date().toISOString().slice(0, 10),
      notes: ''
    });
    setShowNewModal(true);
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiFetch('/api/projects', {
        method: 'POST',
        body: newProject
      });
      setShowNewModal(false);
      await onProjectsChanged();
      if (data.project?.id) {
        onSelectProject(data.project.id);
      }
    } catch (err) {
      if (err.code === 'SUBSCRIPTION_REQUIRED') {
        setShowNewModal(false);
        onRequireSubscription();
      } else {
        setError(err.message || 'Failed to create project');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const currency = user.currency || 'Rs.';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Global KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Projects
            </span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900">{summary.total_projects}</div>
          <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 text-indigo-600 font-medium">
              <Clock className="w-3.5 h-3.5" /> {summary.active_projects} Active
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" /> {summary.finished_projects} Finished
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Expenses
            </span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-rose-600">
            {formatMoney(summary.total_expenses, currency)}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">Combined across all projects</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Sales
            </span>
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-sky-600">
            {formatMoney(summary.total_sales, currency)}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">Total sales revenue recorded</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Net Profit
            </span>
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                summary.total_profit >= 0
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-amber-50 text-amber-600'
              }`}
            >
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`text-2xl font-extrabold ${
              summary.total_profit >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatMoney(summary.total_profit, currency)}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">Total Sales minus Total Expenses</p>
        </div>
      </div>

      {/* Section Header + Search + Create CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {isFinishedView ? 'Finished Projects' : 'Active Projects'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isFinishedView
              ? 'Archived completed projects available for inspection anytime.'
              : 'Select a project to manage expenses, bill photos, and sales.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects by name or date..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {!isFinishedView && (
            <button
              type="button"
              onClick={handleOpenNewProject}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm shadow-indigo-600/20 transition whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Project
            </button>
          )}
        </div>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-4">
            {isFinishedView ? <CheckCircle2 className="w-7 h-7" /> : <FolderKanban className="w-7 h-7" />}
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">
            {isFinishedView ? 'No finished projects yet' : 'No active projects yet'}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto mb-5">
            {isFinishedView
              ? 'Completed projects will be archived here so you can inspect them anytime.'
              : 'Create your first project (e.g. Boat #1 Sea Trip) to start tracking expenses and sales.'}
          </p>
          {!isFinishedView && (
            <button
              type="button"
              onClick={handleOpenNewProject}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Project
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProjects.map((project) => {
            const isProfit = project.profit >= 0;
            return (
              <div
                key={project.id}
                onClick={() => onSelectProject(project.id)}
                className="group bg-white rounded-2xl border border-slate-200/80 hover:border-indigo-300 hover:shadow-md p-5 transition cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-600 transition truncate">
                        {project.name}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{project.project_date}</span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        project.status === 'finished'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      }`}
                    >
                      {project.status === 'finished' ? 'Finished' : 'Active'}
                    </span>
                  </div>

                  {project.notes && (
                    <p className="text-xs text-slate-500 line-clamp-2 mb-4">{project.notes}</p>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Expenses ({project.expense_count})</span>
                    <span className="font-semibold text-rose-600">
                      {formatMoney(project.total_expenses, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Sales ({project.sale_count})</span>
                    <span className="font-semibold text-sky-600">
                      {formatMoney(project.total_sales, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-xs font-semibold text-slate-700">Net Profit</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-sm font-extrabold ${
                          isProfit ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatMoney(project.profit, currency)}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Project Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 relative">
            <button
              type="button"
              onClick={() => setShowNewModal(false)}
              className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Create New Project</h3>
            <p className="text-xs text-slate-500 mb-5">
              e.g. Boat #1 — Sea Trip, or Job Batch #12
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateProject} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Project Name *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newProject.name}
                  onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                  placeholder="e.g. Boat #1 — Trip #04"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Project Date *
                </label>
                <input
                  type="date"
                  required
                  value={newProject.projectDate}
                  onChange={(e) => setNewProject({ ...newProject, projectDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  <span className="inline-flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    Notes (Optional)
                  </span>
                </label>
                <textarea
                  rows={2}
                  value={newProject.notes}
                  onChange={(e) => setNewProject({ ...newProject, notes: e.target.value })}
                  placeholder="Crew details, boat number, or remarks..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
