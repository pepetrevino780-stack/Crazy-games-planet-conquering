// Where the office art sits on screen, without Phaser: the UI uses it to keep pop-ups off the desk and the
// visit box off the visitor's face. OfficeScene.fitCamera draws with the same officeScale, centred in the slot.
export const OFFICE_W = 384;
export const OFFICE_H = 280;
/** Above this share of the stage left empty at the best integer scale, the office scales up to fit (§15.1). */
export const OFFICE_MAX_EMPTY = 0.3;

/**
 * Device pixels per art pixel for the office in a vw × vh (device pixel) stage: the largest integer scale that
 * fits, unless that leaves more than 30% of the stage empty; then the largest scale that fits, not an integer
 * (Phaser's pixelArt keeps it nearest-neighbour, so pixels stay sharp, some one device pixel wider). Never below 1.
 */
export function officeScale(vw: number, vh: number): number {
  const fit = Math.min(vw / OFFICE_W, vh / OFFICE_H);
  const k = Math.max(1, Math.floor(fit));
  if (fit <= k || vw <= 0 || vh <= 0) return k;
  const empty = 1 - (k * OFFICE_W * k * OFFICE_H) / (vw * vh);
  return empty > OFFICE_MAX_EMPTY ? fit : k;
}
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
  const px = officeScale(slot.width * dpr, slot.height * dpr) / dpr;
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
