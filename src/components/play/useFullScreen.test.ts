// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFullScreen } from './useFullScreen';

const browser = (enabled: boolean, request = vi.fn(async () => undefined)) => {
  const element = document.createElement('div');
  element.requestFullscreen = request;
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: enabled });
  const report = (current: Element | null) => act(() => {
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: current });
    document.dispatchEvent(new Event('fullscreenchange'));
  });
  return { element, request, report, hook: renderHook(() => useFullScreen({ current: element })) };
};

afterEach(() => {
  Reflect.deleteProperty(document, 'fullscreenEnabled');
  Reflect.deleteProperty(document, 'fullscreenElement');
});

describe('useFullScreen', () => {
  it('follows what the browser reports, including an exit the page did not ask for', async () => {
    const { element, request, report, hook } = browser(true);
    await act(() => hook.result.current.toggle());
    expect(request).toHaveBeenCalledOnce();
    expect(hook.result.current.mode).toBeNull();
    report(element);
    expect(hook.result.current.mode).toBe('screen');
    report(null);
    expect(hook.result.current.mode).toBeNull();
  });

  it.each([
    ['is missing', () => browser(false)],
    ['refuses', () => browser(true, vi.fn(async () => { throw new TypeError('denied'); }))],
  ])('fills the window when the API %s, until Esc or the button', async (_, start) => {
    const { hook } = start();
    await act(() => hook.result.current.toggle());
    expect(hook.result.current.mode).toBe('window');
    act(() => hook.result.current.onEscape());
    expect(hook.result.current.mode).toBeNull();
    await act(() => hook.result.current.toggle());
    await act(() => hook.result.current.toggle());
    expect(hook.result.current.mode).toBeNull();
  });
});
