import { useCallback, useEffect, useState } from 'react';
import type { AccountBalance } from './schema';

export async function accountingFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.error || 'Accounting data is unavailable.');
  return data;
}

export function useAccountingBalances(query = '') {
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [error, setError] = useState('');
  const [loadedQuery, setLoadedQuery] = useState<string>();
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion(current => current + 1), []);

  useEffect(() => {
    const abort = new AbortController();
    setLoadedQuery(undefined);
    setError('');
    accountingFetch<{ accounts: AccountBalance[] }>('/api/accounting/ledger' + query, { signal: abort.signal })
      .then(data => { if (!abort.signal.aborted) setAccounts(data.accounts); })
      .catch(error => {
        if (!abort.signal.aborted) {
          setAccounts([]);
          setError(error.message);
        }
      })
      .finally(() => { if (!abort.signal.aborted) setLoadedQuery(query); });
    return () => abort.abort();
  }, [query, version]);

  return { accounts, error: loadedQuery === query ? error : '', loading: loadedQuery !== query, refresh };
}
