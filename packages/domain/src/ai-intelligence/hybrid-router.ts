/**
 * WP05 & WP06 — Hybrid AI Router, Package Size Budget (<= 1.5 GB), and Safe Content Element Schema
 */

export type AiProcessingMode = 'local_slm' | 'cloud_llm' | 'blocked';

export interface HybridRouteInput {
  capability: 'qa' | 'summarize' | 'minutes' | 'vision' | 'structured_elements' | 'board_proposal';
  isOffline: boolean;
  localModelReady: boolean;
  cloudPolicyAllowed: boolean;
  dataSensitivity: 'standard' | 'confidential';
  creditBalance: number;
  localCostCredits: number;
  cloudCostCredits: number;
}

export interface HybridRouteDecision {
  mode: AiProcessingMode;
  estimatedCredits: number;
  reason: string;
}

export const FIXED_DESKTOP_PACKAGE_LIMIT_BYTES = 1_500_000_000; // 1.5 GB strict upper limit (decimal GB)

export function routeAiRequest(input: HybridRouteInput): HybridRouteDecision {
  // Prefer local SLM when ready and credits cover local cost
  if (input.localModelReady && input.creditBalance >= input.localCostCredits) {
    return {
      mode: 'local_slm',
      estimatedCredits: input.localCostCredits,
      reason: 'Routed to local compact SLM (preferred, privacy-preserving).'
    };
  }
  // Never silently transfer confidential content to cloud or route offline requests to cloud
  if (input.isOffline) {
    return {
      mode: 'blocked',
      estimatedCredits: 0,
      reason: input.localModelReady
        ? 'Insufficient offline AI credits for local inference.'
        : 'Offline and local SLM runtime is not ready.'
    };
  }
  if (!input.cloudPolicyAllowed || input.dataSensitivity === 'confidential') {
    return {
      mode: 'blocked',
      estimatedCredits: 0,
      reason: 'Cloud AI processing is not authorised for this Organisation or confidential data.'
    };
  }
  if (input.creditBalance < input.cloudCostCredits) {
    return {
      mode: 'blocked',
      estimatedCredits: 0,
      reason: 'Insufficient AI credits for authorised cloud processing.'
    };
  }
  return {
    mode: 'cloud_llm',
    estimatedCredits: input.cloudCostCredits,
    reason: 'Routed to authorised cloud LLM under Organisation policy.'
  };
}

export function evaluateDesktopPackageBudget(components: Array<{ name: string; bytes: number }>): {
  totalBytes: number;
  limitBytes: number;
  withinBudget: boolean;
  remainingBytes: number;
} {
  const totalBytes = components.reduce((sum, c) => sum + Math.max(0, c.bytes), 0);
  return {
    totalBytes,
    limitBytes: FIXED_DESKTOP_PACKAGE_LIMIT_BYTES,
    withinBudget: totalBytes <= FIXED_DESKTOP_PACKAGE_LIMIT_BYTES,
    remainingBytes: FIXED_DESKTOP_PACKAGE_LIMIT_BYTES - totalBytes
  };
}

export const ALLOWED_CONTENT_ELEMENT_TYPES = [
  'heading',
  'paragraph',
  'bullet_list',
  'numbered_list',
  'checklist',
  'table',
  'quote',
  'callout',
  'divider',
  'link',
  'image_ref',
  'file_ref',
  'chart',
  'flowchart',
  'mind_map',
  'color_palette',
  'timeline'
] as const;

export type AllowedContentElementType = (typeof ALLOWED_CONTENT_ELEMENT_TYPES)[number];

export interface ValidatedContentElement {
  type: AllowedContentElementType;
  content: string;
}

/**
 * Validates AI-generated structured content elements and rejects executable HTML/JS.
 */
export function validateContentElements(elements: unknown): ValidatedContentElement[] {
  if (!Array.isArray(elements)) return [];
  const valid: ValidatedContentElement[] = [];
  for (const item of elements) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const type = rec.type;
    const content = rec.content;
    if (
      typeof type === 'string' &&
      (ALLOWED_CONTENT_ELEMENT_TYPES as readonly string[]).includes(type) &&
      typeof content === 'string' &&
      !/<\s*script|javascript:|onerror\s*=|onload\s*=/i.test(content)
    ) {
      valid.push({ type: type as AllowedContentElementType, content });
    }
  }
  return valid;
}
