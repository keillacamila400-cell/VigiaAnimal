import React, { useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Trash2, UserCheck, X } from 'lucide-react';
import {
  db,
  deleteCurrentAuthUser,
  handleFirestoreError,
  OperationType,
  signOutUser,
} from '../lib/firebase';
import {
  PROFILE_TYPE_LABELS,
  ProfileType,
  UserPrivateInfo,
  UserPublicProfile,
  VALIDATION_LIMITS,
} from '../types';

interface UserRegistrationModalProps {
  uid: string;
  email: string;
  initialDisplayName: string;
  existingProfile: UserPublicProfile | null;
  existingPrivate: UserPrivateInfo | null;
  isFirstTime: boolean;
  onClose?: () => void;
  onSaved: () => void;
}

export const UserRegistrationModal: React.FC<UserRegistrationModalProps> = ({
  uid,
  email,
  initialDisplayName,
  existingProfile,
  existingPrivate,
  isFirstTime,
  onClose,
  onSaved,
}) => {
  const [displayName, setDisplayName] = useState(
    existingProfile?.displayName || initialDisplayName || ''
  );
  const [neighborhood, setNeighborhood] = useState(
    existingProfile?.neighborhood || 'Centro — São João da Serra'
  );
  const [profileType, setProfileType] = useState<ProfileType>(
    existingProfile?.profileType || 'cidadao'
  );
  const [phone, setPhone] = useState(existingPrivate?.phone || '');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    const cleanNeighborhood = neighborhood.trim();
    const cleanPhone = phone.trim();

    if (
      cleanName.length < VALIDATION_LIMITS.MIN_NAME_LENGTH ||
      cleanName.length > VALIDATION_LIMITS.MAX_NAME_LENGTH
    ) {
      setErrorMsg(
        `O nome deve ter entre ${VALIDATION_LIMITS.MIN_NAME_LENGTH} e ${VALIDATION_LIMITS.MAX_NAME_LENGTH} caracteres.`
      );
      return;
    }

    if (
      cleanNeighborhood.length < VALIDATION_LIMITS.MIN_NAME_LENGTH ||
      cleanNeighborhood.length > VALIDATION_LIMITS.MAX_NAME_LENGTH
    ) {
      setErrorMsg('Informe o bairro, povoado ou região onde você atua ou reside.');
      return;
    }

    if (cleanPhone.length > VALIDATION_LIMITS.MAX_PHONE_LENGTH) {
      setErrorMsg('Número de telefone muito longo.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    const publicPath = `users/${uid}`;
    const privatePath = `users/${uid}/private/info`;

    try {
      if (existingProfile) {
        await updateDoc(doc(db, 'users', uid), {
          displayName: cleanName,
          neighborhood: cleanNeighborhood,
          profileType,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid), {
          uid,
          displayName: cleanName,
          neighborhood: cleanNeighborhood,
          profileType,
          role: 'cidadao',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (existingPrivate) {
        await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
          email: email.slice(0, 150),
          phone: cleanPhone,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, 'private', 'info'), {
          uid,
          email: email.slice(0, 150),
          phone: cleanPhone,
          updatedAt: serverTimestamp(),
        });
      }

      onSaved();
    } catch (error) {
      try {
        handleFirestoreError(
          error,
          existingProfile ? OperationType.UPDATE : OperationType.CREATE,
          existingProfile ? publicPath : `${publicPath} | ${privatePath}`
        );
      } catch (wrapped) {
        setErrorMsg(
          wrapped instanceof Error ? wrapped.message : 'Erro ao salvar cadastro de usuário.'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'users', uid, 'private', 'info'));
      await deleteDoc(doc(db, 'users', uid));
      try {
        await deleteCurrentAuthUser();
      } catch {
        // If Firebase requires recent login for auth deletion, sign out after removing profile docs
        await signOutUser();
      }
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
      } catch (wrapped) {
        setErrorMsg(
          wrapped instanceof Error ? wrapped.message : 'Não foi possível excluir o cadastro.'
        );
      }
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 sm:p-7 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-semibold text-brand-blue mb-1">
              VigiaAnimal · São João da Serra (PI)
            </p>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {isFirstTime ? 'Complete seu cadastro' : 'Cadastro de Usuário'}
            </h2>
          </div>
          {!isFirstTime && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-sm text-slate-600 mb-5 leading-relaxed">
          Seus dados identificam o responsável pelo registro nas vias e auxiliam a equipe municipal
          caso seja necessário confirmar a localização exata do animal.
        </p>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium text-slate-800 mb-1.5">
              Nome completo
            </label>
            <input
              id="reg-name"
              type="text"
              required
              minLength={VALIDATION_LIMITS.MIN_NAME_LENGTH}
              maxLength={VALIDATION_LIMITS.MAX_NAME_LENGTH}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ex.: Maria Clara Silva"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="reg-neighborhood"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Bairro ou Localidade
              </label>
              <input
                id="reg-neighborhood"
                type="text"
                required
                minLength={VALIDATION_LIMITS.MIN_NAME_LENGTH}
                maxLength={VALIDATION_LIMITS.MAX_NAME_LENGTH}
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Ex.: Centro, Alto Alegre, Fazenda Nova"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
              />
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-800 mb-1.5">
                WhatsApp / Telefone (opcional)
              </label>
              <input
                id="reg-phone"
                type="tel"
                maxLength={VALIDATION_LIMITS.MAX_PHONE_LENGTH}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(86) 99999-0000"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-profile" className="block text-sm font-medium text-slate-800 mb-1.5">
              Perfil de participação
            </label>
            <select
              id="reg-profile"
              value={profileType}
              onChange={(e) => setProfileType(e.target.value as ProfileType)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue"
            >
              {(Object.keys(PROFILE_TYPE_LABELS) as ProfileType[]).map((key) => (
                <option key={key} value={key}>
                  {PROFILE_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-slate-500">
              E-mail vinculado ({email}) permanece protegido e visível apenas para você e gestão municipal.
            </p>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            {!isFirstTime && existingProfile ? (
              !confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  Excluir cadastro
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDeleteAccount}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-60"
                  >
                    {deleting ? 'Excluindo...' : 'Confirmar exclusão'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600"
                  >
                    Cancelar
                  </button>
                </div>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5 ml-auto">
              {!isFirstTime && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Fechar
                </button>
              )}
              <button
                type="submit"
                disabled={saving || deleting}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-blue text-white text-sm font-semibold hover:bg-brand-blue-dark disabled:opacity-60 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <UserCheck className="w-4 h-4 shrink-0" />
                {saving ? 'Salvando...' : isFirstTime ? 'Concluir Cadastro' : 'Salvar Alterações'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
