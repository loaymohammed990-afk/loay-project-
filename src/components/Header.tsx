import { useState } from 'react';
import { Download, Menu, Moon, SunMedium, X } from 'lucide-react';
import { navigation, type Copy } from '../data';
import type { Locale } from '../types';
import { usePortfolio } from '../api/portfolio';

export default function Header({ t, locale, theme, active, cv, onLocale, onTheme }: {
  t: Copy; locale: Locale; theme: 'dark' | 'light'; active: string; cv?: string; onLocale: () => void; onTheme: () => void;
}) {
  const { content, profile } = usePortfolio();
  const [open, setOpen] = useState(false);
  return <header className="site-header" onKeyDown={event => {
    if (open && event.key === 'Escape') {
      setOpen(false);
      event.currentTarget.querySelector<HTMLButtonElement>('.menu-button')?.focus();
    }
  }} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <div className="nav-wrap">
      <a className="brand" href="#home" aria-label={`${profile.initials} — ${t.homeLabel}`} onClick={() => setOpen(false)}>
        <span className="brand-mark" dir="ltr">{profile.initials}.</span>
      </a>
      <button className="icon-button menu-button" aria-expanded={open} aria-controls="main-navigation"
        aria-label={open ? t.closeMenu : t.openMenu} onClick={() => setOpen(!open)}>
        {open ? <X aria-hidden="true"/> : <Menu aria-hidden="true"/>}
      </button>
      <nav id="main-navigation" aria-label={t.navigation} className="desktop-nav" data-open={open}>
        {navigation.filter(id => content.enabled[id] ?? (id === 'certificates' || id === 'experiences')).map(id =>
          <a key={id} href={`#${id}`} onClick={() => setOpen(false)}
            aria-current={active === id ? 'location' : undefined}>{t.nav[id]}</a>
        )}
      </nav>
      <div className="nav-actions">
        <button className="icon-button language-button" onClick={onLocale} aria-label={`${locale === 'ar' ? 'EN' : 'AR'} — ${t.switchLanguage}`} lang={locale === 'ar' ? 'en' : 'ar'}>{locale === 'ar' ? 'EN' : 'AR'}</button>
        <button className="icon-button theme-button" onClick={onTheme} aria-label={theme === 'dark' ? t.light : t.dark}>{theme === 'dark' ? <SunMedium size={20} aria-hidden="true"/> : <Moon size={20} aria-hidden="true"/>}</button>
        {cv && <a className="nav-cv" href={cv} download aria-label={t.cv}><Download size={20} aria-hidden="true"/><span>{t.cv}</span></a>}
      </div>
    </div>
  </header>;
}
