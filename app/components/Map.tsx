'use client';

import { useEffect, useState, useRef } from 'react';
import { LocationGuess } from '@/lib/types';

interface MapProps {
  guesses: LocationGuess[];
  selectedGuess?: LocationGuess | null;
  onSelectGuess?: (guess: LocationGuess) => void;
}

const tierColors: Record<string, string> = {
  exact: '#d97b3f',
  high: '#d97b3f',
  medium: '#c9a227',
  low: '#5b8c85',
  unknown: '#9a9590',
};

const tierRadius: Record<string, number> = {
  exact: 100,
  high: 5000,
  medium: 25000,
  low: 100000,
  unknown: 200000,
};

export default function Map({ guesses, selectedGuess, onSelectGuess }: MapProps) {
  const [MapComponent, setMapComponent] = useState<React.ComponentType<any> | null>(null);
  const mapRef = useRef<any>(null);

  useEffect(() => {
    const loadMap = async () => {
      const L = (await import('leaflet')).default;

      const MapContainer = (await import('react-leaflet')).MapContainer;
      const TileLayer = (await import('react-leaflet')).TileLayer;
      const Marker = (await import('react-leaflet')).Marker;
      const Popup = (await import('react-leaflet')).Popup;
      const Circle = (await import('react-leaflet')).Circle;
      const useMap = (await import('react-leaflet')).useMap;

      const createIcon = (color: string, size: number, isSelected: boolean) => {
        return L.divIcon({
          className: 'custom-marker',
          html: `
            <div style="
              width: ${size}px;
              height: ${size}px;
              background-color: ${color};
              border-radius: 50%;
              border: ${isSelected ? '3px' : '2px'} solid ${isSelected ? 'white' : 'rgba(255,255,255,0.8)'};
              box-shadow: 0 0 ${isSelected ? '20px' : '10px'} ${color}66;
              transition: all 0.3s ease;
              ${isSelected ? 'transform: scale(1.2);' : ''}
            "></div>
            <div style="
              width: ${size + 8}px;
              height: ${size + 8}px;
              background-color: ${color}22;
              border-radius: 50%;
              position: absolute;
              top: -4px;
              left: -4px;
              animation: pulse 2s infinite;
            "></div>
          `,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
      };

      const MapView = ({ guesses, selectedGuess }: { guesses: LocationGuess[]; selectedGuess: LocationGuess | null }) => {
        const map = useMap();

        useEffect(() => {
          if (guesses.length > 0) {
            const bounds = L.latLngBounds(
              guesses.map(g => [g.coordinates.lat, g.coordinates.lng] as [number, number])
            );
            map.fitBounds(bounds, { padding: [80, 80], maxZoom: 12 });
          }
        }, [guesses, map]);

        useEffect(() => {
          if (selectedGuess) {
            map.flyTo(
              [selectedGuess.coordinates.lat, selectedGuess.coordinates.lng],
              map.getZoom(),
              { duration: 1.5 }
            );
          }
        }, [selectedGuess, map]);

        return null;
      };

      const AnimatedMarker = ({
        guess,
        isSelected,
        index,
        onClick
      }: {
        guess: LocationGuess;
        isSelected: boolean;
        index: number;
        onClick: () => void;
      }) => {
        const [visible, setVisible] = useState(false);

        useEffect(() => {
          const timer = setTimeout(() => setVisible(true), index * 200);
          return () => clearTimeout(timer);
        }, [index]);

        if (!visible) return null;

        const color = tierColors[guess.confidence] || '#9a9590';
        const size = isSelected ? 18 : 12;
        const radius = tierRadius[guess.confidence] || 100000;

        return (
          <>
            <Circle
              center={[guess.coordinates.lat, guess.coordinates.lng]}
              radius={radius}
              pathOptions={{
                color: color,
                fillColor: color,
                fillOpacity: 0.08,
                weight: 1,
                opacity: 0.3,
              }}
            />
            <Marker
              position={[guess.coordinates.lat, guess.coordinates.lng]}
              icon={createIcon(color, size, isSelected)}
              eventHandlers={{ click: onClick }}
            >
              <Popup>
                <div className="p-2 min-w-[220px]">
                  <div className="font-semibold text-sm mb-1">
                    {guess.placeName || `Hypothesis #${index + 1}`}
                  </div>
                  <div className="text-xs text-gray-500 mb-1">
                    {[guess.region, guess.country].filter(Boolean).join(', ')}
                  </div>
                  <div className="font-mono text-xs text-gray-400 mb-2">
                    {guess.coordinates.lat.toFixed(6)}, {guess.coordinates.lng.toFixed(6)}
                  </div>
                  <div className="text-xs text-gray-600 line-clamp-3">
                    {guess.reasoning}
                  </div>
                </div>
              </Popup>
            </Marker>
          </>
        );
      };

      const LeafletMap = () => {
        const center: [number, number] = guesses.length > 0
          ? [guesses[0].coordinates.lat, guesses[0].coordinates.lng]
          : [20, 0];

        return (
          <MapContainer
            center={center}
            zoom={2}
            style={{ height: '100%', width: '100%' }}
            zoomControl={false}
            attributionControl={false}
          >
            <TileLayer
              url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            />
            <MapView guesses={guesses} selectedGuess={selectedGuess ?? null} />
            {guesses.map((guess, index) => (
              <AnimatedMarker
                key={index}
                guess={guess}
                isSelected={selectedGuess?.coordinates.lat === guess.coordinates.lat &&
                           selectedGuess?.coordinates.lng === guess.coordinates.lng}
                index={index}
                onClick={() => onSelectGuess?.(guess)}
              />
            ))}
          </MapContainer>
        );
      };

      setMapComponent(() => LeafletMap);
    };

    loadMap();
  }, [guesses, selectedGuess, onSelectGuess]);

  if (!MapComponent) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-surface-light">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <div className="font-mono text-xs text-text-secondary">Initializing map...</div>
        </div>
      </div>
    );
  }

  return <MapComponent />;
}
