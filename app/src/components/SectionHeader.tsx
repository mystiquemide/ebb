import type { ReactNode } from "react";

/** Title and subhead on the left, optional action on the right. */
export function SectionHeader({
  id,
  title,
  subhead,
  action,
}: {
  id?: string;
  title: ReactNode;
  subhead?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        <h2 id={id}>{title}</h2>
        {subhead && <p>{subhead}</p>}
      </div>
      {action}
    </div>
  );
}
