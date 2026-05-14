import type { ReactNode } from "react";

/** Compact (i) disclosure for field help — keeps the panel scannable. */
export function FieldInfo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="field-info">
      <summary className="field-info-summary" aria-label={label}>
        <span aria-hidden className="field-info-glyph">
          i
        </span>
      </summary>
      <div className="field-info-body">{children}</div>
    </details>
  );
}
