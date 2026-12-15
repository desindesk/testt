import { Segmented } from 'antd';
import { useDesignSystemOptional, type DesignSystemVariant } from '../design-system/index.js';

/**
 * Development-only theme switcher retained strictly for comparing archived Light Spectrum
 * reference themes (Minimal, Balanced, Equilibrium) against the official locked production
 * baseline (Equilibrium Enhanced v1.0). Never rendered in production builds or when locked.
 */
export function DevThemeSwitcher({
  enabled = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV),
}: { enabled?: boolean } = {}) {
  const ds = useDesignSystemOptional();
  if (!enabled || !ds || ds.isLocked) return null;

  return (
    <div className="cw-dev-theme-switch" title="Development theme switcher (archived references)">
      <Segmented
        size="small"
        aria-label="Design theme"
        value={ds.variant}
        onChange={(value) => ds.setDevVariant(value as DesignSystemVariant)}
        options={[
          { label: 'Minimal', value: 'minimal' },
          { label: 'Balanced', value: 'balanced' },
          { label: 'Equilibrium', value: 'equilibrium' },
          { label: 'Equilibrium Enhanced', value: 'equilibrium-enhanced' },
        ]}
      />
    </div>
  );
}
