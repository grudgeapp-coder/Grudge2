import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from 'react';
import { teamsAPI } from '../services/api';
import { Team } from '../types';
import { useAuth } from './AuthContext';

interface TeamContextType {
  teams: Team[];
  selectedTeam: Team | null;
  loading: boolean;
  selectTeam: (team: Team) => void;
  refreshTeams: () => Promise<void>;
  refreshSelectedTeam: () => Promise<void>;
}

const TeamContext = createContext<TeamContextType | undefined>(undefined);

export function TeamProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState(false);
  const fetchAttempted = useRef(false);

  useEffect(() => {
    // Only fetch teams when authentication is confirmed and auth is not loading
    if (isAuthenticated && user && !authLoading) {
      // Small delay to ensure token is fully propagated
      const timer = setTimeout(() => {
        refreshTeams();
      }, 150);
      return () => clearTimeout(timer);
    } else if (!user && !authLoading) {
      setTeams([]);
      setSelectedTeam(null);
      fetchAttempted.current = false;
    }
  }, [user, isAuthenticated, authLoading]);

  const refreshTeams = useCallback(async (retryCount = 0) => {
    if (!user || !isAuthenticated) return;
    
    setLoading(true);
    try {
      const fetchedTeams = await teamsAPI.getAll();
      setTeams(fetchedTeams);
      fetchAttempted.current = true;
      
      // Auto-select first team if none selected
      if (fetchedTeams.length > 0 && !selectedTeam) {
        setSelectedTeam(fetchedTeams[0]);
      } else if (selectedTeam) {
        // Refresh selected team data
        const updatedSelected = fetchedTeams.find((t: Team) => t.team_id === selectedTeam.team_id);
        if (updatedSelected) {
          setSelectedTeam(updatedSelected);
        } else if (fetchedTeams.length > 0) {
          setSelectedTeam(fetchedTeams[0]);
        }
      }
    } catch (error: any) {
      console.error('Failed to fetch teams:', error);
      // Retry up to 3 times on auth errors with increasing delay
      if (error?.response?.status === 401 && retryCount < 3) {
        console.log(`Retrying team fetch (attempt ${retryCount + 1}/3)...`);
        setTimeout(() => {
          refreshTeams(retryCount + 1);
        }, 500 * (retryCount + 1));
        return;
      }
    } finally {
      setLoading(false);
    }
  }, [user, isAuthenticated, selectedTeam]);

  const refreshSelectedTeam = useCallback(async () => {
    if (!selectedTeam) return;
    
    try {
      const team = await teamsAPI.get(selectedTeam.team_id);
      setSelectedTeam(team);
      
      // Also update in teams array
      setTeams(prev => prev.map(t => t.team_id === team.team_id ? team : t));
    } catch (error) {
      console.error('Failed to refresh team:', error);
    }
  }, [selectedTeam]);

  const selectTeam = useCallback((team: Team) => {
    setSelectedTeam(team);
  }, []);

  return (
    <TeamContext.Provider value={{ teams, selectedTeam, loading, selectTeam, refreshTeams, refreshSelectedTeam }}>
      {children}
    </TeamContext.Provider>
  );
}

export function useTeam() {
  const context = useContext(TeamContext);
  if (!context) {
    throw new Error('useTeam must be used within a TeamProvider');
  }
  return context;
}
