import { useState } from "react";

export function TechnologyField({ value, onChange, groups, media, lang, error, hero = false }: {
  value: string[]; onChange: (ids: string[]) => void; groups: any[];
  media: any[]; lang: "ar" | "en"; error?: string; hero?: boolean;
}) {
  const [search, setSearch] = useState("");
  const say = (ar: string, en: string) => lang === "ar" ? ar : en;
  const limit = hero ? 7 : 40;
  const known = new Map<string, string>();
  for (const group of groups) for (const item of group.items)
    known.set(`${group.id}/${item.id}`, item.label);
  return <fieldset className="technology-field" aria-invalid={!!error}>
    <legend>{hero ? say("تقنيات الواجهة الرئيسية", "Hero technologies") : say("تقنيات المشروع", "Project technologies")} ({value.length}/{limit})</legend>
    <p>{hero ? say("اختر حتى ٧ تقنيات. تظهر بالترتيب المحدد بعد الحفظ، بشرط ظهور المجموعة والتقنية ووجود صورة لها. يمكنك ربط الصور أدناه.", "Choose up to 7 in display order. Only visible technologies in visible groups with images appear after saving. Assign images below.") :
      say("اختر من التقنيات الموجودة. لإضافة تقنية أو صورتها، احفظها أولًا من قسم المهارات.", "Choose existing technologies. Add technologies and images in Skills first.")}</p>
    {hero && value.length > 0 && <ol className="hero-order">
      {value.map((id, index) => <li key={id}>
        <bdi>{known.get(id) || id}</bdi>
        {index > 0 && <button type="button" aria-label={say("تقديم", "Move earlier") + " " + (known.get(id) || id)} onClick={() => {
          const next = [...value];
          [next[index - 1], next[index]] = [id, next[index - 1]];
          onChange(next);
        }}>↑</button>}
      </li>)}
    </ol>}
    <label>{say("بحث في التقنيات", "Search technologies")}<input value={search} onChange={e => setSearch(e.target.value)}/></label>
    {groups.map(group => {
      const items = group.items.filter((t: any) => t.label.toLowerCase().includes(search.toLowerCase()));
      if (!items.length) return null;
      return <fieldset key={group.id}><legend>{group.title[lang]}</legend><div className="technology-options">
        {items.map((item: any) => {
          const id = `${group.id}/${item.id}`, selected = value.includes(id);
          const image = media.find(m => m._id === item.imageMediaId);
          return <label className="technology-option" key={id}>
            <input type="checkbox" checked={selected} disabled={!selected && value.length >= limit}
              onChange={e => onChange(e.target.checked ? [...value, id] : value.filter(v => v !== id))}/>
            {image && <img src={image.publicUrl} alt="" width="28" height="28"/>}
            <span dir="auto">{item.label}</span>
            {hero && (!group.isVisible || !item.isVisible ? <small>{say("مخفية", "Hidden")}</small> :
              !item.imageMediaId && <small>{say("بلا صورة", "No image")}</small>)}
          </label>;
        })}
      </div></fieldset>;
    })}
    {!groups.some(g => g.items.length) && <p>{say("لا توجد تقنيات منشورة بعد. أضفها من قسم المهارات.", "No published technologies yet. Add them in Skills.")}</p>}
    {value.filter(id => !known.has(id)).map(id => <label className="toggle" key={id}>
      <input type="checkbox" checked onChange={() => onChange(value.filter(v => v !== id))}/>
      {say("تقنية لم تعد متاحة — أزل الاختيار", "Unavailable technology — deselect")} ({id})
    </label>)}
    {error && <p className="field-error" role="alert">{error}</p>}
  </fieldset>;
}
