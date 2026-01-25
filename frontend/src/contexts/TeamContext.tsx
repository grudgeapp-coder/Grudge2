import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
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
  const { user } = useAuth();
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) {
      refreshTeams();
    } else {
      setTeams([]);
      setSelectedTeam(null);
    }
  }, [user]);

  const refreshTeams = async () => {
    if (!user) return;
    
    setLoading(true);
    try {
      const fetchedTeams = await teamsAPI.getAll();
      setTeams(fetchedTeams);
      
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
    } catch (error) {
      console.error('Failed to fetch teams:', error);
    } finally {
      setLoading(false);
    }
  };

  const refreshSelectedTeam = async () => {
    if (!selectedTeam) return;
    
    try {
      const team = await teamsAPI.get(selectedTeam.team_id);
      setSelectedTeam(team);
      
      // Also update in teams array
      setTeams(prev => prev.map(t => t.team_id === team.team_id ? team : t));
    } catch (error) {
      console.error('Failed to refresh team:', error);
    }
  };

  const selectTeam = (team: Team) => {
    setSelectedTeam(team);
  };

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
