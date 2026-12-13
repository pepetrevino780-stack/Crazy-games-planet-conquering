// Where the office art sits on screen, without Phaser: the UI uses it to keep pop-ups off the desk and the
// visit box off the visitor's face. Mirrors OfficeScene.fitCamera (largest integer scale in device pixels,
// centred in the slot).
export const OFFICE_W = 384;
export const OFFICE_H = 280;
/** The visitor's chair (art pixels): the seated portrait is drawn from here. */
export const SEAT_X = 160;
export const SEAT_Y = 92;
/** First row of the desk in office_fg.png: everything below is the desk the player clicks to hustle. */
export const DESK_TOP = 196;
/** Below a seated visitor's shoulders (art pixels; the 64 px wide seated sprites reach full shoulder width at
 *  row 50): the line a visit box drawn over the office must stay under. */
export const SHOULDERS_Y = SEAT_Y + 62;

export interface ArtRect {
  left: number;
  top: number;
  width: number;
  height: number;
  /** CSS pixels per art pixel. */
  px: number;
}

export function officeArtRect(slot: DOMRect, dpr = window.devicePixelRatio || 1): ArtRect {
  const k = Math.max(1, Math.floor(Math.min((slot.width * dpr) / OFFICE_W, (slot.height * dpr) / OFFICE_H)));
  const px = k / dpr;
  const width = OFFICE_W * px;
  const height = OFFICE_H * px;
  return {
    left: slot.left + (slot.width - width) / 2,
    top: slot.top + (slot.height - height) / 2,
    width,
    height,
    px,
  };
}
