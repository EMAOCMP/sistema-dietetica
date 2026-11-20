import { useContext } from 'react';
import { OnboardingContext, type OnboardingContextValue } from './onboardingContext';
import { loadLocalProgress } from './progressStore';

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding debe usarse dentro de <OnboardingProvider>');
  return ctx;
}

/** Helper: true si el tour ya se completó (o se saltó). */
export function hasCompletedTour(): boolean {
  return loadLocalProgress().tourDone;
}
