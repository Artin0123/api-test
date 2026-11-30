import { useState, useEffect } from "preact/hooks";
import { SCROLL_TOP_SVG } from "./Icons";

export function ScrollToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const wrap =
        typeof document !== "undefined" && typeof document.querySelector === "function"
          ? document.querySelector(".workspace-wrap")
          : null;
      const wrapScroll = wrap ? wrap.scrollTop : 0;
      const winScroll =
        typeof window !== "undefined"
          ? window.scrollY || document.documentElement?.scrollTop || 0
          : 0;
      const cur = Math.max(wrapScroll, winScroll);
      setVisible(cur > 80);
    };

    const wrap =
      typeof document !== "undefined" && typeof document.querySelector === "function"
        ? document.querySelector(".workspace-wrap")
        : null;
    if (wrap) wrap.addEventListener("scroll", handleScroll, { passive: true });
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("scroll", handleScroll, { passive: true });
    }
    handleScroll();

    return () => {
      if (wrap) wrap.removeEventListener("scroll", handleScroll);
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("scroll", handleScroll);
      }
    };
  }, []);

  const scrollToTop = () => {
    const wrap =
      typeof document !== "undefined" && typeof document.querySelector === "function"
        ? document.querySelector(".workspace-wrap")
        : null;
    if (wrap) {
      if (typeof wrap.scrollTo === "function") {
        try {
          wrap.scrollTo({ top: 0, behavior: "smooth" });
        } catch {
          wrap.scrollTop = 0;
        }
      } else {
        wrap.scrollTop = 0;
      }
    }
    if (typeof window !== "undefined") {
      if (typeof window.scrollTo === "function") {
        try {
          window.scrollTo({ top: 0, behavior: "smooth" });
        } catch {
          window.scroll?.(0, 0);
        }
      }
    }
  };

  return (
    <button
      id="scroll-to-top"
      type="button"
      class={`btn-scroll-top${visible ? " is-visible" : ""}`}
      aria-label="回到顶部"
      title="回到顶部"
      onClick={scrollToTop}
    >
      {SCROLL_TOP_SVG}
    </button>
  );
}
