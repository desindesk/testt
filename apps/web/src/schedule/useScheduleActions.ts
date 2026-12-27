import { useMemo, useRef } from 'react';
import { whomChoices, type ScheduleItemActions } from '@cwos/ui';
import { webApiClient } from '../api/client';

/** Connects the Event and Meeting commands to the server. Every change is followed by a fresh read, never by a guess. */
export function useScheduleActions({ refresh, projectId, openReference }: {
  refresh: () => Promise<void>;
  /** Set inside a Project, whose own deleted items are then listed. */
  projectId: string | null;
  openReference: ScheduleItemActions['openReference'];
}): ScheduleItemActions {
  const latest = useRef({ refresh, openReference });
  latest.current = { refresh, openReference };
  return useMemo(() => {
    const then = async <T,>(work: Promise<T>): Promise<T> => {
      const result = await work;
      await latest.current.refresh();
      return result;
    };
    const api = webApiClient;
    return {
      create: (input) => then(api.createScheduleItem({ ...input })).then((r) => r.item),
      update: async (id, patch) => { await then(api.updateScheduleItem(id, { ...patch })); },
      loadDetails: async (id) => {
        const [details, files] = await Promise.all([api.getScheduleItem(id), api.listItemAttachments(id)]);
        return { reminders: details.reminders, attachments: files.attachments };
      },
      findConflicts: async (input) => (await api.findScheduleConflicts(input)).busyMembershipIds,
      previewSend: (id, scope) => api.previewScheduleSend(id, scope),
      send: async (id, scope) => { await then(api.sendScheduleInvitations(id, scope)); },
      rsvp: async (id, status, scope) => { await then(api.updateScheduleRsvp(id, status, scope)); },
      cancel: async (id, scope) => { await then(api.cancelScheduleItem(id, scope)); },
      trash: async (id, scope) => { await then(api.trashScheduleItem(id, scope)); },
      listDeleted: async () => (await api.listDeletedScheduleItems(projectId)).items,
      restore: async (id) => { await then(api.restoreScheduleItem(id)); },
      convertToMeeting: async (id) => { await then(api.convertEventToMeeting(id)); },
      undoConvert: async (id) => { await then(api.undoConvertToMeeting(id)); },
      markReviewed: async (id) => { await then(api.markScheduleItemReviewed(id)); },
      takeOver: async (id) => { await then(api.takeOverOrganiser(id)); },
      loadPeople: async (id) => (await api.listSchedulePeople(id)).members,
      loadWhom: async (id) => { const { members, teams } = await api.listSchedulePeople(id); return whomChoices(members, teams); },
      addReminder: async (id, reminder) => { await then(api.addScheduleReminder(id, reminder)); },
      removeReminder: async (id, reminderId) => { await then(api.removeScheduleReminder(id, reminderId)); },
      findReferences: async (id, query, withEvents) => (await api.findItemReferences(id, query, withEvents)).items,
      attach: async (id, inclusionId) => { await then(api.addItemAttachment(id, inclusionId)); },
      detach: async (id, attachmentId) => { await then(api.removeItemAttachment(id, attachmentId)); },
      openReference: (target) => latest.current.openReference(target)
    };
  }, [projectId]);
}
