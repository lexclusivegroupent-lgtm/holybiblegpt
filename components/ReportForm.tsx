
import React, { useState } from 'react';

interface ReportFormProps {
  onClose: () => void;
  answer?: string;
}

const ReportForm: React.FC<ReportFormProps> = ({ onClose, answer = '' }) => {
  const [reason, setReason] = useState('Confusing AI Response');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason,
          note,
          answer,
          page: window.location.pathname,
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(typeof payload?.error === 'string' ? payload.error : 'The report could not be saved.');
      }
      setSubmitted(true);
      setTimeout(onClose, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The report could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  if (submitted) {
    return (
      <div className="fixed inset-0 z-[300] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md">
        <div className="glass-dark border border-emerald-500/30 p-12 rounded-[2.5rem] text-center space-y-4 animate-in zoom-in-95">
          <span className="text-4xl">✓</span>
          <h2 className="accent-font text-2xl font-bold text-emerald-400 uppercase tracking-widest">Report Received</h2>
          <p className="text-stone-500 text-xs uppercase tracking-widest">We review feedback and improve the app.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-lg glass-dark border border-white/10 rounded-[2.5rem] p-10 space-y-8 animate-in slide-in-from-bottom-8 duration-500 shadow-2xl">
        <button onClick={onClose} className="absolute top-6 right-8 text-stone-600 hover:text-white transition-colors">✕</button>
        
        <header className="text-center space-y-2">
          <h2 className="accent-font text-xl font-bold gold-gradient-text uppercase tracking-widest">Report an Issue</h2>
          <p className="text-[10px] text-stone-600 uppercase tracking-widest">Help us maintain accuracy and clarity</p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-stone-500 uppercase tracking-widest">Reason</label>
            <select 
              value={reason} 
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-stone-900 border border-white/5 rounded-xl px-4 py-3 text-sm text-stone-200 focus:outline-none focus:border-[#D4AF37] transition-all"
            >
              <option>Inaccurate Reference</option>
              <option>Confusing AI Response</option>
              <option>Technical Bug</option>
              <option>Content Concern</option>
              <option>Other</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-bold text-stone-500 uppercase tracking-widest">Details</label>
            <textarea 
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What looks wrong or confusing?"
              className="w-full bg-stone-900 border border-white/5 rounded-xl px-4 py-3 text-sm text-stone-200 focus:outline-none focus:border-[#D4AF37] transition-all italic"
            />
          </div>

          <p className="text-[9px] text-stone-700 text-center uppercase tracking-widest leading-relaxed">
            If something looks wrong or confusing, please report it. We review feedback and improve the app.
          </p>

          {error && <p className="text-[10px] text-red-400 text-center">{error}</p>}

          <button 
            type="submit"
            disabled={busy}
            className="w-full bg-[#D4AF37] text-black font-bold py-4 rounded-xl uppercase tracking-widest text-xs hover:scale-[1.02] transition-all shadow-xl disabled:opacity-50"
          >
            {busy ? 'Sending…' : 'Submit Report'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ReportForm;
