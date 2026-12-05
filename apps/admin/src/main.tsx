import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, setCsrf, upload } from "./api";
import { Editor } from "./Editor";
import Feedback, { FieldErrors } from "./Feedback";
import { ApiError } from "./errors";
import "@fontsource/tajawal/400.css";
import "@fontsource/tajawal/700.css";
import "./style.css";
type Lang = "ar" | "en";
const sections = [
  ["overview", "نظرة عامة", "Overview"],
  ["profile", "الملف الشخصي", "Profile"],
  ["content", "محتوى الصفحات", "Page content"],
  ["projects", "المشاريع", "Projects"],
  ["skill-groups", "المهارات", "Skills"],
  ["certificates", "الشهادات", "Certificates"],
  ["services", "الخدمات", "Services"],
  ["media", "مكتبة الوسائط", "Media library"],
  ["messages", "رسائل الزوار", "Inbox"],
  ["settings", "SEO والهوية", "SEO & identity"],
  ["security", "الأمان والجلسات", "Security"],
  ["audit-logs", "سجل التغييرات", "Audit log"],
];
const single = ["profile", "content", "skill-groups", "settings"];
const emptyProject = {
  id: "",
  name: { ar: "", en: "" },
  category: "project",
  description: { ar: "", en: "" },
  image: "/projects/al-wassabi.svg",
  illustrative: true,
  technologies: [],
  role: { ar: "", en: "" },
  details: { ar: "", en: "" },
  clientName: "",
  demo: "",
  repository: "",
  coverMediaId: null,
  galleryMediaIds: [],
  isFeatured: false,
  sortOrder: 0,
};
const emptyService = {
  id: "",
  title: { ar: "", en: "" },
  description: { ar: "", en: "" },
  icon: "code",
  sortOrder: 0,
  isVisible: true,
  contactAnchor: "#contact",
};
const emptyCertificate = {
  id: "",
  title: { ar: "", en: "" },
  issuer: { ar: "", en: "" },
  issuedAt: "",
  credentialId: "",
  credentialUrl: "",
  coverMediaId: null,
  certificateMediaId: null,
  sortOrder: 0,
  isVisible: true,
};
function App() {
  const loadVersion = useRef(0);
  const [lang, setLang] = useState<Lang>("ar"),
    [user, setUser] = useState<any>(null),
    [checking, setChecking] = useState(true),
    [section, setSection] = useState("overview"),
    [payload, setPayload] = useState<any>(null),
    [media, setMedia] = useState<any[]>([]),
    [doc, setDoc] = useState<any>(null),
    [draft, setDraft] = useState<any>(null),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [failure, setFailure] = useState<unknown>(null),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [sort, setSort] = useState("-createdAt"),
    [progress, setProgress] = useState(0);
  const ar = lang === "ar",
    say = (a: string, e: string) => (ar ? a : e);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = ar ? "rtl" : "ltr";
  }, [lang]);
  useEffect(() => {
    void api("auth/me")
      .then((u) => {
        setUser(u);
        setCsrf(u.csrf);
      })
      .catch((e) => {
        if (!(e instanceof ApiError && e.status === 401)) setFailure(e);
      })
      .finally(() => setChecking(false));
    const expired = () => {
      setFailure(new ApiError("UNAUTHORIZED", 401));
      setUser(null);
      setCsrf("");
    };
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function load() {
    const version = ++loadVersion.current;
    setNotice("");
    setFailure(null);
    setPayload(null);
    try {
      const [nextPayload, nextMedia] = await Promise.all([
        api(
          section === "security"
            ? "auth/sessions"
            : section +
                (single.includes(section) || section === "overview"
                  ? ""
                  : `?page=${page}&limit=20&search=${encodeURIComponent(search)}&status=${status}&sort=${sort}`),
        ),
        api("media?limit=100"),
      ]);
      if (version !== loadVersion.current) return;
      setPayload(nextPayload);
      if (single.includes(section)) {
        setDoc(nextPayload);
        setDraft(structuredClone(section === "content"
          ? { ...nextPayload.data, enabled: { certificates: true, ...nextPayload.data.enabled } }
          : nextPayload.data));
        setDirty(false);
      }
      setMedia(nextMedia.items);
    } catch (e) {
      if (version === loadVersion.current) setFailure(e);
    }
  }
  useEffect(() => {
    if (user) void load();
  }, [user, section, page, search, status, sort]);
  function navigate(next: string) {
    if (next === section) return;
    if (
      dirty &&
      !window.confirm(
        say("تجاهل التعديلات غير المحفوظة؟", "Discard unsaved changes?"),
      )
    )
      return;
    setFailure(null);
    loadVersion.current++;
    setSection(next);
    setDoc(null);
    setDraft(null);
    setDirty(false);
    setSearch("");
    setStatus("");
    setPage(1);
  }
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    setFailure(null);
    try {
      await fn();
      setNotice(say("تمت العملية بنجاح", "Saved successfully"));
    } catch (e) {
      setFailure(e);
    } finally {
      setBusy(false);
    }
  }
  function edit(row: any) {
    if (dirty && !window.confirm(say("تجاهل التعديلات؟", "Discard changes?")))
      return;
    setDoc(row);
    setDraft(
      structuredClone(
        section === "projects"
          ? { ...emptyProject, ...row.data }
          : section === "services"
            ? { ...emptyService, ...row.data }
            : section === "certificates"
              ? { ...emptyCertificate, ...row.data }
            : row.data,
      ),
    );
    setDirty(false);
  }
  async function save() {
    if (
      !single.includes(section) &&
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft?.id || "")
    ) {
      setFailure(
        new ApiError("VALIDATION_ERROR", 422, [
          { path: ["id"], rule: "invalid_format" },
        ]),
      );
      setNotice("");
      return;
    }
    await action(async () => {
      const result = doc
        ? await api(
            single.includes(section) ? section : `${section}/${doc.key}`,
            single.includes(section) ? "PUT" : "PATCH",
            {
              revision: doc.revision,
              data: draft,
              publish: true,
            },
          )
        : await api(section, "POST", { data: draft });
      let final = result;
      if (!doc && !single.includes(section))
        final = await api(`${section}/${result.key}/publish`, "POST", {
          revision: result.revision,
        });
      setDoc(final);
      setDraft(final.data);
      setDirty(false);
      await load();
    });
  }
  async function login(form: HTMLFormElement) {
    const d = new FormData(form);
    await action(async () => {
      const u = await api("auth/login", "POST", {
        email: d.get("email"),
        password: d.get("password"),
      });
      setCsrf(u.csrf);
      setUser(u);
    });
  }
  if (checking)
    return (
      <main className="login">
        <p>جارٍ التحقق… / Checking session…</p>
      </main>
    );
  if (!user)
    return (
      <main className="login">
        <form
          className="login-card"
          onSubmit={(e) => {
            e.preventDefault();
            void login(e.currentTarget);
          }}
        >
          <span className="brand">
            LM<span>.</span> / CMS
          </span>
          <p className="eyebrow">PORTFOLIO CONTROL ROOM</p>
          <h1>{say("مرحبًا لؤي", "Welcome, Loay")}</h1>
          <p>
            {say(
              "أدر محتواك من مكان واحد.",
              "One place for your portfolio content.",
            )}
          </p>
          <label>
            {say("البريد الإلكتروني", "Email")}
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            {say("كلمة المرور", "Password")}
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button disabled={busy}>{say("تسجيل الدخول", "Sign in")}</button>
          <Feedback error={failure} notice={notice} locale={lang} />
          <button
            type="button"
            className="subtle"
            onClick={() => setLang(ar ? "en" : "ar")}
          >
            العربية / English
          </button>
        </form>
      </main>
    );
  const editorVisible = draft !== null;
  return (
    <div className="layout">
      <aside>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            navigate("overview");
          }}
        >
          LM<span>.</span>
          <small>CONTENT STUDIO</small>
        </a>
        <nav aria-label={say("الإدارة", "Administration")}>
          {sections.map(([id, a, e]) => (
            <button
              key={id}
              className={section === id ? "active" : ""}
              onClick={() => navigate(id)}
            >
              <span aria-hidden="true">
                {(sections.findIndex((s) => s[0] === id) + 1)
                  .toString()
                  .padStart(2, "0")}
              </span>
              {ar ? a : e}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <a
            href={
              import.meta.env.VITE_PUBLIC_SITE_URL || "http://localhost:5173"
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            {say("عرض الموقع ↗", "View portfolio ↗")}
          </a>
          <small>{user.email}</small>
        </div>
      </aside>
      <main className="workspace">
        <header>
          <div>
            <p className="eyebrow">LOAY / PORTFOLIO</p>
            <h1>{sections.find((s) => s[0] === section)?.[ar ? 1 : 2]}</h1>
          </div>
          <div className="header-actions">
            <button
              className="subtle"
              onClick={() => setLang(ar ? "en" : "ar")}
            >
              {ar ? "English" : "العربية"}
            </button>
            <button
              className="subtle"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await api("auth/logout", "POST");
                  setUser(null);
                  setCsrf("");
                })
              }
            >
              {say("خروج", "Sign out")}
            </button>
          </div>
        </header>
        <Feedback error={failure} notice={notice} locale={lang} />
        {section === "overview" && payload && (
          <>
            <div className="welcome">
              <span className="pill">LIVE CONTENT</span>
              <h2>{say("مساحتك، تحت سيطرتك.", "Your space. Your story.")}</h2>
              <p>
                {say(
                  "أرقام مباشرة من قاعدة البيانات. عدّل المحتوى واحفظه ليظهر في الموقع.",
                  "Live database counts. Edit your content and save it to the website.",
                )}
              </p>
            </div>
            <div className="stats">
              {Object.entries(payload).map(([key, value]) => (
                <article key={key}>
                  <span>
                    {
                      (
                        {
                          publishedProjects: say(
                            "مشاريع منشورة",
                            "Published projects",
                          ),
                          draftProjects: say("مسودات", "Drafts"),
                          visibleSkills: say("مهارات ظاهرة", "Visible skills"),
                          activeServices: say("خدمات نشطة", "Active services"),
                          newMessages: say("رسائل جديدة", "New messages"),
                          totalMessages: say("جميع الرسائل", "Total messages"),
                          mediaFiles: say("ملفات جاهزة", "Ready media"),
                          lastContentUpdate: say(
                            "آخر تعديل محتوى",
                            "Last content update",
                          ),
                        } as any
                      )[key]
                    }
                  </span>
                  <strong>
                    {key === "lastContentUpdate"
                      ? value
                        ? new Date(String(value)).toLocaleString(lang)
                        : "—"
                      : String(value)}
                  </strong>
                </article>
              ))}
            </div>
            <div className="quick">
              {["projects", "media", "content", "messages"].map((s) => (
                <button key={s} onClick={() => navigate(s)}>
                  {sections.find((x) => x[0] === s)?.[ar ? 1 : 2]} ↗
                </button>
              ))}
            </div>
          </>
        )}
        {single.includes(section) && !editorVisible && (
          <p role="status">{say("جارٍ تحميل المحتوى…", "Loading content…")}</p>
        )}
        {editorVisible && (
          <section className="panel editor">
            <div className="editor-toolbar">
              <span className="pill">
                {dirty
                  ? say("تعديلات غير محفوظة", "Unsaved changes")
                  : `Revision ${doc?.revision ?? 0}`}
              </span>
              <div>
                <button disabled={busy} onClick={() => void save()}>
                  {say("حفظ التغييرات", "Save changes")}
                </button>
                {!single.includes(section) && (
                  <button
                    className="subtle"
                    onClick={() => {
                      if (
                        !dirty ||
                        window.confirm(
                          say("تجاهل التعديلات؟", "Discard changes?"),
                        )
                      ) {
                        setDraft(null);
                        setDoc(null);
                        setDirty(false);
                      }
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
            {
              <FieldErrors.Provider value={{ error: failure, locale: lang }}>
                <Editor
                  value={draft}
                  onChange={(v) => {
                    setDraft(v);
                    setDirty(true);
                  }}
                  lang={lang}
                  media={media}
                  locked={!!doc}
                />
              </FieldErrors.Provider>
            }
          </section>
        )}
        {["projects", "services", "certificates", "messages", "media", "audit-logs"].includes(
          section,
        ) && (
          <>
            <div className="filters">
              <label>
                {say("بحث", "Search")}
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <label>
                {say("الحالة", "Status")}
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">{say("الكل", "All")}</option>
                  {(section === "messages"
                    ? ["new", "read", "replied", "archived", "spam"]
                    : section === "media"
                      ? ["ready", "deleted"]
                      : ["draft", "published", "archived"]
                  ).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                {say("الترتيب", "Sort")}
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="-createdAt">{say("الأحدث", "Newest")}</option>
                  <option value="createdAt">{say("الأقدم", "Oldest")}</option>
                  {["projects", "services", "certificates"].includes(section) && (
                    <option value="sortOrder">
                      {say("ترتيب العرض", "Display order")}
                    </option>
                  )}
                </select>
              </label>
              {["projects", "services", "certificates"].includes(section) && (
                <button
                  disabled={dirty}
                  onClick={() => {
                    setDoc(null);
                    setDraft(
                      structuredClone(
                        section === "projects" ? emptyProject : section === "certificates" ? emptyCertificate : emptyService,
                      ),
                    );
                    setDirty(true);
                  }}
                >
                  {say("إضافة", "Add")} ＋
                </button>
              )}
            </div>
            {section === "media" && (
              <form
                className="panel upload"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    d = new FormData(form),
                    file = d.get("file") as File;
                  void action(async () => {
                    setProgress(0);
                    await upload(
                      file,
                      String(d.get("kind")),
                      String(d.get("altAr")),
                      String(d.get("altEn")),
                      setProgress,
                    );
                    form.reset();
                    await load();
                  });
                }}
              >
                <h2>{say("رفع ملف آمن", "Upload media")}</h2>
                <p>PNG / JPEG / WebP / AVIF ≤ 5 MiB · PDF ≤ 10 MiB</p>
                {payload?.storageProvider === "local" && (
                  <p>
                    {say(
                      "التخزين المحلي مفعّل. تُحفظ الملفات على هذا الجهاز، ويمكن تفعيل R2 لاحقًا.",
                      "Local storage is active. Files are saved on this machine; R2 can be enabled later.",
                    )}
                  </p>
                )}
                <div className="filters">
                  <label>
                    {say("نوع الملف", "Purpose")}
                    <select name="kind">
                      {[
                        "portrait",
                        "project_cover",
                        "project_gallery",
                        "certificate",
                        "cv",
                        "og_image",
                        "other",
                      ].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {say("وصف عربي", "Arabic alt")}
                    <input name="altAr" />
                  </label>
                  <label>
                    {say("وصف إنجليزي", "English alt")}
                    <input name="altEn" />
                  </label>
                </div>
                <input
                  name="file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif,application/pdf"
                  required
                />
                <progress
                  value={progress}
                  max="100"
                  aria-label="Upload progress"
                />
                <button disabled={busy}>
                  {say("رفع الملف", "Upload file")}
                </button>
              </form>
            )}
            <div className="list">
              {payload?.items?.map((row: any) => (
                <article className="list-row" key={row._id}>
                  <div>
                    <span className="pill">{row.status || row.action}</span>
                    <h3>
                      {row.data?.name?.[lang] ||
                        row.data?.title?.[lang] ||
                        row.name ||
                        row.originalName ||
                        row.action}
                    </h3>
                    {section === "media" &&
                      row.publicUrl &&
                      row.status === "ready" && (
                        <a
                          href={row.publicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {row.mimeType?.startsWith("image/") && (
                            <img
                              src={row.publicUrl}
                              alt={row.alt?.[lang] || row.originalName}
                              width="90"
                              height="65"
                              style={{
                                objectFit: "cover",
                                display: "block",
                                borderRadius: 6,
                              }}
                            />
                          )}
                          {say("فتح الملف", "Open file")}
                        </a>
                      )}
                    <small>
                      {row.key || row.email || row.target} ·{" "}
                      {new Date(row.updatedAt).toLocaleString(lang)}
                    </small>
                    {row.data && <p>{row.data.description?.[lang]}</p>}
                  </div>
                  <div className="row-actions">
                    {["projects", "services", "certificates"].includes(section) && (
                      <>
                        <button onClick={() => edit(row)}>
                          {say("تحرير", "Edit")}
                        </button>
                        <button
                          className="subtle"
                          disabled={busy}
                          onClick={() =>
                            void action(async () => {
                              await api(
                                `${section}/${row.key}/unpublish`,
                                "POST",
                                { revision: row.revision },
                              );
                              await load();
                            })
                          }
                        >
                          {say("إلغاء النشر", "Unpublish")}
                        </button>
                        <button
                          className="subtle danger"
                          disabled={busy}
                          onClick={() =>
                            void action(async () => {
                              await api(`${section}/${row.key}`, "DELETE", {
                                revision: row.revision,
                              });
                              await load();
                            })
                          }
                        >
                          {say("أرشفة", "Archive")}
                        </button>
                      </>
                    )}
                    {section === "messages" && (
                      <button
                        onClick={() => {
                          setDoc(row);
                          setDraft(null);
                        }}
                      >
                        {say("قراءة", "Read")}
                      </button>
                    )}
                    {section === "media" && row.status === "ready" && (
                      <button
                        className="danger"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              say(
                                "حذف الملف نهائيًا؟",
                                "Permanently delete this file?",
                              ),
                            )
                          )
                            void action(async () => {
                              await api(`media/${row._id}`, "DELETE");
                              await load();
                            });
                        }}
                      >
                        {say("حذف", "Delete")}
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {payload?.items?.length === 0 && (
                <div className="empty">
                  {say("لا توجد نتائج.", "No results yet.")}
                </div>
              )}
              {!payload && <p>{say("جارٍ التحميل…", "Loading…")}</p>}
            </div>
            <div className="pagination">
              <button
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                ←
              </button>
              <span>
                {page} / {Math.max(1, Math.ceil((payload?.total || 0) / 20))}
              </span>
              <button
                disabled={page * 20 >= (payload?.total || 0)}
                onClick={() => setPage((p) => p + 1)}
              >
                →
              </button>
            </div>
          </>
        )}
        {section === "messages" && doc && (
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              void action(async () => {
                setDoc(
                  await api(`messages/${doc._id}`, "PATCH", {
                    status: d.get("status"),
                    adminNote: d.get("adminNote"),
                  }),
                );
                await load();
              });
            }}
            key={doc._id}
          >
            <h2>{doc.name}</h2>
            <p className="message-body">{doc.message}</p>
            <a href={`mailto:${encodeURIComponent(doc.email)}`}>
              {say("فتح البريد للرد", "Reply in email app")}
            </a>
            <label>
              {say("الحالة", "Status")}
              <select name="status" defaultValue={doc.status}>
                {["new", "read", "replied", "archived", "spam"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              {say("ملاحظة خاصة", "Private note")}
              <textarea
                name="adminNote"
                maxLength={3000}
                defaultValue={doc.adminNote}
              />
            </label>
            <button disabled={busy}>{say("حفظ", "Save")}</button>
            <button
              className="danger"
              type="button"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    say(
                      "حذف الرسالة نهائيًا؟",
                      "Permanently delete this message?",
                    ),
                  )
                )
                  void action(async () => {
                    await api(`messages/${doc._id}`, "DELETE");
                    setDoc(null);
                    await load();
                  });
              }}
            >
              {say("حذف", "Delete")}
            </button>
          </form>
        )}
        {section === "security" && (
          <>
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                void action(async () => {
                  await api("auth/change-password", "POST", {
                    currentPassword: d.get("current"),
                    newPassword: d.get("next"),
                  });
                  setUser(null);
                  setCsrf("");
                });
              }}
            >
              <h2>{say("تغيير كلمة المرور", "Change password")}</h2>
              <p>
                {say(
                  "14 حرفًا على الأقل: أحرف كبيرة وصغيرة ورقم ورمز. سيتم إلغاء جميع الجلسات.",
                  "At least 14 characters, uppercase, lowercase, number and symbol. All sessions will be revoked.",
                )}
              </p>
              <label>
                {say("كلمة المرور الحالية", "Current password")}
                <input
                  type="password"
                  name="current"
                  autoComplete="current-password"
                  required
                />
              </label>
              <label>
                {say("كلمة المرور الجديدة", "New password")}
                <input
                  type="password"
                  name="next"
                  minLength={14}
                  autoComplete="new-password"
                  required
                />
              </label>
              <button disabled={busy}>{say("تغيير", "Change")}</button>
            </form>
            <section className="panel">
              <h2>{say("الجلسات النشطة", "Active sessions")}</h2>
              {payload?.items?.map((s: any) => (
                <div className="list-row" key={s._id}>
                  <span>
                    {new Date(s.createdAt).toLocaleString(lang)}{" "}
                    {s._id === payload.currentId ? "●" : ""}
                  </span>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void action(async () => {
                        await api(`auth/sessions/${s._id}`, "DELETE");
                        if (s._id === payload.currentId) setUser(null);
                        else await load();
                      })
                    }
                  >
                    {say("إلغاء الجلسة", "Revoke")}
                  </button>
                </div>
              ))}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
