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
  computeTimeOfDayGreeting,
  dayWords,
  HomeDayLine,
  type HomeDay,
  formatHomeCurrentDate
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

    it('prefers preferredDisplayName over profile name and omits email-only fallback cleanly', () => {
      const morning = new Date(2026, 11, 14, 9, 15);
      expect(computeTimeOfDayGreeting(null, morning)).toBe('Good morning.');
      expect(computeTimeOfDayGreeting('   ', morning)).toBe('Good morning.');
      expect(computeTimeOfDayGreeting('arun@studio.example', morning)).toBe('Good morning.');
      expect(
        computeTimeOfDayGreeting(
          {
            preferredDisplayName: 'Udhayakumar',
            userDisplayName: 'Udhayakumar R',
            userEmail: 'udhayakumar@studio.example'
          },
          morning
        )
      ).toBe('Good morning, Udhayakumar.');
      expect(
        computeTimeOfDayGreeting(
          {
            preferredDisplayName: null,
            userDisplayName: 'udhayakumar@studio.example',
            userEmail: 'udhayakumar@studio.example'
          },
          morning
        )
      ).toBe('Good morning.');
    });

    it('greets people by their first name, past initials and titles', () => {
      const at = new Date(2026, 11, 14, 9, 15);
      for (const [name, first] of [['Asha Rao', 'Asha'], ['Udhayakumar R', 'Udhayakumar'], ['S. Priya', 'Priya'], ['K.S. Ravi Kumar', 'Ravi'], ['Dr. Leela Menon', 'Leela'], ['Dr Leela', 'Leela'], ['ஆ. மீரா', 'மீரா'], ['Jo Park', 'Jo'], ['R.', 'R']] as const)
        expect(computeTimeOfDayGreeting({ userDisplayName: name }, at)).toBe(`Good morning, ${first}.`);
    });

    it('says what the day holds in one line, and nothing when it holds nothing', () => {
      const now = new Date(2026, 11, 14, 9, 15); // a Monday
      const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();
      expect([dayWords(at(14, 11), now), dayWords(at(15, 11), now), dayWords(at(18, 9), now), dayWords('2026-12-15', now)]).toEqual(['today, 11:00', 'tomorrow, 11:00', 'on Friday, 09:00', 'tomorrow']);
      const line = (day: HomeDay | null) => renderToStaticMarkup(React.createElement(HomeDayLine, { day, now, onTasks: () => undefined, onOpenNext: () => undefined }));
      expect(line(null)).toBe('');
      expect(line({ tasksToday: 0, tasksOverdue: 0, next: null })).toBe('');
      const text = line({ tasksToday: 2, tasksOverdue: 1, next: { id: 'm', title: 'Client review', startsAt: at(15, 11), kind: 'meeting' } }).replace(/<[^>]+>/g, '').replace(/\u00a0|&nbsp;/g, ' ');
      expect(text).toBe('2 Tasks due today·1 Task overdue·Client review tomorrow, 11:00');
    });

    it('keeps Organisation identity out of the standalone Home page body (it belongs to the header)', () => {
      const home = renderToStaticMarkup(
        React.createElement(HomeHub, {
          role: 'owner',
          orgName: 'Studio Meridian Architects',
          orgLogoUrl: 'data:image/png;base64,iVBORw0KGgo=',
          orgLifecycle: 'active',
          userDisplayName: 'Udhayakumar',
          now: new Date(2026, 11, 16, 9, 30),
          onNavigate: () => undefined,
          onSubmitAskSearch: () => undefined
        })
      );
      expect(home).not.toContain('home-org-logo');
      expect(home).not.toContain('Studio Meridian Architects');
      expect(home).toContain('Good morning, Udhayakumar.');
    });

    it('formats current date cleanly in local timezone as Weekday, Day Month', () => {
      expect(formatHomeCurrentDate(new Date(2026, 11, 15, 14, 30))).toBe('Tuesday, 15 December');
      expect(formatHomeCurrentDate(new Date(2026, 0, 5, 9, 0))).toBe('Monday, 5 January');
    });

    it('renders the greeting, composer and module row inside centred HomeHub without leaking org name or dashboard widgets', () => {
      const html = renderToStaticMarkup(
        React.createElement(HomeHub, {
          role: 'member',
          orgLifecycle: 'active',
          userDisplayName: 'Arun Menon',
          now: new Date(2026, 11, 15, 9, 30),
          onNavigate: () => undefined,
          onSubmitAskSearch: () => undefined
        })
      );
      expect(html).not.toContain('Tuesday, 15 December');
      expect(html).toContain('Good morning, Arun.');
      expect(html).toContain('cw-home-stage');
      expect(html).toContain('cw-home-group');
      expect(html).toContain('Search Projects, files, notes and people');
      expect(html).toContain('home-dest-my_work');
      // Members do not see Organisation Settings.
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
        expect(html).toContain('anticon-send');
        expect(html).not.toContain('anticon-arrow-right');
        expect(html).not.toContain('anticon-arrow-up');
        expect(html).toContain('disabled=""');
        expect(html).not.toContain('cw-spectral-edge');
        expect(html).not.toContain('dd-search');
        expect(html).not.toContain('Ask / Search');
      }
    });
  });

  describe('Global header text-only product branding & responsive layout', () => {
    it('shows the Organisation logo beside the Organisation name in the header', () => {
      const withOrgLogoProp = renderToStaticMarkup(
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
      expect(withOrgLogoProp).toContain('data-testid="global-org-identity"');
      expect(withOrgLogoProp).toContain('Studio Meridian Architects');
      expect(withOrgLogoProp).toContain('data-testid="global-org-logo"');
      expect(withOrgLogoProp).toContain('cw-org-logo');
      expect(withOrgLogoProp).not.toContain('>Creative Work OS<');
      expect(withOrgLogoProp).toContain('>3<');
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

      // The modal itself is rendered in tests/unit/design-system.test.tsx (antd Modal renders into a portal).
    });
  });

  describe('Profile theme switcher & branded startup surfaces', () => {
    it('renders Light, Dark, and System Default as an Ant Design Segmented radio group with the current choice selected', () => {
      const html = renderToStaticMarkup(
        React.createElement(AppearanceSwitcher, {
          value: 'dark',
          onChange: () => undefined
        })
      );
      expect(html).toContain('role="radiogroup"');
      expect(html).toContain('aria-label="Appearance"');
      for (const id of ['light', 'dark', 'system']) expect(html).toContain(`data-testid="appearance-option-${id}"`);
      const selected = html.match(/ant-segmented-item-selected[^]*?data-testid="appearance-option-([a-z]+)"/);
      expect(selected?.[1]).toBe('dark');
      expect(html.match(/type="radio"[^>]*checked=""/g)).toHaveLength(1);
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
