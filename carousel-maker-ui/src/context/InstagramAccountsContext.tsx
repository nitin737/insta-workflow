import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchInstagramAccounts, type InstagramAccount } from '../services/instaApi';
import InstagramAccountsModal from '../components/InstagramAccountsModal';
import {
  INSTAGRAM_ACCOUNTS_QUERY_KEY,
  computeWorstAccountStatus,
  type InstagramAccountStatus,
} from '../utils/instagramAccountHelpers';

export interface OpenAccountsModalOptions {
  rotateAccountId?: string | null;
}

export interface InstagramAccountsContextValue {
  accounts: InstagramAccount[];
  accountsById: ReadonlyMap<string, InstagramAccount>;
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
  worstStatus: InstagramAccountStatus | null;
  refetch: () => void;
  openAccountsModal: (options?: OpenAccountsModalOptions) => void;
  closeAccountsModal: () => void;
}

const emptyMap: ReadonlyMap<string, InstagramAccount> = new Map();

const defaultValue: InstagramAccountsContextValue = {
  accounts: [],
  accountsById: emptyMap,
  isLoading: false,
  isError: false,
  errorMessage: null,
  worstStatus: null,
  refetch: () => {},
  openAccountsModal: () => {},
  closeAccountsModal: () => {},
};

const InstagramAccountsContext = createContext<InstagramAccountsContextValue>(defaultValue);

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

export const useInstagramAccounts = (): InstagramAccountsContextValue =>
  useContext(InstagramAccountsContext);
