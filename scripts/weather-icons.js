// Resolves an iconName (from weather-codes.js) to a file path.
// Keeping this as its own module so the icon source/CDN can change without
// touching the rest of the code.

const ICON_DIR = "assets/icons";

export function iconPath(iconName) {
  return `${ICON_DIR}/${iconName}.svg`;
}
