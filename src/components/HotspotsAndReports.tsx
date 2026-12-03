import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  Lock,
  MapPin,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ANIMAL_LABELS,
  AnimalType,
  HotspotCluster,
  PREVENTIVE_ACTION_LABELS,
  PreventiveActionRecord,
  PreventiveActionType,
  PROFILE_TYPE_LABELS,
  ProfileType,
  RISK_LABELS,
  RoadZone,
  SAO_JOAO_DA_SERRA_CENTER,
  SightingRecord,
  STATUS_LABELS,
  UserPublicProfile,
  VALIDATION_LIMITS,
  ZONE_LABELS,
} from '../types';
import {
  exportSightingsCsv,
  exportSightingsJson,
  formatSightingDate,
} from '../utils/hotspots';

interface HotspotsAndReportsProps {
  mode: 'hotspots' | 'reports';
  sightings: SightingRecord[];
  hotspots: HotspotCluster[];
  preventiveActions: PreventiveActionRecord[];
  usersDirectory: UserPublicProfile[];
  isAdmin: boolean;
  currentUserId: string;
  currentUserName: string;
  onFocusCoords: (coords: { lat: number; lng: number; zoom?: number }) => void;
}

const SAMPLE_SAO_JOAO_SIGHTINGS: Array<{
  animalType: AnimalType;
  quantity: number;
  riskLevel: SightingRecord['riskLevel'];
  zone: RoadZone;
  locality: string;
  roadName: string;
  sightingDate: string;
  sightingTime: string;
  description: string;
  lat: number;
  lng: number;
}> = [
  {
    animalType: 'bovino',
    quantity: 4,
    riskLevel: 'critico',
    zone: 'rodovia',
    locality: 'PI-115 (Saída Castelo do Piauí)',
    roadName: 'PI-115 — Trevo de Acesso Norte',
    sightingDate: new Date().toISOString().slice(0, 10),
    sightingTime: '17:40',
    description: 'Quatro bovinos atravessando a pista asfáltica próximo à curva de entrada da cidade.',
    lat: -5.5056,
    lng: -41.9012,
  },
  {
    animalType: 'bovino',
    quantity: 2,
    riskLevel: 'critico',
    zone: 'rodovia',
    locality: 'PI-115 (Saída Castelo do Piauí)',
    roadName: 'PI-115 — Km 14 (Saída Castelo)',
    sightingDate: new Date().toISOString().slice(0, 10),
    sightingTime: '18:15',
    description: 'Dois bois soltos no acostamento com baixa visibilidade no fim da tarde.',
    lat: -5.5068,
    lng: -41.9029,
  },
  {
    animalType: 'equino',
    quantity: 2,
    riskLevel: 'moderado',
    zone: 'urbana',
    locality: 'Alto Alegre',
    roadName: 'Av. Principal — Bairro Alto Alegre',
    sightingDate: new Date().toISOString().slice(0, 10),
    sightingTime: '07:20',
    description: 'Cavalos circulando próximos à escola municipal e área residencial.',
    lat: -5.5142,
    lng: -41.9061,
  },
  {
    animalType: 'equino',
    quantity: 1,
    riskLevel: 'critico',
    zone: 'urbana',
    locality: 'Centro',
    roadName: 'Av. Principal — Cruzamento Central',
    sightingDate: new Date().toISOString().slice(0, 10),
    sightingTime: '19:05',
    description: 'Jumento solto no meio da via urbana causando desvio brusco de motociclistas.',
    lat: -5.5128,
    lng: -41.9044,
  },
  {
    animalType: 'caprino_ovino',
    quantity: 7,
    riskLevel: 'moderado',
    zone: 'rural',
    locality: 'Povoado Fazenda Nova',
    roadName: 'PI-221 — Estrada Fazenda Nova',
    sightingDate: new Date().toISOString().slice(0, 10),
    sightingTime: '15:30',
    description: 'Rebanho de caprinos solto ao longo da estrada vicinal sem cerca lateral.',
    lat: -5.5221,
    lng: -41.8935,
  },
  {
    animalType: 'suino',
    quantity: 3,
    riskLevel: 'baixo',
    zone: 'urbana',
    locality: 'Centro',
    roadName: 'Rua São José — Próximo à Praça',
    sightingDate: new Date().toISOString().slice(0, 10),
    sightingTime: '09:10',
    description: 'Suínos soltos próximos a contêineres de resíduos na zona urbana.',
    lat: -5.5105,
    lng: -41.9001,
  },
];

export const HotspotsAndReports: React.FC<HotspotsAndReportsProps> = ({
  mode,
  sightings,
  hotspots,
  preventiveActions,
  usersDirectory,
  isAdmin,
  currentUserId,
  currentUserName,
  onFocusCoords,
}) => {
  const [actionArea, setActionArea] = useState('');
  const [actionZone, setActionZone] = useState<RoadZone>('rodovia');
  const [actionType, setActionType] = useState<PreventiveActionType>('sinalizacao');
  const [actionNotes, setActionNotes] = useState('');
  const [actionLat, setActionLat] = useState<number>(SAO_JOAO_DA_SERRA_CENTER.lat);
  const [actionLng, setActionLng] = useState<number>(SAO_JOAO_DA_SERRA_CENTER.lng);
  const [savingAction, setSavingAction] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Admin User CRUD State (RF01)
  const [newUserName, setNewUserName] = useState('');
  const [newUserNeighborhood, setNewUserNeighborhood] = useState('Centro');
  const [newUserProfileType, setNewUserProfileType] = useState<ProfileType>('cidadao');
  const [newUserRole, setNewUserRole] = useState<'cidadao' | 'admin'>('cidadao');
  const [editingUserUid, setEditingUserUid] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserNeighborhood, setEditUserNeighborhood] = useState('');
  const [editUserProfileType, setEditUserProfileType] = useState<ProfileType>('cidadao');
  const [editUserRole, setEditUserRole] = useState<'cidadao' | 'admin'>('cidadao');
  const [userBusy, setUserBusy] = useState(false);

  const stats = useMemo(() => {
    const total = sightings.length;
    const pending = sightings.filter((s) => s.status === 'pendente').length;
    const inProgress = sightings.filter((s) => s.status === 'em_atendimento').length;
    const resolved = sightings.filter((s) => s.status === 'resolvido').length;
    const critical = sightings.filter((s) => s.riskLevel === 'critico').length;
    const totalAnimals = sightings.reduce((acc, s) => acc + s.quantity, 0);

    const bySpecies = (Object.keys(ANIMAL_LABELS) as AnimalType[]).map((key) => ({
      key,
      label: ANIMAL_LABELS[key],
      count: sightings.filter((s) => s.animalType === key).length,
    }));

    const byZone = (Object.keys(ZONE_LABELS) as RoadZone[]).map((key) => ({
      key,
      label: ZONE_LABELS[key],
      count: sightings.filter((s) => s.zone === key).length,
    }));

    const localityMap: Record<string, number> = {};
    for (const s of sightings) {
      const loc = s.locality || 'Não informada';
      localityMap[loc] = (localityMap[loc] || 0) + 1;
    }
    const byLocality = Object.entries(localityMap)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);

    return {
      total,
      pending,
      inProgress,
      resolved,
      critical,
      totalAnimals,
      bySpecies,
      byZone,
      byLocality,
    };
  }, [sightings]);

  const handlePrefillFromHotspot = (spot: HotspotCluster) => {
    setActionArea(spot.label);
    setActionZone(spot.zone);
    setActionLat(spot.lat);
    setActionLng(spot.lng);
  };

  const handleCreatePreventiveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanArea = actionArea.trim();
    const cleanNotes = actionNotes.trim();
    if (cleanArea.length < 2 || cleanNotes.length < 3) return;

    setSavingAction(true);
    setFeedback(null);
    const actionId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const path = `preventiveActions/${actionId}`;

    try {
      await setDoc(doc(db, 'preventiveActions', actionId), {
        createdBy: currentUserId,
        createdByName: currentUserName.slice(0, VALIDATION_LIMITS.MAX_NAME_LENGTH),
        areaName: cleanArea.slice(0, VALIDATION_LIMITS.MAX_ROAD_LENGTH),
        zone: actionZone,
        actionType,
        notes: cleanNotes.slice(0, VALIDATION_LIMITS.MAX_DESC_LENGTH),
        lat: Number(actionLat.toFixed(6)),
        lng: Number(actionLng.toFixed(6)),
        status: 'agendada',
        visibility: 'public',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActionArea('');
      setActionNotes('');
      setFeedback('Ação preventiva registrada com sucesso.');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, path);
      } catch (wrapped) {
        setFeedback(wrapped instanceof Error ? wrapped.message : 'Erro ao salvar ação.');
      }
    } finally {
      setSavingAction(false);
    }
  };

  const handleMarkActionExecuted = async (act: PreventiveActionRecord) => {
    if (!isAdmin) return;
    const path = `preventiveActions/${act.id}`;
    try {
      await updateDoc(doc(db, 'preventiveActions', act.id), {
        status: 'executada',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleLoadSaoJoaoInitialRecords = async () => {
    setSeeding(true);
    setFeedback(null);
    try {
      for (let i = 0; i < SAMPLE_SAO_JOAO_SIGHTINGS.length; i++) {
        const sample = SAMPLE_SAO_JOAO_SIGHTINGS[i];
        const id = `sjs_demo_${Date.now()}_${i}`;
        await setDoc(doc(db, 'sightings', id), {
          authorId: currentUserId,
          authorName: currentUserName.slice(0, VALIDATION_LIMITS.MAX_NAME_LENGTH),
          animalType: sample.animalType,
          quantity: sample.quantity,
          riskLevel: sample.riskLevel,
          zone: sample.zone,
          locality: sample.locality,
          roadName: sample.roadName,
          sightingDate: sample.sightingDate,
          sightingTime: sample.sightingTime,
          description: sample.description,
          lat: sample.lat,
          lng: sample.lng,
          gpsAccuracy: 15,
          photoDataUrl: '',
          status: 'pendente',
          visibility: 'public',
          municipalNotes: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback('6 ocorrências georreferenciadas de São João da Serra carregadas no mapa.');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, 'sightings/sjs_demo');
      } catch (wrapped) {
        setFeedback(wrapped instanceof Error ? wrapped.message : 'Erro ao carregar registros.');
      }
    } finally {
      setSeeding(false);
    }
  };

  // Admin User CRUD handlers
  const handleAdminCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanName = newUserName.trim();
    const cleanNeighborhood = newUserNeighborhood.trim();
    if (cleanName.length < 2 || cleanNeighborhood.length < 2) return;

    setUserBusy(true);
    setFeedback(null);
    const uid = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'users', uid), {
        uid,
        displayName: cleanName.slice(0, VALIDATION_LIMITS.MAX_NAME_LENGTH),
        neighborhood: cleanNeighborhood.slice(0, VALIDATION_LIMITS.MAX_NAME_LENGTH),
        profileType: newUserProfileType,
        role: newUserRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewUserName('');
      setFeedback('Usuário incluído no cadastro do sistema.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
    } finally {
      setUserBusy(false);
    }
  };

  const handleStartEditUser = (u: UserPublicProfile) => {
    setEditingUserUid(u.uid);
    setEditUserName(u.displayName);
    setEditUserNeighborhood(u.neighborhood);
    setEditUserProfileType(u.profileType);
    setEditUserRole(u.role);
  };

  const handleAdminUpdateUser = async (uid: string) => {
    if (!isAdmin) return;
    setUserBusy(true);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'users', uid), {
        displayName: editUserName.trim().slice(0, VALIDATION_LIMITS.MAX_NAME_LENGTH),
        neighborhood: editUserNeighborhood.trim().slice(0, VALIDATION_LIMITS.MAX_NAME_LENGTH),
        profileType: editUserProfileType,
        role: editUserRole,
        updatedAt: serverTimestamp(),
      });
      if (editUserRole === 'admin') {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          grantedAt: serverTimestamp(),
          note: 'Concedido pela gestão municipal',
        });
      }
      setEditingUserUid(null);
      setFeedback('Cadastro do usuário atualizado.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    } finally {
      setUserBusy(false);
    }
  };

  const handleAdminDeleteUser = async (uid: string) => {
    if (!isAdmin || uid === currentUserId) return;
    setUserBusy(true);
    setFeedback(null);
    try {
      try {
        await deleteDoc(doc(db, 'users', uid, 'private', 'info'));
      } catch {
        // Private doc may not exist for admin-created records
      }
      await deleteDoc(doc(db, 'users', uid));
      setFeedback('Cadastro de usuário excluído.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    } finally {
      setUserBusy(false);
    }
  };

  if (mode === 'hotspots') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-semibold text-brand-red mb-1">
              Análise Espacial · Raio de Agrupamento 550 m
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-brand-blue">
              Pontos Críticos em São João da Serra
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Corredores urbanos, estradas vicinais e trechos estaduais com concentração recorrente de
              animais soltos para priorização de sinalização e recolhimento.
            </p>
          </div>
          {sightings.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleLoadSaoJoaoInitialRecords}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-blue-200 bg-brand-blue-soft text-brand-blue text-xs font-semibold hover:bg-blue-100 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Carregando...' : 'Popular Mapa com Pontos de Referência'}
            </button>
          )}
        </div>

        {feedback && (
          <div className="p-3.5 rounded-xl border border-blue-200 bg-brand-blue-soft text-sm text-brand-blue-dark">
            {feedback}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Trechos Críticos Identificados ({hotspots.length})
            </h2>

            {hotspots.length === 0 ? (
              <div className="p-8 rounded-2xl border border-slate-200 bg-white text-center">
                <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto mb-3" />
                <p className="text-sm font-semibold text-slate-900 mb-1">
                  Nenhum agrupamento crítico detectado ainda
                </p>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  Pontos críticos surgem automaticamente quando duas ou mais ocorrências são
                  registradas dentro de 550 metros na mesma região.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200">
                {hotspots.map((spot, index) => (
                  <div
                    key={spot.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-red-700 tabular-nums">
                          #{String(index + 1).padStart(2, '0')}
                        </span>
                        <h3 className="font-display font-semibold text-base text-slate-900 truncate">
                          {spot.label}
                        </h3>
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2">
                        <span>{ZONE_LABELS[spot.zone]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {spot.totalSightings} ocorrências ({spot.activeSightings} ativas)
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Predomínio: {ANIMAL_LABELS[spot.dominantAnimal]}</span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        Centro: {spot.lat.toFixed(5)}, {spot.lng.toFixed(5)} · Índice de Criticidade{' '}
                        {spot.riskScore}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onFocusCoords({ lat: spot.lat, lng: spot.lng, zoom: 16 })
                        }
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <MapPin className="w-3.5 h-3.5 text-brand-blue" />
                        Ver no Mapa
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handlePrefillFromHotspot(spot)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue-dark whitespace-nowrap"
                        >
                          Planejar Ação
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Ações Preventivas Municipais ({preventiveActions.length})
            </h2>

            {isAdmin && (
              <form
                onSubmit={handleCreatePreventiveAction}
                className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3.5"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-brand-blue" />
                  <span>Registrar Ação Preventiva</span>
                </div>

                <input
                  type="text"
                  required
                  value={actionArea}
                  onChange={(e) => setActionArea(e.target.value)}
                  placeholder="Trecho ou localidade (ex.: PI-115 Km 14)"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={actionZone}
                    onChange={(e) => setActionZone(e.target.value as RoadZone)}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  >
                    {(Object.keys(ZONE_LABELS) as RoadZone[]).map((z) => (
                      <option key={z} value={z}>
                        {ZONE_LABELS[z]}
                      </option>
                    ))}
                  </select>
                  <select
                    value={actionType}
                    onChange={(e) => setActionType(e.target.value as PreventiveActionType)}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  >
                    {(Object.keys(PREVENTIVE_ACTION_LABELS) as PreventiveActionType[]).map(
                      (typeKey) => (
                        <option key={typeKey} value={typeKey}>
                          {PREVENTIVE_ACTION_LABELS[typeKey]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <textarea
                  rows={2}
                  required
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder="Descreva a intervenção preventiva (instalação de placas, ronda noturna, notificação)..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />

                <button
                  type="submit"
                  disabled={savingAction}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue-dark inline-flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  {savingAction ? 'Registrando...' : 'Agendar Ação Preventiva'}
                </button>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200">
              {preventiveActions.length === 0 ? (
                <p className="p-6 text-xs text-slate-500 text-center">
                  Nenhuma ação preventiva registrada pela gestão municipal até o momento.
                </p>
              ) : (
                preventiveActions.map((act) => (
                  <div key={act.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-slate-900">
                        {act.areaName}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          act.status === 'executada' ? 'text-brand-blue' : 'text-amber-600'
                        }`}
                      >
                        {act.status === 'executada' ? 'Executada' : 'Agendada'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {PREVENTIVE_ACTION_LABELS[act.actionType]} · {ZONE_LABELS[act.zone]}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">{act.notes}</p>
                    {isAdmin && act.status !== 'executada' && (
                      <button
                        type="button"
                        onClick={() => handleMarkActionExecuted(act)}
                        className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-blue hover:underline"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Marcar como executada
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // RF09: Administrative restriction check for Statistical Reports & User Management
  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Área Restrita ao Perfil Administrativo
          </h1>
          <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            A visualização de relatórios estatísticos consolidados, exportação de boletins digitais
            e o gerenciamento administrativo de usuários são exclusivos para gestores municipais
            autorizados.
          </p>
          <p className="text-xs text-slate-500">
            Você pode continuar registrando ocorrências, consultando o mapa e visualizando o
            histórico público na aba Histórico.
          </p>
        </div>
      </div>
    );
  }

  // Admin Reports + Digital Export + User CRUD Mode
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold text-brand-red mb-1">
            Painel Administrativo · São João da Serra (PI)
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-brand-blue">
            Relatórios Estatísticos e Gestão de Usuários
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          {sightings.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleLoadSaoJoaoInitialRecords}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-blue-200 bg-brand-blue-soft text-brand-blue text-xs font-semibold hover:bg-blue-100 inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Carregando...' : 'Carregar Exemplos'}
            </button>
          )}
          <button
            type="button"
            disabled={sightings.length === 0}
            onClick={() => exportSightingsCsv(sightings)}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            disabled={sightings.length === 0}
            onClick={() => exportSightingsJson(sightings)}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <FileJson className="w-4 h-4" />
            Exportar JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue-dark inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Imprimir / PDF
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl border border-blue-200 bg-brand-blue-soft text-sm text-brand-blue-dark no-print">
          {feedback}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-slate-200">
          <p className="text-xs font-medium text-slate-500">Total de Ocorrências</p>
          <p className="font-mono text-3xl font-bold text-slate-900 mt-1 tabular-nums">
            {stats.total}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {stats.totalAnimals} animais contabilizados
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200">
          <p className="text-xs font-medium text-slate-500">Em Aberto / Atendimento</p>
          <p className="font-mono text-3xl font-bold text-amber-600 mt-1 tabular-nums">
            {stats.pending + stats.inProgress}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {stats.pending} pendentes · {stats.inProgress} em campo
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200">
          <p className="text-xs font-medium text-slate-500">Risco Crítico de Colisão</p>
          <p className="font-mono text-3xl font-bold text-brand-red mt-1 tabular-nums">
            {stats.critical}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {hotspots.length} pontos críticos mapeados
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200">
          <p className="text-xs font-medium text-slate-500">Ocorrências Resolvidas</p>
          <p className="font-mono text-3xl font-bold text-brand-blue mt-1 tabular-nums">
            {stats.resolved}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {stats.total > 0 ? Math.round((stats.resolved / stats.total) * 100) : 0}% de resolução
          </p>
        </div>
      </div>

      {/* Statistical Distributions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Distribuição por Tipo de Animal
          </h2>
          <div className="space-y-3">
            {stats.bySpecies.map((row) => {
              const pct = stats.total > 0 ? Math.round((row.count / stats.total) * 100) : 0;
              return (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{row.label}</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-brand-blue rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Incidência por Tipo de Via
          </h2>
          <div className="space-y-3">
            {stats.byZone.map((row) => {
              const pct = stats.total > 0 ? Math.round((row.count / stats.total) * 100) : 0;
              return (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{row.label}</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Incidência por Localidade
          </h2>
          <div className="space-y-3">
            {stats.byLocality.length === 0 ? (
              <p className="text-xs text-slate-500">Sem dados por localidade.</p>
            ) : (
              stats.byLocality.slice(0, 6).map((row) => {
                const pct = stats.total > 0 ? Math.round((row.count / stats.total) * 100) : 0;
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-700 truncate">{row.label}</span>
                      <span className="font-mono text-slate-900 tabular-nums shrink-0">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-brand-red rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Consolidated Sightings Report Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">
            Relatório Consolidado de Ocorrências
          </h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {sightings.length} registros
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="py-3 px-4">Data / Horário</th>
                <th className="py-3 px-4">Animal</th>
                <th className="py-3 px-4 text-right">Qtd</th>
                <th className="py-3 px-4">Localidade</th>
                <th className="py-3 px-4">Via / Referência</th>
                <th className="py-3 px-4">Risco</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">GPS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sightings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Nenhuma ocorrência registrada até o momento.
                  </td>
                </tr>
              ) : (
                sightings.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatSightingDate(s.sightingDate)} {s.sightingTime || ''}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {ANIMAL_LABELS[s.animalType]}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {s.quantity}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {s.locality || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-[220px] truncate">
                      {s.roadName}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-semibold">
                      <span
                        className={
                          s.riskLevel === 'critico'
                            ? 'text-brand-red'
                            : s.riskLevel === 'moderado'
                            ? 'text-amber-600'
                            : 'text-brand-blue'
                        }
                      >
                        {RISK_LABELS[s.riskLevel]}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                      {STATUS_LABELS[s.status]}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RF01 Admin User Management (Inclusão, Alteração e Exclusão) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden no-print">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-brand-blue" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Gerenciar Usuários (Inclusão, Alteração e Exclusão)
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {usersDirectory.length} cadastrados
          </span>
        </div>

        <form
          onSubmit={handleAdminCreateUser}
          className="p-5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome do Usuário / Agente
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Nome completo"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Bairro / Localidade
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={newUserNeighborhood}
              onChange={(e) => setNewUserNeighborhood(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Vínculo e Perfil
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={newUserProfileType}
                onChange={(e) => setNewUserProfileType(e.target.value as ProfileType)}
                className="min-h-[40px] px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
              >
                {(Object.keys(PROFILE_TYPE_LABELS) as ProfileType[]).map((p) => (
                  <option key={p} value={p}>
                    {PROFILE_TYPE_LABELS[p]}
                  </option>
                ))}
              </select>
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as 'cidadao' | 'admin')}
                className="min-h-[40px] px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
              >
                <option value="cidadao">Comum</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={userBusy}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue-dark inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            Incluir Usuário
          </button>
        </form>

        <div className="divide-y divide-slate-200">
          {usersDirectory.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">
              Nenhum usuário listado no diretório ainda.
            </p>
          ) : (
            usersDirectory.map((u) => (
              <div
                key={u.uid}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                {editingUserUid === u.uid ? (
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={editUserName}
                      onChange={(e) => setEditUserName(e.target.value)}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <input
                      type="text"
                      value={editUserNeighborhood}
                      onChange={(e) => setEditUserNeighborhood(e.target.value)}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <select
                      value={editUserProfileType}
                      onChange={(e) => setEditUserProfileType(e.target.value as ProfileType)}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    >
                      {(Object.keys(PROFILE_TYPE_LABELS) as ProfileType[]).map((p) => (
                        <option key={p} value={p}>
                          {PROFILE_TYPE_LABELS[p]}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editUserRole}
                      onChange={(e) => setEditUserRole(e.target.value as 'cidadao' | 'admin')}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    >
                      <option value="cidadao">Usuário Comum</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {u.displayName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {u.neighborhood} · {PROFILE_TYPE_LABELS[u.profileType]} ·{' '}
                      <span
                        className={
                          u.role === 'admin'
                            ? 'font-semibold text-brand-blue'
                            : 'text-slate-600'
                        }
                      >
                        {u.role === 'admin' ? 'Administrador' : 'Usuário Comum'}
                      </span>
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-2 shrink-0">
                  {editingUserUid === u.uid ? (
                    <>
                      <button
                        type="button"
                        disabled={userBusy}
                        onClick={() => handleAdminUpdateUser(u.uid)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue-dark"
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingUserUid(null)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStartEditUser(u)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Alterar
                      </button>
                      {u.uid !== currentUserId && (
                        <button
                          type="button"
                          disabled={userBusy}
                          onClick={() => handleAdminDeleteUser(u.uid)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
