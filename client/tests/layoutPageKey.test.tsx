import { describe, expect, it } from 'vitest';
import { useEffect } from 'react';
import { act, render } from '@testing-library/react';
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
});
