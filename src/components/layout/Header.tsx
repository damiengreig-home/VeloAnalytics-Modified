import React from 'react';
import { 
  Activity, 
  Zap, 
  Upload, 
  Sun, 
  Moon, 
  BookOpen, 
  LayoutList, 
  Table, 
  Settings, 
  ChevronRight,
  History as HistoryIcon,
  RefreshCw,
  Loader2,
  PlusCircle
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { PAGES } from '../../lib/navigation';
import type { AppPage } from '../../lib/navigation';

interface HeaderProps {
  estimatedCp: number | null;
  cp: number;
  autoUpdateCP: boolean;
  showUploadView: boolean;
  setShowUploadView: (show: boolean) => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  setShowAboutModal: (show: boolean) => void;
  areAllPanelsCollapsed: boolean;
  toggleAllPanels: (collapsed: boolean) => void;
  setShowSettings: (show: boolean) => void;
  page: AppPage;
  onNavigate: (page: AppPage) => void;
  canTogglePanels: boolean;
  onSyncGarminClick?: () => void;
  isGarminSyncing?: boolean;
  onQuickLogClick?: () => void;
  onCoachClick: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  estimatedCp,
  cp,
  autoUpdateCP,
  showUploadView,
  setShowUploadView,
  theme,
  setTheme,
  setShowAboutModal,
  areAllPanelsCollapsed,
  toggleAllPanels,
  setShowSettings,
  page,
  onNavigate,
  canTogglePanels,
  onSyncGarminClick,
  isGarminSyncing,
  onQuickLogClick,
  onCoachClick
}) => {
  return (
    <header className="border-b border-app-border bg-app-bg/50 backdrop-blur-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-6">
          {/* Title Row */}
          <div className="flex items-center justify-start gap-2 sm:gap-3">
            <div className="w-7 h-7 sm:w-8 sm:h-8 bg-orange-500 rounded-lg flex items-center justify-center shadow-lg shadow-orange-500/20 shrink-0">
              <Activity className="w-4 h-4 sm:w-5 sm:h-5 text-black" />
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight">
              VELO<span className="text-orange-500">ANALYTICS</span> <span className="text-app-muted text-xs sm:text-sm">MODIFIED</span>
            </h1>
          </div>
          
          {/* Controls Row */}
          <div className="flex flex-wrap items-center justify-between md:justify-end gap-2 sm:gap-4 md:gap-6">
            {/* Group 1: Data & Performance */}
            <div className="flex items-center gap-1 sm:gap-2 bg-app-card/50 border border-app-border p-1 rounded-full shadow-sm">
              <div 
                className="flex items-center gap-1 sm:gap-2 px-2 py-1 rounded-full hover:bg-app-card transition-colors"
                title="Current reference critical power (watts); edit on Athlete page"
              >
                <Zap className="w-3 h-3 sm:w-4 sm:h-4 text-orange-400" />
                <input 
                  id="header-cp" name="criticalPower" aria-label="Current reference critical power (watts)"
                  type="number" 
                  value={cp || ''} 
                  placeholder="250"
                  readOnly
                  onClick={() => onNavigate('athlete')}
                  className="bg-transparent w-9 sm:w-12 text-[10px] sm:text-xs font-bold focus:outline-none text-orange-400"
                />
                <span className="text-[8px] sm:text-[10px] text-app-muted uppercase tracking-widest font-bold">W</span>
              </div>
              
              <div className="w-[1px] h-3 bg-app-border" />

              <button 
                onClick={() => setShowUploadView(!showUploadView)}
                className={cn(
                  "p-1.5 sm:p-2 sm:px-3.5 rounded-full transition-all flex items-center gap-1.5",
                  showUploadView ? "bg-orange-500 text-black shadow-lg shadow-orange-500/20" : "text-app-muted hover:text-orange-500 hover:bg-orange-500/5"
                )}
                aria-label={showUploadView ? "Close upload" : "Upload activities"} title={showUploadView ? "Cancel" : "Upload"}
              >
                <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline text-[10px] uppercase font-bold tracking-widest whitespace-nowrap">{showUploadView ? 'Cancel' : 'Upload'}</span>
              </button>

              {onQuickLogClick && (
                <button
                  onClick={onQuickLogClick}
                  className="p-1.5 sm:p-2 sm:px-3 rounded-full transition-all flex items-center gap-1.5 text-app-muted hover:text-amber-400 hover:bg-amber-400/10 cursor-pointer"
                  aria-label="Quick Log" title="Quick-Log Strength or Multisport Workout"
                >
                  <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="hidden xl:inline text-[10px] uppercase font-bold tracking-widest whitespace-nowrap">Quick Log</span>
                </button>
              )}

              {onSyncGarminClick && (
                <button 
                  onClick={onSyncGarminClick}
                  className={cn(
                    "p-1.5 sm:p-2 sm:px-3 rounded-full transition-all flex items-center gap-1.5 cursor-pointer",
                    isGarminSyncing 
                      ? "bg-orange-500/20 text-orange-400 border border-orange-500/30" 
                      : "text-app-muted hover:text-orange-500 hover:bg-orange-500/5"
                  )}
                  aria-label="Sync Garmin Connect" title="Sync Garmin Connect"
                >
                  {isGarminSyncing ? (
                    <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin text-orange-500" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  )}
                  <span className="hidden lg:inline text-[10px] uppercase font-bold tracking-widest">
                    Garmin
                  </span>
                </button>
              )}

            </div>
            
            {/* Group 2: View & Settings */}
            <div className="flex items-center gap-1 bg-app-card/50 border border-app-border p-1 rounded-full shadow-sm">
              <button 
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-1.5 sm:p-2 hover:bg-app-card rounded-full transition-colors text-app-muted hover:text-orange-500"
                aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} title="Theme"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5 sm:w-5 sm:h-5" /> : <Moon className="w-3.5 h-3.5 sm:w-5 sm:h-5" />}
              </button>
              
              <button 
                disabled={!canTogglePanels}
                aria-label={areAllPanelsCollapsed ? 'Expand all sections on this page' : 'Collapse all sections on this page'}
                onClick={() => toggleAllPanels(areAllPanelsCollapsed)}
                className="p-1.5 sm:p-2 hover:bg-app-card rounded-full transition-colors text-app-muted hover:text-orange-500"
                title="Expand or collapse this page"
              >
                {areAllPanelsCollapsed ? <LayoutList className="w-3.5 h-3.5 sm:w-5 sm:h-5" /> : <Table className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-orange-500" />}
              </button>


              <button type="button" onClick={onCoachClick} className="px-3 py-2 rounded-full text-orange-500 font-bold text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500" aria-label="Open Velo Coach">Velo Coach</button>
              <button 
                onClick={() => setShowSettings(true)}
                className="p-1.5 sm:p-2 hover:bg-app-card rounded-full transition-colors text-app-muted hover:text-orange-500"
                aria-label="Settings" title="Settings"
              >
                <Settings className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
              </button>
              
              <button 
                onClick={() => setShowAboutModal(true)}
                className="p-1.5 sm:p-2 hover:bg-app-card rounded-full transition-colors text-app-muted hover:text-orange-500"
                title="Help"
                aria-label="Help"
              >
                <BookOpen className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>
        </div>
        <nav aria-label="Primary navigation" className="mt-3 flex gap-1 bg-app-bg/50 p-1 rounded-full border border-app-border overflow-x-auto">
          {PAGES.map(item => (
            <button key={item.id} type="button" aria-current={page === item.id ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
              className={cn("whitespace-nowrap px-3 sm:px-5 py-2.5 rounded-full text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500", page === item.id ? "bg-orange-500 text-black shadow-lg shadow-orange-500/20" : "text-app-muted hover:text-app-text")}>
              {item.label}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
};
