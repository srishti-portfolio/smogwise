import { act, render, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAsync, useDocumentTitle } from './hooks.js';

describe('useAsync', () => {
  it('tracks success and keeps data while reloading', async () => {
    const { result } = renderHook(() => useAsync([]));
    expect(result.current).toMatchObject({ status: 'idle', data: [] });
    await act(() => result.current.run(async () => [1, 2]));
    expect(result.current).toMatchObject({ status: 'success', data: [1, 2] });
    act(() => result.current.setData((d) => [...d, 3]));
    expect(result.current.data).toEqual([1, 2, 3]);
    act(() => result.current.setData([9]));
    expect(result.current.data).toEqual([9]);
  });

  it('captures errors', async () => {
    const { result } = renderHook(() => useAsync());
    await act(() => result.current.run(async () => Promise.reject(new Error('nope'))));
    expect(result.current.status).toBe('error');
    expect(result.current.error.message).toBe('nope');
  });

  it('aborts the previous task when a new one starts', async () => {
    const { result } = renderHook(() => useAsync());
    let firstSignal;
    let resolveFirst;
    act(() => {
      result.current.run(
        (signal) =>
          new Promise((resolve) => {
            firstSignal = signal;
            resolveFirst = resolve;
          }),
      );
    });
    await act(() => result.current.run(async () => 'second'));
    expect(firstSignal.aborted).toBe(true);
    await act(async () => resolveFirst('first'));
    expect(result.current.data).toBe('second');
  });

  it('ignores AbortError rejections and aborts on unmount', async () => {
    const { result, unmount } = renderHook(() => useAsync());
    let signal;
    act(() => {
      result.current.run((s) => {
        signal = s;
        return new Promise(() => {});
      });
    });
    unmount();
    expect(signal.aborted).toBe(true);

    const { result: second } = renderHook(() => useAsync());
    await act(() => second.current.run(async () => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' }))));
    expect(second.current.status).toBe('loading');
  });
});

describe('useDocumentTitle', () => {
  function Titled({ title }) {
    useDocumentTitle(title);
    return null;
  }

  it('sets a descriptive document title', () => {
    const { rerender } = render(<Titled title="Home" />);
    expect(document.title).toBe('Home · Smogwise');
    rerender(<Titled title="" />);
    expect(document.title).toBe('Smogwise');
  });
});
