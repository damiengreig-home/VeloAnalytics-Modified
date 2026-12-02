import React, { useEffect, useRef } from 'react';
import { Upload, Loader2, CheckCircle2, XCircle, Activity, X, Pause, Play, RefreshCw, PlusCircle, FolderOpen } from 'lucide-react';
import { cn } from '../../lib/utils';
import { FileStatus, ActivitySummary, CyclingDataPoint } from '../../types';
import { estimateCPWPrime } from '../../services/metrics';

interface UploadViewProps {
  showUploadView: boolean;
  setShowUploadView: (show: boolean) => void;
  isDragging: boolean;
  setIsDragging: (dragging: boolean) => void;
  handleFileUpload: (files: FileList | File[] | null) => void;
  uploadQueue: FileStatus[];
  setUploadQueue: React.Dispatch<React.SetStateAction<FileStatus[]>>;
  setSummary: (summary: ActivitySummary) => void;
  setData: (data: CyclingDataPoint[]) => void;
  setIsEditingName: (editing: boolean) => void;
  setEditedName: (name: string) => void;
  setOriginalFile: (file: File | null) => void;
  setCurrentActivityId: (id: string | null) => void;
  setCpWPrime: (res: any) => void;
  setEstimatedCp: (cp: number | null) => void;
  setActivePoint: (point: number | null) => void;
  setIsPointLocked: (locked: boolean) => void;
  selectionError: string | null;
  isLoadingActivity: boolean;
  loadFromHistory?: (id: string) => Promise<boolean>;
  onActivityActivated?: () => void;
  onUserSelectRide?: () => void;
  togglePauseResume?: () => void;
  isBatchPaused?: boolean;
  isProcessingBatch?: boolean;
  onOpenGarminSync?: () => void;
  onOpenQuickLog?: () => void;
}

export const UploadView: React.FC<UploadViewProps> = ({
  showUploadView,
  setShowUploadView,
  isDragging,
  setIsDragging,
  handleFileUpload,
  uploadQueue,
  setUploadQueue,
  setSummary,
  setData,
  setIsEditingName,
  setEditedName,
  setOriginalFile,
  setCurrentActivityId,
  setCpWPrime,
  setEstimatedCp,
  setActivePoint,
  setIsPointLocked,
  selectionError,
  isLoadingActivity,
  loadFromHistory,
  onActivityActivated,
  onUserSelectRide,
  togglePauseResume,
  isBatchPaused,
  isProcessingBatch,
  onOpenGarminSync,
  onOpenQuickLog
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!showUploadView) return;
    const dialog = dialogRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.focus();
    const handleKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setShowUploadView(false);
      }
      if (event.key !== 'Tab' || !dialog) return;
      const elements = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]):not([type="hidden"]), [href], [tabindex="0"]'))
        .filter(element => element.getClientRects().length > 0);
      const first = elements[0], last = elements[elements.length - 1];
      if (!first || !last) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog)) {
        event.preventDefault(); first.focus();
      }
    };
    dialog?.addEventListener('keydown', handleKeys);
    return () => {
      dialog?.removeEventListener('keydown', handleKeys);
      if (previous?.isConnected && (document.activeElement === document.body || dialog?.contains(document.activeElement))) previous.focus();
    };
  }, [showUploadView, setShowUploadView]);
  if (!showUploadView) return null;

  const mainBox = (
    <div 
      className={cn(
        "border-2 border-dashed rounded-3xl p-8 sm:p-14 flex flex-col items-center justify-center transition-all duration-300 relative w-full text-app-text",
        "max-w-2xl bg-app-card border-app-border shadow-2xl animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto",
        isDragging 
          ? "border-orange-500 bg-orange-500/15 dark:bg-orange-500/5 scale-[1.01]" 
          : "border-app-border/40"
      )}
      onDragOver={(e) => { 
        e.preventDefault(); 
        e.stopPropagation(); 
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDrop={(e) => { 
        e.preventDefault(); 
        e.stopPropagation(); 
        setIsDragging(false); 
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          handleFileUpload(e.dataTransfer.files); 
        }
      }}
    >
      <button 
          onClick={() => setShowUploadView(false)}
          className="absolute top-5 right-5 p-2 rounded-full hover:bg-app-bg text-app-muted hover:text-app-text transition-colors cursor-pointer"
          type="button" aria-label="Close upload queue" title="Close queue"
        >
          <X className="w-5 h-5" />
        </button>
      <div className="w-20 h-20 bg-app-bg border border-app-border rounded-full flex items-center justify-center mb-6 shadow-sm">
        <Upload className="w-10 h-10 text-orange-500" />
      </div>
      <h2 id="upload-dialog-title" className="text-2xl font-bold tracking-tight text-app-text mb-2">Drop your activity files</h2>
      <p className="text-app-muted mb-8 max-w-md text-center text-sm">
        Support for Garmin <span className="text-app-text font-semibold">.fit</span>, <span className="text-app-text font-semibold">.csv</span>, and <span className="text-app-text font-semibold">.zip</span> archives.
      </p>
      {selectionError && <p role="alert" className="text-sm text-red-500 mb-3">{selectionError}</p>}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        <button type="button" onClick={() => inputRef.current?.click()} className="px-6 py-3 min-w-[172px] rounded-full border border-app-border bg-app-card hover:bg-black/5 dark:hover:bg-white/5 hover:border-orange-500/30 text-app-text text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm whitespace-nowrap active:scale-95">
          <FolderOpen className="w-3.5 h-3.5 text-orange-500 shrink-0" />
          <span>Select Files</span>
        </button>
          <input ref={inputRef} id="upload-files" name="activityFiles" aria-label="Select activity files"
            type="file" 
            className="hidden" 
            accept=".fit,.csv,.zip" 
            multiple 
            onClick={(e) => { (e.target as HTMLInputElement).value = ''; }}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleFileUpload(e.target.files);
              }
              e.target.value = '';
            }} 
          />
        {onOpenGarminSync && (
          <button
            type="button"
            onClick={onOpenGarminSync}
            className="px-6 py-3 min-w-[172px] rounded-full border border-app-border bg-app-card hover:bg-black/5 dark:hover:bg-white/5 hover:border-orange-500/30 text-app-text text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm whitespace-nowrap active:scale-95"
          >
            <RefreshCw className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <span>Sync Garmin</span>
          </button>
        )}
        {onOpenQuickLog && (
          <button
            type="button"
            onClick={onOpenQuickLog}
            className="px-6 py-3 min-w-[172px] rounded-full border border-app-border bg-app-card hover:bg-black/5 dark:hover:bg-white/5 hover:border-orange-500/30 text-app-text text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm whitespace-nowrap active:scale-95"
          >
            <PlusCircle className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <span>Quick Log</span>
          </button>
        )}
      </div>
      
      {uploadQueue.length > 0 && (
        <div className="mt-12 w-full max-w-2xl bg-app-card border border-app-border rounded-3xl overflow-hidden animate-in fade-in slide-in-from-top-4 duration-500">
          <div className="px-6 py-4 border-b border-app-border flex items-center justify-between bg-app-card/50">
            <div className="flex items-center gap-3">
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-app-muted">Processing Queue</h3>
              {isBatchPaused && (
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                  Paused for Active View
                </span>
              )}
              {isProcessingBatch && togglePauseResume && (
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePauseResume();
                  }}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest transition-all cursor-pointer shadow-sm",
                    isBatchPaused
                      ? "bg-orange-500 text-black shadow-orange-500/20 hover:bg-orange-400"
                      : "bg-app-card border border-app-border text-app-muted hover:text-app-text hover:border-orange-500/40"
                  )}
                >
                  {isBatchPaused ? (
                    <>
                      <Play className="w-2.5 h-2.5 fill-current" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="w-2.5 h-2.5 fill-current" />
                      Pause
                    </>
                  )}
                </button>
              )}
            </div>
            <button 
              onClick={() => setUploadQueue([])}
              className="text-[10px] font-bold uppercase tracking-widest text-app-muted/50 hover:text-app-muted transition-colors cursor-pointer"
            >
              Clear All
            </button>
          </div>
          <div className="max-h-[300px] overflow-y-auto divide-y divide-app-border/50">
            {uploadQueue.map((item) => (
              <div key={item.id} className="px-6 py-4 flex items-center gap-4 group">
                <div className="w-8 h-8 rounded-full bg-app-card flex items-center justify-center shrink-0">
                  {item.status === 'processing' ? (
                    <Loader2 className="w-4 h-4 text-orange-500 animate-spin" />
                  ) : item.status === 'completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                  ) : item.status === 'error' ? (
                    <XCircle className="w-4 h-4 text-red-500" />
                  ) : (
                    <Activity className="w-4 h-4 text-app-muted" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-medium truncate pr-4">{item.name}</span>
                    <span className="text-[10px] text-app-muted font-mono">{item.progress}%</span>
                  </div>
                  <div className="h-1 w-full bg-app-card rounded-full overflow-hidden">
                    <div 
                      className={cn(
                        "h-full transition-all duration-500",
                        item.status === 'error' ? "bg-red-500" : "bg-orange-500"
                      )}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                  {item.error && (
                    <p className="text-[10px] text-red-400 mt-1 uppercase tracking-widest">{item.error}</p>
                  )}
                </div>
                {item.status === 'completed' && (
                  <button type="button" disabled={isLoadingActivity} aria-label={`View ${item.name}`}
                    onClick={async () => {
                      if (item.historyId && loadFromHistory) {
                        if (!await loadFromHistory(item.historyId)) return;
                        setActivePoint(null);
                        setIsPointLocked(false);
                        setShowUploadView(false);
                      } else if (item.summary && item.data) {
                        onUserSelectRide?.();
                        setSummary(item.summary);
                        setData(item.data);
                        setIsEditingName(false);
                        setEditedName('');
                        setOriginalFile(item.file || null);
                        setCurrentActivityId(item.historyId || null);
                        const cpWPrimeResult = estimateCPWPrime(item.data);
                        setCpWPrime(cpWPrimeResult);
                        setEstimatedCp(cpWPrimeResult?.cp ? Math.round(cpWPrimeResult.cp) : null);
                        setActivePoint(null);
                        setIsPointLocked(false);
                        setShowUploadView(false);
                        onActivityActivated?.();
                      }
                    }}
                    className="ml-4 px-4 py-1.5 bg-orange-500/10 hover:bg-orange-500 text-orange-500 hover:text-black rounded-full text-[10px] font-bold uppercase tracking-widest border border-orange-500/20 transition-all shadow-lg hover:shadow-orange-500/20 cursor-pointer"
                  >
                    View
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="mt-12 flex gap-8 opacity-40">
        <div className="flex items-center gap-2"><Activity className="w-4 h-4" /> <span className="text-xs uppercase tracking-widest">FIT</span></div>
      </div>
    </div>
  );

  return (
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="upload-dialog-title" tabIndex={-1}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowUploadView(false);
        }}
      >
        {mainBox}
      </div>
  );
};
