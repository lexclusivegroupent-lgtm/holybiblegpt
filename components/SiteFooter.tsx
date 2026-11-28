import React from 'react';
import { AppTab } from '../types';

interface SiteFooterProps {
  onNavigate: (tab: AppTab) => void;
}

const LINKS: { tab: AppTab; href: string; label: string }[] = [
  { tab: 'privacy', href: '/privacy', label: 'Privacy' },
  { tab: 'terms', href: '/terms', label: 'Terms' },
  { tab: 'about', href: '/about', label: 'About' },
  { tab: 'faq', href: '/faq', label: 'FAQ' },
  { tab: 'contact', href: '/contact', label: 'Contact' },
  { tab: 'methodology', href: '/methodology', label: 'Method' },
  { tab: 'limitations', href: '/limitations', label: 'Limits' },
  { tab: 'copyrights', href: '/copyrights', label: 'Copyright' },
  { tab: 'corrections', href: '/corrections', label: 'Corrections' },
];

const SiteFooter: React.FC<SiteFooterProps> = ({ onNavigate }) => (
  <footer className="glass-dark border-t border-white/5 py-5 px-6 flex flex-col items-center gap-3">
    <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[9px] font-bold uppercase tracking-widest text-stone-300">
      {LINKS.map((link) => (
        <a
          key={link.tab}
          href={link.href}
          onClick={(event) => { event.preventDefault(); onNavigate(link.tab); }}
          className="hover:text-[#D4AF37] transition-colors min-h-[36px] inline-flex items-center"
        >
          {link.label}
        </a>
      ))}
    </div>
    <a href="https://thechristiansdeck.com" target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold tracking-[0.12em] text-[#D4AF37] hover:text-[#F9E3A5] transition-all">By The Christian's Deck</a>
  </footer>
);

export default SiteFooter;
