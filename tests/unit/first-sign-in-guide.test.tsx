// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DesignSystemProvider, GuideCard, HomeGuideSlot, OrgSubscriptionBillingPanel, guideStepsFor, type OnboardingState } from '@cwos/ui';

afterEach(cleanup);
const wrap = (node: React.ReactNode) => render(<DesignSystemProvider appearance="light">{node}</DesignSystemProvider>);
const state = (patch: Partial<OnboardingState> = {}): OnboardingState => ({ enabled: true, guide: 'new', step: 0, tipsSeen: [], ...patch });
const slot = (onboarding: OnboardingState | null, canCreateFirstProject = true) => (
  <HomeGuideSlot onboarding={onboarding} guideOpen={false} stepCount={5} canCreateFirstProject={canCreateFirstProject}
    onStart={() => undefined} onContinue={() => undefined} onSkip={() => undefined} onCreateFirstProject={() => undefined} />
);

describe('First sign-in guide', () => {
  it('chooses five steps by role, and setup steps only when they can be done', () => {
    const titles = (role: 'owner' | 'admin' | 'member', readOnly = false) => guideStepsFor({ role, readOnly }).map((s) => s.destination);
    expect(titles('owner')).toEqual(['projects', 'work_space', 'tasks', 'people', 'storage']);
    expect(titles('admin')).toEqual(titles('owner'));
    expect(titles('member')).toEqual(['projects', 'work_space', 'tasks', 'chat', 'help']);
    expect(titles('owner', true)).toEqual(titles('member'));
  });

  it.each([
    ['loading', null, false, false],
    ['new', state(), true, false],
    ['closed part way', state({ guide: 'active', step: 2 }), true, false],
    ['skipped', state({ guide: 'skipped' }), false, true],
    ['done', state({ guide: 'done' }), false, true],
    ['turned off', state({ enabled: false }), false, true]
  ] as const)('Home never shows the offer and the first Project line together: %s', (_name, onboarding, offer, line) => {
    wrap(slot(onboarding));
    expect(Boolean(screen.queryByTestId('home-guide-offer'))).toBe(offer);
    expect(Boolean(screen.queryByTestId('home-first-project'))).toBe(line);
  });

  it('does not suggest a first Project to people who should not see it', () => {
    wrap(slot(state({ guide: 'done' }), false));
    expect(screen.queryByTestId('home-first-project')).toBeNull();
  });

  it('closes on Escape, but not while a field or dialog is using Escape', () => {
    const onClose = vi.fn();
    wrap(<><input aria-label="Field" /><div aria-modal="true" role="dialog"><button>In dialog</button></div>
      <GuideCard steps={guideStepsFor({ role: 'member', readOnly: false })} step={0} onStep={() => undefined} onFinish={() => undefined} onSkip={() => undefined} onClose={onClose} /></>);
    fireEvent.keyDown(screen.getByLabelText('Field'), { key: 'Escape' });
    fireEvent.keyDown(screen.getByText('In dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('Billing shows recorded AI use and invents no allowance or renewal date', () => {
    wrap(<OrgSubscriptionBillingPanel role="owner" billing={{ orgId: 'o', lifecycle: 'active', activeMemberCount: 1, pendingInvitationsCount: 0, band: 'band_1', requiresContactUs: false, entitlementVerifiedThrough: null, aiUse: { questionsThisMonth: 1, monthStart: '2026-12-01', renewsAt: null } }} />);
    expect(screen.getByTestId('billing-ai-use').textContent).toBe('AI use this month: 1 question answered by AI since 1 Dec 2026');
    expect(screen.getByText('Not set yet.')).toBeTruthy();
    expect(screen.getByText('No paid subscription to renew yet.')).toBeTruthy();
  });
});
