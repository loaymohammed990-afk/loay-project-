import TechnologyPill from './components/TechnologyPill';
import { useEffect, useRef, useState } from 'react';
import { Braces, CirclePlus, Code2, Figma, GitBranch, GraduationCap, LayoutDashboard, Mail, MonitorSmartphone, MousePointer2, PanelsTopLeft, PanelTop, Phone, Plus, MessagesSquare, ScanEye, TerminalSquare } from 'lucide-react';
import Header from './components/Header';
import Hero, { SocialLinks } from './components/Hero';
import ProjectModal from './components/ProjectModal';
import ContactForm from './components/ContactForm';
import Experiences from './components/Experiences';
import Certificates from './components/Certificates';
import { assetUrl, dictionary, initialPreference, setMetadata } from './data';
import { usePortfolio } from './api/portfolio';
import type { Locale, Project } from './types';
import { usePortfolioMotion } from './motion/usePortfolioMotion';

function SectionHeading({ tag, title, accent, description }: { tag: string; title: string; accent: string; description: string }) {
  return <div className="section-heading" data-reveal><span className="eyebrow">{tag}</span><h2>{title} <span className="text-gradient">{accent}</span></h2><p>{description}</p></div>;
}
const serviceIcons = { code: Braces, figma: Figma, phone: MonitorSmartphone, globe: PanelTop, dashboard: LayoutDashboard, sparkles: MousePointer2 };
const skillIcons = { fundamentals: Code2, frameworks: PanelsTopLeft, 'version-control': GitBranch };

export default function App() {
  const portfolio = usePortfolio();
  const [locale, setLocale] = useState<Locale>(() => initialPreference('portfolio-locale', ['ar', 'en'], portfolio.settings.defaultLocale));
  const [theme, setTheme] = useState<'dark' | 'light'>(() => initialPreference('portfolio-theme', ['dark', 'light'], portfolio.settings.defaultTheme));
  const [filter, setFilter] = useState<'all' | 'project' | 'training'>('all');
  const [selected, setSelected] = useState<Project | null>(null);
  const [active, setActive] = useState('home');
  const [cv, setCv] = useState<string>();
  const motionScope = useRef<HTMLDivElement>(null);
  usePortfolioMotion(motionScope, portfolio, filter);
  const t = {...dictionary[locale], ...portfolio.content[locale]};
  const { profile } = portfolio;
  useEffect(() => {
    setMetadata(locale, portfolio, t, portfolio.settings);
    try { localStorage.setItem('portfolio-locale', locale); } catch { /* Preferences are optional. */ }
  }, [locale, portfolio]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.palette = portfolio.settings.themePreset;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0c0e' : '#faf9f6');
    try { localStorage.setItem('portfolio-theme', theme); } catch { /* Preferences are optional. */ }
  }, [theme, portfolio.settings.themePreset]);
  useEffect(() => {
    const controller = new AbortController();
    const path = assetUrl(profile.cv);
    setCv(undefined);
    if (path?.startsWith("https://")) { setCv(path); return () => controller.abort(); }
    if (path && /\.pdf$/i.test(path)) {
      void fetch(path, { signal: controller.signal }).then(async response => {
        if (!response.ok) return;
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-') setCv(path);
      }).catch(() => { /* A missing or invalid CV must not create a broken link. */ });
    }
    return () => controller.abort();
  }, [profile.cv]);
  useEffect(() => {
    const sections = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) setActive(entry.target.id); }), { rootMargin: '-15% 0px -55% 0px' });
    document.querySelectorAll('main section[id]').forEach(item => sections.observe(item));
    return () => sections.disconnect();
  }, [filter, portfolio]);
  const projects = portfolio.projects.filter(project => filter === 'all' || project.category === filter);

  return <>
    <a className="skip-link" href="#main">{t.skip}</a>
    <div className="site-shell" ref={motionScope}><div className="scroll-progress" aria-hidden="true"/>
      <Header cv={cv} t={t} locale={locale} theme={theme} active={active} onLocale={() => setLocale(locale === 'ar' ? 'en' : 'ar')} onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}/>
      <main id="main" tabIndex={-1}>
        {portfolio.content.enabled.home && <Hero t={t} locale={locale}/>}
        <div className="specialty-bar"><div className="container">{[{ label: t.frontend, icon: Braces }, { label: t.responsive, icon: MonitorSmartphone }, { label: t.thoughtful, icon: ScanEye }, { label: t.learning, icon: GitBranch }].map(({ label, icon: Icon }) => <span key={label}><Icon size={20} aria-hidden="true"/>{label}</span>)}</div></div>
        <section className="section projects-section" id="projects" hidden={!portfolio.content.enabled.projects}><div className="container">
          <div className="projects-header"><SectionHeading tag={t.projectsTag} title={t.projectsTitle} accent={t.projectsAccent} description={t.projectsIntro}/><div className="project-filters" role="group" aria-label={t.filterLabel}>{(['all', 'project', 'training'] as const).map(value => <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)} className={filter === value ? 'filter-active' : ''}>{value === 'all' ? t.all : value === 'project' ? t.projectFilter : t.trainingFilter}</button>)}</div></div>
          <div className="projects-grid">{projects.map(project => <article className="project-card" key={project.id} data-reveal>
            <button className="project-cover" onClick={() => setSelected(project)} aria-label={`${t.details} — ${project.name[locale]}${project.illustrative ? ` — ${t.illustration}` : ''}`}><img src={assetUrl(project.image)} width="960" height="600" alt={project.illustrative ? `${t.illustration} — ${project.name[locale]}` : project.name[locale]} loading="lazy"/>{project.illustrative && <span className="project-cover-note">{t.illustration}</span>}</button>
            <div className="project-info"><span className={`project-category ${project.category === 'training' ? 'training-badge' : ''}`}>{project.category === 'training' ? t.training : t.project}</span>{project.isFeatured && <span className="project-category featured-label">{locale === 'ar' ? 'مشروع مميز' : 'Featured'}</span>}<h3>{project.name[locale]}</h3><p className="project-description">{project.description[locale]}</p><button className="text-link" onClick={() => setSelected(project)}><CirclePlus size={18} aria-hidden="true"/>{t.details}</button></div>
          </article>)}</div><p className="projects-disclaimer">{t.projectNote}</p>
        </div></section>
        <section className="section about-section" id="about" hidden={!portfolio.content.enabled.about}><div className="container">
          <SectionHeading tag={t.aboutTag} title={t.aboutTitle} accent={t.aboutAccent} description={t.aboutIntro}/>
          <div className="about-layout"><div className="about-story" data-reveal><span className="about-quote" aria-hidden="true">“</span><h3>{t.aboutQuote}</h3><p>{t.bio}</p><p>{t.bioMore}</p>{cv && <a className="btn btn-outline" href={cv} download>{t.cv}</a>}</div>
            <div className="about-highlights" data-reveal>{[{ icon: GraduationCap, title: t.education, value: profile.education[locale] }, { icon: TerminalSquare, title: t.experience, value: t.experienceValue }, { icon: Code2, title: t.focus, value: profile.role[locale] }].map(({ icon: Icon, title, value }) => <div className="about-card" key={title}><span className="about-card-icon"><Icon size={24} aria-hidden="true"/></span><h3>{title}</h3><p>{value}</p></div>)}</div>
          </div>
        </div></section>
        <Experiences t={t} locale={locale}/>
        <section className="section skills-section" id="skills" hidden={!portfolio.content.enabled.skills}><div className="container">
          <SectionHeading tag={t.skillsTag} title={t.skillsTitle} accent={t.skillsAccent} description={t.skillsIntro}/>
          <div className="skills-layout"><div className="skills-feature" data-reveal><div className="skills-feature-top"><TerminalSquare size={25} aria-hidden="true"/><span>{t.toolbox}</span></div><h3>{t.toolQuote}</h3><p>{t.toolNote}</p></div>
            <div className="skills-groups">{portfolio.skillGroups.map(group => { const Icon = skillIcons[group.id as keyof typeof skillIcons] ?? Code2; return <div className="skill-group" key={group.id} data-reveal><h3><Icon size={20} aria-hidden="true"/>{group.title[locale]}</h3><div className="skill-pills">{group.items.map(item => <TechnologyPill key={item.id} technology={item}/>)}</div></div>; })}</div>
          </div>
        </div></section>
        <Certificates t={t} locale={locale}/>
        <section className="section services-section" id="services" hidden={!portfolio.content.enabled.services}><div className="container">
          <SectionHeading tag={t.servicesTag} title={t.servicesTitle} accent={t.servicesAccent} description={t.servicesIntro}/>
          <div className="services-grid">{portfolio.services.map(service => { const Icon = serviceIcons[service.icon as keyof typeof serviceIcons] ?? Code2; return <article className="service-card" key={service.id} data-reveal><details name="portfolio-services"><summary><span className="service-icon"><Icon size={24} aria-hidden="true"/></span><h3>{service.title[locale]}</h3><Plus className="service-plus" size={22} aria-hidden="true"/></summary><div className="service-body"><p>{service.description[locale]}</p><a className="text-link" href="#contact" aria-label={`${t.serviceContact} — ${service.title[locale]}`}>{t.serviceContact}</a></div></details></article>; })}</div>
          <div className="process-line" data-reveal><h3>{t.process}</h3><ol>{t.steps.map((step, index) => { const Icon = [MessagesSquare, PanelsTopLeft, Code2, ScanEye][index]; return <li key={step}><Icon size={22} aria-hidden="true"/><span>{step}</span></li>; })}</ol></div>
        </div></section>
        <section className="section contact-section" id="contact" hidden={!portfolio.content.enabled.contact}><div className="container contact-grid">
          <div className="contact-copy" data-reveal><span className="eyebrow">{t.contactTag}</span><h2>{t.contactTitle}<br/><span className="text-gradient">{t.contactAccent}</span></h2><p>{t.contactIntro}</p><div className="contact-channels">{profile.email && <div className="contact-item"><span className="contact-item-icon"><Mail size={21} aria-hidden="true"/></span><div><small>{t.email}</small><a href={`mailto:${profile.email}`} dir="ltr">{profile.email}</a></div></div>}{profile.phone && <div className="contact-item"><span className="contact-item-icon"><Phone size={22} aria-hidden="true"/></span><div><small>{t.phone}</small><a href={`tel:${profile.phone}`} dir="ltr">{profile.phone}</a></div></div>}</div><SocialLinks t={t}/></div>
          <div data-reveal><ContactForm t={t} locale={locale}/></div>
        </div></section>
      </main>
      <footer className="footer"><div className="container footer-inner"><a className="footer-brand" href="#home" aria-label={`LM. — ${t.homeLabel}`} dir="ltr">LM<span>.</span></a><p>{profile.name[locale]} · {profile.role[locale]}<br/>© {new Date().getFullYear()} · {t.rights}</p><a className="back-top" href="#home">{t.backTop}</a></div></footer>
    </div>
    {selected && <ProjectModal project={portfolio.projects.find(project => project.id === selected.id) || selected} locale={locale} t={t} onClose={() => setSelected(null)}/>}
  </>;
}



