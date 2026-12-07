import type { SeasonTag, WeatherSnapshot } from '@atelier/shared';

export function getSeasonForCoordinates(
  latitude: number,
  date = new Date(),
): Exclude<SeasonTag, 'all_season'> {
  const month = date.getMonth() + 1; // 1..12
  const southern = latitude < 0;

  if (month >= 3 && month <= 5) return southern ? 'autumn' : 'spring';
  if (month >= 6 && month <= 8) return southern ? 'winter' : 'summer';
  if (month >= 9 && month <= 11) return southern ? 'spring' : 'autumn';
  return southern ? 'summer' : 'winter';
}

export function mapWmoWeatherCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain Showers';
  if (code >= 85 && code <= 86) return 'Snow Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mild';
}

export async function fetchOpenMeteoWeather(
  latitude: number,
  longitude: number,
  locationName = 'Zurich, CH',
): Promise<WeatherSnapshot> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', latitude.toFixed(4));
  url.searchParams.set('longitude', longitude.toFixed(4));
  url.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,weather_code,wind_speed_10m',
  );
  url.searchParams.set('hourly', 'precipitation_probability');
  url.searchParams.set('forecast_days', '1');

  try {
    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error('Weather API unavailable');
    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      hourly?: {
        precipitation_probability?: number[];
      };
    };

    const tempC = Math.round((data.current?.temperature_2m ?? 12) * 10) / 10;
    const apparentC = Math.round((data.current?.apparent_temperature ?? tempC) * 10) / 10;
    const weatherCode = data.current?.weather_code ?? 2;
    const windKph = Math.round(data.current?.wind_speed_10m ?? 10);
    const precipProb = data.hourly?.precipitation_probability?.[0] ?? 15;

    return {
      temp_c: tempC,
      apparent_temp_c: apparentC,
      weather_code: weatherCode,
      condition_label: mapWmoWeatherCode(weatherCode),
      precipitation_prob: precipProb,
      wind_kph: windKph,
      season: getSeasonForCoordinates(latitude),
      location_name: locationName,
    };
  } catch {
    return {
      temp_c: 11.5,
      apparent_temp_c: 10.2,
      weather_code: 2,
      condition_label: 'Partly Cloudy',
      precipitation_prob: 20,
      wind_kph: 12,
      season: getSeasonForCoordinates(latitude),
      location_name: locationName,
    };
  }
}
