import React from 'react';
import { Switch } from 'antd';
import { AppearanceMode } from '../tokens/tokens';
import {
  useMotionPreference,
  type MotionCategories,
  type MotionMode,
  type MotionSpeed,
} from '../motion/motionPreferences';
import { Button } from './Button';
import { MonitorIcon, MoonIcon, SunIcon } from './Icons';
import { SegmentedControl } from './SegmentedControl';

const MOTION_MODE_OPTIONS: Array<{ id: MotionMode; label: string }> = [
  { id: 'system', label: 'Follow System' },
  { id: 'standard', label: 'Standard' },
  { id: 'enhanced', label: 'Enhanced' },
  { id: 'reduced', label: 'Reduced' },
  { id: 'off', label: 'Off' },
];

const MOTION_SPEED_OPTIONS: Array<{ id: MotionSpeed; label: string }> = [
  { id: 'fast', label: 'Fast (0.8×)' },
  { id: 'normal', label: 'Normal (1.0×)' },
  { id: 'relaxed', label: 'Relaxed (1.25×)' },
];

const CATEGORY_CONTROLS: Array<{ key: keyof MotionCategories; label: string; description: string }> = [
  { key: 'pageAndLayout', label: 'Page & layout transitions', description: 'View switching, sidebar, drawers, and panel reveals.' },
  { key: 'createAndRemove', label: 'Creation & removal effects', description: 'Highlights for new items, archive exits, and restore reveals.' },
  { key: 'hoverAndPress', label: 'Hover & press effects', description: 'Tactile button compression, row hover, and toggle feedback.' },
  { key: 'notifications', label: 'Notification effects', description: 'Toast entrances and saved checkmark transitions.' },
  { key: 'boardsAndCanvas', label: 'Board & canvas effects', description: 'Viewport settling and snap alignment transitions.' },
  { key: 'decorativeLoading', label: 'Decorative loading effects', description: 'Skeleton shimmer animations during initial content loads.' },
];

/**
 * Permanent Motion & Effects preferences panel inside Personal Appearance Settings.
 * Persists user mode, speed multiplier, and category toggles and applies them globally at once.
 */
export const MotionPreferenceToggle: React.FC = () => {
  const {
    preference,
    resolved,
    systemReducedMotion,
    updatePreference,
    updateCategory,
    resetPreference,
  } = useMotionPreference();

  const [showCategories, setShowCategories] = React.useState(false);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        paddingTop: 14,
        marginTop: 14,
        borderTop: '1px solid var(--cw-border-subtle)',
      }}
      data-testid="motion-effects-settings"
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 600 }}>Motion &amp; Effects</div>
          <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>
            Control animation intensity, speed, and accessibility across Creative Work OS.
          </div>
        </div>
        <Button variant="ghost" size="row" onClick={resetPreference} data-testid="motion-reset-btn">
          Reset
        </Button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 12.5, fontWeight: 500 }}>Motion mode</div>
        <SegmentedControl<MotionMode>
          mode="group"
          ariaLabel="Motion mode"
          testId="profile-motion-mode-switcher"
          value={preference.mode}
          onChange={(mode) => updatePreference({ mode })}
          options={MOTION_MODE_OPTIONS.map((opt) => ({
            id: opt.id,
            label: opt.label,
            testId: `motion-mode-${opt.id}`,
          }))}
        />
        {systemReducedMotion && preference.mode !== 'enhanced' ? (
          <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>
            Your operating system has Reduced Motion enabled, so spatial motion is currently minimized.
          </div>
        ) : null}
      </div>

      {!resolved.reducedMotion ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 12.5, fontWeight: 500 }}>Animation speed</div>
          <SegmentedControl<MotionSpeed>
            mode="group"
            ariaLabel="Animation speed"
            testId="profile-motion-speed-switcher"
            value={preference.speed}
            onChange={(speed) => updatePreference({ speed })}
            options={MOTION_SPEED_OPTIONS.map((opt) => ({
              id: opt.id,
              label: opt.label,
              testId: `motion-speed-${opt.id}`,
            }))}
          />
        </div>
      ) : null}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 500 }}>Reduce motion</div>
          <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>
            Quickly minimize page transitions and micro-animations.
          </div>
        </div>
        <Switch
          checked={resolved.reducedMotion}
          onChange={(checked) => updatePreference({ mode: checked ? 'reduced' : 'standard' })}
          aria-label="Reduce motion"
          data-testid="profile-reduced-motion-toggle"
        />
      </div>

      {!resolved.animationsDisabled ? (
        <div>
          <Button
            variant="ghost"
            size="row"
            onClick={() => setShowCategories((prev) => !prev)}
            data-testid="motion-categories-toggle"
          >
            {showCategories ? 'Hide category controls' : 'Customize motion categories'}
          </Button>
          {showCategories ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
              {CATEGORY_CONTROLS.map((cat) => (
                <div
                  key={cat.key}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{cat.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--cw-text-secondary)' }}>{cat.description}</div>
                  </div>
                  <Switch
                    size="small"
                    checked={preference.categories[cat.key]}
                    onChange={(checked) => updateCategory(cat.key, checked)}
                    aria-label={cat.label}
                    data-testid={`motion-category-${cat.key}`}
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

const OPTIONS: Array<{ id: AppearanceMode; label: string; icon: React.ReactNode }> = [
  { id: 'light', label: 'Light', icon: <SunIcon size={15} /> },
  { id: 'dark', label: 'Dark', icon: <MoonIcon size={15} /> },
  { id: 'system', label: 'System Default', icon: <MonitorIcon size={15} /> }
];

export interface AppearanceSwitcherProps {
  value: AppearanceMode;
  onChange: (mode: AppearanceMode) => void;
}

/** Light · Dark · System Default on the Profile page, as an Ant Design Segmented radio group. */
export const AppearanceSwitcher: React.FC<AppearanceSwitcherProps> = ({ value, onChange }) => (
  <SegmentedControl<AppearanceMode>
    mode="group"
    ariaLabel="Appearance"
    testId="profile-appearance-switcher"
    value={value}
    onChange={onChange}
    options={OPTIONS.map((opt) => ({
      id: opt.id,
      testId: `appearance-option-${opt.id}`,
      label: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {opt.icon}
          {opt.label}
        </span>
      )
    }))}
  />
);
