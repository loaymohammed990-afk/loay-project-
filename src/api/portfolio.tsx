import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Portfolio } from "../types";
import { dictionary } from "../data";
import { requestJson } from "../../apps/admin/src/errors";
export const apiBase = (
  import.meta.env.VITE_PUBLIC_API_BASE_URL || "http://localhost:3000/api/v1"
).replace(/\/$/, "");
type Content = {
  ar: Partial<typeof dictionary.ar>;
  en: Partial<typeof dictionary.en>;
  enabled: Record<string, boolean>;
};
export interface PublishedPortfolio extends Portfolio {
  content: Content;
  settings: {
    siteTitle: { ar: string; en: string };
    siteDescription: { ar: string; en: string };
    siteOrigin: string;
    robotsIndexingEnabled: boolean;
    defaultLocale: "ar" | "en";
    defaultTheme: "dark" | "light";
    themePreset: "original" | "blue";
    ogImage?: string;
  };
}
const Context = createContext<PublishedPortfolio | null>(null);
export function usePortfolio() {
  const data = useContext(Context);
  if (!data) throw new Error("Portfolio provider required");
  return data;
}
export function PortfolioProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PublishedPortfolio | null>(null),
    [error, setError] = useState(false),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let pending:AbortController|undefined;
    let disposed=false;
    const refresh=async()=>{
      if(disposed||pending||document.visibilityState==='hidden')return;
      const controller=new AbortController();pending=controller;
      setError(false);
      try{
        const published:PublishedPortfolio=await requestJson(`${apiBase}/public/portfolio`,{signal:controller.signal,cache:'no-store'});
        if(!disposed&&!controller.signal.aborted)setData(current=>JSON.stringify(current)===JSON.stringify(published)?current:published);
      }catch{
        // Keep the last successfully loaded content during temporary outages.
        if(!disposed&&!controller.signal.aborted)setError(true);
      }finally{if(pending===controller)pending=undefined;}
    };
    void refresh();
    window.addEventListener('focus',refresh);
    window.addEventListener('pageshow',refresh);
    document.addEventListener('visibilitychange',refresh);
    const timer=window.setInterval(refresh,15000);
    return()=>{
      disposed=true;pending?.abort();window.clearInterval(timer);
      window.removeEventListener('focus',refresh);
      window.removeEventListener('pageshow',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  }, [attempt]);
  if (!data)
    return (
      <main
        dir="rtl"
        style={{
          minHeight: "100vh",
          display: "grid",
          placeContent: "center",
          padding: 24,
          textAlign: "center",
        }}
      >
        <h1>{error ? "تعذر تحميل الموقع" : "جارٍ تحميل الموقع…"}</h1>
        <p>
          {error
            ? "Please try again — يرجى إعادة المحاولة"
            : "Loading portfolio"}
        </p>
        {error && (
          <button
            className="btn btn-primary"
            onClick={() => setAttempt((n) => n + 1)}
          >
            إعادة المحاولة / Retry
          </button>
        )}
      </main>
    );
  return <Context.Provider value={data}>{children}</Context.Provider>;
}
