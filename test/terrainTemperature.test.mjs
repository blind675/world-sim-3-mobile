import test from 'node:test';
import assert from 'node:assert/strict';
import { elevationTemperatureOffset, terrainTintTemperature } from '../src/terrainTemperature.ts';

test('high ground warms and can activate the heat tint', () => {
  const model = { polarCoolingC: 6, elevationWarmingCPerMetre: 0.08 };
  assert.equal(elevationTemperatureOffset(80, model), 6.4);
  assert.equal(elevationTemperatureOffset(-10, model), 0);
  assert.equal(terrainTintTemperature(24, model, 'groundType', 80), 24);
  assert.equal(terrainTintTemperature(24, model, 'waterDepth', 80), undefined);
});

test('older server metadata retains the former cooling rule', () => {
  const model = { polarCoolingC: 6, elevationCoolingCPerMetre: 0.08 };
  assert.equal(elevationTemperatureOffset(80, model), -6.4);
  assert.equal(terrainTintTemperature(11, model, 'groundType', 80), 11);
});
