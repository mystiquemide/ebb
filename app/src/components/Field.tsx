import type { ReactNode } from "react";

/** Label, control, hint and error for one form field. The control is passed as children. */
export function Field({
  id,
  label,
  hint,
  error,
  invalid = false,
  control,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string | null;
  invalid?: boolean;
  control?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className={`field-control${invalid ? " is-invalid" : ""}`}>{children}</div>
      {control}
      {error ? (
        <p className="field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
