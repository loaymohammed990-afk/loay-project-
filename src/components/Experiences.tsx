import { Building2, MapPin } from 'lucide-react';
import { usePortfolio } from '../api/portfolio';
import type { Copy } from '../data';
import type { Locale } from '../types';

export default function Experiences({ t, locale }: { t: Copy; locale: Locale }) {
  const { experiences = [], content } = usePortfolio();
  const formatDate = (value: string) => new Intl.DateTimeFormat(locale, {
    month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
  return <section className="section experiences-section" id="experiences" hidden={content.enabled.experiences === false}>
    <div className="container">
      <div className="section-heading" data-reveal><span className="eyebrow">{t.experiencesTag}</span><h2>{t.experiencesTitle} <span className="text-gradient">{t.experiencesAccent}</span></h2><p>{t.experiencesIntro}</p></div>
      {experiences.length ? <ol className="experience-timeline">{experiences.map(experience => <li key={experience.id} className="experience-entry" data-reveal>
        <article className="experience-card">
          <div className="experience-period"><time dateTime={experience.startDate}>{formatDate(experience.startDate)}</time><span aria-hidden="true"> — </span>{experience.isCurrent ? <span className="experience-current">{t.experiencePresent}</span> : experience.endDate && <time dateTime={experience.endDate}>{formatDate(experience.endDate)}</time>}</div>
          <h3>{experience.title[locale]}</h3>
          <p className="experience-organization"><Building2 size={18} aria-hidden="true"/>{experience.organization[locale]}</p>
          {experience.location?.[locale] && <p className="experience-location"><MapPin size={16} aria-hidden="true"/>{experience.location[locale]}</p>}
          <p className="experience-description">{experience.description[locale]}</p>
        </article>
      </li>)}</ol> : <div className="certificates-empty" data-reveal><span className="certificate-empty-icon"><Building2 size={36} aria-hidden="true"/></span><h3>{t.experiencesEmpty}</h3><p>{t.experiencesEmptyNote}</p></div>}
    </div>
  </section>;
}
