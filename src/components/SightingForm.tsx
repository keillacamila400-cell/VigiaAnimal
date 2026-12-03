import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Camera, CheckCircle2, Crosshair, MapPin, Send, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ANIMAL_LABELS,
  AnimalType,
  RISK_LABELS,
  RiskLevel,
  RoadZone,
  SAO_JOAO_DA_SERRA_CENTER,
  SAO_JOAO_LOCALITIES,
  SAO_JOAO_ROADS_SUGGESTIONS,
  VALIDATION_LIMITS,
  ZONE_LABELS,
} from '../types';
import { compressImageToDataUrl } from '../utils/imageCompression';

interface SightingFormProps {
  authorId: string;
  authorName: string;
  pickedCoords: { lat: number; lng: number } | null;
  pickLocationMode: boolean;
  onSetPickLocationMode: (active: boolean) => void;
  onUpdatePickedCoords: (coords: { lat: number; lng: number }) => void;
  onSuccess: (createdId: string, coords: { lat: number; lng: number }) => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getNowTimeString(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const SightingForm: React.FC<SightingFormProps> = ({
  authorId,
  authorName,
  pickedCoords,
  pickLocationMode,
  onSetPickLocationMode,
  onUpdatePickedCoords,
  onSuccess,
}) => {
  const [animalType, setAnimalType] = useState<AnimalType>('bovino');
  const [quantity, setQuantity] = useState<number>(1);
  const [riskLevel, setRiskLevel] = useState<RiskLevel>('critico');
  const [zone, setZone] = useState<RoadZone>('rodovia');
  const [locality, setLocality] = useState<string>(SAO_JOAO_LOCALITIES[0]);
  const [roadName, setRoadName] = useState('');
  const [sightingDate, setSightingDate] = useState<string>(getTodayDateString);
  const [sightingTime, setSightingTime] = useState<string>(getNowTimeString);
  const [description, setDescription] = useState('');
  const [gpsAccuracy, setGpsAccuracy] = useState<number>(25);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const activeCoords = pickedCoords || SAO_JOAO_DA_SERRA_CENTER;

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocalização não suportada neste dispositivo.');
      return;
    }

    setGpsLoading(true);
    setErrorMsg(null);
    setGpsStatusMsg(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextCoords = {
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        };
        onUpdatePickedCoords(nextCoords);
        setGpsAccuracy(Math.round(position.coords.accuracy || 20));
        setGpsStatusMsg(
          `GPS capturado com precisão aproximada de ±${Math.round(position.coords.accuracy || 20)} m.`
        );
        onSetPickLocationMode(false);
        setGpsLoading(false);
      },
      (geoErr) => {
        setGpsLoading(false);
        setErrorMsg(
          geoErr.code === geoErr.PERMISSION_DENIED
            ? 'Permissão de GPS negada. Habilite a localização ou selecione o ponto diretamente no mapa.'
            : 'Não foi possível obter o sinal GPS. Use o botão "Marcar no Mapa" para escolher a via.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPhotoLoading(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar foto.');
    } finally {
      setPhotoLoading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanLocality = locality.trim();
    const cleanRoad = roadName.trim();
    const cleanDesc = description.trim();
    const safeQuantity = Math.max(
      VALIDATION_LIMITS.MIN_QUANTITY,
      Math.min(VALIDATION_LIMITS.MAX_QUANTITY, Math.round(Number(quantity) || 1))
    );

    if (
      cleanLocality.length < VALIDATION_LIMITS.MIN_LOCALITY_LENGTH ||
      cleanLocality.length > VALIDATION_LIMITS.MAX_LOCALITY_LENGTH
    ) {
      setErrorMsg('Informe ou selecione a localidade / bairro do avistamento.');
      return;
    }

    if (
      cleanRoad.length < VALIDATION_LIMITS.MIN_ROAD_LENGTH ||
      cleanRoad.length > VALIDATION_LIMITS.MAX_ROAD_LENGTH
    ) {
      setErrorMsg(
        `Informe a via ou ponto de referência (${VALIDATION_LIMITS.MIN_ROAD_LENGTH} a ${VALIDATION_LIMITS.MAX_ROAD_LENGTH} caracteres).`
      );
      return;
    }

    if (!VALIDATION_LIMITS.DATE_PATTERN.test(sightingDate)) {
      setErrorMsg('Informe uma data válida para a ocorrência.');
      return;
    }

    if (!VALIDATION_LIMITS.TIME_PATTERN.test(sightingTime)) {
      setErrorMsg('Informe um horário válido (HH:MM).');
      return;
    }

    if (
      cleanDesc.length < VALIDATION_LIMITS.MIN_DESC_LENGTH ||
      cleanDesc.length > VALIDATION_LIMITS.MAX_DESC_LENGTH
    ) {
      setErrorMsg(
        `A descrição deve conter entre ${VALIDATION_LIMITS.MIN_DESC_LENGTH} e ${VALIDATION_LIMITS.MAX_DESC_LENGTH} caracteres.`
      );
      return;
    }

    if (photoDataUrl.length > VALIDATION_LIMITS.MAX_PHOTO_DATA_CHARS) {
      setErrorMsg('A imagem ultrapassa o limite permitido. Escolha outra foto.');
      return;
    }

    const sightingId = `avs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const path = `sightings/${sightingId}`;

    setSubmitting(true);
    try {
      await setDoc(doc(db, 'sightings', sightingId), {
        authorId,
        authorName: authorName.slice(0, VALIDATION_LIMITS.MAX_NAME_LENGTH),
        animalType,
        quantity: safeQuantity,
        riskLevel,
        zone,
        locality: cleanLocality,
        roadName: cleanRoad,
        sightingDate,
        sightingTime,
        description: cleanDesc,
        lat: Number(activeCoords.lat.toFixed(6)),
        lng: Number(activeCoords.lng.toFixed(6)),
        gpsAccuracy: Math.max(0, Math.min(50000, Math.round(gpsAccuracy))),
        photoDataUrl,
        status: 'pendente',
        visibility: 'public',
        municipalNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setRoadName('');
      setDescription('');
      setPhotoDataUrl('');
      setQuantity(1);
      setSightingDate(getTodayDateString());
      setSightingTime(getNowTimeString());
      setSuccessMsg('Avistamento registrado em tempo real no mapa de São João da Serra.');
      onSetPickLocationMode(false);
      onSuccess(sightingId, activeCoords);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, path);
      } catch (wrapped) {
        setErrorMsg(
          wrapped instanceof Error ? wrapped.message : 'Erro ao enviar avistamento.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">
          Registrar Ocorrência
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Informe tipo de animal, localização GPS, data, horário, descrição e imagem.
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl border border-blue-200 bg-brand-blue-soft text-xs text-brand-blue-dark flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-brand-blue shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 01. Informar Local (<<include>>) */}
      <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-brand-blue">
            01. Informar Local (GPS, Localidade e Via)
          </span>
          <span className="font-mono text-[11px] text-slate-600 tabular-nums">
            {activeCoords.lat.toFixed(5)}, {activeCoords.lng.toFixed(5)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCaptureGps}
            disabled={gpsLoading}
            className="min-h-[42px] px-3 py-2 rounded-xl bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue-dark disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Crosshair className="w-4 h-4 shrink-0" />
            {gpsLoading ? 'Obtendo GPS...' : 'Usar Meu GPS Atual'}
          </button>

          <button
            type="button"
            onClick={() => onSetPickLocationMode(!pickLocationMode)}
            className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              pickLocationMode
                ? 'bg-brand-red border-brand-red text-white'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <MapPin className="w-4 h-4 shrink-0" />
            {pickLocationMode ? 'Clique no Mapa...' : 'Marcar no Mapa'}
          </button>
        </div>

        {gpsStatusMsg && <p className="text-[11px] text-brand-blue">{gpsStatusMsg}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label htmlFor="sight-locality" className="block text-xs font-semibold text-slate-800 mb-1">
              Localidade / Bairro / Povoado
            </label>
            <input
              id="sight-locality"
              type="text"
              list="sao-joao-localities"
              required
              minLength={VALIDATION_LIMITS.MIN_LOCALITY_LENGTH}
              maxLength={VALIDATION_LIMITS.MAX_LOCALITY_LENGTH}
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="Ex.: Centro, Alto Alegre..."
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
            />
            <datalist id="sao-joao-localities">
              {SAO_JOAO_LOCALITIES.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="sight-zone" className="block text-xs font-semibold text-slate-800 mb-1">
              Tipo de Via / Zona
            </label>
            <select
              id="sight-zone"
              value={zone}
              onChange={(e) => setZone(e.target.value as RoadZone)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
            >
              {(Object.keys(ZONE_LABELS) as RoadZone[]).map((key) => (
                <option key={key} value={key}>
                  {ZONE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="sight-road" className="block text-xs font-semibold text-slate-800 mb-1">
            Via ou Ponto de Referência
          </label>
          <input
            id="sight-road"
            type="text"
            list="sao-joao-roads"
            required
            minLength={VALIDATION_LIMITS.MIN_ROAD_LENGTH}
            maxLength={VALIDATION_LIMITS.MAX_ROAD_LENGTH}
            value={roadName}
            onChange={(e) => setRoadName(e.target.value)}
            placeholder="Ex.: PI-115 próximo ao trevo de entrada"
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
          <datalist id="sao-joao-roads">
            {SAO_JOAO_ROADS_SUGGESTIONS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </div>
      </div>

      {/* 02. Informar Tipo de Animal, Data, Horário, Risco e Descrição (<<include>>) */}
      <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3">
        <span className="block text-xs font-semibold text-brand-blue">
          02. Informar Tipo de Animal, Data, Horário e Risco
        </span>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="sight-animal" className="block text-xs font-semibold text-slate-800 mb-1">
              Tipo de Animal
            </label>
            <select
              id="sight-animal"
              value={animalType}
              onChange={(e) => setAnimalType(e.target.value as AnimalType)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
            >
              {(Object.keys(ANIMAL_LABELS) as AnimalType[]).map((key) => (
                <option key={key} value={key}>
                  {ANIMAL_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sight-qty" className="block text-xs font-semibold text-slate-800 mb-1">
              Quantidade
            </label>
            <input
              id="sight-qty"
              type="number"
              min={VALIDATION_LIMITS.MIN_QUANTITY}
              max={VALIDATION_LIMITS.MAX_QUANTITY}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="sight-date" className="block text-xs font-semibold text-slate-800 mb-1">
              Data
            </label>
            <input
              id="sight-date"
              type="date"
              required
              value={sightingDate}
              onChange={(e) => setSightingDate(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
            />
          </div>

          <div>
            <label htmlFor="sight-time" className="block text-xs font-semibold text-slate-800 mb-1">
              Horário
            </label>
            <input
              id="sight-time"
              type="time"
              required
              value={sightingTime}
              onChange={(e) => setSightingTime(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
            />
          </div>

          <div>
            <label htmlFor="sight-risk" className="block text-xs font-semibold text-slate-800 mb-1">
              Nível de Risco
            </label>
            <select
              id="sight-risk"
              value={riskLevel}
              onChange={(e) => setRiskLevel(e.target.value as RiskLevel)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
            >
              {(Object.keys(RISK_LABELS) as RiskLevel[]).map((key) => (
                <option key={key} value={key}>
                  {RISK_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="sight-desc" className="text-xs font-semibold text-slate-800">
              Descrição da Ocorrência
            </label>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {description.length}/{VALIDATION_LIMITS.MAX_DESC_LENGTH}
            </span>
          </div>
          <textarea
            id="sight-desc"
            rows={3}
            required
            minLength={VALIDATION_LIMITS.MIN_DESC_LENGTH}
            maxLength={VALIDATION_LIMITS.MAX_DESC_LENGTH}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descreva a situação na via, quantidade, se o animal está sobre a pista ou acostamento..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue resize-y"
          />
        </div>
      </div>

      {/* 03. Enviar Imagem (<<extend>>) */}
      <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
        <span className="block text-xs font-semibold text-brand-blue">
          03. Enviar Imagem da Ocorrência (Opcional)
        </span>
        {photoDataUrl ? (
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            <img
              src={photoDataUrl}
              alt="Pré-visualização do avistamento"
              referrerPolicy="no-referrer"
              className="w-full h-40 object-cover"
            />
            <button
              type="button"
              onClick={() => setPhotoDataUrl('')}
              className="absolute top-2.5 right-2.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900/85 text-white text-xs font-medium hover:bg-slate-900 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remover imagem
            </button>
          </div>
        ) : (
          <label className="flex items-center justify-center gap-2.5 min-h-[52px] px-4 py-2.5 rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-100 cursor-pointer text-xs font-medium text-slate-700 transition-colors">
            <Camera className="w-4 h-4 text-brand-blue shrink-0" />
            <span>
              {photoLoading
                ? 'Otimizando imagem...'
                : 'Tirar foto ou anexar imagem do local'}
            </span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoChange}
              disabled={photoLoading}
              className="sr-only"
            />
          </label>
        )}
      </div>

      <button
        type="submit"
        disabled={submitting || photoLoading}
        className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-brand-blue text-white text-sm font-semibold hover:bg-brand-blue-dark disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
      >
        <Send className="w-4 h-4 shrink-0" />
        {submitting ? 'Enviando Ocorrência...' : 'Registrar Ocorrência'}
      </button>
    </form>
  );
};
