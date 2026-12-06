// The server supplies the equatorial sea-level reading and the local cooling
// coefficients. Round tile colors to half-degree steps to limit raster updates.
export interface TemperatureModel {
  polarCoolingC: number;
  elevationCoolingCPerMetre: number;
}

export function terrainTintTemperature(baseC: number | undefined, model: TemperatureModel | undefined,
  layer: string, elevationSpan: number): number | undefined {
  if (baseC === undefined || !Number.isFinite(baseC) || !model || layer === 'waterDepth') return undefined;
  const roundedC = Math.round(baseC * 2) / 2;
  const lowestC = roundedC - model.polarCoolingC - model.elevationCoolingCPerMetre * elevationSpan;
  return lowestC < 3 || roundedC > 28 ? roundedC : undefined;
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
