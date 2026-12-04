import { useState, type FormEvent } from "react";
import { Copy, Mail } from "lucide-react";
import { type Copy as Translation } from "../data";
import { usePortfolio } from "../api/portfolio";
import { sendContact } from "../api/contact";
import { describeError } from "../../apps/admin/src/errors";
import type { Locale } from "../types";

export default function ContactForm({
  t,
  locale,
}: {
  t: Translation;
  locale: Locale;
}) {
  const { profile } = usePortfolio();
  const [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState("");
  const ar = locale === "ar";
  const read = (form: HTMLFormElement) => {
    const data = new FormData(form);
    return {
      name: String(data.get("name") || "").trim(),
      email: String(data.get("email") || "").trim(),
      message: String(data.get("message") || "").trim(),
      locale,
      website: String(data.get("website") || ""),
    };
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      body = read(form);
    setBusy(true);
    setStatus("");
    try {
      await sendContact(body);
      form.reset();
      setDraft("");
      setStatus(ar ? "تم استلام رسالتك بنجاح." : "Your message was received.");
    } catch (error) {
      const failure = describeError(error, locale);
      setStatus(
        [
          failure.message,
          ...failure.details,
          ar
            ? "يمكنك استخدام رابط البريد كبديل."
            : "You can use the email link instead.",
        ].join(" "),
      );
    } finally {
      setBusy(false);
    }
  }
  async function copy(form: HTMLFormElement) {
    if (!form.reportValidity()) return;
    const d = read(form),
      text = `${t.name}: ${d.name}\n${t.email}: ${d.email}\n\n${d.message}`;
    setDraft(text);
    try {
      await navigator.clipboard.writeText(text);
      setStatus(t.copied);
    } catch {
      setStatus(t.copyFailed);
    }
  }
  return (
    <form className="contact-form" onSubmit={submit}>
      <div className="form-heading">
        <span className="eyebrow">{t.contactTag}</span>
        <h3>{t.formTitle}</h3>
        <p>{t.formIntro}</p>
      </div>
      <div className="form-double">
        <label htmlFor="contact-name">
          {t.name}
          <input
            id="contact-name"
            name="name"
            autoComplete="name"
            placeholder={t.namePlaceholder}
            minLength={2}
            maxLength={80}
            required
          />
        </label>
        <label htmlFor="contact-email">
          {t.email}
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            dir="ltr"
            maxLength={254}
            required
          />
        </label>
      </div>
      <label htmlFor="contact-message">
        {t.message}
        <textarea
          id="contact-message"
          name="message"
          rows={5}
          minLength={10}
          maxLength={3000}
          placeholder={t.messagePlaceholder}
          required
        />
      </label>
      <label className="contact-trap" aria-hidden="true">
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <p className="form-hint">
        {ar
          ? "تُحفظ رسالتك وبيانات التواصل للرد عليك. يمكنك طلب حذفها عبر البريد."
          : "Your message and contact details are stored to respond. You may request deletion by email."}
      </p>
      <button
        className="btn btn-primary form-submit"
        type="submit"
        disabled={busy}
      >
        <Mail size={17} />
        {busy
          ? ar
            ? "جارٍ الإرسال…"
            : "Sending…"
          : ar
            ? "إرسال الرسالة"
            : "Send message"}
      </button>
      {profile.email && (
        <a className="text-link" href={`mailto:${profile.email}`}>
          {t.prepare}
        </a>
      )}
      <button
        className="copy-draft"
        type="button"
        onClick={(e) => void copy(e.currentTarget.form!)}
      >
        <Copy size={16} />
        {t.copy}
      </button>
      <p
        className={status ? "form-status" : "status-empty"}
        role="status"
        aria-live="polite"
      >
        {status}
      </p>
      {draft && (
        <details className="draft-preview" open={status === t.copyFailed}>
          <summary>{t.draft}</summary>
          <textarea aria-label={t.draft} readOnly value={draft} rows={8} />
        </details>
      )}
    </form>
  );
}
