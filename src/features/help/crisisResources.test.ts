import { describe, expect, it } from 'vitest';
import { INDIA, telHref } from './crisisResources';

describe('crisis resources (safety-critical)', () => {
  it('lists Tele-MANAS and the national emergency number', () => {
    expect(INDIA.emergency.dial).toBe('112');
    const teleManas = INDIA.lines.find((l) => l.id === 'in-tele-manas');
    expect(teleManas?.dial).toBe('14416');
    expect(teleManas?.alternative?.dial).toBe('18008914416');
  });

  it('every number builds a valid tel: link and matches its displayed digits', () => {
    for (const line of [INDIA.emergency, ...INDIA.lines]) {
      expect(telHref(line.dial)).toBe(`tel:${line.dial}`);
      expect(line.display.replace(/\D/g, '')).toBe(line.dial);
      if (line.alternative) {
        expect(line.alternative.display.replace(/\D/g, '')).toBe(line.alternative.dial);
      }
      expect(line.source).toMatch(/^https:\/\//);
    }
  });

  it('refuses anything that is not a plain phone number', () => {
    expect(() => telHref('112; javascript:alert(1)')).toThrow();
    expect(() => telHref('')).toThrow();
  });
});
