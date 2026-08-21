'use client';

import * as React from 'react';
import { ThemeProvider } from 'next-themes';
import { SessionProvider, useSession } from 'next-auth/react';

export interface AnalystOption {
  id: string;
  name: string;
  title: string | null;
  role: string;
  avatarColor: string | null;
  status: string;
  teams: string[];
}

interface CurrentAnalystContextValue {
  analysts: AnalystOption[];
  current: AnalystOption | null;
  /** Always true — sessions load synchronously from cookie */
  ready: boolean;
  teamId: string | null;
  setTeamId: (id: string | null) => void;
}

const CurrentAnalystContext = React.createContext<CurrentAnalystContextValue | null>(null);

const TEAM_KEY = 'viewbook.teamId';

function AnalystContextBridge({
  analysts,
  children,
}: {
  analysts: AnalystOption[];
  children: React.ReactNode;
}) {
  const { data: session, status } = useSession();
  const [teamId, setTeamIdState] = React.useState<string | null>(null);

  React.useEffect(() => {
    const stored = window.localStorage.getItem(TEAM_KEY);
    setTeamIdState(stored && stored !== 'ALL' ? stored : null);
  }, []);

  const setTeamId = React.useCallback((id: string | null) => {
    setTeamIdState(id);
    window.localStorage.setItem(TEAM_KEY, id ?? 'ALL');
  }, []);

  const sessionId = (session?.user as any)?.id as string | undefined;
  const current = React.useMemo(
    () => analysts.find((a) => a.id === sessionId) ?? null,
    [analysts, sessionId],
  );

  const value = React.useMemo<CurrentAnalystContextValue>(
    () => ({
      analysts,
      current,
      ready: status !== 'loading',
      teamId,
      setTeamId,
    }),
    [analysts, current, status, teamId, setTeamId],
  );

  return (
    <CurrentAnalystContext.Provider value={value}>{children}</CurrentAnalystContext.Provider>
  );
}

export function AppProviders({
  analysts,
  children,
}: {
  analysts: AnalystOption[];
  children: React.ReactNode;
}) {
  return (
    <SessionProvider>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
        <AnalystContextBridge analysts={analysts}>{children}</AnalystContextBridge>
      </ThemeProvider>
    </SessionProvider>
  );
}

export function useCurrentAnalyst() {
  const ctx = React.useContext(CurrentAnalystContext);
  if (!ctx) throw new Error('useCurrentAnalyst must be used inside AppProviders');
  return ctx;
}
