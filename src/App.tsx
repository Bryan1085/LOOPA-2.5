/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense } from 'react';

const LoopaApp = lazy(() => import('./loopa/App'));
const CompanionApp = lazy(() => import('./loopa/companion/CompanionApp'));
const LoopaCodeWebPage = lazy(
  () => import('./loopa/components/LoopaCodeWebPage'),
);
const CommunityModelsWebPage = lazy(
  () => import('./loopa/components/CommunityModelsWebPage'),
);

function isCompanionRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname.replace(/\/+$/, '');
  if (pathname === '/companion') return true;
  const params = new URLSearchParams(window.location.search);
  return params.has('companion') || (params.has('session') && params.has('token'));
}

function isLoopaCodeWebRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/code';
}

function isCommunityLibraryRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname.replace(/\/+$/, '');
  return pathname === '/library' || pathname === '/modelos' || pathname === '/bd';
}

function LoadingScreen() {
  return <div className="loopa-loading" aria-label="Cargando LOOPA" />;
}

export default function App() {
  const companionMode = isCompanionRoute();
  const loopaCodeWebMode = isLoopaCodeWebRoute();
  const communityLibraryMode = isCommunityLibraryRoute();
  return (
    <Suspense fallback={<LoadingScreen />}>
      {companionMode ? (
        <CompanionApp />
      ) : loopaCodeWebMode ? (
        <LoopaCodeWebPage />
      ) : communityLibraryMode ? (
        <CommunityModelsWebPage />
      ) : (
        <LoopaApp />
      )}
    </Suspense>
  );
}
