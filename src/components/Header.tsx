import { Building2, Award, BriefcaseBusiness, Code2, House, LayoutGrid, Mail, Moon, SunMedium, UserRound } from 'lucide-react';
import { navigation, type Copy } from '../data';
import type { Locale } from '../types';
import { usePortfolio } from '../api/portfolio';

const icons = { home: House, projects: LayoutGrid, about: UserRound, experiences: Building2, skills: Code2, certificates: Award, services: BriefcaseBusiness, contact: Mail };

export default function Header({ t, locale, theme, active, onLocale, onTheme }: {
  t: Copy; locale: Locale; theme: 'dark' | 'light'; active: string; onLocale: () => void; onTheme: () => void;
}) {
  const { content, profile } = usePortfolio();
  return <header className="site-header">
    <div className="nav-wrap">
      <a className="brand" href="#home" aria-label={`${profile.initials} — ${t.homeLabel}`}>
        <span className="brand-mark" dir="ltr">{profile.initials}<span>.</span></span>
      </a>
      <nav id="main-navigation" aria-label={t.navigation} className="desktop-nav">
        {navigation.filter(id => content.enabled[id] ?? (id === 'certificates' || id === 'experiences')).map(id => {
          const Icon = icons[id];
          return <a key={id} href={`#${id}`} aria-label={t.nav[id]} aria-current={active === id ? 'location' : undefined} className={active === id ? 'nav-active' : ''}>
            <Icon size={22} aria-hidden="true"/><span className="nav-label">{t.nav[id]}</span>
          </a>;
        })}
      </nav>
      <div className="nav-actions">
        <button className="icon-button language-button" onClick={onLocale} aria-label={`${locale === 'ar' ? 'EN' : 'AR'} — ${t.switchLanguage}`} lang={locale === 'ar' ? 'en' : 'ar'}>{locale === 'ar' ? 'EN' : 'AR'}</button>
        <button className="icon-button theme-button" onClick={onTheme} aria-label={theme === 'dark' ? t.light : t.dark}>{theme === 'dark' ? <SunMedium size={20} aria-hidden="true"/> : <Moon size={20} aria-hidden="true"/>}</button>
      </div>
    </div>
  </header>;
}
