import { createContext, useContext } from 'react';
import { type InstagramAccount } from '../services/instaApi';
import { type InstagramAccountStatus } from '../utils/instagramAccountHelpers';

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

export const InstagramAccountsContext = createContext<InstagramAccountsContextValue>(defaultValue);

export const useInstagramAccounts = (): InstagramAccountsContextValue =>
  useContext(InstagramAccountsContext);
