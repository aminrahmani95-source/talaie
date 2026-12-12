import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileText } from 'lucide-react';
import type { Project, Ticket, User } from '../../types';
import { collectReferralLetters } from '../../utils/referralLetters';
import { ReferralLettersList } from '../common/ReferralLettersList';
import { TicketCenter } from './TicketCenter';
import { TabBar } from '../ui/TabBar';

type View = 'letters' | 'tickets';

/**
 * «تیکت‌ها و نامه‌ها»: همه‌ی تیکت‌ها و همه‌ی نامه‌های ارجاع به کارفرما در یک‌جا، پروژه‌به‌پروژه.
 * هر نامه همان‌طور که صادر شد باز و PDF می‌شود؛ با «پروژه» صفحه‌ی همان پروژه باز می‌شود.
 */
export const TicketsLettersHub: React.FC<{
  projects: Project[];
  tickets: Ticket[];
  users: User[];
  currentUser: User | null;
  readOnly?: boolean;
  onUpdateTicket: (t: Ticket) => void;
  onOpenProject: (p: Project) => void;
  onStartService?: (projectId: string) => void;
  onNavigateTab?: (tab: any) => void;
}> = ({ projects, tickets, users, currentUser, readOnly, onUpdateTicket, onOpenProject, onStartService, onNavigateTab }) => {
  const [view, setView] = useState<View>('letters');
  const letters = useMemo(() => collectReferralLetters(projects, tickets), [projects, tickets]);
  const openTickets = tickets.filter((t) => t.status === 'OPEN').length;

  return (
    <div className="space-y-3">
      <TabBar<View>
        ariaLabel="تیکت‌ها و نامه‌ها"
        value={view}
        onChange={setView}
        items={[
          { id: 'letters', label: 'نامه‌های ارجاع به کارفرما', icon: <FileText className="w-4 h-4" />, count: letters.length, tone: 'neutral' },
          { id: 'tickets', label: 'همه‌ی تیکت‌ها', icon: <AlertTriangle className="w-4 h-4" />, count: openTickets || undefined, tone: 'danger' },
        ]}
      />
      {view === 'letters' ? (
        <ReferralLettersList entries={letters} projects={projects} showProject onOpenProject={onOpenProject} />
      ) : (
        <TicketCenter
          embedded
          tickets={tickets}
          projects={projects}
          users={users}
          currentUser={currentUser || undefined}
          readOnly={readOnly}
          onUpdateTicket={onUpdateTicket}
          onStartService={onStartService}
          onNavigateTab={onNavigateTab}
        />
      )}
    </div>
  );
};

export default TicketsLettersHub;
