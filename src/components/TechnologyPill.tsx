import { assetUrl } from '../data';
import type { Technology } from '../types';

export default function TechnologyPill({ technology }: { technology: Technology }) {
  const image = assetUrl(technology.image);
  return <span className="technology-pill" dir="ltr">
    {image && <img src={image} alt="" width="24" height="24" loading="lazy" onError={e => { e.currentTarget.hidden = true; }}/>}
    {technology.label}
  </span>;
}
