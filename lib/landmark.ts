import { LandmarkResult } from './types';

export async function detectLandmark(buffer: Buffer): Promise<LandmarkResult> {
  const apiKey = process.env.GOOGLE_VISION_API_KEY;
  
  if (!apiKey) {
    return { found: false };
  }

  try {
    const base64Image = buffer.toString('base64');
    
    const requestBody = {
      requests: [
        {
          image: {
            content: base64Image,
          },
          features: [
            {
              feature: 'LANDMARK_DETECTION',
              maxResults: 1,
            },
          ],
        },
      ],
    };

    const response = await fetch(
      `https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      }
    );

    if (!response.ok) {
      console.error('Google Vision API error:', response.statusText);
      return { found: false };
    }

    const data = await response.json();
    
    if (!data.responses || !data.responses[0]?.landmarkAnnotations?.length) {
      return { found: false };
    }

    const landmark = data.responses[0].landmarkAnnotations[0];
    
    let location = undefined;
    if (landmark.locations?.length > 0) {
      location = {
        lat: landmark.locations[0].latLng.latitude,
        lng: landmark.locations[0].latLng.longitude,
      };
    }

    return {
      found: true,
      name: landmark.description,
      score: landmark.score,
      location,
    };
  } catch (error) {
    console.error('Landmark detection failed:', error);
    return { found: false };
  }
}
