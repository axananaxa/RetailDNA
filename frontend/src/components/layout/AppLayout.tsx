import { Suspense, useEffect, useState } from "react";
import { useLocation, useOutlet } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { PageSkeleton } from "./PageSkeleton";
import { STORAGE } from "@/config/storage";
import { ErrorBoundary } from "../ErrorBoundary";
import { useI18n } from "@/i18n";

const KEY = STORAGE.sidebarCollapsed;

export function AppLayout() {
  const { pathname } = useLocation();
  const outlet = useOutlet();
  const { lang } = useI18n();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem(KEY);
    if (saved !== null) return saved === "1";
    return window.innerWidth < 1280;
  });

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const onChange = () => mq.matches && setCollapsed(true);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  const toggle = () =>
    setCollapsed((c) => {
      localStorage.setItem(KEY, c ? "0" : "1");
      return !c;
    });

  // Animate per top-level section, not per query-string change.
  const sectionKey = pathname.split("/").slice(0, 3).join("/");

  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="mx-auto w-full max-w-[1680px] flex-1 px-5 py-5 lg:px-7 lg:py-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={sectionKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              <ErrorBoundary resetKey={pathname} lang={lang}>
                <Suspense fallback={<PageSkeleton />}>{outlet}</Suspense>
              </ErrorBoundary>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
