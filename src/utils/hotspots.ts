import {
  ANIMAL_LABELS,
  AnimalType,
  HotspotCluster,
  RISK_LABELS,
  SightingRecord,
  STATUS_LABELS,
  ZONE_LABELS,
} from '../types';

export function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function computeHotspots(
  sightings: SightingRecord[],
  radiusMeters = 550
): HotspotCluster[] {
  const remaining = [...sightings];
  const clusters: HotspotCluster[] = [];

  while (remaining.length > 0) {
    const seed = remaining.shift()!;
    const group: SightingRecord[] = [seed];

    for (let i = remaining.length - 1; i >= 0; i--) {
      const candidate = remaining[i];
      if (distanceMeters(seed.lat, seed.lng, candidate.lat, candidate.lng) <= radiusMeters) {
        group.push(candidate);
        remaining.splice(i, 1);
      }
    }

    if (group.length >= 2) {
      const avgLat = group.reduce((sum, item) => sum + item.lat, 0) / group.length;
      const avgLng = group.reduce((sum, item) => sum + item.lng, 0) / group.length;
      const activeSightings = group.filter((item) => item.status !== 'resolvido').length;
      const criticalCount = group.filter((item) => item.riskLevel === 'critico').length;
      const totalAnimals = group.reduce((sum, item) => sum + item.quantity, 0);

      const speciesCounts: Record<string, number> = {};
      const roadCounts: Record<string, number> = {};
      const zoneCounts: Record<string, number> = {};

      for (const item of group) {
        speciesCounts[item.animalType] = (speciesCounts[item.animalType] || 0) + 1;
        roadCounts[item.locality || item.roadName] =
          (roadCounts[item.locality || item.roadName] || 0) + 1;
        zoneCounts[item.zone] = (zoneCounts[item.zone] || 0) + 1;
      }

      const dominantAnimal = (Object.entries(speciesCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
        seed.animalType) as AnimalType;
      const primaryRoad =
        Object.entries(roadCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || seed.roadName;
      const dominantZone = (Object.entries(zoneCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
        seed.zone) as SightingRecord['zone'];

      const riskScore = group.reduce((acc, item) => {
        const base = item.riskLevel === 'critico' ? 3 : item.riskLevel === 'moderado' ? 2 : 1;
        const activeMult = item.status === 'resolvido' ? 0.5 : 1.25;
        return acc + base * activeMult;
      }, 0);

      clusters.push({
        id: `hotspot-${seed.id}`,
        label: primaryRoad,
        zone: dominantZone,
        lat: avgLat,
        lng: avgLng,
        totalSightings: group.length,
        activeSightings,
        criticalCount,
        totalAnimals,
        dominantAnimal,
        riskScore: Math.round(riskScore * 10) / 10,
        sightingIds: group.map((g) => g.id),
      });
    }
  }

  return clusters.sort((a, b) => b.riskScore - a.riskScore || b.totalSightings - a.totalSightings);
}

export function formatSightingDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const safe = str.replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportSightingsCsv(sightings: SightingRecord[]): void {
  const headers = [
    'ID',
    'Data do Avistamento',
    'Horário',
    'Espécie',
    'Quantidade',
    'Risco',
    'Zona',
    'Localidade',
    'Via / Referência',
    'Status Municipal',
    'Latitude',
    'Longitude',
    'Autor',
    'Descrição',
    'Observações Municipais',
  ];

  const rows = sightings.map((s) => [
    escapeCsvCell(s.id),
    escapeCsvCell(formatSightingDate(s.sightingDate)),
    escapeCsvCell(s.sightingTime || '—'),
    escapeCsvCell(ANIMAL_LABELS[s.animalType]),
    escapeCsvCell(s.quantity),
    escapeCsvCell(RISK_LABELS[s.riskLevel]),
    escapeCsvCell(ZONE_LABELS[s.zone]),
    escapeCsvCell(s.locality || '—'),
    escapeCsvCell(s.roadName),
    escapeCsvCell(STATUS_LABELS[s.status]),
    escapeCsvCell(s.lat.toFixed(6)),
    escapeCsvCell(s.lng.toFixed(6)),
    escapeCsvCell(s.authorName),
    escapeCsvCell(s.description),
    escapeCsvCell(s.municipalNotes),
  ].join(';'));

  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const datePart = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `vigiaanimal_sao_joao_da_serra_${datePart}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportSightingsJson(sightings: SightingRecord[]): void {
  const payload = {
    sistema: 'VigiaAnimal',
    municipio: 'São João da Serra (PI)',
    geradoEm: new Date().toISOString(),
    totalOcorrencias: sightings.length,
    ocorrencias: sightings.map((s) => ({
      id: s.id,
      data: s.sightingDate,
      horario: s.sightingTime,
      especie: ANIMAL_LABELS[s.animalType],
      quantidade: s.quantity,
      risco: RISK_LABELS[s.riskLevel],
      zona: ZONE_LABELS[s.zone],
      localidade: s.locality,
      via: s.roadName,
      status: STATUS_LABELS[s.status],
      coordenadas: { lat: s.lat, lng: s.lng },
      autor: s.authorName,
      descricao: s.description,
      observacoesMunicipais: s.municipalNotes,
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const datePart = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `vigiaanimal_relatorio_${datePart}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
