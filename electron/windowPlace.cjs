// Keeps a detached window where the user can reach it. Pure helpers (no electron import) so they can be tested.

const MIN_VISIBLE = 100;

/** True when `bounds` overlaps at least one work area by MIN_VISIBLE x MIN_VISIBLE px (so a title bar can be grabbed). */
function boundsVisible(bounds, workAreas) {
  return workAreas.some((a) => {
    const w = Math.min(bounds.x + bounds.width, a.x + a.width) - Math.max(bounds.x, a.x);
    const h = Math.min(bounds.y + bounds.height, a.y + a.height) - Math.max(bounds.y, a.y);
    return w >= MIN_VISIBLE && h >= MIN_VISIBLE;
  });
}

/** `bounds` shrunk to fit `area` and centred in it. */
function centredIn(bounds, area) {
  const width = Math.min(bounds.width, area.width);
  const height = Math.min(bounds.height, area.height);
  return { x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2), width, height };
}

module.exports = { boundsVisible, centredIn };
