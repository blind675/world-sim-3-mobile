// The server supplies the equatorial sea-level reading and local temperature
// coefficients. Round tile colors to half-degree steps to limit raster updates.
export interface TemperatureModel {
  polarCoolingC: number;
  elevationWarmingCPerMetre?: number;
  elevationCoolingCPerMetre?: number; // Older API responses.
}

export function elevationTemperatureOffset(elevation: number, model: TemperatureModel): number {
  const gradient = model.elevationWarmingCPerMetre ?? -(model.elevationCoolingCPerMetre ?? 0);
  return Math.max(0, elevation) * gradient;
}

export function terrainTintTemperature(baseC: number | undefined, model: TemperatureModel | undefined,
  layer: string, elevationSpan: number): number | undefined {
  if (baseC === undefined || !Number.isFinite(baseC) || !model || layer === 'waterDepth') return undefined;
  const roundedC = Math.round(baseC * 2) / 2;
  const heightOffset = elevationTemperatureOffset(elevationSpan, model);
  const lowestC = roundedC - model.polarCoolingC + Math.min(0, heightOffset);
  const highestC = roundedC + Math.max(0, heightOffset);
  return lowestC < 3 || highestC > 28 ? roundedC : undefined;
}

export function rowTemperature(baseC: number, y: number, worldHeight: number, model: TemperatureModel) {
  // Cosine is periodic, including across the top/bottom map seam.
  return baseC - model.polarCoolingC * (1 + Math.cos(2 * Math.PI * y / worldHeight)) / 2;
}

export function tintTerrain(r: number, g: number, b: number, temperatureC: number): [number, number, number] {
  if (temperatureC >= 3 && temperatureC <= 28) return [r, g, b];
  const frost = temperatureC < 3;
  const strength = frost ? Math.min(0.82, (3 - temperatureC) * 0.164) : Math.min(0.46, (temperatureC - 28) * 0.0575);
  const target = frost ? [238, 246, 254] : [241, 161, 67];
  return [
    r + (target[0] - r) * strength,
    g + (target[1] - g) * strength,
    b + (target[2] - b) * strength,
  ];
}
