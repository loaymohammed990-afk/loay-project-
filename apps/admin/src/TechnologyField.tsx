import { useState } from "react";

export function TechnologyField({ value, onChange, groups, media, lang, error }: {
  value: string[]; onChange: (ids: string[]) => void; groups: any[];
  media: any[]; lang: "ar" | "en"; error?: string;
}) {
  const [search, setSearch] = useState("");
  const say = (ar: string, en: string) => lang === "ar" ? ar : en;
  const known = new Set(groups.flatMap(g => g.items.map((t: any) => `${g.id}/${t.id}`)));
  return <fieldset className="technology-field" aria-invalid={!!error}>
    <legend>{say("تقنيات المشروع", "Project technologies")} ({value.length}/40)</legend>
    <p>{say("اختر من التقنيات الموجودة. لإضافة تقنية أو صورتها، احفظها أولًا من قسم المهارات.", "Choose existing technologies. Add technologies and images in Skills first.")}</p>
    <label>{say("بحث في التقنيات", "Search technologies")}<input value={search} onChange={e => setSearch(e.target.value)}/></label>
    {groups.map(group => {
      const items = group.items.filter((t: any) => t.label.toLowerCase().includes(search.toLowerCase()));
      if (!items.length) return null;
      return <fieldset key={group.id}><legend>{group.title[lang]}</legend><div className="technology-options">
        {items.map((item: any) => {
          const id = `${group.id}/${item.id}`, selected = value.includes(id);
          const image = media.find(m => m._id === item.imageMediaId);
          return <label className="technology-option" key={id}>
            <input type="checkbox" checked={selected} disabled={!selected && value.length >= 40}
              onChange={e => onChange(e.target.checked ? [...value, id] : value.filter(v => v !== id))}/>
            {image && <img src={image.publicUrl} alt="" width="28" height="28"/>}
            <span dir="auto">{item.label}</span>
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
