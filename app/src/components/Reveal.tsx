import { useCallback, useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Rises 12px and fades in once when it enters the viewport. Staggered by index.
 * Reduced motion shows the content at once (see base.css).
 */
export function Reveal({
  children,
  index = 0,
  className = "",
  as = "div",
}: {
  children: ReactNode;
  index?: number;
  className?: string;
  as?: "div" | "section" | "li";
}) {
  const observer = useRef<IntersectionObserver | null>(null);

  const setRef = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      el.setAttribute("data-in", "");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.setAttribute("data-in", "");
            io.disconnect();
          }
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    observer.current = io;
  }, []);

  useEffect(() => () => observer.current?.disconnect(), []);

  const style = { "--d": index } as CSSProperties;
  if (as === "section") {
    return (
      <section ref={setRef} data-reveal="" className={className} style={style}>
        {children}
      </section>
    );
  }
  if (as === "li") {
    return (
      <li ref={setRef} data-reveal="" className={className} style={style}>
        {children}
      </li>
    );
  }
  return (
    <div ref={setRef} data-reveal="" className={className} style={style}>
      {children}
    </div>
  );
}
