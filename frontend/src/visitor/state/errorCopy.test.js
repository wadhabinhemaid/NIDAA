import { describe, expect, it } from 'vitest';
import { errorCopy, visitorGuidance } from './errorCopy.js';

const t = (key) => `[${key}]`;
const guidance =
  'لم يكن التسجيل واضحًا بما يكفي لفهمه. فضلًا أعد التسجيل وأنت قريب من الجوال، أو اكتب طلبك. ' +
  'إذا كان هناك خطر على الحياة فاتصل الآن بالرقم 911 أو بالإسعاف 997.';

describe('visitor error copy', () => {
  it('shows the language engine guidance for unclear audio (422 with 911/997)', () => {
    const copy = errorCopy({ kind: 'input', status: 422, code: 'INVALID_INPUT', message: guidance }, t);
    expect(copy.msg).toBe(guidance);
    expect(copy.title).toBe('[inputTitle]');
  });

  it('keeps technical 422 messages hidden behind the localized generic copy', () => {
    const copy = errorCopy({ kind: 'input', status: 422, message: 'Upload must be between 1 byte and 5 MiB' }, t);
    expect(copy.msg).toBe('[inputMsg]');
  });

  it('does not treat other numbers as the emergency number', () => {
    expect(visitorGuidance({ message: 'Expected WAV up to 19970 frames' })).toBeNull();
    expect(visitorGuidance({ message: '' })).toBeNull();
    expect(visitorGuidance(null)).toBeNull();
  });

  it('never shows server text for outages', () => {
    const copy = errorCopy({ kind: 'unavailable', status: 503, message: 'call 997 internal detail' }, t);
    expect(copy.msg).toBe('[aiMsg]');
  });
});
