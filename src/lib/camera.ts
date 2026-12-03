/**
 * Choosing the right iPhone lens and zoom for barcodes.
 *
 * A plain "back camera" cannot focus closer than ~15–20 cm (more on Pro models). The *virtual* cameras that include
 * the ultra-wide ("Back Triple Camera", "Back Dual Wide Camera") switch to macro by themselves, so they are best.
 * Zooming in (2×) then lets you hold the pack at a comfortable, in-focus distance while it still fills the frame.
 */
export interface Cam { deviceId: string; label: string }
export interface ZoomRange { min: number; max: number }

// iOS translates camera names with the phone's language
const BACK = /back|rear|environment|arri[eè]re|hinten|r[uü]ck|trasera|traseira|posteriore|задн/i;
const FRONT = /front|facing user|avant|vorder|frontal|anteriore|перед/i;
const ULTRA = /ultra|ультра/i;
const TELE = /t[eé]l[eé]|teleobiettivo|телефото/i;
const TRIPLE = /triple|tripla|dreifach|тройн/i;
const DUAL = /dual|double|dop+el|doble|dupla|двойн/i;
const WIDE = /wide|grand.?angle|weitwinkel|angular|grandangolo|широк/i;

export function backCameras(devices: Cam[]): Cam[] {
  const back = devices.filter(d => BACK.test(d.label) && !FRONT.test(d.label));
  return back.length ? back : devices.filter(d => !FRONT.test(d.label));
}

/** A virtual camera that can switch to the ultra-wide lens for close-ups on its own. */
export function hasAutoMacro(label: string): boolean {
  return TRIPLE.test(label) || (DUAL.test(label) && WIDE.test(label));
}

export function cameraScore(label: string): number {
  if (TRIPLE.test(label)) return 5;
  if (hasAutoMacro(label)) return 4;
  if (DUAL.test(label)) return 2; // wide + telephoto: no macro
  if (TELE.test(label)) return 0;
  if (ULTRA.test(label)) return 1;
  return 3; // the ordinary back camera
}

/** The camera to use: the one picked last time if it is still there, otherwise the best for barcodes. */
export function bestCamera(devices: Cam[], savedLabel?: string | null): Cam | undefined {
  const back = backCameras(devices);
  const saved = savedLabel ? back.find(c => c.label === savedLabel) : undefined;
  return saved ?? [...back].sort((a, b) => cameraScore(b.label) - cameraScore(a.label))[0];
}

/** Short name for the lens button. */
export function lensName(label: string): string {
  if (TRIPLE.test(label)) return 'Auto (3 lenses)';
  if (hasAutoMacro(label)) return 'Auto (macro)';
  if (DUAL.test(label)) return 'Dual';
  if (TELE.test(label)) return 'Telephoto';
  if (ULTRA.test(label)) return 'Ultra wide';
  return 'Standard';
}

/** Zoom values for the 1× / 2× / 3× buttons, relative to the camera's widest setting. */
export function zoomSteps(range: ZoomRange | null | undefined): number[] {
  if (!range || !(range.max > range.min)) return [1, 2, 3];
  const base = range.min > 0 ? range.min : 1;
  const steps = [1, 2, 3].map(r => Math.round(base * r * 100) / 100).filter(v => v <= range.max + 1e-6);
  return steps.length ? steps : [base];
}
