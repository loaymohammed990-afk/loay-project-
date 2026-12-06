import { Github, Linkedin, Mail, MessageCircleMore } from 'lucide-react';
import { assetUrl, safeExternal, type Copy } from '../data';
import { usePortfolio } from '../api/portfolio';
import type { Locale } from '../types';

export function SocialLinks({ t }: { t: Copy }) {
  const { profile } = usePortfolio();
  return <div className="social-links">
    {safeExternal(profile.github) && <a href={safeExternal(profile.github)} target="_blank" rel="noopener noreferrer" aria-label="GitHub"><Github size={20} aria-hidden="true"/></a>}
    {profile.email && <a href={`mailto:${profile.email}`} aria-label={t.email}><Mail size={20} aria-hidden="true"/></a>}
    {safeExternal(profile.whatsapp) && <a href={safeExternal(profile.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label={t.whatsapp}><MessageCircleMore size={20} aria-hidden="true"/></a>}
    {safeExternal(profile.linkedin) && <a href={safeExternal(profile.linkedin)} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn"><Linkedin size={20} aria-hidden="true"/></a>}
  </div>;
}

export default function Hero({ t, locale }: { t: Copy; locale: Locale }) {
  const { profile } = usePortfolio();
  const portrait = assetUrl(profile.portrait);
  return <section className="hero-section container" id="home" aria-labelledby="hero-title">
    <div className="hero-atmosphere" aria-hidden="true"><div className="hero-orbit"><span className="orbit-ring orbit-ring-outer"/><span className="orbit-ring orbit-ring-inner"/><span className="orbit-axis"/><span className="orbit-spark"/></div><span className="hero-horizon"/></div>
    <div className="hero-topline"><span className="availability"><span className="availability-dot" aria-hidden="true"/>{t.interest}</span></div>
    <div className="hero-copy">
      {portrait && <img src={portrait} alt={profile.name[locale]} width="64" height="64" className="portrait"/>}
      <h1 id="hero-title"><span className="hero-name">{profile.name[locale]}</span><span className="hero-statement text-gradient">{t.headline} {t.headlineAccent}</span></h1>
      <div className="hero-bottom"><p className="hero-description">{t.intro}</p><div className="hero-action-block"><div className="hero-actions"><a className="btn btn-primary" href="#projects">{t.explore}</a><a className="btn btn-outline" href="#contact">{t.contactMe}</a></div><SocialLinks t={t}/></div></div>
    </div>
    <div className="hero-footnote"><span>{profile.role[locale]}</span><a href="#projects">{t.discover}</a></div>
  </section>;
}
