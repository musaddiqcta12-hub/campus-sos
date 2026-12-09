import { describe, expect, it } from 'vitest';
import { nextEscalationStep } from '../src/lib/escalation';

describe('escalation policy', () => {
  it('dispatches wave 2 after wave 1', () => {
    expect(nextEscalationStep(1, 2)).toEqual({ action: 'DISPATCH_WAVE', wave: 2 });
  });

  it('notifies security after the final volunteer wave', () => {
    expect(nextEscalationStep(2, 2)).toEqual({ action: 'NOTIFY_SECURITY' });
  });

  it('never produces a wave beyond the configured maximum', () => {
    expect(nextEscalationStep(5, 2)).toEqual({ action: 'NOTIFY_SECURITY' });
  });
});
