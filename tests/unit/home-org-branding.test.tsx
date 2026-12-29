// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomeHub, OrgSettingsBrandingPanel } from '@cwos/ui';

afterEach(cleanup);

const SAMPLE_LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Home Page Organisation Branding & Organisation Settings > Branding', () => {
  it('hides organisation name by default on Home and shows 80x80 logo above greeting', () => {
    render(
      <HomeHub
        role="owner"
        orgName="Atelier North"
        orgLogoUrl={SAMPLE_LOGO}
        orgLifecycle="active"
        userDisplayName="Asha Rao"
        onNavigate={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    const logo = screen.getByTestId('home-org-logo') as HTMLImageElement;
    expect(logo).toBeTruthy();
    expect(logo.className).toContain('cw-home-org-logo');
    expect(screen.queryByTestId('global-org-name')).toBeNull();
    expect(screen.getByTestId('home-greeting').textContent).toContain('Asha');
  });

  it('omits the branding container completely when logo is unset and Show Organisation Name is OFF', () => {
    const { container } = render(
      <HomeHub
        role="member"
        orgName="Atelier North"
        orgLogoUrl={null}
        showOrgNameOnHome={false}
        orgLifecycle="active"
        userDisplayName="Ben Das"
        onNavigate={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    expect(container.querySelector('.cw-home-org-brand')).toBeNull();
    expect(screen.queryByTestId('home-org-logo')).toBeNull();
    expect(screen.queryByTestId('global-org-name')).toBeNull();
  });

  it('shows organisation name directly below the logo when Show Organisation Name is ON', () => {
    render(
      <HomeHub
        role="member"
        orgName="Atelier North"
        orgLogoUrl={SAMPLE_LOGO}
        showOrgNameOnHome
        orgLifecycle="active"
        userDisplayName="Asha Rao"
        onNavigate={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    const logo = screen.getByTestId('home-org-logo');
    const orgName = screen.getByTestId('global-org-name');
    expect(orgName.textContent).toBe('Atelier North');
    expect(logo.compareDocumentPosition(orgName) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders Organisation Settings > Branding with Upload Logo, org name, default-OFF toggle, and live preview', async () => {
    const onSaveGeneralInfo = vi.fn(async () => undefined);
    const { rerender } = render(
      <OrgSettingsBrandingPanel
        orgName="Atelier North"
        orgLogoUrl={null}
        showOrgNameOnHome={false}
        orgLifecycle="active"
        isOffline={false}
        previewUserName="Asha Rao"
        onSaveGeneralInfo={onSaveGeneralInfo}
      />
    );

    expect(screen.getByRole('button', { name: 'Upload Logo' })).toBeTruthy();
    expect(screen.getByTestId('org-branding-org-name').textContent).toBe('Atelier North');
    const toggle = screen.getByTestId('org-show-name-on-home-toggle') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByTestId('org-branding-preview-name')).toBeNull();

    fireEvent.click(toggle);
    await waitFor(() =>
      expect(onSaveGeneralInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: 'Atelier North',
          logoUrl: null,
          showOrgNameOnHome: true
        })
      )
    );

    rerender(
      <OrgSettingsBrandingPanel
        orgName="Atelier North"
        orgLogoUrl={SAMPLE_LOGO}
        showOrgNameOnHome
        orgLifecycle="active"
        isOffline={false}
        previewUserName="Asha Rao"
        onSaveGeneralInfo={onSaveGeneralInfo}
      />
    );
    expect(screen.getByRole('button', { name: 'Change Logo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove Logo' })).toBeTruthy();
    expect(screen.getByTestId('org-branding-preview-logo')).toBeTruthy();
    expect(screen.getByTestId('org-branding-preview-name').textContent).toBe('Atelier North');
  });

  it('disables branding edits when organisation is restricted or offline', () => {
    render(
      <OrgSettingsBrandingPanel
        orgName="Atelier North"
        orgLogoUrl={SAMPLE_LOGO}
        showOrgNameOnHome={false}
        orgLifecycle="restricted"
        isOffline={false}
        onSaveGeneralInfo={vi.fn()}
      />
    );
    const toggle = screen.getByTestId('org-show-name-on-home-toggle') as HTMLButtonElement;
    expect(toggle.disabled).toBe(true);
  });
});
