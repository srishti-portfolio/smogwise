import { createContext, useContext } from 'react';
import { api as defaultApi } from '../api/client.js';

const ApiContext = createContext(defaultApi);

/** Lets tests (and future SSR) inject a different API client. */
export function ApiProvider({ api, children }) {
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>;
}

export const useApi = () => useContext(ApiContext);
