// Unicode directional isolates. A value wrapped in FSI … PDI takes its own direction from its first
// strong character and cannot reorder the text around it, so a colon or parenthesis next to an
// English or Turkish value stays in place on an Arabic line (and the other way round).
export const FSI = '⁨'; // FIRST STRONG ISOLATE
export const PDI = '⁩'; // POP DIRECTIONAL ISOLATE

/** Wrap one value. Empty / missing values are isolated too, so output is always predictable. */
export const isolate = (value) => `${FSI}${value ?? ''}${PDI}`;

/**
 * "label: value" with ONLY the value isolated. The label is left bare on purpose: when a line's
 * direction is detected (dir="auto", or a plain-text editor after paste), isolated text is skipped,
 * so the label's script must stay visible to decide whether the line is right-to-left or left-to-right.
 */
export const labelValue = (label, value) => `${label}: ${isolate(value)}`;

/** Remove isolates, e.g. to compare text in tests. */
export const stripIsolates = (s) => String(s).replace(/[⁦-⁩]/g, '');
