import { useContext, useId } from "react";
import { FieldErrors } from "./Feedback";
import { ApiError, describeError } from "./errors";
type Lang = "ar" | "en";
const labels: Record<string, [string, string]> = {
  name: ["الاسم", "Name"],
  initials: ["الأحرف البديلة", "Initials"],
  role: ["المسمى / الدور", "Role"],
  education: ["التعليم", "Education"],
  email: ["البريد", "Email"],
  phone: ["الهاتف", "Phone"],
  github: ["GitHub", "GitHub"],
  whatsapp: ["واتساب", "WhatsApp"],
  linkedin: ["LinkedIn", "LinkedIn"],
  portraitMediaId: ["الصورة الشخصية", "Portrait"],
  cvMediaId: ["السيرة PDF", "CV PDF"],
  certificateMediaId: ["ملف الشهادة PDF", "Certificate PDF"],
  issuer: ["الجهة المانحة", "Issuing organization"],
  issuedAt: ["تاريخ الإصدار", "Issue date"],
  credentialId: ["رقم الشهادة (اختياري)", "Credential ID (optional)"],
  credentialUrl: ["رابط التحقق (اختياري)", "Verification URL (optional)"],
  coverMediaId: ["صورة الغلاف", "Cover"],
  galleryMediaIds: ["معرض الصور", "Gallery"],
  ogImageMediaId: ["صورة المشاركة", "Social image"],
  phoneConfirmed: ["اعتماد الهاتف", "Confirm phone"],
  englishNameConfirmed: [
    "اعتماد تهجئة الاسم الإنجليزي",
    "Confirm English spelling",
  ],
  showEmail: ["عرض البريد", "Show email"],
  showPhone: ["عرض الهاتف", "Show phone"],
  showWhatsapp: ["عرض واتساب", "Show WhatsApp"],
  id: ["المعرّف (إنجليزي مثل my-project)", "Stable slug"],
  title: ["العنوان", "Title"],
  description: ["الوصف المعتمد", "Approved description"],
  details: ["تفاصيل إضافية (اختياري)", "Additional details (optional)"],
  clientName: ["العميل (اختياري)", "Client (optional)"],
  category: ["التصنيف", "Category"],
  illustrative: ["تصميم توضيحي", "Illustrative visual"],
  image: ["الصورة المحلية الموروثة", "Legacy image"],
  technologies: ["التقنيات المؤكدة فقط", "Confirmed technologies only"],
  demo: ["رابط المشروع", "Live URL"],
  repository: ["المستودع", "Repository"],
  isFeatured: ["إبراز المشروع", "Featured"],
  sortOrder: ["الترتيب", "Order"],
  icon: ["الأيقونة", "Icon"],
  isVisible: ["ظاهر", "Visible"],
  items: ["المهارات", "Skills"],
  label: ["اسم المهارة", "Skill label"],
  groups: ["مجموعات المهارات", "Skill groups"],
  ar: ["العربية", "Arabic"],
  en: ["الإنجليزية", "English"],
  enabled: ["الأقسام المفعلة", "Enabled sections"],
  home: ["الرئيسية", "Home"],
  about: ["عني", "About"],
  projects: ["المشاريع", "Projects"],
  skills: ["المهارات", "Skills"],
  certificates: ["الشهادات", "Certificates"],
  services: ["الخدمات", "Services"],
  contact: ["التواصل", "Contact"],
  siteTitle: ["عنوان الموقع", "Site title"],
  siteDescription: ["وصف الموقع", "Site description"],
  siteOrigin: ["عنوان الموقع (اختياري)", "Site origin (optional)"],
  robotsIndexingEnabled: ["السماح بالفهرسة", "Allow indexing"],
  defaultLocale: ["اللغة الافتراضية", "Default language"],
  defaultTheme: ["الثيم الافتراضي", "Default theme"],
  themePreset: ["ألوان الموقع", "Site colors"],
  contactAnchor: ["قسم التواصل", "Contact anchor"],
  headline: ["العنوان الرئيسي", "Headline"],
  headlineAccent: ["الجزء المميز من العنوان", "Headline accent"],
  intro: ["المقدمة", "Intro"],
  interest: ["نص التوفر", "Availability text"],
  hello: ["الترحيب", "Greeting"],
  bio: ["النبذة", "Biography"],
  bioMore: ["تكملة النبذة", "More biography"],
  steps: ["خطوات العمل", "Process steps"],
  rights: ["الحقوق", "Copyright"],
  detailNote: ["وصف الاهتمام بالتفاصيل", "Detail note"],
  aboutTag: ["وسم قسم عني", "About tag"],
  aboutTitle: ["عنوان قسم عني", "About title"],
  aboutAccent: ["العنوان المميز — عني", "About accent"],
  aboutIntro: ["مقدمة عني", "About intro"],
  aboutQuote: ["عبارة عني", "About quote"],
  experienceValue: ["وصف التجربة المعتمد", "Approved experience"],
  projectsTag: ["وسم المشاريع", "Projects tag"],
  projectsTitle: ["عنوان المشاريع", "Projects title"],
  projectsAccent: ["العنوان المميز — المشاريع", "Projects accent"],
  projectsIntro: ["مقدمة المشاريع", "Projects intro"],
  projectNote: ["ملاحظة توثيق المشاريع", "Project note"],
  skillsTag: ["وسم المهارات", "Skills tag"],
  skillsTitle: ["عنوان المهارات", "Skills title"],
  skillsAccent: ["العنوان المميز — المهارات", "Skills accent"],
  skillsIntro: ["مقدمة المهارات", "Skills intro"],
  toolQuote: ["عبارة الأدوات", "Tool quote"],
  toolNote: ["ملاحظة الأدوات", "Tool note"],
  servicesTag: ["وسم الخدمات", "Services tag"],
  servicesTitle: ["عنوان الخدمات", "Services title"],
  servicesAccent: ["العنوان المميز — الخدمات", "Services accent"],
  servicesIntro: ["مقدمة الخدمات", "Services intro"],
  process: ["عنوان خطوات العمل", "Process heading"],
  contactTag: ["وسم التواصل", "Contact tag"],
  contactTitle: ["عنوان التواصل", "Contact title"],
  contactAccent: ["العنوان المميز — التواصل", "Contact accent"],
  contactIntro: ["مقدمة التواصل", "Contact intro"],
  formTitle: ["عنوان النموذج", "Form title"],
  formIntro: ["مقدمة النموذج", "Form intro"],
};
const choices: Record<string, string[]> = {
  category: ["project", "training"],
  icon: ["code", "figma", "phone", "globe", "dashboard", "sparkles"],
  defaultLocale: ["ar", "en"],
  defaultTheme: ["dark", "light"],
  themePreset: ["original", "blue"],
  contactAnchor: ["#contact"],
};
export function Editor({
  value,
  onChange,
  lang,
  media,
  path = "",
  locked = false,
}: {
  value: any;
  onChange: (v: any) => void;
  lang: Lang;
  media: any[];
  path?: string;
  locked?: boolean;
}) {
  const validation = useContext(FieldErrors);
  const errorId = useId();
  const issues =
    validation.error instanceof ApiError
      ? validation.error.details.filter(
          (d) =>
            Array.isArray(d.path) &&
            d.path.filter((p: any) => p !== "data").join(".") === path,
        )
      : [];
  const fieldError = issues.length
    ? describeError(new ApiError("VALIDATION_ERROR", 422, issues), lang)
        .details[0]
    : undefined;
  const invalidProps = {
    "aria-invalid": !!fieldError,
    "aria-describedby": fieldError ? errorId : undefined,
  };
  const field = path.split(".").at(-1) || "",
    label = labels[field]?.[lang === "ar" ? 0 : 1] || field;
  if (
    value === null ||
    field.endsWith("MediaId") ||
    field === "galleryMediaIds"
  ) {
    const options = media.filter(
      (m) =>
        m.status === "ready" &&
        (["cvMediaId", "certificateMediaId"].includes(field)
          ? m.mimeType === "application/pdf"
          : m.mimeType !== "application/pdf"),
    );
    const select = (val: string, change: (v: any) => void) => (
      <select
        aria-label={label}
        value={val || ""}
        onChange={(e) => change(e.target.value || null)}
      >
        <option value="">{lang === "ar" ? "بدون ملف" : "No file"}</option>
        {options.map((m) => (
          <option key={m._id} value={m._id}>
            {m.originalName} ({m.kind})
          </option>
        ))}
      </select>
    );
    if (Array.isArray(value))
      return (
        <fieldset>
          <legend>{label}</legend>
          {value.map((id, i) => (
            <div className="array-row" key={i}>
              {select(id, (v) =>
                onChange(value.map((x, n) => (n === i ? v : x))),
              )}
              <button
                type="button"
                onClick={() => onChange(value.filter((_, n) => n !== i))}
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange([...value, options[0]?._id].filter(Boolean))
            }
          >
            ＋
          </button>
        </fieldset>
      );
    return (
      <label>
        {label}
        {select(value, onChange)}
      </label>
    );
  }
  if (Array.isArray(value))
    return (
      <fieldset>
        <legend>{label}</legend>
        {value.map((item, i) => (
          <div className="array-row" key={i}>
            <Editor
              value={item}
              lang={lang}
              media={media}
              path={`${path}.${i}`}
              onChange={(v) => onChange(value.map((x, n) => (n === i ? v : x)))}
            />
            <div className="row-actions">
              <button
                type="button"
                disabled={i === 0}
                aria-label="Move up"
                onClick={() => {
                  const a = [...value];
                  [a[i - 1], a[i]] = [a[i], a[i - 1]];
                  onChange(
                    a.map((g, n) =>
                      typeof g === "object" ? { ...g, sortOrder: n } : g,
                    ),
                  );
                }}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label="Remove"
                onClick={() => onChange(value.filter((_, n) => n !== i))}
              >
                ×
              </button>
            </div>
          </div>
        ))}
        {field !== "steps" && (
          <button
            type="button"
            onClick={() =>
              onChange([
                ...value,
                field === "groups"
                  ? {
                      id: "new-group",
                      title: { ar: "", en: "" },
                      items: [],
                      sortOrder: value.length,
                      isVisible: true,
                    }
                  : field === "items"
                    ? {
                        id: `skill-${value.length + 1}`,
                        label: "",
                        sortOrder: value.length,
                        isVisible: true,
                      }
                    : "",
              ])
            }
          >
            {lang === "ar" ? "إضافة" : "Add"}
          </button>
        )}
      </fieldset>
    );
  if (typeof value === "object")
    return (
      <fieldset className={"ar" in value && "en" in value ? "bilingual" : ""}>
        <legend>{label}</legend>
        {Object.entries(value)
          .filter(
            ([key]) =>
              !["phoneConfirmed", "englishNameConfirmed"].includes(key),
          )
          .map(([key, v]) => (
            <Editor
              key={key}
              value={v}
              path={path ? `${path}.${key}` : key}
              lang={lang}
              media={media}
              locked={locked}
              onChange={(next) => onChange({ ...value, [key]: next })}
            />
          ))}
      </fieldset>
    );
  if (typeof value === "boolean")
    return (
      <label className="toggle">
        <input
          type="checkbox"
          checked={value}
          onChange={(e) => onChange(e.target.checked)}
        />
        {label}
      </label>
    );
  if (choices[field])
    return (
      <label>
        {label}
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {choices[field].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    );
  const text = String(value ?? "");
  return (
    <label>
      {label}
      {typeof value === "number" ? (
        <input
          {...invalidProps}
          type="number"
          min="0"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      ) : text.length > 120 ||
        ["description", "details", "bio", "bioMore", "intro", "message"].some(
          (k) => path.includes(k),
        ) ? (
        <textarea
          {...invalidProps}
          dir={field === "en" ? "ltr" : field === "ar" ? "rtl" : undefined}
          value={text}
          rows={3}
          maxLength={6000}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          {...invalidProps}
          dir={field === "en" ? "ltr" : field === "ar" ? "rtl" : undefined}
          value={text}
          disabled={locked && path === "id"}
          type={field === "issuedAt" ? "date" : field === "credentialUrl" ? "url" : "text"}
          placeholder={field === "id" ? "my-project" : undefined}
          maxLength={field === "id" ? 100 : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {fieldError && (
        <small id={errorId} className="field-error">
          {fieldError}
        </small>
      )}
    </label>
  );
}
