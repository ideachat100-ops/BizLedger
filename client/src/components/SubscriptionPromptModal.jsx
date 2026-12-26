import React from 'react';
import { Lock, Settings, X } from 'lucide-react';

/**
 * Clean, lightweight notice shown when an unsubscribed user attempts to add
 * a project, expense, or sale. Intentionally contains NO payment methods —
 * directs the user to Settings -> Subscription.
 */
export default function SubscriptionPromptModal({ open, onClose, onGoToSubscription }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full p-6 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 mb-4">
          <Lock className="w-6 h-6" />
        </div>

        <h3 className="text-lg font-bold text-slate-900 mb-2">
          Subscription Required
        </h3>

        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          To add new projects, expenses, or sales records, please activate your business subscription in Settings.
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onGoToSubscription}
            className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            Go to Settings → Subscription
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
