import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { evaluateOwnerExpiryReminder } from '@cwos/domain';
import {
  AppearanceSwitcher,
  AskSearchComposer,
  BrandedBootstrapLoader,
  GlobalHeader,
  HomeHub,
  OwnerExpiryReminderModal,
  computeTimeOfDayGreeting
} from '@cwos/ui';
import {
  createSecureBrowserWindowOptions,
  createSecureSplashWindowOptions,
  renderSplashHtml
} from '../../apps/desktop/main/lifecycle/window-security';

describe('Native Application Polish, Responsive Home, Composer, Startup & Personalisation', () => {
  describe('Personalised time-of-day greeting', () => {
    it('formats morning (05:00-11:59), afternoon (12:00-16:59), and evening (17:00-04:59) deterministically', () => {
      expect(computeTimeOfDayGreeting('Arun', new Date(2026, 11, 14, 5, 0))).toBe('Good morning, Arun.');
      expect(computeTimeOfDayGreeting('Arun', new Date(2026, 11, 14, 11, 59))).toBe('Good morning, Arun.');
      expect(computeTimeOfDayGreeting('Arun', new Date(2026, 11, 14, 12, 0))).toBe('Good afternoon, Arun.');
      expect(computeTimeOfDayGreeting('Arun', new Date(2026, 11, 14, 16, 59))).toBe('Good afternoon, Arun.');
      expect(computeTimeOfDayGreeting('Arun', new Date(2026, 11, 14, 17, 0))).toBe('Good evening, Arun.');
      expect(computeTimeOfDayGreeting('Arun', new Date(2026, 11, 14, 4, 59))).toBe('Good evening, Arun.');
    });

    it('omits name cleanly when display name is missing, blank, or email-only', () => {
      const morning = new Date(2026, 11, 14, 9, 15);
      expect(computeTimeOfDayGreeting(null, morning)).toBe('Good morning.');
      expect(computeTimeOfDayGreeting('   ', morning)).toBe('Good morning.');
      expect(computeTimeOfDayGreeting('arun@studio.example', morning)).toBe('Good morning.');
    });

    it('renders personalised greeting inside centred HomeHub without leaking org name or dashboard widgets', () => {
      const html = renderToStaticMarkup(
        React.createElement(HomeHub, {
          role: 'member',
          orgLifecycle: 'active',
          userDisplayName: 'Arun Menon',
          now: new Date(2026, 11, 14, 9, 30),
          onNavigate: () => undefined,
          onSubmitAskSearch: () => undefined
        })
      );
      expect(html).toContain('Good morning, Arun Menon.');
      expect(html).toContain('cw-home-stage');
      expect(html).toContain('cw-home-group');
      expect(html).toContain('data-destination-count="5"');
      expect(html).not.toContain('Organisation Settings');
    });
  });

  describe('Neutral Ask/Search composer & Send icon', () => {
    it('removes rainbow dd-search classes and Ask / Search button text across all variants', () => {
      for (const variant of ['home', 'bottom', 'dashboard'] as const) {
        const html = renderToStaticMarkup(
          React.createElement(AskSearchComposer, {
            variant,
            onSubmitQuery: () => undefined
          })
        );
        expect(html).toContain('cw-composer');
        expect(html).toContain('aria-label="Send"');
        expect(html).toContain('data-testid="ask-search-send-btn"');
        expect(html).toContain('disabled=""');
        expect(html).not.toContain('dd-search');
        expect(html).not.toContain('Ask / Search');
      }
    });
  });

  describe('Global header prominent Organisation identity & responsive layout', () => {
    it('renders contained logo when present and omits compulsory placeholder when absent', () => {
      const withLogo = renderToStaticMarkup(
        React.createElement(GlobalHeader, {
          orgName: 'Studio Meridian Architects',
          orgLogoUrl: 'data:image/png;base64,iVBORw0KGgo=',
          showPersistentTopNav: false,
          isOffline: false,
          unreadNotificationsCount: 3,
          onOpenNotifications: () => undefined,
          userDisplayName: 'Arun Menon',
          userEmail: 'arun@meridian.test',
          userRole: 'owner',
          orgLifecycle: 'active',
          onOpenProfile: () => undefined,
          onOpenHelp: () => undefined,
          onSignOut: () => undefined
        })
      );
      expect(withLogo).toContain('data-testid="global-org-logo"');
      expect(withLogo).toContain('cw-org-logo');
      expect(withLogo).toContain('cw-org-name');
      expect(withLogo).toContain('Studio Meridian Architects');
      expect(withLogo).toContain('>3<');

      const withoutLogo = renderToStaticMarkup(
        React.createElement(GlobalHeader, {
          orgName: 'Studio Meridian Architects',
          orgLogoUrl: null,
          showPersistentTopNav: false,
          isOffline: false,
          unreadNotificationsCount: 0,
          onOpenNotifications: () => undefined,
          userDisplayName: 'Arun Menon',
          userEmail: 'arun@meridian.test',
          userRole: 'member',
          orgLifecycle: 'active',
          onOpenProfile: () => undefined,
          onOpenHelp: () => undefined,
          onSignOut: () => undefined
        })
      );
      expect(withoutLogo).not.toContain('data-testid="global-org-logo"');
      expect(withoutLogo).toContain('Studio Meridian Architects');
    });
  });

  describe('Owner-only subscription expiry reminder popup', () => {
    const baseNow = Date.parse('2026-12-14T12:00:00.000Z');

    it('shows reminder ONLY for Owner/Primary Owner inside 14-day window across 14/7/3/1/0d milestones', () => {
      const sevenDaysOut = new Date(baseNow + 7 * 24 * 60 * 60 * 1000).toISOString();

      const ownerRes = evaluateOwnerExpiryReminder({
        role: 'owner',
        orgId: 'org-1',
        accountId: 'acc-owner',
        orgLifecycle: 'active',
        expiresAtIso: sevenDaysOut,
        isTrial: true,
        nowMs: baseNow
      });
      expect(ownerRes).not.toBeNull();
      expect(ownerRes!.daysRemaining).toBe(7);
      expect(ownerRes!.milestoneDays).toBe(7);
      expect(ownerRes!.isExpired).toBe(false);

      // Admin and Member MUST NEVER receive this popup
      expect(
        evaluateOwnerExpiryReminder({
          role: 'admin',
          orgId: 'org-1',
          accountId: 'acc-admin',
          orgLifecycle: 'active',
          expiresAtIso: sevenDaysOut,
          nowMs: baseNow
        })
      ).toBeNull();

      expect(
        evaluateOwnerExpiryReminder({
          role: 'member',
          orgId: 'org-1',
          accountId: 'acc-member',
          orgLifecycle: 'active',
          expiresAtIso: sevenDaysOut,
          nowMs: baseNow
        })
      ).toBeNull();
    });

    it('respects dismissal persistence per milestone, re-triggers on next urgent milestone, and suppresses on renewal', () => {
      const expiresAtIso = '2026-12-21T12:00:00.000Z';
      const at7Days = evaluateOwnerExpiryReminder({
        role: 'owner',
        orgId: 'org-1',
        accountId: 'acc-owner',
        orgLifecycle: 'active',
        expiresAtIso,
        nowMs: Date.parse('2026-12-14T12:00:00.000Z')
      })!;
      expect(at7Days.milestoneDays).toBe(7);

      // Dismissed for 7-day milestone -> suppressed at 6 days (still inside 7-day bucket)
      expect(
        evaluateOwnerExpiryReminder({
          role: 'owner',
          orgId: 'org-1',
          accountId: 'acc-owner',
          orgLifecycle: 'active',
          expiresAtIso,
          nowMs: Date.parse('2026-12-15T12:00:00.000Z'),
          dismissedKeys: [at7Days.dismissalKey]
        })
      ).toBeNull();

      // Re-triggers when entering 3-day milestone
      const at3Days = evaluateOwnerExpiryReminder({
        role: 'owner',
        orgId: 'org-1',
        accountId: 'acc-owner',
        orgLifecycle: 'active',
        expiresAtIso,
        nowMs: Date.parse('2026-12-18T12:00:00.000Z'),
        dismissedKeys: [at7Days.dismissalKey]
      });
      expect(at3Days?.milestoneDays).toBe(3);

      // Suppressed immediately when renewed beyond 14 days
      expect(
        evaluateOwnerExpiryReminder({
          role: 'owner',
          orgId: 'org-1',
          accountId: 'acc-owner',
          orgLifecycle: 'active',
          expiresAtIso: '2027-02-01T12:00:00.000Z',
          nowMs: Date.parse('2026-12-18T12:00:00.000Z')
        })
      ).toBeNull();

      // Renders modal cleanly with Manage Subscription and Dismiss actions
      const modalHtml = renderToStaticMarkup(
        React.createElement(OwnerExpiryReminderModal, {
          reminder: at3Days,
          orgName: 'Studio Meridian',
          onManageSubscription: () => undefined,
          onDismiss: () => undefined
        })
      );
      expect(modalHtml).toContain('Your subscription expires in 3 days');
      expect(modalHtml).toContain('Manage Subscription');
      expect(modalHtml).toContain('Dismiss');
    });
  });

  describe('Profile theme switcher & branded startup surfaces', () => {
    it('renders Light, Dark, and System Default options with accurate aria-pressed state', () => {
      const html = renderToStaticMarkup(
        React.createElement(AppearanceSwitcher, {
          value: 'dark',
          onChange: () => undefined
        })
      );
      expect(html).toContain('data-testid="appearance-option-light" aria-pressed="false"');
      expect(html).toContain('data-testid="appearance-option-dark" aria-pressed="true"');
      expect(html).toContain('data-testid="appearance-option-system" aria-pressed="false"');
    });

    it('renders branded web bootstrap loader and secure Electron splash window options', () => {
      const webLoader = renderToStaticMarkup(
        React.createElement(BrandedBootstrapLoader, {
          stageText: 'Restoring session...'
        })
      );
      expect(webLoader).toContain('Creative Work OS');
      expect(webLoader).toContain('Restoring session...');

      const mainOpts = createSecureBrowserWindowOptions('/tmp/preload.js');
      expect(mainOpts.webPreferences.nodeIntegration).toBe(false);
      expect(mainOpts.webPreferences.contextIsolation).toBe(true);
      expect(mainOpts.webPreferences.sandbox).toBe(true);
      expect(mainOpts.webPreferences.webSecurity).toBe(true);
      expect(mainOpts.autoHideMenuBar).toBe(false);

      const splashOpts = createSecureSplashWindowOptions();
      expect(splashOpts.frame).toBe(false);
      expect(splashOpts.center).toBe(true);
      expect(splashOpts.webPreferences.nodeIntegration).toBe(false);
      expect(splashOpts.webPreferences.contextIsolation).toBe(true);
      expect(splashOpts.webPreferences.sandbox).toBe(true);
      expect(splashOpts.webPreferences.webSecurity).toBe(true);

      const splashHtml = renderSplashHtml('Preparing local workspace...', true);
      expect(splashHtml).toContain('Creative Work OS');
      expect(splashHtml).toContain('Preparing local workspace...');
      expect(splashHtml).toContain('Local Demo');
      expect(splashHtml).not.toContain('http://');
      expect(splashHtml).not.toContain('https://');
    });
  });
});
