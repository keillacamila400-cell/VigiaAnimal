import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BarChart3,
  ChevronDown,
  Flame,
  History,
  LogOut,
  Map as MapIcon,
  PlusCircle,
  UserCog,
  WifiOff,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { HotspotsAndReports } from './components/HotspotsAndReports';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SightingForm } from './components/SightingForm';
import { SightingMap } from './components/SightingMap';
import { SightingsListPanel } from './components/SightingsListPanel';
import { UserRegistrationModal } from './components/UserRegistrationModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signOutUser,
} from './lib/firebase';
import {
  AnimalType,
  BOOTSTRAPPED_ADMIN_EMAIL,
  PreventiveActionRecord,
  RiskLevel,
  RoadZone,
  SAO_JOAO_DA_SERRA_CENTER,
  SightingRecord,
  SightingStatus,
  UserPrivateInfo,
  UserPublicProfile,
} from './types';
import { computeHotspots } from './utils/hotspots';

type ActiveView = 'register' | 'map' | 'history' | 'hotspots' | 'reports';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

export default function App() {
  const isOnline = useOnlineStatus();
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);

  const [profileLoaded, setProfileLoaded] = useState(false);
  const [userProfile, setUserProfile] = useState<UserPublicProfile | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivateInfo | null>(null);
  const [usersDirectory, setUsersDirectory] = useState<UserPublicProfile[]>([]);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const [sightings, setSightings] = useState<SightingRecord[]>([]);
  const [preventiveActions, setPreventiveActions] = useState<PreventiveActionRecord[]>([]);
  const [dataError, setDataError] = useState<string | null>(null);

  // Ordered following Use Case flow: Registrar -> Mapa -> Histórico -> Críticos -> Administração
  const [activeView, setActiveView] = useState<ActiveView>('map');
  const [desktopSideTab, setDesktopSideTab] = useState<'register' | 'list'>('register');

  const [selectedSightingId, setSelectedSightingId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(null);

  const [pickLocationMode, setPickLocationMode] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(
    SAO_JOAO_DA_SERRA_CENTER
  );
  const [showHotspots, setShowHotspots] = useState(true);

  // RF06 Filters: Localidade, Tipo de Animal, Período, Risco, Status
  const [filterStatus, setFilterStatus] = useState<SightingStatus | 'all'>('all');
  const [filterZone, setFilterZone] = useState<RoadZone | 'all'>('all');
  const [filterRisk, setFilterRisk] = useState<RiskLevel | 'all'>('all');
  const [filterAnimal, setFilterAnimal] = useState<AnimalType | 'all'>('all');
  const [filterLocality, setFilterLocality] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [onlyMine, setOnlyMine] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setAuthReady(true);

      if (!user) {
        setIsAdminDoc(false);
        setUserProfile(null);
        setUserPrivate(null);
        setUsersDirectory([]);
        setProfileLoaded(false);
        setSightings([]);
        setPreventiveActions([]);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        setIsAdminDoc(adminSnap.exists());
      } catch {
        setIsAdminDoc(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const isBootstrappedAdmin = useMemo(() => {
    if (!currentUser) return false;
    return currentUser.email === BOOTSTRAPPED_ADMIN_EMAIL && currentUser.emailVerified;
  }, [currentUser]);

  const isAdmin = isBootstrappedAdmin || isAdminDoc;

  // User profile listeners (only when authenticated)
  useEffect(() => {
    if (!authReady || !currentUser) return;

    const publicPath = `users/${currentUser.uid}`;
    const privatePath = `users/${currentUser.uid}/private/info`;

    const unsubPublic = onSnapshot(
      doc(db, 'users', currentUser.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserPublicProfile);
        } else {
          setUserProfile(null);
        }
        setProfileLoaded(true);
      },
      (error) => {
        setProfileLoaded(true);
        handleFirestoreError(error, OperationType.GET, publicPath);
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', currentUser.uid, 'private', 'info'),
      (snap) => {
        if (snap.exists()) {
          setUserPrivate(snap.data() as UserPrivateInfo);
        } else {
          setUserPrivate(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, privatePath);
      }
    );

    return () => {
      unsubPublic();
      unsubPrivate();
    };
  }, [authReady, currentUser]);

  // Users directory listener (only for bootstrapped admin to manage CRUD)
  useEffect(() => {
    if (!authReady || !currentUser || !isBootstrappedAdmin) {
      setUsersDirectory([]);
      return;
    }

    const unsubDirectory = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const rows = snap.docs.map((d) => d.data() as UserPublicProfile);
        rows.sort((a, b) => a.displayName.localeCompare(b.displayName));
        setUsersDirectory(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    );

    return () => unsubDirectory();
  }, [authReady, currentUser, isBootstrappedAdmin]);

  // Sightings & Preventive Actions real-time listeners (only when authenticated)
  useEffect(() => {
    if (!authReady || !currentUser) return;

    const sightingsQuery = query(
      collection(db, 'sightings'),
      where('visibility', '==', 'public')
    );

    const unsubSightings = onSnapshot(
      sightingsQuery,
      (snapshot) => {
        const rows: SightingRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SightingRecord, 'id'>),
        }));
        rows.sort((a, b) => {
          const tA = a.createdAt ? a.createdAt.toMillis() : Date.now();
          const tB = b.createdAt ? b.createdAt.toMillis() : Date.now();
          return tB - tA;
        });
        setSightings(rows);
        setDataError(null);
      },
      (error) => {
        setDataError('Falha ao sincronizar ocorrências em tempo real.');
        handleFirestoreError(error, OperationType.LIST, 'sightings');
      }
    );

    const actionsQuery = query(
      collection(db, 'preventiveActions'),
      where('visibility', '==', 'public')
    );

    const unsubActions = onSnapshot(
      actionsQuery,
      (snapshot) => {
        const rows: PreventiveActionRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PreventiveActionRecord, 'id'>),
        }));
        rows.sort((a, b) => {
          const tA = a.createdAt ? a.createdAt.toMillis() : Date.now();
          const tB = b.createdAt ? b.createdAt.toMillis() : Date.now();
          return tB - tA;
        });
        setPreventiveActions(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'preventiveActions');
      }
    );

    return () => {
      unsubSightings();
      unsubActions();
    };
  }, [authReady, currentUser]);

  const filteredSightings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sightings.filter((item) => {
      if (filterStatus !== 'all' && item.status !== filterStatus) return false;
      if (filterZone !== 'all' && item.zone !== filterZone) return false;
      if (filterRisk !== 'all' && item.riskLevel !== filterRisk) return false;
      if (filterAnimal !== 'all' && item.animalType !== filterAnimal) return false;
      if (filterLocality !== 'all' && (item.locality || '') !== filterLocality) return false;
      if (dateFrom && item.sightingDate && item.sightingDate < dateFrom) return false;
      if (dateTo && item.sightingDate && item.sightingDate > dateTo) return false;
      if (onlyMine && currentUser && item.authorId !== currentUser.uid) return false;
      if (q) {
        const haystack = `${item.roadName} ${item.locality || ''} ${item.description} ${item.animalType} ${item.authorName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    sightings,
    filterStatus,
    filterZone,
    filterRisk,
    filterAnimal,
    filterLocality,
    dateFrom,
    dateTo,
    onlyMine,
    currentUser,
    searchQuery,
  ]);

  const hotspots = useMemo(() => computeHotspots(sightings, 550), [sightings]);

  const handleFocusOnSighting = useCallback((sighting: SightingRecord) => {
    setSelectedSightingId(sighting.id);
    setFocusTarget({
      lat: sighting.lat,
      lng: sighting.lng,
      zoom: 16,
      nonce: Date.now(),
    });
    setActiveView('map');
    setDesktopSideTab('list');
  }, []);

  const handleFocusCoords = useCallback(
    (coords: { lat: number; lng: number; zoom?: number }) => {
      setFocusTarget({
        lat: coords.lat,
        lng: coords.lng,
        zoom: coords.zoom || 15,
        nonce: Date.now(),
      });
      setActiveView('map');
    },
    []
  );

  const handleQuickStatusChange = useCallback(
    async (sighting: SightingRecord, nextStatus: SightingStatus) => {
      if (!isAdmin) return;
      const path = `sightings/${sighting.id}`;
      try {
        await updateDoc(doc(db, 'sightings', sighting.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isAdmin]
  );

  const handleSightingCreated = useCallback(
    (createdId: string, coords: { lat: number; lng: number }) => {
      setSelectedSightingId(createdId);
      setFocusTarget({ lat: coords.lat, lng: coords.lng, zoom: 16, nonce: Date.now() });
      setActiveView('map');
      setDesktopSideTab('list');
    },
    []
  );

  const handleTogglePickLocation = useCallback((active: boolean) => {
    setPickLocationMode(active);
    if (active) {
      setActiveView('map');
    }
  }, []);

  const renderQuotaBanner = () =>
    quotaExceeded ? (
      <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
        <span>
          Google Maps Platform quota reached. If you are the app owner, visit{' '}
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold text-amber-950 hover:text-amber-800"
          >
            maps developer site
          </a>{' '}
          for instructions to update your account.
        </span>
      </div>
    ) : null;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-xl font-bold text-slate-900">VigiaAnimal</p>
          <p className="text-xs text-slate-500">Conectando ao sistema de monitoramento...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        {renderQuotaBanner()}
        <AuthGate />
      </>
    );
  }

  const displayName =
    userProfile?.displayName || currentUser.displayName || 'Cidadão';
  const needsFirstRegistration = profileLoaded && !userProfile;

  const activeCount = sightings.filter((s) => s.status !== 'resolvido').length;
  const criticalCount = sightings.filter(
    (s) => s.riskLevel === 'critico' && s.status !== 'resolvido'
  ).length;

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['marker']}
      language="pt-BR"
      region="BR"
    >
      <div className="min-h-screen bg-slate-50 flex flex-col pb-16 lg:pb-0">
        {renderQuotaBanner()}

        {/* Desktop & Mobile Top Header (Strict 3-Zone Contract) */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 no-print">
          <div className="h-[3px] bg-gradient-to-r from-[#003399] via-[#f59e0b] to-[#dc1414]" />
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 lg:h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Single-line wordmark + official municipal emblem */}
            <button
              type="button"
              onClick={() => setActiveView('map')}
              className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left"
            >
              <img
                src="/assets/aistudio/Slogan_S_o_Jo_o_da_Serra_PI_71465d48.png"
                alt="Logo São João da Serra - PI"
                className="h-9 w-9 object-contain shrink-0"
              />
              <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-brand-blue">
                Vigia<span className="text-brand-red">Animal</span>
              </span>
            </button>

            {/* Zone 2: 5 single-line nav links ordered by Use Case flow */}
            <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => {
                  setActiveView('map');
                  setDesktopSideTab('register');
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'register' ||
                  (activeView === 'map' && desktopSideTab === 'register')
                    ? 'border-brand-blue text-brand-blue font-semibold'
                    : 'border-transparent text-slate-600 hover:text-brand-blue'
                }`}
              >
                Registrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('map');
                  setDesktopSideTab('list');
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'map' && desktopSideTab === 'list'
                    ? 'border-brand-blue text-brand-blue font-semibold'
                    : 'border-transparent text-slate-600 hover:text-brand-blue'
                }`}
              >
                Mapa de Ocorrências
              </button>
              <button
                type="button"
                onClick={() => setActiveView('history')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'history'
                    ? 'border-brand-blue text-brand-blue font-semibold'
                    : 'border-transparent text-slate-600 hover:text-brand-blue'
                }`}
              >
                Histórico
              </button>
              <button
                type="button"
                onClick={() => setActiveView('hotspots')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'hotspots'
                    ? 'border-brand-red text-brand-red font-semibold'
                    : 'border-transparent text-slate-600 hover:text-brand-red'
                }`}
              >
                Pontos Críticos
              </button>
              <button
                type="button"
                onClick={() => setActiveView('reports')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'reports'
                    ? 'border-brand-blue text-brand-blue font-semibold'
                    : 'border-transparent text-slate-600 hover:text-brand-blue'
                }`}
              >
                Administração
              </button>
            </nav>

            {/* Zone 3: Single account action */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-900 hover:bg-slate-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span className="max-w-[130px] truncate">{displayName}</span>
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              </button>

              {accountMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setAccountMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-slate-200 shadow-lg p-3 z-40 space-y-2">
                    <div className="px-2 py-1.5 border-b border-slate-100">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {displayName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {isAdmin ? 'Administrador Municipal' : 'Usuário Comum'} ·{' '}
                        {userProfile?.neighborhood || 'São João da Serra'}
                      </p>
                    </div>

                    <div className="px-1">
                      <PWAInstallButton />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setShowProfileModal(true);
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center gap-2"
                    >
                      <UserCog className="w-4 h-4 text-slate-500" />
                      Cadastro de Usuário (Alterar / Excluir)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void signOutUser();
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-2"
                    >
                      <LogOut className="w-4 h-4" />
                      Sair da Conta
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Context Bar */}
        {activeView === 'map' && (
          <div className="bg-white border-b border-slate-200 no-print">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span className="font-semibold text-brand-blue">
                  São João da Serra (PI)
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {filteredSightings.length} exibidas ({activeCount} ativas)
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-brand-red font-semibold">
                  {criticalCount} críticas
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-brand-gold-dark font-medium">
                  {hotspots.length} pontos críticos
                </span>
              </div>
            </div>
          </div>
        )}

        {dataError && (
          <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3">
            <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800">
              {dataError}
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col">
          {activeView === 'map' && (
            <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4 lg:py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Map Column */}
              <div className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-[440px] lg:min-h-[640px]">
                {MAPS_API_KEY ? (
                  <SightingMap
                    sightings={filteredSightings}
                    hotspots={hotspots}
                    selectedSightingId={selectedSightingId}
                    onSelectSighting={setSelectedSightingId}
                    focusTarget={focusTarget}
                    pickLocationMode={pickLocationMode}
                    pickedCoords={pickedCoords}
                    onPickLocation={(coords) => {
                      setPickedCoords(coords);
                      setPickLocationMode(false);
                      setDesktopSideTab('register');
                      if (window.innerWidth < 1024) {
                        setActiveView('register');
                      }
                    }}
                    showHotspots={showHotspots}
                    onToggleHotspots={() => setShowHotspots((prev) => !prev)}
                    isAdmin={isAdmin}
                    onQuickStatusChange={handleQuickStatusChange}
                  />
                ) : (
                  <div className="flex-1 rounded-2xl border border-slate-200 bg-white flex items-center justify-center p-8 text-center">
                    <p className="text-sm text-slate-600">
                      Chave do Google Maps não encontrada no ambiente.
                    </p>
                  </div>
                )}
              </div>

              {/* Desktop Side Panel (Registrar first -> Consultar) */}
              <aside className="hidden lg:flex lg:col-span-5 xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex-col max-h-[780px]">
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-4 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDesktopSideTab('register')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
                      desktopSideTab === 'register'
                        ? 'bg-brand-blue text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    Registrar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesktopSideTab('list')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
                      desktopSideTab === 'list'
                        ? 'bg-brand-blue text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    Consultar ({filteredSightings.length})
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto pr-0.5">
                  {desktopSideTab === 'register' ? (
                    <SightingForm
                      authorId={currentUser.uid}
                      authorName={displayName}
                      pickedCoords={pickedCoords}
                      pickLocationMode={pickLocationMode}
                      onSetPickLocationMode={handleTogglePickLocation}
                      onUpdatePickedCoords={setPickedCoords}
                      onSuccess={handleSightingCreated}
                    />
                  ) : (
                    <SightingsListPanel
                      sightings={filteredSightings}
                      currentUserId={currentUser.uid}
                      isAdmin={isAdmin}
                      selectedSightingId={selectedSightingId}
                      onFocusOnMap={handleFocusOnSighting}
                      filterStatus={filterStatus}
                      onFilterStatusChange={setFilterStatus}
                      filterZone={filterZone}
                      onFilterZoneChange={setFilterZone}
                      filterRisk={filterRisk}
                      onFilterRiskChange={setFilterRisk}
                      filterAnimal={filterAnimal}
                      onFilterAnimalChange={setFilterAnimal}
                      filterLocality={filterLocality}
                      onFilterLocalityChange={setFilterLocality}
                      dateFrom={dateFrom}
                      onDateFromChange={setDateFrom}
                      dateTo={dateTo}
                      onDateToChange={setDateTo}
                      onlyMine={onlyMine}
                      onOnlyMineChange={setOnlyMine}
                      searchQuery={searchQuery}
                      onSearchQueryChange={setSearchQuery}
                    />
                  )}
                </div>
              </aside>
            </div>
          )}

          {/* Standalone Registrar View */}
          {activeView === 'register' && (
            <div className="max-w-2xl w-full mx-auto px-4 sm:px-6 py-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <SightingForm
                  authorId={currentUser.uid}
                  authorName={displayName}
                  pickedCoords={pickedCoords}
                  pickLocationMode={pickLocationMode}
                  onSetPickLocationMode={handleTogglePickLocation}
                  onUpdatePickedCoords={setPickedCoords}
                  onSuccess={handleSightingCreated}
                />
              </div>
            </div>
          )}

          {/* Dedicated Histórico & Consulta View (RF06 & RF07) */}
          {activeView === 'history' && (
            <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
              <div className="mb-5">
                <p className="text-xs font-semibold text-brand-red mb-1">
                  Consulta por Localidade, Tipo de Animal, Período e Risco
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-brand-blue">
                  Histórico de Ocorrências Registradas
                </h1>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6">
                <SightingsListPanel
                  sightings={filteredSightings}
                  currentUserId={currentUser.uid}
                  isAdmin={isAdmin}
                  selectedSightingId={selectedSightingId}
                  onFocusOnMap={handleFocusOnSighting}
                  filterStatus={filterStatus}
                  onFilterStatusChange={setFilterStatus}
                  filterZone={filterZone}
                  onFilterZoneChange={setFilterZone}
                  filterRisk={filterRisk}
                  onFilterRiskChange={setFilterRisk}
                  filterAnimal={filterAnimal}
                  onFilterAnimalChange={setFilterAnimal}
                  filterLocality={filterLocality}
                  onFilterLocalityChange={setFilterLocality}
                  dateFrom={dateFrom}
                  onDateFromChange={setDateFrom}
                  dateTo={dateTo}
                  onDateToChange={setDateTo}
                  onlyMine={onlyMine}
                  onOnlyMineChange={setOnlyMine}
                  searchQuery={searchQuery}
                  onSearchQueryChange={setSearchQuery}
                />
              </div>
            </div>
          )}

          {/* Hotspots & Preventive Actions View */}
          {activeView === 'hotspots' && (
            <HotspotsAndReports
              mode="hotspots"
              sightings={sightings}
              hotspots={hotspots}
              preventiveActions={preventiveActions}
              usersDirectory={usersDirectory}
              isAdmin={isAdmin}
              currentUserId={currentUser.uid}
              currentUserName={displayName}
              onFocusCoords={handleFocusCoords}
            />
          )}

          {/* Admin Reports, Exports & User CRUD View */}
          {activeView === 'reports' && (
            <HotspotsAndReports
              mode="reports"
              sightings={sightings}
              hotspots={hotspots}
              preventiveActions={preventiveActions}
              usersDirectory={usersDirectory}
              isAdmin={isAdmin}
              currentUserId={currentUser.uid}
              currentUserName={displayName}
              onFocusCoords={handleFocusCoords}
            />
          )}
        </main>

        {/* Mobile Bottom Thumb-Zone Navigation (5 tabs, ≤ 15% combined viewport height) */}
        <nav
          aria-label="Navegação mobile"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe no-print"
        >
          <div className="grid grid-cols-5 h-14 items-center">
            <button
              type="button"
              onClick={() => setActiveView('register')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                activeView === 'register' ? 'text-brand-blue font-semibold' : 'text-slate-500'
              }`}
            >
              <PlusCircle className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">Registrar</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('map')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                activeView === 'map' ? 'text-brand-blue font-semibold' : 'text-slate-500'
              }`}
            >
              <MapIcon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">Mapa</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('history')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                activeView === 'history' ? 'text-brand-blue font-semibold' : 'text-slate-500'
              }`}
            >
              <History className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">Histórico</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('hotspots')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                activeView === 'hotspots' ? 'text-brand-red font-semibold' : 'text-slate-500'
              }`}
            >
              <Flame className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">Críticos</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('reports')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                activeView === 'reports' ? 'text-brand-blue font-semibold' : 'text-slate-500'
              }`}
            >
              <BarChart3 className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">Admin</span>
            </button>
          </div>
        </nav>

        {/* Offline Banner */}
        {!isOnline && (
          <div className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg no-print">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Sem conexão — exibindo dados em cache local</span>
          </div>
        )}

        {/* User Registration / Profile Edit / Delete Modal */}
        {(needsFirstRegistration || showProfileModal) && (
          <UserRegistrationModal
            uid={currentUser.uid}
            email={currentUser.email || ''}
            initialDisplayName={currentUser.displayName || ''}
            existingProfile={userProfile}
            existingPrivate={userPrivate}
            isFirstTime={needsFirstRegistration}
            onClose={() => setShowProfileModal(false)}
            onSaved={() => setShowProfileModal(false)}
          />
        )}
      </div>
    </APIProvider>
  );
}
