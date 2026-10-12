import type { HTMLAttributes, ReactNode } from "react";

export type CardVariant = "bone" | "featured" | "dark";

/** bone: light card on paper. featured: dark panel with 24px radius. dark: raised dark card. */
export function Card({
  variant = "bone",
  className = "",
  children,
  ...rest
}: { variant?: CardVariant; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const v = variant === "featured" ? "card-featured" : variant === "dark" ? "card-dark" : "card";
  return (
    <div {...rest} className={`${v} ${className}`.trim()}>
      {children}
    </div>
  );
}
