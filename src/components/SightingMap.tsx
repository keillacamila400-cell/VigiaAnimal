import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  MapMouseEvent,
  useMap,
} from '@vis.gl/react-google-maps';
import { ClusterStats, MarkerClusterer } from '@googlemaps/markerclusterer';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Crosshair,
  Layers,
  MapPin,
} from 'lucide-react';
import {
  ANIMAL_LABELS,
  ANIMAL_SHORT_CODE,
  HotspotCluster,
  RISK_LABELS,
  SAO_JOAO_DA_SERRA_CENTER,
  SightingRecord,
  STATUS_LABELS,
  ZONE_LABELS,
} from '../types';

const GMP_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const MAP_CONTAINER_STYLE = { width: '100%', height: '100%' };

interface SightingMapProps {
  sightings: SightingRecord[];
  hotspots: HotspotCluster[];
  selectedSightingId: string | null;
  onSelectSighting: (id: string | null) => void;
  focusTarget: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  pickLocationMode: boolean;
  pickedCoords: { lat: number; lng: number } | null;
  onPickLocation: (coords: { lat: number; lng: number }) => void;
  showHotspots: boolean;
  onToggleHotspots: () => void;
  isAdmin: boolean;
  onQuickStatusChange?: (sighting: SightingRecord, nextStatus: SightingRecord['status']) => void;
}

const RISK_PIN_STYLES: Record<
  SightingRecord['riskLevel'],
  { bg: string; border: string; ring: string; label: string }
> = {
  critico: {
    bg: 'bg-brand-red',
    border: 'border-white',
    ring: 'ring-red-600/30',
    label: 'Crítico',
  },
  moderado: {
    bg: 'bg-amber-500',
    border: 'border-white',
    ring: 'ring-amber-500/30',
    label: 'Moderado',
  },
  baixo: {
    bg: 'bg-brand-blue',
    border: 'border-white',
    ring: 'ring-blue-700/25',
    label: 'Baixo',
  },
};

interface SightingMarkerItemProps {
  sighting: SightingRecord;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onMarkerMount: (
    id: string,
    marker: google.maps.marker.AdvancedMarkerElement | null
  ) => void;
}

const SightingMarkerItem: React.FC<SightingMarkerItemProps> = React.memo(
  ({ sighting, isSelected, onSelect, onMarkerMount }) => {
    const style = RISK_PIN_STYLES[sighting.riskLevel];
    const isResolved = sighting.status === 'resolvido';

    const markerRef = useCallback(
      (marker: google.maps.marker.AdvancedMarkerElement | null) => {
        onMarkerMount(sighting.id, marker);
      },
      [sighting.id, onMarkerMount]
    );

    const handleClick = useCallback(() => {
      onSelect(sighting.id);
    }, [sighting.id, onSelect]);

    return (
      <AdvancedMarker
        position={{ lat: sighting.lat, lng: sighting.lng }}
        ref={markerRef}
        onClick={handleClick}
        zIndex={isSelected ? 500 : sighting.riskLevel === 'critico' ? 100 : 10}
        title={`${ANIMAL_LABELS[sighting.animalType]} · ${sighting.roadName}`}
      >
        <div
          className={`relative flex items-center justify-center w-9 h-9 rounded-full border-2 shadow-md transition-transform duration-150 ${
            isSelected ? 'scale-125 ring-4' : 'hover:scale-110'
          } ${
            isResolved
              ? 'bg-slate-600 border-white ring-slate-400/30 opacity-80'
              : `${style.bg} ${style.border} ${style.ring}`
          }`}
        >
          <span className="font-mono text-xs font-bold text-white leading-none">
            {ANIMAL_SHORT_CODE[sighting.animalType]}
          </span>
          {sighting.quantity > 1 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-slate-900 text-white font-mono text-[10px] font-semibold flex items-center justify-center border border-white tabular-nums">
              {sighting.quantity}
            </span>
          )}
        </div>
      </AdvancedMarker>
    );
  }
);

SightingMarkerItem.displayName = 'SightingMarkerItem';

interface ClusteredMarkersLayerProps {
  sightings: SightingRecord[];
  selectedSightingId: string | null;
  onSelectSighting: (id: string | null) => void;
  isAdmin: boolean;
  onQuickStatusChange?: (sighting: SightingRecord, nextStatus: SightingRecord['status']) => void;
}

const ClusteredMarkersLayer: React.FC<ClusteredMarkersLayerProps> = ({
  sightings,
  selectedSightingId,
  onSelectSighting,
  isAdmin,
  onQuickStatusChange,
}) => {
  const map = useMap();
  const markersRef = useRef<Record<string, google.maps.marker.AdvancedMarkerElement>>({});
  const clustererRef = useRef<MarkerClusterer | null>(null);
  const renderRafRef = useRef<number | null>(null);
  const selectedIdRef = useRef<string | null>(selectedSightingId);
  selectedIdRef.current = selectedSightingId;

  const [selectedAnchor, setSelectedAnchor] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

  const selectedSighting = useMemo(
    () => (selectedSightingId ? sightings.find((s) => s.id === selectedSightingId) || null : null),
    [sightings, selectedSightingId]
  );

  const scheduleClusterRender = useCallback(() => {
    if (renderRafRef.current !== null) {
      cancelAnimationFrame(renderRafRef.current);
    }
    renderRafRef.current = requestAnimationFrame(() => {
      renderRafRef.current = null;
      if (clustererRef.current) {
        clustererRef.current.render();
      }
    });
  }, []);

  useEffect(() => {
    if (!map) return;

    const renderer = {
      render: (
        { count, position }: { count: number; position: google.maps.LatLng },
        stats: ClusterStats
      ) => {
        const isHighDensity = count >= Math.max(5, Math.ceil(stats.clusters.markers.mean));
        const el = document.createElement('div');
        el.style.width = isHighDensity ? '48px' : '40px';
        el.style.height = isHighDensity ? '48px' : '40px';
        el.style.borderRadius = '9999px';
        el.style.backgroundColor = isHighDensity ? '#dc1414' : '#003399';
        el.style.border = '3px solid #ffffff';
        el.style.color = '#ffffff';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.justifyContent = 'center';
        el.style.fontFamily = '"JetBrains Mono", monospace';
        el.style.fontWeight = '700';
        el.style.fontSize = isHighDensity ? '14px' : '13px';
        el.style.boxShadow = '0 6px 16px rgba(15, 23, 42, 0.28)';
        el.style.cursor = 'pointer';
        el.textContent = String(count);
        el.title = `${count} ocorrências agrupadas nesta região`;

        return new google.maps.marker.AdvancedMarkerElement({
          position,
          content: el,
          zIndex: 1000 + count,
        });
      },
    };

    const instance = new MarkerClusterer({ map, renderer });
    clustererRef.current = instance;

    const existingMarkers = Object.values(markersRef.current);
    if (existingMarkers.length > 0) {
      instance.addMarkers(existingMarkers);
    }

    return () => {
      if (renderRafRef.current !== null) {
        cancelAnimationFrame(renderRafRef.current);
        renderRafRef.current = null;
      }
      instance.clearMarkers();
      clustererRef.current = null;
    };
  }, [map]);

  const handleMarkerMount = useCallback(
    (id: string, marker: google.maps.marker.AdvancedMarkerElement | null) => {
      const prev = markersRef.current[id];
      if (prev === marker) return;

      if (marker) {
        markersRef.current[id] = marker;
        if (clustererRef.current) {
          clustererRef.current.addMarker(marker, true);
          scheduleClusterRender();
        }
        if (selectedIdRef.current === id) {
          setSelectedAnchor((curr) => (curr === marker ? curr : marker));
        }
      } else {
        if (prev && clustererRef.current) {
          clustererRef.current.removeMarker(prev, true);
          scheduleClusterRender();
        }
        delete markersRef.current[id];
        if (selectedIdRef.current === id) {
          setSelectedAnchor(null);
        }
      }
    },
    [scheduleClusterRender]
  );

  useEffect(() => {
    if (!selectedSightingId) {
      setSelectedAnchor(null);
      return;
    }
    const anchor = markersRef.current[selectedSightingId] || null;
    setSelectedAnchor((curr) => (curr === anchor ? curr : anchor));
  }, [selectedSightingId, sightings]);

  const handleSelectMarker = useCallback(
    (id: string) => {
      onSelectSighting(id);
    },
    [onSelectSighting]
  );

  return (
    <>
      {sightings.map((sighting) => (
        <SightingMarkerItem
          key={sighting.id}
          sighting={sighting}
          isSelected={sighting.id === selectedSightingId}
          onSelect={handleSelectMarker}
          onMarkerMount={handleMarkerMount}
        />
      ))}

      {selectedSighting && selectedAnchor && (
        <InfoWindow
          anchor={selectedAnchor}
          onCloseClick={() => onSelectSighting(null)}
          maxWidth={320}
        >
          <div className="p-1 font-sans text-slate-900 max-w-[290px]">
            {selectedSighting.photoDataUrl ? (
              <div className="w-full h-32 rounded-lg overflow-hidden mb-2.5 bg-slate-100 border border-slate-200">
                <img
                  src={selectedSighting.photoDataUrl}
                  alt={`Foto de ${ANIMAL_LABELS[selectedSighting.animalType]}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="font-display font-bold text-sm text-slate-900">
                {ANIMAL_LABELS[selectedSighting.animalType]}
              </span>
              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                {selectedSighting.quantity}x
              </span>
            </div>

            <div className="text-xs text-slate-600 mb-2">
              <span
                className={
                  selectedSighting.riskLevel === 'critico'
                    ? 'font-semibold text-brand-red'
                    : selectedSighting.riskLevel === 'moderado'
                    ? 'font-semibold text-amber-600'
                    : 'font-semibold text-brand-blue'
                }
              >
                {RISK_LABELS[selectedSighting.riskLevel]}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{STATUS_LABELS[selectedSighting.status]}</span>
            </div>

            <p className="text-xs font-medium text-slate-800 mb-0.5">
              {selectedSighting.locality ? `${selectedSighting.locality} · ` : ''}
              {selectedSighting.roadName} ({ZONE_LABELS[selectedSighting.zone]})
            </p>
            <p className="text-[11px] font-mono text-slate-500 mb-1.5 tabular-nums">
              {selectedSighting.sightingDate
                ? `${selectedSighting.sightingDate.split('-').reverse().join('/')} às ${selectedSighting.sightingTime || '--:--'}`
                : ''}
            </p>
            <p className="text-xs text-slate-600 leading-relaxed mb-2">
              {selectedSighting.description}
            </p>

            <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-2 flex items-center justify-between gap-2">
              <span className="truncate">Por {selectedSighting.authorName}</span>
              <span className="font-mono tabular-nums shrink-0">
                {selectedSighting.lat.toFixed(4)}, {selectedSighting.lng.toFixed(4)}
              </span>
            </div>

            {isAdmin && onQuickStatusChange && selectedSighting.status !== 'resolvido' && (
              <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-2">
                {selectedSighting.status === 'pendente' && (
                  <button
                    type="button"
                    onClick={() => onQuickStatusChange(selectedSighting, 'em_atendimento')}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500 text-white text-xs font-medium hover:bg-amber-600 transition-colors"
                  >
                    Acionar Equipe
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onQuickStatusChange(selectedSighting, 'resolvido')}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-brand-blue text-white text-xs font-medium hover:bg-brand-blue-dark transition-colors"
                >
                  Marcar Resolvido
                </button>
              </div>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface MapControllerProps {
  focusTarget: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  hotspots: HotspotCluster[];
  showHotspots: boolean;
}

const MapController: React.FC<MapControllerProps> = ({
  focusTarget,
  hotspots,
  showHotspots,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !focusTarget) return;
    map.panTo({ lat: focusTarget.lat, lng: focusTarget.lng });
    if (focusTarget.zoom) {
      map.setZoom(focusTarget.zoom);
    }
  }, [map, focusTarget]);

  useEffect(() => {
    if (!map || !showHotspots) return;

    const circles = hotspots.map((spot) => {
      const isCritical = spot.criticalCount > 0 || spot.totalSightings >= 3;
      return new google.maps.Circle({
        map,
        center: { lat: spot.lat, lng: spot.lng },
        radius: 450,
        strokeColor: isCritical ? '#dc2626' : '#d97706',
        strokeOpacity: 0.75,
        strokeWeight: 1.5,
        fillColor: isCritical ? '#dc2626' : '#f59e0b',
        fillOpacity: 0.14,
        clickable: false,
      });
    });

    return () => {
      circles.forEach((circle) => circle.setMap(null));
    };
  }, [map, hotspots, showHotspots]);

  return null;
};

export const SightingMap: React.FC<SightingMapProps> = ({
  sightings,
  hotspots,
  selectedSightingId,
  onSelectSighting,
  focusTarget,
  pickLocationMode,
  pickedCoords,
  onPickLocation,
  showHotspots,
  onToggleHotspots,
  isAdmin,
  onQuickStatusChange,
}) => {
  const map = useMap();

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      if (pickLocationMode && ev.detail.latLng) {
        onPickLocation({
          lat: ev.detail.latLng.lat,
          lng: ev.detail.latLng.lng,
        });
        return;
      }
      if (selectedSightingId) {
        onSelectSighting(null);
      }
    },
    [pickLocationMode, onPickLocation, selectedSightingId, onSelectSighting]
  );

  const handleRecenter = () => {
    if (!map) return;
    map.panTo(SAO_JOAO_DA_SERRA_CENTER);
    map.setZoom(13);
  };

  return (
    <div className="relative w-full h-full min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
      <GoogleMap
        defaultCenter={SAO_JOAO_DA_SERRA_CENTER}
        defaultZoom={13}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        streetViewControl={false}
        fullscreenControl={false}
        mapTypeControl={true}
        onClick={handleMapClick}
        internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
        style={MAP_CONTAINER_STYLE}
      >
        <MapController
          focusTarget={focusTarget}
          hotspots={hotspots}
          showHotspots={showHotspots}
        />

        <ClusteredMarkersLayer
          sightings={sightings}
          selectedSightingId={selectedSightingId}
          onSelectSighting={onSelectSighting}
          isAdmin={isAdmin}
          onQuickStatusChange={onQuickStatusChange}
        />

        {pickedCoords && (
          <AdvancedMarker position={pickedCoords} zIndex={900} title="Local selecionado">
            <div className="flex flex-col items-center">
              <div className="w-10 h-10 rounded-full bg-brand-blue border-2 border-white shadow-lg flex items-center justify-center ring-4 ring-blue-600/30">
                <MapPin className="w-5 h-5 text-white" />
              </div>
            </div>
          </AdvancedMarker>
        )}
      </GoogleMap>

      {pickLocationMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 px-4 py-2 rounded-xl bg-brand-blue/95 text-white text-xs font-medium shadow-lg backdrop-blur-xs whitespace-nowrap">
          Toque ou clique no mapa para marcar o local exato do avistamento
        </div>
      )}

      <div className="absolute bottom-4 left-4 z-10 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleRecenter}
          className="min-h-[40px] px-3 py-2 rounded-xl bg-white/95 border border-slate-200 text-slate-800 text-xs font-medium shadow-sm hover:bg-white inline-flex items-center gap-1.5 backdrop-blur-xs whitespace-nowrap shrink-0"
        >
          <Crosshair className="w-3.5 h-3.5 text-brand-blue" />
          São João da Serra
        </button>

        <button
          type="button"
          onClick={onToggleHotspots}
          className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium shadow-sm inline-flex items-center gap-1.5 backdrop-blur-xs whitespace-nowrap shrink-0 transition-colors ${
            showHotspots
              ? 'bg-brand-red border-brand-red-dark text-white hover:bg-brand-red-dark'
              : 'bg-white/95 border-slate-200 text-slate-800 hover:bg-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Pontos Críticos ({hotspots.length})
        </button>
      </div>

      <div className="hidden sm:flex absolute bottom-4 right-14 z-10 items-center gap-3 px-3.5 py-2 rounded-xl bg-white/95 border border-slate-200 text-[11px] text-slate-700 shadow-sm backdrop-blur-xs">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <AlertTriangle className="w-3.5 h-3.5 text-brand-red" />
          Crítico
        </span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Clock className="w-3.5 h-3.5 text-amber-500" />
          Moderado
        </span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 text-brand-blue" />
          Baixo
        </span>
      </div>
    </div>
  );
};
