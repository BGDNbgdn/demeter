import { describe, expect, it } from 'vitest';
import { backCameras, bestCamera, hasAutoMacro, lensName, zoomSteps, type Cam } from './camera';

const cams = (...labels: string[]): Cam[] => labels.map((label, i) => ({ deviceId: `id${i}`, label }));

describe('choosing a lens for barcodes', () => {
  const english = cams('Front Camera', 'Back Camera', 'Back Ultra Wide Camera', 'Back Telephoto Camera', 'Back Dual Wide Camera', 'Back Triple Camera');
  const french = cams('Caméra avant', 'Appareil photo arrière', 'Appareil photo arrière ultra grand angle', 'Appareil photo arrière double grand angle', 'Appareil photo arrière triple');

  it('ignores the front camera', () => expect(backCameras(english).map(c => c.label)).not.toContain('Front Camera'));
  it('prefers the virtual camera that does macro by itself (English and French names)', () => {
    expect(bestCamera(english)?.label).toBe('Back Triple Camera');
    expect(bestCamera(french)?.label).toBe('Appareil photo arrière triple');
    expect(bestCamera(cams('Back Camera', 'Back Ultra Wide Camera', 'Back Dual Wide Camera'))?.label).toBe('Back Dual Wide Camera');
  });
  it('otherwise takes the ordinary back camera over telephoto / ultra-wide', () => {
    expect(bestCamera(cams('Back Telephoto Camera', 'Back Ultra Wide Camera', 'Back Camera'))?.label).toBe('Back Camera');
  });
  it('remembers the lens you picked last time', () => {
    expect(bestCamera(english, 'Back Camera')?.label).toBe('Back Camera');
    expect(bestCamera(english, 'A camera that is gone')?.label).toBe('Back Triple Camera');
  });
  it('names lenses and detects auto macro', () => {
    expect(hasAutoMacro('Back Dual Wide Camera')).toBe(true);
    expect(hasAutoMacro('Back Dual Camera')).toBe(false);
    expect(lensName('Back Camera')).toBe('Standard');
    expect(lensName('Back Triple Camera')).toBe('Auto (3 lenses)');
  });
  it('builds zoom steps from the camera range', () => {
    expect(zoomSteps({ min: 1, max: 15 })).toEqual([1, 2, 3]);
    expect(zoomSteps({ min: 0.5, max: 10 })).toEqual([0.5, 1, 1.5]);
    expect(zoomSteps({ min: 1, max: 1.5 })).toEqual([1]);
    expect(zoomSteps(null)).toEqual([1, 2, 3]);
  });
});
