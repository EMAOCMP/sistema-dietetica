import { createContext } from 'react';
import type { GuideId } from './guides';

export interface OnboardingContextValue {
  tourOpen: boolean;
  tourStep: number;
  activeGuide: GuideId;
  guideOpen: boolean;
  /** true cuando el estado local ya se combinó con el de la nube. */
  ready: boolean;
  openGuide: () => void;
  closeGuide: () => void;
  startTour: (guideId?: GuideId) => void;
  endTour: () => void;
  nextStep: () => void;
  prevStep: () => void;
  completedChapters: Record<string, boolean>;
  isChapterDone: (id: string) => boolean;
  markChapterDone: (id: string) => void;
  hintSection: string | null;
  requestSectionHint: (id: string) => void;
  dismissHint: () => void;
  hasSeenSection: (id: string) => boolean;
  markSectionSeen: (id: string) => void;
  hasVisitedSection: (id: string) => boolean;
  markSectionVisited: (id: string) => void;
  hasSeenTip: (key: string) => boolean;
  markTipSeen: (key: string) => void;
  isChecklistHidden: () => boolean;
  hideChecklist: () => void;
  resetProgress: () => void;
}

export const OnboardingContext = createContext<OnboardingContextValue | null>(null);
