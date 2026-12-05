import { Award, ExternalLink, FileText } from 'lucide-react';
import { assetUrl, safeExternal, type Copy } from '../data';
import { usePortfolio } from '../api/portfolio';
import type { Locale } from '../types';

export default function Certificates({ t, locale }: { t: Copy; locale: Locale }) {
  const { certificates = [], content } = usePortfolio();
  return <section className="section certificates-section" id="certificates" hidden={content.enabled.certificates === false}>
    <div className="container">
      <div className="section-heading" data-reveal><span className="eyebrow">{t.certificatesTag}</span><h2>{t.certificatesTitle} <span className="text-gradient">{t.certificatesAccent}</span></h2><p>{t.certificatesIntro}</p></div>
      {certificates.length ? <div className="certificates-grid">{certificates.map(certificate => {
        const image = assetUrl(certificate.image), document = assetUrl(certificate.document), credential = safeExternal(certificate.credentialUrl);
        const date = certificate.issuedAt && /^\d{4}-\d{2}-\d{2}$/.test(certificate.issuedAt) ? new Date(`${certificate.issuedAt}T00:00:00Z`) : undefined;
        return <article className="certificate-card" key={certificate.id} data-reveal>
          {image ? <a className="certificate-preview" href={image} target="_blank" rel="noopener noreferrer" aria-label={`${t.certificateView} — ${certificate.title[locale]}`}><img src={image} alt={certificate.title[locale]} loading="lazy" width="720" height="510"/></a> : <div className="certificate-placeholder" aria-hidden="true"><Award size={52}/></div>}
          <div className="certificate-body"><span className="certificate-issuer">{certificate.issuer[locale]}</span><h3>{certificate.title[locale]}</h3>
            {date && !Number.isNaN(date.getTime()) && <p className="certificate-date">{t.certificateIssued} · <time dateTime={certificate.issuedAt}>{new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC', calendar: 'gregory' }).format(date)}</time></p>}
            {certificate.credentialId && <p className="certificate-id">{t.certificateId}: <bdi>{certificate.credentialId}</bdi></p>}
            {(document || credential) && <div className="certificate-links">{document && <a className="text-link" href={document} target="_blank" rel="noopener noreferrer" aria-label={`${t.certificatePdf} — ${certificate.title[locale]}`}><FileText size={18} aria-hidden="true"/>{t.certificatePdf}</a>}{credential && <a className="text-link" href={credential} target="_blank" rel="noopener noreferrer" aria-label={`${t.certificateVerify} — ${certificate.title[locale]}`}><ExternalLink size={18} aria-hidden="true"/>{t.certificateVerify}</a>}</div>}
          </div>
        </article>;
      })}</div> : <div className="certificates-empty" data-reveal><span className="certificate-empty-icon"><Award size={36} aria-hidden="true"/></span><h3>{t.certificatesEmpty}</h3><p>{t.certificatesEmptyNote}</p></div>}
    </div>
  </section>;
}
