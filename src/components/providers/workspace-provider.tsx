'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  getWorkspaceSnapshotAction,
  type WorkspaceSnapshot,
} from '@/actions/workspace';
import { logoutAction } from '@/actions/auth';

interface WorkspaceContextValue extends WorkspaceSnapshot {
  loading: boolean;
  refreshWorkspace: () => Promise<WorkspaceSnapshot>;
  signOut: () => Promise<void>;
}

const emptySnapshot: WorkspaceSnapshot = {
  authenticated: false,
  currentUser: null,
  currentPersonnel: null,
  demoAccounts: [],
  roles: [],
  permissions: [],
  organizations: [],
  departments: [],
  categories: [],
  itPersonnel: [],
  tickets: [],
  comments: [],
  attachments: [],
  activityLogs: [],
  assignments: [],
  notifications: [],
  systemSettings: [],
  allProfiles: [],
};

const WorkspaceContext = createContext<WorkspaceContextValue>({
  ...emptySnapshot,
  loading: true,
  refreshWorkspace: async () => emptySnapshot,
  signOut: async () => {},
});

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(emptySnapshot);
  const [loading, setLoading] = useState(true);

  const refreshWorkspace = useCallback(async () => {
    const fresh = await getWorkspaceSnapshotAction();
    setSnapshot(fresh);
    setLoading(false);
    return fresh;
  }, []);

  useEffect(() => {
    let ignore = false;
    async function load() {
      const fresh = await getWorkspaceSnapshotAction();
      if (!ignore) {
        setSnapshot(fresh);
        setLoading(false);
      }
    }
    void load();
    return () => {
      ignore = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    await logoutAction();
    await refreshWorkspace();
  }, [refreshWorkspace]);

  return (
    <WorkspaceContext.Provider
      value={{
        ...snapshot,
        loading,
        refreshWorkspace,
        signOut,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}


