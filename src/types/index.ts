export type Locale = 'ar' | 'en';
export type Localized = Record<Locale, string>;
export interface Technology { id: string; label: string; image?: string }
export interface Experience {
  id: string;
  title: Localized;
  organization: Localized;
  location?: Localized;
  description: Localized;
  startDate: string;
  endDate?: string;
  isCurrent: boolean;
}
export interface Certificate {
  id: string;
  title: Localized;
  issuer: Localized;
  issuedAt?: string;
  credentialId?: string;
  credentialUrl?: string;
  image?: string;
  document?: string;
}
export interface Project {
  id: string;
  name: Localized;
  category: 'project' | 'training';
  description: Localized;
  image: string;
  illustrative: boolean;
  technologyIds?: string[];
  technologies?: Technology[];
  role?: Localized;
  demo?: string;
  repository?: string;
  gallery?: string[];
  details?: Localized;
  isFeatured?: boolean;
}
export interface Portfolio {
  heroTechnologies?: Technology[];
  profile: {
    name: Localized;
    initials: string;
    role: Localized;
    education: Localized;
    email: string;
    phone: string;
    github: string;
    whatsapp: string;
    portrait?: string;
    cv?: string;
    linkedin?: string;
  };
  skillGroups: { id: string; title: Localized; items: Technology[] }[];
  projects: Project[];
  certificates?: Certificate[];
  experiences?: Experience[];
  services: { id: string; icon: string; title: Localized; description: Localized }[];
}
