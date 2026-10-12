import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "tide" | "dark" | "light" | "tinted" | "tinted-dark" | "danger-tinted" | "text";
export type ButtonSize = "md" | "lg" | "sm";

export function buttonClass(variant: ButtonVariant, size: ButtonSize = "md", block = false, extra = ""): string {
  const v = variant === "text" ? "btn-ghost-link" : `btn-${variant}`;
  const s = size === "lg" ? " btn-lg" : size === "sm" ? " btn-sm" : "";
  return ["btn", v, s.trim(), block ? "btn-block" : "", extra].filter(Boolean).join(" ");
}

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  children: ReactNode;
}

export function Button({
  variant = "tide",
  size = "md",
  block,
  loading = false,
  className = "",
  children,
  disabled,
  ...rest
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={buttonClass(variant, size, block, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "tide",
  size = "md",
  block,
  className = "",
  children,
  ...rest
}: CommonProps & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a {...rest} className={buttonClass(variant, size, block, className)}>
      {children}
    </a>
  );
}
