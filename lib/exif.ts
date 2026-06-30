import exifr from 'exifr';
import { ExifResult, Coordinates } from './types';

export async function extractExifGps(buffer: Buffer): Promise<ExifResult> {
  try {
    const uint8Array = new Uint8Array(buffer);
    const data = await exifr.parse(uint8Array, true);

    if (!data) {
      return { found: false };
    }

    const lat = data.GPSLatitude;
    const lng = data.GPSLongitude;

    if (lat === undefined || lng === undefined) {
      return { found: false, raw: data };
    }

    const coordinates: Coordinates = {
      lat: data.GPSLatitudeRef === 'S' ? -lat : lat,
      lng: data.GPSLongitudeRef === 'W' ? -lng : lng,
    };

    return {
      found: true,
      coordinates,
      raw: data,
    };
  } catch (error) {
    console.error('EXIF extraction failed:', error);
    return { found: false };
  }
}
