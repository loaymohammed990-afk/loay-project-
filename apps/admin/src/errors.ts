// Pure client error helpers shared by the admin and public contact form.
export type ErrorLocale = "ar" | "en";
export class ApiError extends Error {
  constructor(
    public code: string,
    public status = 0,
    public details: any[] = [],
    public requestId?: string,
  ) {
    super(code);
    this.name = "ApiError";
  }
}
const copy: Record<string, [string, string]> = {
  TECHNOLOGY_IN_USE: ["التقنية مرتبطة بمشروع. أزل ارتباطها من المشاريع قبل حذفها أو تغيير معرّفها.", "This technology is used by a project. Remove project references before deleting it or changing its ID."],
  TECHNOLOGY_UNAVAILABLE: ["اختر تقنيات موجودة وانشرها من قسم المهارات أولًا، ثم حدّث قائمة المشاريع.", "Choose existing technologies and publish them in Skills first, then refresh Projects."],
  NETWORK_ERROR: [
    "تعذر الاتصال بالخادم. تحقق من اتصالك ثم أعد المحاولة.",
    "Cannot reach the server. Check your connection and try again.",
  ],
  TIMEOUT: [
    "استغرق الطلب وقتًا طويلًا. أعد المحاولة بعد التحقق من الاتصال.",
    "The request timed out. Check your connection and try again.",
  ],
  INVALID_RESPONSE: [
    "وصل رد غير متوقع من الخادم. أعد المحاولة بعد قليل.",
    "The server returned an unexpected response. Try again shortly.",
  ],
  VALIDATION_ERROR: [
    "راجع الحقول التالية ثم احفظ مجددًا.",
    "Check the following fields and save again.",
  ],
  INVALID_CREDENTIALS: [
    "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    "The email or password is incorrect.",
  ],
  UNAUTHORIZED: [
    "انتهت جلسة الدخول. سجّل الدخول مجددًا للمتابعة.",
    "Your session has expired. Sign in again to continue.",
  ],
  CURRENT_PASSWORD_INCORRECT: [
    "كلمة المرور الحالية غير صحيحة.",
    "The current password is incorrect.",
  ],
  FORBIDDEN: [
    "لا يمكن تنفيذ هذا الطلب. حدّث الصفحة وسجّل الدخول مجددًا.",
    "This request is not allowed. Refresh the page and sign in again.",
  ],
  NOT_FOUND: [
    "العنصر غير موجود أو لم يعد متاحًا. حدّث القائمة.",
    "This item is no longer available. Refresh the list.",
  ],
  DUPLICATE_IDENTIFIER: [
    "هذا المعرّف مستخدم بالفعل. اختر معرّفًا آخر.",
    "This identifier is already in use. Choose another one.",
  ],
  REVISION_CONFLICT: [
    "تم تعديل هذا المحتوى في مكان آخر. انسخ تعديلاتك، ثم أعد فتح أحدث نسخة قبل الحفظ.",
    "This content changed elsewhere. Copy your edits, then reopen the latest version before saving.",
  ],
  CONFLICT: [
    "تعذر إتمام العملية بسبب تعارض. حدّث البيانات ثم أعد المحاولة.",
    "The operation conflicts with the current data. Refresh and try again.",
  ],
  MEDIA_IN_USE: [
    "الملف مستخدم في المحتوى. أزل ارتباطه من جميع المواضع قبل حذفه.",
    "This file is in use. Remove its content references before deleting it.",
  ],
  MEDIA_NOT_READY: [
    "الملف المحدد غير متاح. اختر ملفًا جاهزًا من المكتبة.",
    "The selected file is unavailable. Choose a ready file from the library.",
  ],
  MEDIA_TYPE_MISMATCH: [
    "نوع الملف غير مناسب لهذا الحقل. استخدم صورة أو PDF للسيرة الذاتية.",
    "This file does not match the field. Use an image, or a PDF for the CV.",
  ],
  FILE_TOO_LARGE: [
    "حجم الملف يتجاوز الحد المسموح: الصور حتى 5 ميغابايت وPDF حتى 10 ميغابايت.",
    "The file is too large: images up to 5 MiB, PDFs up to 10 MiB.",
  ],
  UNSUPPORTED_MEDIA_TYPE: [
    "الملف غير صالح أو نوعه غير مدعوم. استخدم PNG أو JPEG أو WebP أو AVIF، أو PDF صالحًا للسيرة.",
    "The file is invalid or unsupported. Use PNG, JPEG, WebP, AVIF, or a valid CV PDF.",
  ],
  RATE_LIMITED: [
    "طلبات كثيرة خلال وقت قصير. انتظر قليلًا قبل إعادة المحاولة.",
    "Too many requests. Please wait before trying again.",
  ],
  STORAGE_UNAVAILABLE: [
    "رفع الملفات غير متاح حاليًا. يلزم استكمال إعداد خدمة التخزين.",
    "Uploads are unavailable. The storage service needs to be configured.",
  ],
  SERVICE_UNAVAILABLE: [
    "الخدمة غير متاحة مؤقتًا. أعد المحاولة بعد قليل.",
    "The service is temporarily unavailable. Please try again shortly.",
  ],
  PUBLISH_INCOMPLETE: [
    "أكمل البيانات المطلوبة بالعربية والإنجليزية واختر صورة الغلاف قبل الحفظ.",
    "Complete the required Arabic and English content and choose a cover before saving.",
  ],
  BAD_REQUEST: [
    "الطلب غير صالح. راجع البيانات ثم أعد المحاولة.",
    "The request is invalid. Review the data and try again.",
  ],
  SERVER_ERROR: [
    "تعذر إتمام العملية بسبب مشكلة في الخادم. أعد المحاولة بعد قليل.",
    "A server problem prevented this operation. Please try again shortly.",
  ],
};
const fields: Record<string, [string, string]> = {
  id: ["المعرّف", "Identifier"],
  name: ["الاسم", "Name"],
  title: ["العنوان", "Title"],
  organization: ["الشركة / الجهة", "Company / organization"],
  location: ["الموقع", "Location"],
  startDate: ["تاريخ البداية", "Start date"],
  endDate: ["تاريخ النهاية", "End date"],
  issuer: ["الجهة المانحة", "Issuing organization"],
  issuedAt: ["تاريخ الإصدار", "Issue date"],
  credentialId: ["رقم الشهادة", "Credential ID"],
  credentialUrl: ["رابط التحقق", "Verification URL"],
  certificateMediaId: ["ملف الشهادة PDF", "Certificate PDF"],
  description: ["الوصف", "Description"],
  details: ["التفاصيل", "Details"],
  email: ["البريد الإلكتروني", "Email"],
  password: ["كلمة المرور", "Password"],
  currentPassword: ["كلمة المرور الحالية", "Current password"],
  newPassword: ["كلمة المرور الجديدة", "New password"],
  message: ["الرسالة", "Message"],
  phone: ["الهاتف", "Phone"],
  demo: ["رابط المشروع", "Project URL"],
  repository: ["رابط المستودع", "Repository URL"],
  github: ["رابط GitHub", "GitHub URL"],
  whatsapp: ["رابط واتساب", "WhatsApp URL"],
  linkedin: ["رابط LinkedIn", "LinkedIn URL"],
  category: ["التصنيف", "Category"],
  sortOrder: ["الترتيب", "Order"],
  role: ["الدور", "Role"],
  education: ["التعليم", "Education"],
  initials: ["الأحرف البديلة", "Initials"],
  siteOrigin: ["عنوان الموقع", "Site origin"],
  groups: ["مجموعات المهارات", "Skill groups"],
  items: ["المهارات", "Skills"],
  label: ["اسم المهارة", "Skill label"],
  steps: ["خطوات العمل", "Process steps"],
  altAr: ["وصف الصورة بالعربية", "Arabic image description"],
  altEn: ["وصف الصورة بالإنجليزية", "English image description"],
  file: ["الملف", "File"],
  revision: ["نسخة المحتوى", "Content revision"],
  data: ["البيانات", "Content"],
};
export function describeError(error: unknown, locale: ErrorLocale) {
  const e = error instanceof ApiError ? error : new ApiError("SERVER_ERROR");
  const i = locale === "ar" ? 0 : 1;
  const message = (copy[e.code] || copy.SERVER_ERROR)[i];
  const details = e.details.slice(0, 10).map((d) => {
    const path = Array.isArray(d.path) ? d.path : [];
    const key =
      [...path]
        .reverse()
        .find(
          (p) => typeof p === "string" && !["ar", "en", "data"].includes(p),
        ) || "data";
    const label =
      (fields[key] || fields.data)[i] +
      (path.includes("ar")
        ? i === 0
          ? " (العربية)"
          : " (Arabic)"
        : path.includes("en")
          ? i === 0
            ? " (الإنجليزية)"
            : " (English)"
          : "");
    let hint = i === 0 ? "أدخل قيمة صحيحة." : "Enter a valid value.";
    if (key === "id")
      hint =
        i === 0
          ? "استخدم حروفًا إنجليزية صغيرة وأرقامًا وشرطة، مثل my-project."
          : "Use lowercase English letters, numbers and hyphens, for example my-project.";
    else if (key === "startDate" || key === "endDate")
      hint = i === 0
        ? "أدخل تاريخًا صحيحًا؛ النهاية بعد البداية. اترك النهاية فارغة فقط عند تفعيل العمل الحالي."
        : "Enter a valid date; end must follow start. Leave end blank only for current work.";
    else if (key === "email")
      hint =
        i === 0
          ? "أدخل بريدًا إلكترونيًا صحيحًا، مثل name@example.com."
          : "Enter a valid email, for example name@example.com.";
    else if (key === "newPassword")
      hint =
        i === 0
          ? "استخدم 14 محرفًا على الأقل، تتضمن أحرفًا كبيرة وصغيرة ورقمًا ورمزًا."
          : "Use at least 14 characters with uppercase, lowercase, a number and a symbol.";
    else if (d.rule === "too_small" && typeof d.minimum === "number")
      hint =
        i === 0
          ? `الحد الأدنى ${d.minimum} محارف أو عناصر.`
          : `Use at least ${d.minimum} characters or items.`;
    else if (d.rule === "too_big" && typeof d.maximum === "number")
      hint =
        i === 0
          ? `الحد الأقصى ${d.maximum} محارف أو عناصر.`
          : `Use at most ${d.maximum} characters or items.`;
    else if (
      d.rule === "invalid_type" &&
      String(d.message).includes("undefined")
    )
      hint = i === 0 ? "هذا الحقل مطلوب." : "This field is required.";
    else if (d.rule === "invalid_value")
      hint =
        i === 0
          ? "اختر إحدى القيم المتاحة."
          : "Choose one of the available values.";
    else if (
      /https|url/i.test(String(d.message)) ||
      [
        "demo",
        "repository",
        "github",
        "whatsapp",
        "linkedin",
        "siteOrigin",
      ].includes(key)
    )
      hint =
        i === 0
          ? "استخدم رابط HTTPS صحيحًا أو اترك الحقل الاختياري فارغًا."
          : "Use a valid HTTPS URL or leave the optional field blank.";
    else if (/plain text/i.test(String(d.message)))
      hint =
        i === 0
          ? "استخدم نصًا عاديًا دون أكواد HTML."
          : "Use plain text without HTML.";
    return `${label}: ${hint}`;
  });
  return {
    message,
    details,
    reference:
      e.status >= 500 && /^[a-f0-9-]{36}$/.test(e.requestId || "")
        ? e.requestId
        : undefined,
  };
}
export function responseError(status: number, body: any) {
  const fallback: Record<number, string> = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    413: "FILE_TOO_LARGE",
    415: "UNSUPPORTED_MEDIA_TYPE",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
    503: "SERVICE_UNAVAILABLE",
  };
  const code =
    typeof body?.code === "string" && copy[body.code]
      ? body.code
      : fallback[status] || "SERVER_ERROR";
  return new ApiError(
    code,
    status,
    Array.isArray(body?.details)
      ? body.details.filter((d: any) => d && typeof d === "object")
      : [],
    body?.requestId,
  );
}
export async function requestJson(
  url: string,
  init: RequestInit = {},
  timeoutMs = 20000,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const cancel = () => controller.abort();
  if (init.signal?.aborted) cancel();
  else init.signal?.addEventListener("abort", cancel, { once: true });
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    let value: any;
    try {
      value = await response.json();
    } catch {
      throw response.ok
        ? new ApiError("INVALID_RESPONSE", response.status)
        : responseError(response.status, null);
    }
    if (!response.ok) throw responseError(response.status, value);
    return value;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(controller.signal.aborted ? "TIMEOUT" : "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", cancel);
  }
}
