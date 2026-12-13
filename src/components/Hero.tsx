import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Github, Linkedin, Mail, MessageCircleMore } from 'lucide-react';
import smile from './portrait-smile.webp';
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

const fallbackPortrait = `${import.meta.env.BASE_URL}hero-portrait.webp`;

function Portrait({ src, name, locale }: { src: string; name: string; locale: Locale }) {
  const [source, setSource] = useState(src);
  const [ready, setReady] = useState(false);
  const [greeting, setGreeting] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function greet() {
    window.clearTimeout(timer.current);
    setGreeting(true);
    timer.current = window.setTimeout(() => setGreeting(false), 1800);
  }

  return <div className="portrait-frame">
    <img className="portrait" src={source} alt={name} fetchPriority="high"
      onLoad={() => setReady(true)}
      onError={() => setSource(fallbackPortrait)}/>
    {/* The expression is registered to this photo only. CMS replacements stand alone. */}
    {source === fallbackPortrait && ready && <>
      <button type="button" className="portrait-greeting" data-greeting={greeting}
        aria-label={locale === 'ar' ? 'أظهر ابتسامة لؤي' : 'Make Loay smile'}
        onClick={greet}
        onPointerLeave={event => { if (event.pointerType === 'mouse') setGreeting(false); }}/>
      <img className="portrait-smile" src={smile} alt="" aria-hidden="true" draggable={false}/>
    </>}
  </div>;
}

function HeroWaves() {
  return <svg className="hero-waves" aria-hidden="true" viewBox="0 0 1000 200" preserveAspectRatio="none"
    fill="none" stroke="currentColor" strokeLinecap="round">
    <defs>
      <linearGradient id="wave-light">
        <stop stopColor="currentColor" stopOpacity="0"/>
        <stop offset=".5" stopColor="currentColor"/>
        <stop offset="1" stopColor="currentColor" stopOpacity=".1"/>
      </linearGradient>
    </defs>
    {Array.from({ length: 22 }, (_, i) =>
      <path key={i} d={`M0 ${174 + i * 8} C360 ${-30 + i * 6} 475 ${247 - i * 7} 1000 ${275 + i * 8}`}
        strokeDasharray="0.1 8" strokeWidth="1.8" opacity={1 - i / 24}/>
    )}
    {Array.from({ length: 18 }, (_, i) =>
      <path key={i} d={`M240 ${230 + i * 5} C610 ${246 - i * 5} 775 ${50 + i * 11} 1010 ${18 + i * 9}`}
        strokeDasharray="0.1 9" strokeWidth="1.8" opacity={1 - i / 20}/>
    )}
    <path d="M0 174 C360 -30 475 247 1000 275" stroke="url(#wave-light)" strokeWidth="1.4"/>
  </svg>;
}

export default function Hero({ t, locale }: { t: Copy; locale: Locale }) {
  const { profile, content, heroTechnologies = [] } = usePortfolio();
  const portrait = assetUrl(profile.portrait) || fallbackPortrait;
  const logos = heroTechnologies.flatMap(tech => {
    const src = assetUrl(tech.image);
    return src ? [{ ...tech, src }] : [];
  }).slice(0, 7);
  return <section className="hero-section" id="home" aria-labelledby="hero-title">
    <HeroWaves/>
    <div className="hero-visual">
      <div className="hero-orbit" aria-hidden="true"/>
      <Portrait key={portrait} src={portrait} name={profile.name[locale]} locale={locale}/>
    </div>
    <div className="hero-copy">
      <div className="hero-topline">{profile.role[locale]}</div>
      <h1 id="hero-title">
        <span className="hero-name">{profile.name[locale]}</span>
        <span className="hero-statement">{t.headline} {t.headlineAccent}</span>
      </h1>
      <p className="hero-description">{t.intro}</p>
      <div className="hero-actions">
        {content.enabled.projects && <a className="btn btn-primary" href="#projects">{t.explore}<span className="explore-arrow" aria-hidden="true"><ArrowRight/></span></a>}
        {content.enabled.contact && <a className="btn btn-outline" href="#contact"><MessageCircleMore aria-hidden="true"/>{t.contactMe}</a>}
      </div>
      {logos.length > 0 && <div className="hero-technologies">
        <div>{locale === 'ar' ? 'أعمل باستخدام' : 'I work with'}</div>
        <ul>{logos.map(tech =>
          <li key={tech.src + tech.id} title={tech.label}>
            <img src={tech.src} alt={tech.label} onError={event => { event.currentTarget.hidden = true; }}/>
          </li>
        )}</ul>
      </div>}
    </div>
  </section>;
}
