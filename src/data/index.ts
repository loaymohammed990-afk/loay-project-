import translations from "./i18n.json";
import type { Portfolio, Locale } from "../types";

export const dictionary = translations;
export type Copy = typeof translations.ar;
export const navigation = [
  "home",
  "projects",
  "about",
  "experiences",
  "skills",
  "certificates",
  "services",
  "contact",
] as const;
export function safeExternal(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}
export function assetUrl(value?: string): string | undefined {
  if (value?.startsWith("http://") || value?.startsWith("https://")) {
    try {
      const url = new URL(value),
        base = new URL(
          import.meta.env.VITE_PUBLIC_API_BASE_URL ||
            "http://localhost:3000/api/v1",
        );
      const prefix = base.pathname.replace(/\/$/, "") + "/public/media/";
      if (
        url.origin === base.origin &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash &&
        url.pathname.startsWith(prefix) &&
        /^(portrait|project_cover|project_gallery|certificate|cv|og_image|other)\/[a-f0-9-]{36}\.(webp|pdf)$/.test(
          url.pathname.slice(prefix.length),
        ) &&
        (url.protocol === "https:" ||
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      )
        return url.href;
    } catch {
      /* Continue to the configured CDN and legacy asset checks. */
    }
  }
  if (value?.startsWith("https://")) {
    try {
      const origin = import.meta.env.VITE_MEDIA_ORIGIN;
      const url = new URL(value);
      return origin &&
        url.origin === new URL(origin).origin &&
        !url.username &&
        !url.password
        ? url.href
        : undefined;
    } catch {
      return undefined;
    }
  }
  if (!value || !/^\/(?!\/)[\w./-]+$/.test(value) || value.includes(".."))
    return undefined;
  return `${import.meta.env.BASE_URL}${value.slice(1)}`;
}
export function initialPreference<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  try {
    const value = localStorage.getItem(key);
    return allowed.includes(value as T) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}
export function setMetadata(
  locale: Locale,
  data: Portfolio,
  copy = dictionary[locale],
  settings?: {
    siteTitle: Record<Locale, string>;
    siteDescription: Record<Locale, string>;
    robotsIndexingEnabled: boolean;
    siteOrigin: string;
    ogImage?: string;
  },
) {
  const { profile } = data;
  const title =
    settings?.siteTitle[locale] ||
    `${profile.name[locale]} — ${profile.role[locale]}`;
  let robots = document.querySelector('meta[name="robots"]');
  if (!robots) {
    robots = document.createElement("meta");
    robots.setAttribute("name", "robots");
    document.head.append(robots);
  }
  robots.setAttribute(
    "content",
    settings?.robotsIndexingEnabled ? "index,follow" : "noindex,nofollow",
  );
  document.querySelector('link[rel="canonical"]')?.remove();
  if (settings?.siteOrigin) {
    const link = document.createElement("link");
    link.rel = "canonical";
    link.href = settings.siteOrigin;
    document.head.append(link);
  }
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  document.title = title;
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute("content", settings?.siteDescription[locale] || copy.intro);
  document
    .querySelector('meta[property="og:title"]')
    ?.setAttribute("content", title);
  document
    .querySelector('meta[property="og:description"]')
    ?.setAttribute("content", settings?.siteDescription[locale] || copy.intro);
  document
    .querySelector('meta[property="og:locale"]')
    ?.setAttribute("content", locale === "ar" ? "ar_AR" : "en_US");
  const socialImage = assetUrl(settings?.ogImage);
  document.querySelector('meta[property="og:image"]')?.remove();
  if (socialImage) {
    const meta = document.createElement("meta");
    meta.setAttribute("property", "og:image");
    meta.content = socialImage;
    document.head.append(meta);
  }
}
