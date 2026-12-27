import { describe, expect, it } from 'vitest';
import { readDirectRequest } from '@cwos/domain';
import { starterPrompts } from '../../apps/web/src/ask/starterPrompts';
import { findHelp } from '../../apps/web/src/help/askHelp';
import { routeOfPath } from '../../apps/web/src/routes';

const PAGES = ['/', '/workspace', '/workspace/others', '/projects', '/projects/11111111-1111-4111-8111-111111111111', '/my-work/tasks', '/my-work/schedule', '/my-work/meetings', '/my-work/boards', '/library', '/chat', '/people', '/contacts', '/profile/info', '/help'];

describe('Ways to begin a conversation', () => {
  it('has four different ones on every page, and each gets an answer without the AI service', () => {
    for (const path of PAGES) {
      const prompts = starterPrompts(routeOfPath(path)!, { activeProjects: 3, aiReady: false });
      expect(new Set(prompts.map(({ label }) => label)).size, path).toBe(4);
      for (const { label, query = label } of prompts) expect(Boolean(readDirectRequest(query, '2026-12-26') ?? findHelp(query, 'member') ?? findHelp(query, 'owner')), `${path}: ${query}`).toBe(true);
    }
  });

  it('follows the page, the open Project and the number of active Projects', () => {
    const first = (path: string, activeProjects: number, projectName?: string) => starterPrompts(routeOfPath(path)!, { activeProjects, projectName, aiReady: true })[0]!.label;
    expect(first('/workspace', 8)).toBe('What needs attention in my 8 active Projects?');
    expect(first('/workspace', 1)).toBe('What needs attention in my 1 active Project?');
    expect(first('/workspace', 0)).toBe('What needs attention?');
    expect(first('/projects/11111111-1111-4111-8111-111111111111', 8, 'Villa')).toBe('What needs attention in Villa?');
    const labels = (path: string) => starterPrompts(routeOfPath(path)!, { activeProjects: 8, aiReady: true }).map(({ label }) => label);
    expect(labels('/my-work/tasks')).not.toEqual(labels('/library'));
  });
});
