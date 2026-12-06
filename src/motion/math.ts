export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function scrollProgress(scrollY: number, pageHeight: number, viewportHeight: number) {
  const distance = pageHeight - viewportHeight;
  return distance > 0 ? clamp(scrollY / distance, 0, 1) : 0;
}

// A 7.5% image overscan leaves 3.75% on either side; displacement uses only 2.5%.
export function coverDisplacement(top: number, height: number, viewportHeight: number) {
  if (height <= 0 || viewportHeight <= 0) return 0;
  const travel = (viewportHeight / 2 - (top + height / 2)) / ((viewportHeight + height) / 2);
  return clamp(travel, -1, 1) * Math.min(10, height * .025);
}

export function pointerTilt(x: number, y: number, width: number, height: number) {
  if (width <= 0 || height <= 0) return { x: 0, y: 0, lightX: 50, lightY: 50 };
  const px = clamp(x / width, 0, 1), py = clamp(y / height, 0, 1);
  return { x: (0.5 - py) * 4, y: (px - 0.5) * 4, lightX: px * 100, lightY: py * 100 };
}
