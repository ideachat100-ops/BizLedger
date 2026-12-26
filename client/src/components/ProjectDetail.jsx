import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Calendar,
  TrendingDown,
  TrendingUp,
  Wallet,
  Plus,
  Receipt,
  Image as ImageIcon,
  Printer,
  CheckCircle2,
  RotateCcw,
  Trash2,
  X,
  Upload,
  ExternalLink,
  User as UserIcon,
  Phone,
  CreditCard
} from 'lucide-react';
import { apiFetch } from '../api';
import { formatMoney } from '../i18n';

export default function ProjectDetail({
  projectId,
  user,
  onBack,
  onProjectsChanged,
  onRequireSubscription
}) {
  const currency = user.currency || 'Rs.';

  const [loading, setLoading] = useState(true);
  const [project, setProject] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [sales, setSales] = useState([]);
  const [activeTab, setActiveTab] = useState('expenses');

  // Modals
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showSaleModal, setShowSaleModal] = useState(false);
  const [viewingExpense, setViewingExpense] = useState(null);
  const [printingSale, setPrintingSale] = useState(null);

  // Forms
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    price: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    notes: '',
    billPhoto: null,
    previewUrl: null
  });

  const [saleForm, setSaleForm] = useState({
    customerName: '',
    customerPhone: '',
    itemTitle: '',
    quantity: '1',
    unit: 'kg',
    unitPrice: '',
    paymentMethod: 'Cash',
    saleDate: new Date().toISOString().slice(0, 10),
    notes: ''
  });

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadProject = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiFetch(`/api/projects/${projectId}`);
      setProject(data.project);
      setExpenses(data.expenses || []);
      setSales(data.sales || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const openAddExpense = () => {
    if (user.subscription_status !== 'active') {
      onRequireSubscription();
      return;
    }
    setFormError('');
    setExpenseForm({
      title: '',
      price: '',
      expenseDate: new Date().toISOString().slice(0, 10),
      notes: '',
      billPhoto: null,
      previewUrl: null
    });
    setShowExpenseModal(true);
  };

  const openAddSale = () => {
    if (user.subscription_status !== 'active') {
      onRequireSubscription();
      return;
    }
    setFormError('');
    setSaleForm({
      customerName: '',
      customerPhone: '',
      itemTitle: '',
      quantity: '1',
      unit: 'kg',
      unitPrice: '',
      paymentMethod: 'Cash',
      saleDate: new Date().toISOString().slice(0, 10),
      notes: ''
    });
    setShowSaleModal(true);
  };

  const handleBillPhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
    setExpenseForm((prev) => ({ ...prev, billPhoto: file, previewUrl }));
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!expenseForm.title.trim()) {
      setFormError('Expense title is required.');
      return;
    }
    if (!expenseForm.price || Number(expenseForm.price) <= 0) {
      setFormError('A valid price greater than 0 is required.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', expenseForm.title.trim());
      fd.append('price', expenseForm.price);
      fd.append('expenseDate', expenseForm.expenseDate);
      fd.append('notes', expenseForm.notes.trim());
      if (expenseForm.billPhoto) {
        fd.append('billPhoto', expenseForm.billPhoto);
      }

      const data = await apiFetch(`/api/projects/${projectId}/expenses`, {
        method: 'POST',
        body: fd
      });

      setExpenses((prev) => [data.expense, ...prev]);
      setProject(data.project);
      setShowExpenseModal(false);
      onProjectsChanged();
    } catch (err) {
      if (err.code === 'SUBSCRIPTION_REQUIRED') {
        setShowExpenseModal(false);
        onRequireSubscription();
      } else {
        setFormError(err.message || 'Failed to add expense');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm('Delete this expense?')) return;
    try {
      const data = await apiFetch(`/api/projects/${projectId}/expenses/${expenseId}`, {
        method: 'DELETE'
      });
      setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
      setProject(data.project);
      setViewingExpense(null);
      onProjectsChanged();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddSale = async (e) => {
    e.preventDefault();
    setFormError('');
    const qty = Number(saleForm.quantity) || 1;
    const unitPrice = Number(saleForm.unitPrice);
    if (!saleForm.customerName.trim() || !saleForm.itemTitle.trim() || !unitPrice || unitPrice <= 0) {
      setFormError('Customer name, item description, and unit price are required.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch(`/api/projects/${projectId}/sales`, {
        method: 'POST',
        body: {
          ...saleForm,
          quantity: qty,
          unitPrice,
          totalAmount: Number((qty * unitPrice).toFixed(2))
        }
      });

      setSales((prev) => [data.sale, ...prev]);
      setProject(data.project);
      setShowSaleModal(false);
      setActiveTab('sales');
      setPrintingSale(data.sale);
      onProjectsChanged();
    } catch (err) {
      if (err.code === 'SUBSCRIPTION_REQUIRED') {
        setShowSaleModal(false);
        onRequireSubscription();
      } else {
        setFormError(err.message || 'Failed to add sale');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSale = async (saleId) => {
    if (!window.confirm('Delete this sale record?')) return;
    try {
      const data = await apiFetch(`/api/projects/${projectId}/sales/${saleId}`, {
        method: 'DELETE'
      });
      setSales((prev) => prev.filter((item) => item.id !== saleId));
      setProject(data.project);
      onProjectsChanged();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleToggleFinish = async () => {
    const isFinished = project.status === 'finished';
    const confirmMsg = isFinished
      ? 'Reopen this finished project?'
      : 'Mark this project as Finished? You can view it anytime in the Finished Projects section.';

    if (!window.confirm(confirmMsg)) return;

    try {
      const endpoint = isFinished
        ? `/api/projects/${projectId}/reopen`
        : `/api/projects/${projectId}/finish`;
      const data = await apiFetch(endpoint, { method: 'PATCH' });
      setProject(data.project);
      onProjectsChanged();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteProject = async () => {
    if (!window.confirm('Permanently delete this project and all its expenses and sales?')) {
      return;
    }
    try {
      await apiFetch(`/api/projects/${projectId}`, { method: 'DELETE' });
      onProjectsChanged();
      onBack();
    } catch (err) {
      alert(err.message);
    }
  };

  if (loading || !project) {
    return (
      <div className="py-20 text-center text-slate-400 text-sm">
        Loading project workspace...
      </div>
    );
  }

  const isFinished = project.status === 'finished';
  const totalSales = Number(project.total_sales) || 0;
  const totalExpenses = Number(project.total_expenses) || 0;
  const netProfit = totalSales - totalExpenses;
  const computedSaleTotal = (Number(saleForm.quantity) || 0) * (Number(saleForm.unitPrice) || 0);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer"
            title="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                {project.name}
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  isFinished
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                }`}
              >
                {isFinished ? 'Finished' : 'Active'}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> {project.project_date}
              </span>
              {project.notes && <span>• {project.notes}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleFinish}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              isFinished
                ? 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20'
            }`}
          >
            {isFinished ? (
              <>
                <RotateCcw className="w-4 h-4" />
                Reopen Project
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Finish Project
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDeleteProject}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 transition cursor-pointer"
            title="Delete Project"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top 3 Prominent Project Summary Cards: Total Expenses | Total Sales | Net Profit */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-rose-200/70 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Expenses
            </span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-rose-600">
            {formatMoney(totalExpenses, currency)}
          </div>
          <p className="text-xs text-slate-500 mt-1">{expenses.length} expense entries</p>
        </div>

        <div className="bg-white rounded-2xl border border-sky-200/70 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Sales
            </span>
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-sky-600">
            {formatMoney(totalSales, currency)}
          </div>
          <p className="text-xs text-slate-500 mt-1">{sales.length} sales invoices</p>
        </div>

        <div
          className={`rounded-2xl border p-5 shadow-xs ${
            netProfit >= 0
              ? 'bg-gradient-to-br from-emerald-50 to-white border-emerald-200'
              : 'bg-gradient-to-br from-rose-50 to-white border-rose-200'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Net Profit
            </span>
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                netProfit >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
              }`}
            >
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div
            className={`text-2xl font-extrabold ${
              netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatMoney(netProfit, currency)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {totalSales > 0
              ? `${Math.round((netProfit / totalSales) * 100)}% profit margin`
              : 'Add sales to calculate margin'}
          </p>
        </div>
      </div>

      {/* Separate Tabs for Expenses & Sales */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="inline-flex bg-slate-200/70 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('expenses')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
                activeTab === 'expenses'
                  ? 'bg-white text-rose-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingDown className="w-4 h-4" />
              Expenses
              <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs">
                {expenses.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sales')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
                activeTab === 'sales'
                  ? 'bg-white text-sky-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              Sales &amp; Income
              <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs">
                {sales.length}
              </span>
            </button>
          </div>

          {!isFinished && (
            <div className="flex items-center gap-2">
              {activeTab === 'expenses' ? (
                <button
                  type="button"
                  onClick={openAddExpense}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Expense
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openAddSale}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Sale
                </button>
              )}
            </div>
          )}
        </div>

        {/* EXPENSES TAB */}
        {activeTab === 'expenses' && (
          <div className="divide-y divide-slate-100">
            {expenses.length === 0 ? (
              <div className="p-12 text-center">
                <Receipt className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="text-sm font-semibold text-slate-700">No expenses recorded yet</p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Add fuel, ice, supplies, or labor costs with or without a bill photo.
                </p>
                {!isFinished && (
                  <button
                    type="button"
                    onClick={openAddExpense}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Add Expense
                  </button>
                )}
              </div>
            ) : (
              expenses.map((exp) => (
                <div
                  key={exp.id}
                  onClick={() => setViewingExpense(exp)}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {exp.bill_photo_url ? (
                      <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
                        {exp.bill_photo_url.endsWith('.pdf') ? (
                          <Receipt className="w-5 h-5 text-indigo-600" />
                        ) : (
                          <img
                            src={exp.bill_photo_url}
                            alt={exp.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
                        <Receipt className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 truncate">{exp.title}</h4>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                        <span>{exp.expense_date}</span>
                        {exp.bill_photo_url ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-medium">
                            <ImageIcon className="w-3 h-3" /> View Bill
                          </span>
                        ) : (
                          <span className="text-slate-400">• No Bill Photo</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <span className="text-base font-extrabold text-rose-600">
                      {formatMoney(exp.price, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteExpense(exp.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Delete Expense"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* SALES TAB */}
        {activeTab === 'sales' && (
          <div className="divide-y divide-slate-100">
            {sales.length === 0 ? (
              <div className="p-12 text-center">
                <TrendingUp className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="text-sm font-semibold text-slate-700">No sales recorded yet</p>
                <p className="text-xs text-slate-500 mt-1 mb-4">
                  Record sales as they happen and print clean customer bills instantly.
                </p>
                {!isFinished && (
                  <button
                    type="button"
                    onClick={openAddSale}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Add Sale
                  </button>
                )}
              </div>
            ) : (
              sales.map((sale) => (
                <div
                  key={sale.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-semibold">
                        {sale.invoice_number}
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">{sale.item_title}</h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <UserIcon className="w-3.5 h-3.5" /> {sale.customer_name}
                      </span>
                      <span>
                        {sale.quantity} {sale.unit} × {formatMoney(sale.unit_price, currency)}
                      </span>
                      <span>• {sale.payment_method}</span>
                      <span>• {sale.sale_date}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-base font-extrabold text-emerald-600">
                      {formatMoney(sale.total_amount, currency)}
                    </span>

                    <button
                      type="button"
                      onClick={() => setPrintingSale(sale)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Bill
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteSale(sale.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Delete Sale"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* ADD EXPENSE MODAL */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setShowExpenseModal(false)}
              className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Add Expense</h3>
            <p className="text-xs text-slate-500 mb-4">
              Title and Price are required. Bill Photo is optional.
            </p>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleAddExpense} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Expense Title *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  placeholder="e.g. Diesel 200L, Ice Blocks"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Price ({currency}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={expenseForm.price}
                    onChange={(e) => setExpenseForm({ ...expenseForm, price: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Date
                  </label>
                  <input
                    type="date"
                    value={expenseForm.expenseDate}
                    onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Bill Photo (Optional)
                </label>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-xl p-4 cursor-pointer bg-slate-50/70 transition">
                  {expenseForm.previewUrl ? (
                    <img
                      src={expenseForm.previewUrl}
                      alt="Bill preview"
                      className="max-h-36 rounded-lg object-contain mb-2"
                    />
                  ) : (
                    <Upload className="w-6 h-6 text-slate-400 mb-1.5" />
                  )}
                  <span className="text-xs font-medium text-slate-600">
                    {expenseForm.billPhoto
                      ? expenseForm.billPhoto.name
                      : 'Click to upload photo or capture receipt'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleBillPhotoChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={expenseForm.notes}
                  onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                  placeholder="Shop name or remarks..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW EXPENSE & BILL PHOTO MODAL */}
      {viewingExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{viewingExpense.title}</h3>
                <p className="text-xs text-slate-500">{viewingExpense.expense_date}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingExpense(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex items-center justify-between p-4 rounded-xl bg-rose-50 border border-rose-100">
                <span className="text-xs font-semibold text-rose-700 uppercase">
                  Expense Amount
                </span>
                <span className="text-xl font-extrabold text-rose-700">
                  {formatMoney(viewingExpense.price, currency)}
                </span>
              </div>

              {viewingExpense.notes && (
                <div className="text-sm text-slate-600 bg-slate-50 rounded-xl p-3.5 border border-slate-200/70">
                  <span className="text-xs font-semibold text-slate-500 block mb-1">Notes</span>
                  {viewingExpense.notes}
                </div>
              )}

              <div>
                <span className="text-xs font-semibold text-slate-500 block mb-2">
                  Attached Bill Photo
                </span>
                {viewingExpense.bill_photo_url ? (
                  <div className="space-y-2">
                    {viewingExpense.bill_photo_url.endsWith('.pdf') ? (
                      <a
                        href={viewingExpense.bill_photo_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-center gap-2 p-6 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold text-sm"
                      >
                        <ExternalLink className="w-4 h-4" /> Open PDF Bill
                      </a>
                    ) : (
                      <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                        <img
                          src={viewingExpense.bill_photo_url}
                          alt={viewingExpense.title}
                          className="w-full max-h-96 object-contain"
                        />
                      </div>
                    )}
                    <a
                      href={viewingExpense.bill_photo_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open full resolution
                    </a>
                  </div>
                ) : (
                  <div className="p-8 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                    No Bill Photo
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD SALE MODAL (Collects all Bill Information) */}
      {showSaleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 relative max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setShowSaleModal(false)}
              className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">Add Sale</h3>
            <p className="text-xs text-slate-500 mb-4">
              Enter sale details — a printable customer bill will be generated automatically.
            </p>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleAddSale} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Customer / Buyer Name *
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoFocus
                      value={saleForm.customerName}
                      onChange={(e) => setSaleForm({ ...saleForm, customerName: e.target.value })}
                      placeholder="e.g. Nimal Fish Mart"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Customer Phone (Optional)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={saleForm.customerPhone}
                      onChange={(e) => setSaleForm({ ...saleForm, customerPhone: e.target.value })}
                      placeholder="07X XXX XXXX"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Item / Description *
                </label>
                <input
                  type="text"
                  required
                  value={saleForm.itemTitle}
                  onChange={(e) => setSaleForm({ ...saleForm, itemTitle: e.target.value })}
                  placeholder="e.g. Yellowfin Tuna (Grade A)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={saleForm.quantity}
                    onChange={(e) => setSaleForm({ ...saleForm, quantity: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Unit
                  </label>
                  <select
                    value={saleForm.unit}
                    onChange={(e) => setSaleForm({ ...saleForm, unit: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  >
                    <option value="kg">kg</option>
                    <option value="units">units</option>
                    <option value="pcs">pcs</option>
                    <option value="boxes">boxes</option>
                    <option value="lots">lots</option>
                    <option value="liters">liters</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Unit Price ({currency}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={saleForm.unitPrice}
                    onChange={(e) => setSaleForm({ ...saleForm, unitPrice: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-800">
                  Calculated Bill Total
                </span>
                <span className="text-lg font-extrabold text-emerald-700">
                  {formatMoney(computedSaleTotal, currency)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    <span className="inline-flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                      Payment Method
                    </span>
                  </label>
                  <select
                    value={saleForm.paymentMethod}
                    onChange={(e) => setSaleForm({ ...saleForm, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Credit">Credit</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Sale Date
                  </label>
                  <input
                    type="date"
                    value={saleForm.saleDate}
                    onChange={(e) => setSaleForm({ ...saleForm, saleDate: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Bill Notes (Optional)
                </label>
                <input
                  type="text"
                  value={saleForm.notes}
                  onChange={(e) => setSaleForm({ ...saleForm, notes: e.target.value })}
                  placeholder="Thank you for your business!"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSaleModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  {submitting ? 'Saving...' : 'Save & Generate Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE SALES BILL / INVOICE MODAL */}
      {printingSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden max-h-[92vh] flex flex-col">
            <div className="no-print px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <span className="text-sm font-bold text-slate-800">Sales Bill Preview</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Bill
                </button>
                <button
                  type="button"
                  onClick={() => setPrintingSale(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto">
              {/* Printable Invoice Body */}
              <div
                id="printable-invoice"
                className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 text-slate-900"
              >
                <div className="flex items-start justify-between border-b-2 border-slate-900 pb-5 mb-6">
                  <div>
                    <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
                      {user.business_name}
                    </h2>
                    <p className="text-xs font-medium text-slate-500 mt-0.5">
                      {user.business_category}
                    </p>
                    {user.business_address && (
                      <p className="text-xs text-slate-600 mt-1">{user.business_address}</p>
                    )}
                    {user.business_phone && (
                      <p className="text-xs text-slate-600">Tel: {user.business_phone}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold tracking-wider uppercase">
                      SALES BILL
                    </span>
                    <p className="font-mono text-sm font-bold text-slate-900 mt-2">
                      {printingSale.invoice_number}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">Date: {printingSale.sale_date}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6 text-xs">
                  <div>
                    <span className="text-slate-400 font-semibold uppercase block mb-1">
                      Billed To
                    </span>
                    <p className="text-sm font-bold text-slate-900">{printingSale.customer_name}</p>
                    {printingSale.customer_phone && (
                      <p className="text-slate-600 mt-0.5">{printingSale.customer_phone}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 font-semibold uppercase block mb-1">
                      Project Reference
                    </span>
                    <p className="text-sm font-semibold text-slate-800">{project.name}</p>
                    <p className="text-slate-500 mt-0.5">Payment: {printingSale.payment_method}</p>
                  </div>
                </div>

                <table className="w-full text-sm border-collapse mb-6">
                  <thead>
                    <tr className="border-y border-slate-300 bg-slate-50 text-left text-xs uppercase text-slate-600">
                      <th className="py-2.5 px-3 font-semibold">Item Description</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Qty</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Unit Price</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-200">
                      <td className="py-3.5 px-3 font-medium text-slate-900">
                        {printingSale.item_title}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-700">
                        {printingSale.quantity} {printingSale.unit}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-700">
                        {formatMoney(printingSale.unit_price, currency)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-slate-900">
                        {formatMoney(printingSale.total_amount, currency)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="flex justify-end mb-6">
                  <div className="w-64 space-y-2 text-sm">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal</span>
                      <span>{formatMoney(printingSale.total_amount, currency)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t-2 border-slate-900 text-base font-extrabold text-slate-900">
                      <span>Grand Total</span>
                      <span>{formatMoney(printingSale.total_amount, currency)}</span>
                    </div>
                  </div>
                </div>

                {printingSale.notes && (
                  <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg mb-6">
                    <span className="font-semibold">Note:</span> {printingSale.notes}
                  </div>
                )}

                <div className="pt-6 border-t border-dashed border-slate-300 flex items-center justify-between text-xs text-slate-400">
                  <span>Thank you for your business!</span>
                  <span>Generated by BizLedger</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
