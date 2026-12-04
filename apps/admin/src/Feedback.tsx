import { describeError, type ErrorLocale } from "./errors";
import { createContext } from "react";
export const FieldErrors = createContext<{
  error: unknown;
  locale: ErrorLocale;
}>({ error: null, locale: "ar" });
export default function Feedback({
  error,
  notice,
  locale,
}: {
  error: unknown;
  notice: string;
  locale: ErrorLocale;
}) {
  if (!error)
    return (
      <p className="notice" role="status">
        {notice}
      </p>
    );
  const content = describeError(error, locale);
  return (
    <div className="notice notice-error" role="alert">
      <strong>{content.message}</strong>
      {content.details.length > 0 && (
        <ul>
          {content.details.map((detail, index) => (
            <li key={index}>{detail}</li>
          ))}
        </ul>
      )}
      {content.reference && (
        <small>
          {locale === "ar" ? "رقم المتابعة" : "Reference"}: {content.reference}
        </small>
      )}
    </div>
  );
}
