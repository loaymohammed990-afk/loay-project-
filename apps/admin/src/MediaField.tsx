import { createContext, useContext, useId, useRef, useState } from "react";
import { upload } from "./api";
import Feedback from "./Feedback";
import { ApiError } from "./errors";

type Lang = "ar" | "en";
export const MediaLibraryContext = createContext({
  disabled: false,
  onUploaded: (_asset: any) => {},
  onBusy: (_busy: boolean) => {},
});
const imageTypes = "image/png,image/jpeg,image/webp,image/avif";
const purposes = ["portrait", "project_cover", "project_gallery", "certificate", "cv", "og_image", "other"];

export function MediaUpload({ lang, kind, accept, multiple = true, capacity = Infinity, onComplete }: {
  lang: Lang;
  kind?: string;
  accept?: string;
  multiple?: boolean;
  capacity?: number;
  onComplete?: (assets: any[]) => void | Promise<void>;
}) {
  const library = useContext(MediaLibraryContext);
  const [purpose, setPurpose] = useState(kind || "portrait");
  const [files, setFiles] = useState<File[]>([]);
  const [altAr, setAltAr] = useState("");
  const [altEn, setAltEn] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const say = (ar: string, en: string) => lang === "ar" ? ar : en;
  const currentKind = kind || purpose;
  const disabled = busy || library.disabled;
  async function send() {
    if (active.current || disabled || !files.length || files.length > capacity) return;
    active.current = true;
    setBusy(true);
    library.onBusy(true);
    setProgress(0);
    setFailure(null);
    setNotice("");
    const completed: any[] = [];
    const remaining: File[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        try {
          if (accept && !accept.split(",").includes(files[i].type))
            throw new ApiError("MEDIA_TYPE_MISMATCH", 422);
          const asset = await upload(files[i], currentKind, altAr, altEn,
            (n) => setProgress(Math.round((i * 100 + n) / files.length)));
          completed.push(asset);
          library.onUploaded(asset);
        } catch (error) {
          remaining.push(files[i]);
          setFailure(error);
        }
      }
      if (completed.length) {
        await onComplete?.(completed);
        setNotice(say(`تم رفع ${completed.length} ملف بنجاح`, `Saved successfully · ${completed.length} file(s) uploaded`));
      }
      setFiles(remaining);
      if (!remaining.length) {
        if (input.current) input.current.value = "";
        setAltAr("");
        setAltEn("");
      }
    } catch (error) {
      setFailure(error);
    } finally {
      active.current = false;
      setBusy(false);
      library.onBusy(false);
    }
  }
  return (
    <div className="media-upload">
      <p>{currentKind === "cv" || accept === "application/pdf" ? "PDF ≤ 10 MiB" : `PNG / JPEG / WebP / AVIF ≤ 5 MiB${!kind || currentKind === "certificate" ? " · PDF ≤ 10 MiB" : ""}`}</p>
      <div className="filters">
        {!kind && <label>{say("نوع الملف", "Purpose")}
          <select name="kind" value={purpose} disabled={disabled} onChange={(e) => setPurpose(e.target.value)}>
            {purposes.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>}
        <label>{say("وصف عربي", "Arabic alt")}
          <input name="altAr" aria-label={say("وصف عربي", "Arabic alt")} value={altAr} maxLength={300} disabled={disabled} onChange={(e) => setAltAr(e.target.value)} />
          <small>{say("اختياري", "Optional")}</small>
        </label>
        <label>{say("وصف إنجليزي", "English alt")}
          <input name="altEn" aria-label={say("وصف إنجليزي", "English alt")} value={altEn} maxLength={300} disabled={disabled} onChange={(e) => setAltEn(e.target.value)} />
          <small>{say("اختياري", "Optional")}</small>
        </label>
      </div>
      <label>{say(multiple ? "اختر ملفات للرفع" : "اختر ملفًا للرفع", multiple ? "Choose files to upload" : "Choose a file to upload")}
        <input ref={input} name="file" type="file" multiple={multiple} disabled={disabled || capacity === 0}
          accept={accept || (currentKind === "cv" ? "application/pdf" : imageTypes + (!kind || currentKind === "certificate" ? ",application/pdf" : ""))}
          onChange={(e) => { setFiles(Array.from(e.target.files || [])); setFailure(null); setNotice(""); setProgress(0); }} />
      </label>
      {files.length > 0 && <p>{files.map((f) => f.name).join("، ")}</p>}
      {files.length > capacity && <p role="alert">{say(`يمكن إضافة ${capacity} صورة أخرى فقط.`, `You can add only ${capacity} more image(s).`)}</p>}
      {busy && <progress value={progress} max={100} aria-label={say("تقدم الرفع", "Upload progress")} />}
      <button type="button" disabled={disabled || !files.length || files.length > capacity} onClick={() => void send()}>
        {busy ? say("جارٍ الرفع…", "Uploading…") : say("رفع الملف", "Upload file")}
      </button>
      <Feedback error={failure} notice={notice} locale={lang} />
      {!!failure && notice && <p role="status">{notice}</p>}
    </div>
  );
}

export function MediaField({ value, onChange, lang, media, field, label, error }: {
  value: string | string[] | null;
  onChange: (value: any) => void;
  lang: Lang;
  media: any[];
  field: string;
  label: string;
  error?: string;
}) {
  const [search, setSearch] = useState("");
  const library = useContext(MediaLibraryContext);
  const errorId = useId();
  const multiple = field === "galleryMediaIds";
  const ids = Array.isArray(value) ? value : value ? [value] : [];
  const pdf = ["cvMediaId", "certificateMediaId"].includes(field);
  const kind = ({ imageMediaId: "other", portraitMediaId: "portrait", cvMediaId: "cv", certificateMediaId: "certificate", coverMediaId: "project_cover", galleryMediaIds: "project_gallery", ogImageMediaId: "og_image" } as Record<string, string>)[field];
  const options = media.filter((m) => m.status === "ready" && (pdf ? m.mimeType === "application/pdf" : m.mimeType.startsWith("image/")));
  const visible = options.filter((m) => m.originalName.toLowerCase().includes(search.toLowerCase()));
  const say = (ar: string, en: string) => lang === "ar" ? ar : en;
  return (
    <fieldset className="media-field" data-media-field={field} aria-describedby={error ? errorId : undefined}>
      <legend>{label}</legend>
      {!multiple && <label>{label}
        <select aria-label={label} value={value as string || ""} disabled={library.disabled} aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value || null)}>
          <option value="">{say("بدون ملف", "No file")}</option>
          {options.map((m) => <option key={m._id} value={m._id}>{m.originalName} ({m.kind})</option>)}
        </select>
      </label>}
      {!!ids.length && <div className="media-selected">
        {ids.map((id, index) => {
          const asset = media.find((m) => m._id === id);
          return <div className="media-selected-row" key={id}>
            {asset?.mimeType.startsWith("image/") && <img src={asset.publicUrl} alt={asset.alt?.[lang] || asset.originalName} />}
            <span>{asset?.originalName || id}</span>
            <div className="row-actions">
              {multiple && <>
                <button type="button" disabled={library.disabled || index === 0} aria-label={say("نقل لأعلى", "Move up")} onClick={() => {
                  const next = [...ids]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; onChange(next);
                }}>↑</button>
                <button type="button" disabled={library.disabled || index === ids.length - 1} aria-label={say("نقل لأسفل", "Move down")} onClick={() => {
                  const next = [...ids]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; onChange(next);
                }}>↓</button>
              </>}
              <button type="button" disabled={library.disabled} aria-label={say("إزالة الملف", "Remove file")} onClick={() => onChange(multiple ? ids.filter((x) => x !== id) : null)}>×</button>
            </div>
          </div>;
        })}
      </div>}
      {multiple && <details className="media-picker">
        <summary>{say("اختيار صور من مكتبة الوسائط", "Choose images from media library")} ({ids.length}/20)</summary>
        <label>{say("بحث في الصور", "Search images")}<input value={search} disabled={library.disabled} onChange={(e) => setSearch(e.target.value)} /></label>
        <div className="row-actions">
          <button type="button" disabled={library.disabled || !visible.length || ids.length >= 20} onClick={() => onChange([...new Set([...ids, ...visible.map((m) => m._id)])].slice(0, 20))}>{say("تحديد الصور المعروضة", "Select shown images")}</button>
          <button type="button" disabled={library.disabled || !ids.length} onClick={() => onChange([])}>{say("إلغاء التحديد", "Clear selection")}</button>
        </div>
        <div className="media-grid">
          {visible.map((m) => <label className="media-option" key={m._id}>
            <input type="checkbox" checked={ids.includes(m._id)} disabled={library.disabled || (!ids.includes(m._id) && ids.length >= 20)} onChange={(e) => onChange(e.target.checked ? [...ids, m._id] : ids.filter((id) => id !== m._id))} />
            <img src={m.publicUrl} alt="" loading="lazy" />
            <span>{m.originalName}</span>
          </label>)}
        </div>
        {!visible.length && <p>{say("لا توجد صور مطابقة في المكتبة. يمكنك رفع صور جديدة أدناه.", "No matching images. You can upload new images below.")}</p>}
      </details>}
      <details className="media-picker">
        <summary>{say("رفع وسائط جديدة", "Upload new media")}</summary>
        <MediaUpload lang={lang} kind={pdf ? (field === "cvMediaId" ? "cv" : "certificate") : kind} accept={pdf ? "application/pdf" : imageTypes} multiple={multiple} capacity={multiple ? Math.max(0, 20 - ids.length) : 1}
          onComplete={(assets) => onChange(multiple ? [...new Set([...ids, ...assets.map((m) => m._id)])] : assets[0]._id)} />
      </details>
      {error && <small id={errorId} className="field-error">{error}</small>}
    </fieldset>
  );
}
