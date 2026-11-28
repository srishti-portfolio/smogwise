import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const root = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock('react-dom/client', () => ({ createRoot: vi.fn(() => root) }));

describe('main entry point', () => {
  it('mounts the app into #root inside StrictMode, the router and the auth provider', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const { createRoot } = await import('react-dom/client');
    await import('./main.jsx');

    expect(createRoot).toHaveBeenCalledWith(document.getElementById('root'));
    expect(root.render).toHaveBeenCalledOnce();

    const tree = root.render.mock.calls[0][0];
    expect(tree.type).toBe(StrictMode);
    const router = tree.props.children;
    expect(router.type.name).toBe('BrowserRouter');
    const auth = router.props.children;
    expect(auth.type.name).toBe('AuthProvider');
    expect(auth.props.children.type.name).toBe('App');
  });
});
