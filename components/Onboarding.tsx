
import React from 'react';

interface OnboardingProps {
  onAccept: () => void;
}

// One short welcome. It keeps the Scripture-first promise and the AI caution,
// then gets the reader to the app in a single tap.
const Onboarding: React.FC<OnboardingProps> = ({ onAccept }) => {
  const handleAccept = () => {
    localStorage.setItem('hbgpt_onboarding_accepted', 'true');
    onAccept();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
      className="fixed inset-0 z-[200] flex items-center justify-center p-5 bg-black/90 backdrop-blur-xl overflow-y-auto"
    >
      <div className="relative w-full max-w-sm glass-dark border border-[#D4AF37]/30 rounded-[2.5rem] px-8 py-9 space-y-6 shadow-2xl flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-[1.25rem] flex items-center justify-center border shadow-2xl bg-stone-900 border-white/10">
          <span className="text-3xl" aria-hidden="true">✝️</span>
        </div>

        <div className="space-y-3">
          <h2 id="welcome-title" className="accent-font text-2xl font-bold gold-gradient-text uppercase tracking-widest">Holy Bible GPT</h2>
          <p className="text-stone-300 text-base leading-relaxed">
            A Scripture-first study companion for daily Bible reading and growth. God&apos;s Word is the final authority — this tool helps you understand it, never replaces it.
          </p>
          <p className="text-stone-400 text-sm leading-relaxed">
            Reading, search, and AI study are free, with no question limit. Plus is optional, and only for sync and backup.
          </p>
        </div>

        <div className="border-t border-white/10 pt-5 space-y-3">
          <p className="text-stone-400 text-sm leading-relaxed">
            This AI is a study aid, not a pastor, priest, or spiritual authority. It can make mistakes. Always verify what you read here against your Bible, pray for discernment, and seek your local church community.
          </p>
          <p className="text-[11px] text-[#D4AF37]/70 italic">
            &quot;The Holy Spirit guides believers — not an app.&quot;
          </p>
        </div>

        <button
          type="button"
          onClick={handleAccept}
          autoFocus
          className="w-full font-bold py-4 rounded-2xl uppercase tracking-widest text-[11px] shadow-xl hover:opacity-95 active:scale-95 transition-all bg-[#D4AF37] text-black"
        >
          I Understand — Begin
        </button>
      </div>
    </div>
  );
};

export default Onboarding;
