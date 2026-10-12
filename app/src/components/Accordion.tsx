import type { ReactNode } from "react";

/** Native details element, so keyboard and screen reader behavior come for free. */
export function FaqItem({ question, children }: { question: string; children: ReactNode }) {
  return (
    <details className="faq-item">
      <summary>
        {question}
        <span className="faq-plus" aria-hidden="true" />
      </summary>
      <div className="faq-body">{children}</div>
    </details>
  );
}
