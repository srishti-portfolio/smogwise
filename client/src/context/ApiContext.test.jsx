import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createFakeApi } from '../testUtils.jsx';
import { ApiProvider } from './ApiContext.jsx';
import { AuthProvider, useAuth } from './AuthContext.jsx';

describe('ApiProvider', () => {
  it('provides the injected client to consumers', async () => {
    const api = createFakeApi();
    function Probe() {
      const { user } = useAuth();
      return <p>{user?.username ?? 'none'}</p>;
    }
    render(
      <ApiProvider api={api}>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </ApiProvider>,
    );
    expect(await screen.findByText('meera_k')).toBeInTheDocument();
  });
});
