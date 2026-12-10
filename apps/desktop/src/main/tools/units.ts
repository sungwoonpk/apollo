/** Unit conversion for the converter tool: a table of factors to a base unit per kind. */
interface Unit {
  kind: 'length' | 'mass' | 'volume' | 'speed' | 'data' | 'temperature';
  /** Multiply by this to reach the base unit of its kind (meters, grams, liters, m/s, bytes). */
  factor: number;
  label: string;
}

const U: Record<string, Unit> = {};
function add(unit: Unit, ...names: string[]): void {
  for (const n of names) U[n] = unit;
}

add({ kind: 'length', factor: 1, label: 'meters' }, 'm', 'meter', 'meters', 'metre', 'metres');
add({ kind: 'length', factor: 1000, label: 'kilometers' }, 'km', 'kilometer', 'kilometers', 'kilometre', 'kilometres');
add({ kind: 'length', factor: 0.01, label: 'centimeters' }, 'cm', 'centimeter', 'centimeters');
add({ kind: 'length', factor: 0.001, label: 'millimeters' }, 'mm', 'millimeter', 'millimeters');
add({ kind: 'length', factor: 1609.344, label: 'miles' }, 'mi', 'mile', 'miles');
add({ kind: 'length', factor: 0.9144, label: 'yards' }, 'yd', 'yard', 'yards');
add({ kind: 'length', factor: 0.3048, label: 'feet' }, 'ft', 'foot', 'feet');
add({ kind: 'length', factor: 0.0254, label: 'inches' }, 'in', 'inch', 'inches');
add({ kind: 'mass', factor: 1000, label: 'kilograms' }, 'kg', 'kilogram', 'kilograms', 'kilo', 'kilos');
add({ kind: 'mass', factor: 1, label: 'grams' }, 'g', 'gram', 'grams');
add({ kind: 'mass', factor: 0.001, label: 'milligrams' }, 'mg', 'milligram', 'milligrams');
add({ kind: 'mass', factor: 453.59237, label: 'pounds' }, 'lb', 'lbs', 'pound', 'pounds');
add({ kind: 'mass', factor: 28.349523125, label: 'ounces' }, 'oz', 'ounce', 'ounces');
add({ kind: 'volume', factor: 1, label: 'liters' }, 'l', 'liter', 'liters', 'litre', 'litres');
add({ kind: 'volume', factor: 0.001, label: 'milliliters' }, 'ml', 'milliliter', 'milliliters');
add({ kind: 'volume', factor: 3.785411784, label: 'gallons' }, 'gal', 'gallon', 'gallons');
add({ kind: 'volume', factor: 0.946352946, label: 'quarts' }, 'qt', 'quart', 'quarts');
add({ kind: 'volume', factor: 0.473176473, label: 'pints' }, 'pt', 'pint', 'pints');
add({ kind: 'volume', factor: 0.2365882365, label: 'cups' }, 'cup', 'cups');
add({ kind: 'volume', factor: 0.0295735295625, label: 'fluid ounces' }, 'floz', 'fl oz', 'fluid ounce', 'fluid ounces');
add({ kind: 'volume', factor: 0.01478676478125, label: 'tablespoons' }, 'tbsp', 'tablespoon', 'tablespoons');
add({ kind: 'volume', factor: 0.00492892159375, label: 'teaspoons' }, 'tsp', 'teaspoon', 'teaspoons');
add({ kind: 'speed', factor: 1, label: 'meters per second' }, 'mps', 'm/s');
add({ kind: 'speed', factor: 0.44704, label: 'miles per hour' }, 'mph', 'mi/h', 'miles per hour');
add({ kind: 'speed', factor: 1 / 3.6, label: 'kilometers per hour' }, 'kph', 'kmh', 'km/h', 'kilometers per hour');
add({ kind: 'speed', factor: 0.514444, label: 'knots' }, 'kn', 'knot', 'knots');
add({ kind: 'data', factor: 1, label: 'bytes' }, 'b', 'byte', 'bytes');
add({ kind: 'data', factor: 1e3, label: 'kilobytes' }, 'kb', 'kilobyte', 'kilobytes');
add({ kind: 'data', factor: 1e6, label: 'megabytes' }, 'mb', 'megabyte', 'megabytes');
add({ kind: 'data', factor: 1e9, label: 'gigabytes' }, 'gb', 'gigabyte', 'gigabytes');
add({ kind: 'data', factor: 1e12, label: 'terabytes' }, 'tb', 'terabyte', 'terabytes');
add({ kind: 'temperature', factor: 1, label: 'degrees Celsius' }, 'c', '°c', 'celsius', 'degrees celsius');
add({ kind: 'temperature', factor: 1, label: 'degrees Fahrenheit' }, 'f', '°f', 'fahrenheit', 'degrees fahrenheit');
add({ kind: 'temperature', factor: 1, label: 'kelvin' }, 'k', 'kelvin');

const TEMP_ID: Record<string, 'c' | 'f' | 'k'> = {
  c: 'c', '°c': 'c', celsius: 'c', 'degrees celsius': 'c',
  f: 'f', '°f': 'f', fahrenheit: 'f', 'degrees fahrenheit': 'f',
  k: 'k', kelvin: 'k',
};

function find(name: string): { unit: Unit; key: string } | null {
  const key = name.toLowerCase().trim().replace(/\.$/, '');
  const unit = U[key];
  return unit ? { unit, key } : null;
}

export function convertUnits(value: number, from: string, to: string): { value: number; fromLabel: string; toLabel: string } {
  const a = find(from);
  const b = find(to);
  if (!a) throw new Error(`I don't know the unit "${from}"`);
  if (!b) throw new Error(`I don't know the unit "${to}"`);
  if (a.unit.kind !== b.unit.kind) throw new Error(`I can't convert ${a.unit.label} to ${b.unit.label}`);
  if (a.unit.kind === 'temperature') {
    const f = TEMP_ID[a.key]!;
    const t = TEMP_ID[b.key]!;
    const celsius = f === 'c' ? value : f === 'f' ? ((value - 32) * 5) / 9 : value - 273.15;
    const out = t === 'c' ? celsius : t === 'f' ? (celsius * 9) / 5 + 32 : celsius + 273.15;
    return { value: out, fromLabel: a.unit.label, toLabel: b.unit.label };
  }
  return { value: (value * a.unit.factor) / b.unit.factor, fromLabel: a.unit.label, toLabel: b.unit.label };
}
