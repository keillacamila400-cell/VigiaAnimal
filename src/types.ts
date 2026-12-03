import { Timestamp } from 'firebase/firestore';

export type AnimalType =
  | 'bovino'
  | 'equino'
  | 'caprino_ovino'
  | 'suino'
  | 'cao_gato'
  | 'outro';

export type RiskLevel = 'baixo' | 'moderado' | 'critico';

export type RoadZone = 'urbana' | 'rural' | 'rodovia';

export type SightingStatus = 'pendente' | 'em_atendimento' | 'resolvido';

export type ProfileType = 'cidadao' | 'motorista' | 'agente_municipal';

export type PreventiveActionType =
  | 'recolhimento'
  | 'sinalizacao'
  | 'fiscalizacao'
  | 'conscientizacao';

export type PreventiveActionStatus = 'agendada' | 'executada';

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  neighborhood: string;
  profileType: ProfileType;
  role: 'cidadao' | 'admin';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  updatedAt?: Timestamp | null;
}

export interface SightingRecord {
  id: string;
  authorId: string;
  authorName: string;
  animalType: AnimalType;
  quantity: number;
  riskLevel: RiskLevel;
  zone: RoadZone;
  locality: string;
  roadName: string;
  sightingDate: string;
  sightingTime: string;
  description: string;
  lat: number;
  lng: number;
  gpsAccuracy: number;
  photoDataUrl: string;
  status: SightingStatus;
  visibility: 'public';
  municipalNotes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PreventiveActionRecord {
  id: string;
  createdBy: string;
  createdByName: string;
  areaName: string;
  zone: RoadZone;
  actionType: PreventiveActionType;
  notes: string;
  lat: number;
  lng: number;
  status: PreventiveActionStatus;
  visibility: 'public';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface HotspotCluster {
  id: string;
  label: string;
  zone: RoadZone;
  lat: number;
  lng: number;
  totalSightings: number;
  activeSightings: number;
  criticalCount: number;
  totalAnimals: number;
  dominantAnimal: AnimalType;
  riskScore: number;
  sightingIds: string[];
}

// Validation constants synchronized verbatim with firebase-blueprint.json
export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  TIME_PATTERN: /^\d{2}:\d{2}$/,
  MIN_NAME_LENGTH: 2,
  MAX_NAME_LENGTH: 80,
  MIN_LOCALITY_LENGTH: 2,
  MAX_LOCALITY_LENGTH: 80,
  MIN_ROAD_LENGTH: 2,
  MAX_ROAD_LENGTH: 120,
  MIN_DESC_LENGTH: 5,
  MAX_DESC_LENGTH: 600,
  MAX_NOTES_LENGTH: 500,
  MAX_PHOTO_DATA_CHARS: 450000,
  MAX_PHONE_LENGTH: 30,
  MIN_QUANTITY: 1,
  MAX_QUANTITY: 200,
} as const;

export const SAO_JOAO_DA_SERRA_CENTER = {
  lat: -5.5122,
  lng: -41.9025,
} as const;

export const SAO_JOAO_LOCALITIES: string[] = [
  'Centro',
  'Alto Alegre',
  'PI-115 (Saída Castelo do Piauí)',
  'PI-115 (Sentido Campo Maior)',
  'PI-221 (Zona Rural)',
  'Povoado Fazenda Nova',
  'Serra dos Matões',
  'Zona Rural Norte',
];

export const SAO_JOAO_ROADS_SUGGESTIONS: string[] = [
  'PI-115 — Saída para Castelo do Piauí',
  'PI-115 — Sentido Campo Maior / Alto Longá',
  'PI-221 — Acesso à Zona Rural',
  'Av. Principal — Centro',
  'Praça da Matriz — Centro',
  'Bairro Alto Alegre',
  'Estrada Vicinal — Povoado Fazenda Nova',
  'Estrada Vicinal — Serra dos Matões',
];

export const ANIMAL_LABELS: Record<AnimalType, string> = {
  bovino: 'Bovino (Gado)',
  equino: 'Equino (Cavalo / Jumento)',
  caprino_ovino: 'Caprino / Ovino',
  suino: 'Suíno',
  cao_gato: 'Cão / Gato',
  outro: 'Outro Animal',
};

export const ANIMAL_SHORT_CODE: Record<AnimalType, string> = {
  bovino: 'B',
  equino: 'E',
  caprino_ovino: 'C',
  suino: 'S',
  cao_gato: 'D',
  outro: 'O',
};

export const RISK_LABELS: Record<RiskLevel, string> = {
  baixo: 'Risco Baixo',
  moderado: 'Risco Moderado',
  critico: 'Risco Crítico',
};

export const ZONE_LABELS: Record<RoadZone, string> = {
  urbana: 'Via Urbana',
  rural: 'Estrada Rural',
  rodovia: 'Rodovia Estadual',
};

export const STATUS_LABELS: Record<SightingStatus, string> = {
  pendente: 'Pendente',
  em_atendimento: 'Em Atendimento',
  resolvido: 'Resolvido',
};

export const PROFILE_TYPE_LABELS: Record<ProfileType, string> = {
  cidadao: 'Cidadão Morador',
  motorista: 'Motorista / Motociclista',
  agente_municipal: 'Equipe / Defesa Civil Municipal',
};

export const PREVENTIVE_ACTION_LABELS: Record<PreventiveActionType, string> = {
  recolhimento: 'Recolhimento e Apreensão',
  sinalizacao: 'Sinalização Viária Preventiva',
  fiscalizacao: 'Fiscalização de Cercas / Proprietários',
  conscientizacao: 'Campanha de Conscientização',
};

export const BOOTSTRAPPED_ADMIN_EMAIL = 'keillacamila400@gmail.com';
