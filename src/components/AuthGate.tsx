import React, { useState } from 'react';
import { Camera, FileSpreadsheet, KeyRound, MapPin, ShieldCheck } from 'lucide-react';
import {
  registerWithEmail,
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

type AuthMode = 'login' | 'register' | 'reset';

export const AuthGate: React.FC = () => {
  const [authMode, setAuthMode] = useState<AuthMode>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [needsConsoleSetup, setNeedsConsoleSetup] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      setNeedsConsoleSetup(true);
      return 'O provedor E-mail/Senha ainda não foi ativado no Firebase Authentication.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'E-mail ou senha incorretos. Verifique os dados informados.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Este e-mail já está cadastrado. Acesse pela aba Entrar.';
    }
    if (code === 'auth/weak-password') {
      return 'A senha deve possuir no mínimo 6 caracteres.';
    }
    if (code === 'auth/invalid-email') {
      return 'Informe um endereço de e-mail válido.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Janela de login fechada antes da conclusão. Tente novamente.';
    }
    return 'Não foi possível concluir a autenticação. Tente novamente.';
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsConsoleSetup(false);

    if (authMode === 'register') {
      if (fullName.trim().length < 2) {
        setErrorMsg('Informe seu nome completo para criar a conta.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('A senha deve ter no mínimo 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('As senhas digitadas não coincidem.');
        return;
      }
    }

    setLoading(true);
    try {
      if (authMode === 'login') {
        await signInWithEmail(email.trim(), password);
      } else if (authMode === 'register') {
        await registerWithEmail(email.trim(), password, fullName.trim());
      } else {
        await resetPassword(email.trim());
        setInfoMsg('E-mail de redefinição enviado. Verifique sua caixa de entrada.');
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsConsoleSetup(false);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="h-[3px] bg-gradient-to-r from-[#003399] via-[#f59e0b] to-[#dc1414]" />
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 shrink-0">
            <img
              src="/assets/aistudio/Slogan_S_o_Jo_o_da_Serra_PI_71465d48.png"
              alt="Logo São João da Serra - PI"
              className="h-10 w-10 object-contain shrink-0"
            />
            <span className="font-display text-xl font-bold tracking-tight text-brand-blue whitespace-nowrap shrink-0">
              Vigia<span className="text-brand-red">Animal</span>
            </span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm text-slate-600">
            <span className="whitespace-nowrap font-medium text-slate-800">São João da Serra · Piauí</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Monitoramento Viário Urbano e Rural</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-brand-blue text-white text-sm font-medium hover:bg-brand-blue-dark disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              Entrar com Google
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 lg:py-12 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div className="flex items-start gap-4">
              <div className="hidden sm:flex shrink-0 w-24 h-24 rounded-2xl bg-white border border-slate-200 p-2 items-center justify-center shadow-xs">
                <img
                  src="/assets/aistudio/Slogan_S_o_Jo_o_da_Serra_PI_71465d48.png"
                  alt="Brasão e Slogan de São João da Serra - PI"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-semibold text-brand-red mb-1.5">
                  São João da Serra (PI) · Segurança Viária Preventiva
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-brand-blue leading-[1.14] mb-3">
                  Geolocalização e monitoramento de animais soltos em tempo real
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  Plataforma web e mobile para cidadãos, motoristas e gestão municipal registrarem
                  avistamentos com foto, data, horário e GPS, gerando histórico, classificação de
                  risco e relatórios preventivos.
                </p>
              </div>
            </div>

            <div className="relative w-full h-56 sm:h-64 rounded-2xl overflow-hidden border border-slate-200 bg-brand-blue-dark">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/sertao_road_horizon_1796334602023.jpg"
                  alt="Rodovia estadual atravessando vegetação nativa em São João da Serra, Piauí"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#003399] via-[#002370] to-slate-900 flex items-center justify-center p-8">
                  <MapPin className="w-12 h-12 text-amber-300/70" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#001647]/90 via-[#002370]/30 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-5 text-white">
                <p className="text-xs font-mono text-amber-300 mb-1 tabular-nums">
                  -5.5122°, -41.9025° · SÃO JOÃO DA SERRA / PI
                </p>
                <p className="font-display text-base font-semibold leading-snug">
                  Prevenção de colisões nas vias urbanas, estradas vicinais e rodovias PI-115 e PI-221.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <div className="flex items-center gap-2 text-slate-900 font-semibold text-xs mb-1">
                  <Camera className="w-4 h-4 text-brand-blue shrink-0" />
                  <span>Foto, Data e GPS</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Registro completo em campo com captura de imagem e localização.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-slate-900 font-semibold text-xs mb-1">
                  <MapPin className="w-4 h-4 text-brand-red shrink-0" />
                  <span>Mapa com Clusters</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Consulta por localidade, espécie, período e classificação de risco.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-slate-900 font-semibold text-xs mb-1">
                  <FileSpreadsheet className="w-4 h-4 text-brand-gold-dark shrink-0" />
                  <span>Relatórios Digitais</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Estatísticas administrativas e exportação em CSV, JSON e PDF.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex items-center justify-center">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    authMode === 'register'
                      ? 'bg-brand-blue text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  1. Cadastrar Usuário
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    authMode === 'login'
                      ? 'bg-brand-blue text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  2. Realizar Login
                </button>
              </div>

              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {authMode === 'login'
                    ? 'Entrar no VigiaAnimal'
                    : authMode === 'register'
                    ? 'Cadastro de Novo Usuário'
                    : 'Recuperar Senha'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {authMode === 'login'
                    ? 'Informe seu e-mail e senha cadastrados ou acesse com Google.'
                    : authMode === 'register'
                    ? 'Crie suas credenciais de acesso para registrar ocorrências.'
                    : 'Enviaremos um link para redefinir sua senha de acesso.'}
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800 space-y-2">
                  <p>{errorMsg}</p>
                  {needsConsoleSetup && (
                    <p className="text-[11px] text-red-900 leading-relaxed">
                      Para ativar login e senha: abra o Console do Firebase → <strong>Authentication</strong> →{' '}
                      <strong>Sign-in method</strong> → ative <strong>E-mail/senha</strong> e salve.
                      Enquanto isso, você pode entrar normalmente pelo botão Google abaixo.
                    </p>
                  )}
                </div>
              )}

              {infoMsg && (
                <div className="p-3 rounded-xl border border-blue-200 bg-brand-blue-soft text-xs text-brand-blue-dark">
                  {infoMsg}
                </div>
              )}

              <form onSubmit={handleEmailAuth} className="space-y-3.5">
                {authMode === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-800 mb-1">
                      Nome completo
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ex.: João Pedro Mendes"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-800 mb-1">
                    E-mail (Login)
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seuemail@exemplo.com"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
                  />
                </div>

                {authMode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="auth-pass" className="text-xs font-semibold text-slate-800">
                        Senha
                      </label>
                      {authMode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('reset');
                            setErrorMsg(null);
                          }}
                          className="text-[11px] font-medium text-brand-blue hover:underline"
                        >
                          Esqueceu a senha?
                        </button>
                      )}
                    </div>
                    <input
                      id="auth-pass"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
                    />
                  </div>
                )}

                {authMode === 'register' && (
                  <div>
                    <label htmlFor="auth-pass-confirm" className="block text-xs font-semibold text-slate-800 mb-1">
                      Confirmar senha
                    </label>
                    <input
                      id="auth-pass-confirm"
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita sua senha"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-blue text-white text-sm font-semibold hover:bg-brand-blue-dark disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <KeyRound className="w-4 h-4 shrink-0" />
                  {loading
                    ? 'Processando...'
                    : authMode === 'login'
                    ? 'Entrar com Login e Senha'
                    : authMode === 'register'
                    ? 'Cadastrar e Acessar'
                    : 'Enviar Link de Recuperação'}
                </button>

                {authMode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className="w-full text-center text-xs font-medium text-slate-600 hover:text-slate-900 py-1"
                  >
                    Voltar ao login
                  </button>
                )}
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] text-slate-400">ou</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-brand-blue shrink-0" />
                Continuar com Conta Google
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
