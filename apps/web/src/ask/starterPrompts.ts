import { helpPageOf, type WorkspaceRoute } from '../routes';

export interface StarterPrompt {
  label: string;
  /** What is sent, when it is not the words on the button. */
  query?: string;
}

const count = (n: number) => (n === 1 ? '1 active Project' : `${n} active Projects`);

/** What fits the open page. The first of a pair is for the AI service, the second is answered without it, from Help. */
const BY_PAGE: Record<string, Array<[string, string]>> = {
  projects: [['Which Projects changed this week?', 'How do I create a Project?'], ['Which files are still in progress?', 'How do I archive a Project?']],
  work_space: [['Which files here are still in progress?', 'How do I change many files at once?'], ['What changed in this Project this week?', 'How do I add a Stage from Files?']],
  workspace: [['Which of my files are not in a Project?', 'How do I convert my files to a Project?'], ['What did I work on this week?', 'How do I pin what I use often?']],
  tasks: [['Which of my Tasks are overdue?', 'How do I finish a Task?'], ['What should I do first today?', 'How do I change several Tasks at once?']],
  schedule: [['What is on my schedule this week?', 'How do I plan an Event or a Reminder?'], ['When am I free tomorrow?', 'How do I change a repeating Event?']],
  meetings: [['What was decided in the last Meeting?', 'How do I turn a line of the Minutes into a Task?'], ['Which Meetings have no minutes yet?', 'How do I name someone in the Minutes?']],
  boards: [['Which Boards did I open last?', 'How do I work on a Board?'], ['What is on my Boards about materials?', 'How do I arrange Boards in my own order?']],
  library: [['Which standards are in the Library?', 'How do I add a file to the Library?'], ['Find a template in the Library', 'How do I copy a Library file to a Project?']],
  chat: [['What did I miss in Chat?', 'How do I reply to a message?'], ['Which messages mention me?', 'How do I send a file in Chat?']],
  people: [['Who works on which Project?', 'How do I invite people?'], ['Who is on leave this week?', 'How do roles give access to Projects?']],
  contacts: [['Which consultants do we work with?', 'How do I call or write to a Contact?'], ['Who is the client of each Project?', 'How do I search and sort a list?']]
};
const ANYWHERE: Array<[string, string]> = [['What is due this week?', 'How do I create a Project?'], ['What changed since yesterday?', 'How do I find my way around?']];

/** Four ways to begin. They follow the open page and the number of active Projects. Each one gets a real answer. */
export function starterPrompts(route: WorkspaceRoute, { activeProjects, projectName, aiReady }: { activeProjects: number; projectName?: string; aiReady: boolean }): StarterPrompt[] {
  const about = route.view === 'project' && projectName ? `What needs attention in ${projectName}?` : activeProjects ? `What needs attention in my ${count(activeProjects)}?` : 'What needs attention?';
  const page = helpPageOf(route);
  return [
    { label: about, query: 'What needs attention?' },
    { label: 'Brief me on the days ahead', query: 'Brief me' },
    ...(BY_PAGE[page] ?? ANYWHERE).map(([ask, how]) => ({ label: aiReady ? ask : how }))
  ];
}
