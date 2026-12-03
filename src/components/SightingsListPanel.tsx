import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Calendar, Edit3, MapPin, Search, Shield, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ANIMAL_LABELS,
  AnimalType,
  RISK_LABELS,
  RiskLevel,
  RoadZone,
  SAO_JOAO_LOCALITIES,
  SightingRecord,
  SightingStatus,
  STATUS_LABELS,
  VALIDATION_LIMITS,
  ZONE_LABELS,
} from '../types';
import { formatSightingDate } from '../utils/hotspots';

interface SightingsListPanelProps {
  sightings: SightingRecord[];
  currentUserId: string;
  isAdmin: boolean;
  selectedSightingId: string | null;
  onFocusOnMap: (sighting: SightingRecord) => void;
  filterStatus: SightingStatus | 'all';
  onFilterStatusChange: (val: SightingStatus | 'all') => void;
  filterZone: RoadZone | 'all';
  onFilterZoneChange: (val: RoadZone | 'all') => void;
  filterRisk: RiskLevel | 'all';
  onFilterRiskChange: (val: RiskLevel | 'all') => void;
  filterAnimal: AnimalType | 'all';
  onFilterAnimalChange: (val: AnimalType | 'all') => void;
  filterLocality: string;
  onFilterLocalityChange: (val: string) => void;
  dateFrom: string;
  onDateFromChange: (val: string) => void;
  dateTo: string;
  onDateToChange: (val: string) => void;
  onlyMine: boolean;
  onOnlyMineChange: (val: boolean) => void;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
}

export const SightingsListPanel: React.FC<SightingsListPanelProps> = ({
  sightings,
  currentUserId,
  isAdmin,
  selectedSightingId,
  onFocusOnMap,
  filterStatus,
  onFilterStatusChange,
  filterZone,
  onFilterZoneChange,
  filterRisk,
  onFilterRiskChange,
  filterAnimal,
  onFilterAnimalChange,
  filterLocality,
  onFilterLocalityChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  onlyMine,
  onOnlyMineChange,
  searchQuery,
  onSearchQueryChange,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ownerEditingId, setOwnerEditingId] = useState<string | null>(null);
  const [adminNotesDraft, setAdminNotesDraft] = useState('');
  const [adminStatusDraft, setAdminStatusDraft] = useState<SightingStatus>('em_atendimento');

  const [ownerRoadDraft, setOwnerRoadDraft] = useState('');
  const [ownerRiskDraft, setOwnerRiskDraft] = useState<RiskLevel>('moderado');
  const [ownerDescDraft, setOwnerDescDraft] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const openMunicipalPanel = (item: SightingRecord) => {
    setEditingId(item.id);
    setOwnerEditingId(null);
    setAdminStatusDraft(item.status);
    setAdminNotesDraft(item.municipalNotes || '');
    setActionError(null);
  };

  const openOwnerEditPanel = (item: SightingRecord) => {
    setOwnerEditingId(item.id);
    setEditingId(null);
    setOwnerRoadDraft(item.roadName);
    setOwnerRiskDraft(item.riskLevel);
    setOwnerDescDraft(item.description);
    setActionError(null);
  };

  const handleSaveMunicipalUpdate = async (item: SightingRecord) => {
    setBusyId(item.id);
    setActionError(null);
    const path = `sightings/${item.id}`;
    try {
      await updateDoc(doc(db, 'sightings', item.id), {
        status: adminStatusDraft,
        municipalNotes: adminNotesDraft.trim().slice(0, VALIDATION_LIMITS.MAX_NOTES_LENGTH),
        updatedAt: serverTimestamp(),
      });
      setEditingId(null);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, path);
      } catch (wrapped) {
        setActionError(wrapped instanceof Error ? wrapped.message : 'Erro ao atualizar ocorrência.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveOwnerUpdate = async (item: SightingRecord) => {
    const cleanRoad = ownerRoadDraft.trim();
    const cleanDesc = ownerDescDraft.trim();
    if (cleanRoad.length < 2 || cleanDesc.length < 5) {
      setActionError('Via e descrição devem respeitar o tamanho mínimo.');
      return;
    }

    setBusyId(item.id);
    setActionError(null);
    const path = `sightings/${item.id}`;
    try {
      await updateDoc(doc(db, 'sightings', item.id), {
        roadName: cleanRoad.slice(0, VALIDATION_LIMITS.MAX_ROAD_LENGTH),
        riskLevel: ownerRiskDraft,
        description: cleanDesc.slice(0, VALIDATION_LIMITS.MAX_DESC_LENGTH),
        updatedAt: serverTimestamp(),
      });
      setOwnerEditingId(null);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, path);
      } catch (wrapped) {
        setActionError(wrapped instanceof Error ? wrapped.message : 'Erro ao editar ocorrência.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSighting = async (item: SightingRecord) => {
    setBusyId(item.id);
    setActionError(null);
    const path = `sightings/${item.id}`;
    try {
      await deleteDoc(doc(db, 'sightings', item.id));
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, path);
      } catch (wrapped) {
        setActionError(wrapped instanceof Error ? wrapped.message : 'Erro ao excluir ocorrência.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const clearFilters = () => {
    onFilterStatusChange('all');
    onFilterZoneChange('all');
    onFilterRiskChange('all');
    onFilterAnimalChange('all');
    onFilterLocalityChange('all');
    onDateFromChange('');
    onDateToChange('');
    onOnlyMineChange(false);
    onSearchQueryChange('');
  };

  const hasActiveFilters =
    filterStatus !== 'all' ||
    filterZone !== 'all' ||
    filterRisk !== 'all' ||
    filterAnimal !== 'all' ||
    filterLocality !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '' ||
    onlyMine ||
    searchQuery !== '';

  const statusTabs: { value: SightingStatus | 'all'; label: string }[] = useMemo(
    () => [
      { value: 'all', label: 'Todos' },
      { value: 'pendente', label: 'Pendentes' },
      { value: 'em_atendimento', label: 'Em Atendimento' },
      { value: 'resolvido', label: 'Resolvidos' },
    ],
    []
  );

  return (
    <div className="flex flex-col h-full">
      <div className="space-y-2.5 pb-4 border-b border-slate-200">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Consultar por via, descrição ou autor..."
            className="w-full min-h-[40px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => onFilterStatusChange(tab.value)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filterStatus === tab.value
                  ? 'bg-brand-blue text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* RF06: Localidade + Tipo de Animal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            aria-label="Consultar por localidade"
            value={filterLocality}
            onChange={(e) => onFilterLocalityChange(e.target.value)}
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-blue"
          >
            <option value="all">Todas as localidades</option>
            {SAO_JOAO_LOCALITIES.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <select
            aria-label="Consultar por tipo de animal"
            value={filterAnimal}
            onChange={(e) => onFilterAnimalChange(e.target.value as AnimalType | 'all')}
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-blue"
          >
            <option value="all">Todos os animais</option>
            {(Object.keys(ANIMAL_LABELS) as AnimalType[]).map((a) => (
              <option key={a} value={a}>
                {ANIMAL_LABELS[a]}
              </option>
            ))}
          </select>
        </div>

        {/* Zona + Nível de Risco */}
        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Filtrar por zona"
            value={filterZone}
            onChange={(e) => onFilterZoneChange(e.target.value as RoadZone | 'all')}
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-blue"
          >
            <option value="all">Todas as zonas</option>
            {(Object.keys(ZONE_LABELS) as RoadZone[]).map((z) => (
              <option key={z} value={z}>
                {ZONE_LABELS[z]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por nível de risco"
            value={filterRisk}
            onChange={(e) => onFilterRiskChange(e.target.value as RiskLevel | 'all')}
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-blue"
          >
            <option value="all">Todos os riscos</option>
            {(Object.keys(RISK_LABELS) as RiskLevel[]).map((r) => (
              <option key={r} value={r}>
                {RISK_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        {/* RF06: Período (De / Até) */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="flt-from" className="block text-[10px] font-medium text-slate-500 mb-0.5">
              Período inicial
            </label>
            <input
              id="flt-from"
              type="date"
              value={dateFrom}
              onChange={(e) => onDateFromChange(e.target.value)}
              className="w-full min-h-[36px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-700"
            />
          </div>
          <div>
            <label htmlFor="flt-to" className="block text-[10px] font-medium text-slate-500 mb-0.5">
              Período final
            </label>
            <input
              id="flt-to"
              type="date"
              value={dateTo}
              onChange={(e) => onDateToChange(e.target.value)}
              className="w-full min-h-[36px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-700"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => onOnlyMineChange(e.target.checked)}
              className="rounded border-slate-300 text-brand-blue focus:ring-brand-blue"
            />
            <span>Apenas meus registros</span>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-brand-red hover:underline"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="mt-3 p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800">
          {actionError}
        </div>
      )}

      <div className="flex-1 overflow-y-auto divide-y divide-slate-200 mt-1">
        {sightings.length === 0 ? (
          <div className="py-12 text-center px-4">
            <p className="text-sm font-semibold text-slate-800 mb-1">
              Nenhuma ocorrência encontrada
            </p>
            <p className="text-xs text-slate-500">
              Ajuste os filtros de localidade, tipo de animal ou período, ou registre um novo avistamento.
            </p>
          </div>
        ) : (
          sightings.map((item) => {
            const isSelected = item.id === selectedSightingId;
            const isOwnerPending =
              item.authorId === currentUserId && item.status === 'pendente';
            const canDelete = isAdmin || isOwnerPending;

            return (
              <article
                key={item.id}
                className={`py-4 px-2 transition-colors ${
                  isSelected ? 'bg-brand-blue-soft/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-3">
                  {item.photoDataUrl ? (
                    <img
                      src={item.photoDataUrl}
                      alt={ANIMAL_LABELS[item.animalType]}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0 text-slate-400">
                      <MapPin className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onFocusOnMap(item)}
                        className="text-left font-display font-semibold text-sm text-slate-900 hover:text-brand-blue transition-colors truncate"
                      >
                        {ANIMAL_LABELS[item.animalType]} · {item.quantity}x
                      </button>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0 inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatSightingDate(item.sightingDate)} {item.sightingTime || ''}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                      <span
                        className={
                          item.riskLevel === 'critico'
                            ? 'font-semibold text-brand-red'
                            : item.riskLevel === 'moderado'
                            ? 'font-semibold text-amber-600'
                            : 'font-semibold text-brand-blue'
                        }
                      >
                        {RISK_LABELS[item.riskLevel]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{STATUS_LABELS[item.status]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.locality || ZONE_LABELS[item.zone]}</span>
                    </div>

                    <p className="text-xs font-medium text-slate-800 mt-1.5 truncate">
                      {item.roadName}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>

                    {item.municipalNotes && (
                      <p className="mt-1.5 text-xs text-brand-blue-dark bg-brand-blue-soft border border-blue-200 rounded-lg px-2.5 py-1.5">
                        Equipe Municipal: {item.municipalNotes}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => onFocusOnMap(item)}
                        className="font-medium text-brand-blue hover:underline inline-flex items-center gap-1"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Ver no mapa
                      </button>

                      {isOwnerPending && (
                        <button
                          type="button"
                          onClick={() =>
                            ownerEditingId === item.id
                              ? setOwnerEditingId(null)
                              : openOwnerEditPanel(item)
                          }
                          className="font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {ownerEditingId === item.id ? 'Cancelar' : 'Editar'}
                        </button>
                      )}

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            editingId === item.id ? setEditingId(null) : openMunicipalPanel(item)
                          }
                          className="font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          {editingId === item.id ? 'Fechar gestão' : 'Gerenciar status'}
                        </button>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleDeleteSighting(item)}
                          className="font-medium text-red-700 hover:underline inline-flex items-center gap-1 ml-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                      )}
                    </div>

                    {ownerEditingId === item.id && (
                      <div className="mt-3 p-3 rounded-xl border border-slate-200 bg-white space-y-2.5">
                        <input
                          type="text"
                          value={ownerRoadDraft}
                          onChange={(e) => setOwnerRoadDraft(e.target.value)}
                          placeholder="Via / Ponto de referência"
                          className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                        />
                        <select
                          value={ownerRiskDraft}
                          onChange={(e) => setOwnerRiskDraft(e.target.value as RiskLevel)}
                          className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                        >
                          {(Object.keys(RISK_LABELS) as RiskLevel[]).map((r) => (
                            <option key={r} value={r}>
                              {RISK_LABELS[r]}
                            </option>
                          ))}
                        </select>
                        <textarea
                          rows={2}
                          value={ownerDescDraft}
                          onChange={(e) => setOwnerDescDraft(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleSaveOwnerUpdate(item)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue-dark"
                        >
                          {busyId === item.id ? 'Salvando...' : 'Salvar Edição'}
                        </button>
                      </div>
                    )}

                    {isAdmin && editingId === item.id && (
                      <div className="mt-3 p-3 rounded-xl border border-slate-200 bg-white space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            aria-label="Novo status municipal"
                            value={adminStatusDraft}
                            onChange={(e) => setAdminStatusDraft(e.target.value as SightingStatus)}
                            className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                          >
                            {(Object.keys(STATUS_LABELS) as SightingStatus[]).map((st) => (
                              <option key={st} value={st}>
                                {STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleSaveMunicipalUpdate(item)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue-dark disabled:opacity-60"
                          >
                            {busyId === item.id ? 'Salvando...' : 'Atualizar Ocorrência'}
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          maxLength={VALIDATION_LIMITS.MAX_NOTES_LENGTH}
                          value={adminNotesDraft}
                          onChange={(e) => setAdminNotesDraft(e.target.value)}
                          placeholder="Despacho da equipe, placa de sinalização instalada ou contato com proprietário..."
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
