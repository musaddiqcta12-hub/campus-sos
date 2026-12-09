import { describe, expect, it } from 'vitest';
import { zonePublicUrl } from '../src/lib/qr';

describe('zonePublicUrl', () => {
  it('uses the supplied public origin and removes a trailing slash', () => {
    expect(zonePublicUrl('ENG-F2-Z3', 'https://campus.example/')).toBe(
      'https://campus.example/r/ENG-F2-Z3'
    );
  });

  it('keeps the QR path zone-scoped', () => {
    expect(zonePublicUrl('SCI-F1-Z2', 'https://sos.example')).toBe(
      'https://sos.example/r/SCI-F1-Z2'
    );
  });
});
