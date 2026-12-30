import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchInstagramAccounts, type InstagramAccount } from '../services/instaApi';
import InstagramAccountsModal from '../components/InstagramAccountsModal';
import {
  INSTAGRAM_ACCOUNTS_QUERY_KEY,
  computeWorstAccountStatus,
} from '../utils/instagramAccountHelpers';
import {
  InstagramAccountsContext,
  type InstagramAccountsContextValue,
  type OpenAccountsModalOptions,
} from './InstagramAccountsContext';

export function InstagramAccountsProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [rotateAccountId, setRotateAccountId] = useState<string | null>(null);

  const {
    data: queryData,
    isLoading,
    isError,
    error: queryError,
    refetch: queryRefetch,
  } = useQuery<InstagramAccount[], Error>({
    queryKey: INSTAGRAM_ACCOUNTS_QUERY_KEY,
    queryFn: ({ signal }) => fetchInstagramAccounts({ signal }),
    retry: false,
    // Strictly in-memory cache; never persisted to browser storage (INV-3)
    staleTime: 30_000,
  });

  const accounts = useMemo(() => queryData ?? [], [queryData]);
  const accountsById = useMemo(
    () => new Map<string, InstagramAccount>(accounts.map((acc) => [acc.id, acc])),
    [accounts],
  );
  const worstStatus = useMemo(() => computeWorstAccountStatus(accounts), [accounts]);

  const openAccountsModal = useCallback((options?: OpenAccountsModalOptions) => {
    setRotateAccountId(options?.rotateAccountId ?? null);
    setIsOpen(true);
  }, []);

  const closeAccountsModal = useCallback(() => {
    setIsOpen(false);
    setRotateAccountId(null);
  }, []);

  const value = useMemo<InstagramAccountsContextValue>(
    () => ({
      accounts,
      accountsById,
      isLoading,
      isError,
      errorMessage: queryError?.message ?? null,
      worstStatus,
      refetch: () => void queryRefetch(),
      openAccountsModal,
      closeAccountsModal,
    }),
    [
      accounts,
      accountsById,
      isLoading,
      isError,
      queryError,
      queryRefetch,
      worstStatus,
      openAccountsModal,
      closeAccountsModal,
    ],
  );

  return (
    <InstagramAccountsContext.Provider value={value}>
      {children}
      <InstagramAccountsModal
        isOpen={isOpen}
        initialRotateAccountId={rotateAccountId}
        accounts={accounts}
        isLoading={isLoading}
        isError={isError}
        loadError={queryError?.message ?? null}
        onRetryLoad={() => void queryRefetch()}
        onClose={closeAccountsModal}
      />
    </InstagramAccountsContext.Provider>
  );
}
