// Curated passenger-vehicle makes. Keep a manual fallback for unlisted brands.
const ROOT = 'https://vpic.nhtsa.dot.gov/api/vehicles';
export const fallbackMakes = ['Acura','Alfa Romeo','Audi','Bentley','BMW','Buick','Cadillac','Chevrolet','Chrysler','Dodge','Ferrari','Fiat','Ford','Genesis','GMC','Honda','Hyundai','Infiniti','Jaguar','Jeep','Kia','Lamborghini','Land Rover','Lexus','Lincoln','Lotus','Maserati','Mazda','Mercedes-Benz','Mini','Mitsubishi','Nissan','Porsche','Ram','Rivian','Rolls-Royce','Subaru','Tesla','Toyota','Volkswagen','Volvo'];
// No request for GetAllMakes: that API returns thousands of trailer, incomplete-vehicle and other companies.
export async function getMakes(signal) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return fallbackMakes;
}
export async function getModels(make, year, signal) {
  if (!make || !year || make === 'Other') return [];
  const response = await fetch(`${ROOT}/GetModelsForMakeYear/make/${encodeURIComponent(make)}/modelyear/${encodeURIComponent(year)}?format=json`, { signal });
  if (!response.ok) throw new Error(`Model lookup failed (${response.status})`);
  const data = await response.json();
  return [...new Set((data.Results || []).map(x => x.Model_Name).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
}
// Mirrors the platform folders in backend/app/data/mods (each _platform.yaml chain).
// Update this list when a platform folder is added there.
export const supportedPlatforms = [
  { make: 'Chevrolet', model: 'Corvette', yearFrom: 1997, yearTo: 2004 },
  { make: 'Honda', model: 'Civic', yearFrom: 2016, yearTo: 2021 },
  { make: 'Honda', model: 'Civic', yearFrom: 2012, yearTo: 2015, trims: ['Si'] },
  { make: 'Kia', model: 'Stinger', yearFrom: 2018, yearTo: 2023 },
  { make: 'Subaru', model: 'WRX', yearFrom: 2015, yearTo: 2021 },
  { make: 'Toyota', model: 'Supra', yearFrom: 1993, yearTo: 2002 },
];

const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

function platformMatches(platform, vehicle) {
  const year = Number(vehicle.Year);
  const from = platform.yearFrom ?? platform.year;
  const to = platform.yearTo ?? platform.year;
  return Number.isFinite(year) && year >= Number(from) && year <= Number(to)
    && same(platform.make, vehicle.Make) && same(platform.model, vehicle.Model)
    && (!platform.trims?.length || platform.trims.some(trim => same(trim, vehicle.Trim)));
}

export function supportsRecommendations(vehicle) {
  return Boolean(vehicle) && supportedPlatforms.some(platform => platformMatches(platform, vehicle));
}
