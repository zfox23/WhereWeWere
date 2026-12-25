import { describe, expect, it } from 'vitest';
import { useEffect } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from 'react-router-dom';
import Layout from '../src/components/Layout';

describe('Layout', () => {
  it('starts a new page fresh, but keeps a toy mounted across its own pages', () => {
    let mounts = 0;
    let go: NavigateFunction = () => {};
    function Page() {
      go = useNavigate();
      useEffect(() => {
        mounts++;
      }, []);
      return null;
    }
    render(
      <MemoryRouter initialEntries={['/toys/band']}>
        <Layout>
          <Routes>
            <Route path="*" element={<Page />} />
          </Routes>
        </Layout>
      </MemoryRouter>,
    );
    const before = mounts;
    act(() => go('/toys/band/e-2019-01'));
    act(() => go('/toys/band'));
    expect(mounts).toBe(before); // the toy (its data, its sound) carries on
    act(() => go('/toys/flights'));
    expect(mounts).toBe(before + 1);
    act(() => go('/profile'));
    act(() => go('/settings'));
    expect(mounts).toBe(before + 3);
  });

  it('gives a toy the whole window: no header over it, but over the gallery and everything else', () => {
    cleanup();
    for (const [path, header] of [['/toys/band', false], ['/toys/flights', false], ['/toys/band/e-2019-01', false], ['/toys', true], ['/data', true]] as const) {
      render(
        <MemoryRouter initialEntries={[path]}>
          <Layout>page</Layout>
        </MemoryRouter>,
      );
      expect(!!screen.queryByRole('banner'), path).toBe(header);
      cleanup();
    }
  });
});
