'use client';

import { useState, useEffect, useCallback } from 'react';
import { Settings, Power, History, Info, AlertTriangle, Loader2, ExternalLink, CheckCircle2, XCircle, Sparkles, Terminal } from 'lucide-react';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuGroup,
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import ChatGPTDebugger from './ChatGPTDebugger';

interface ChatGPTStatusProps {
  onOpenHistory: () => void;
}

export default function ChatGPTStatus({ onOpenHistory }: ChatGPTStatusProps) {
  const [isActive, setIsActive] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [currentTask, setCurrentTask] = useState('Idle');
  const [showConfirmDisable, setShowConfirmDisable] = useState(false);
  const [isDisabled, setIsDisabled] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [showDebugger, setShowDebugger] = useState(false);

  const broadcastMessage = useCallback((msg: any) => {
    window.postMessage(msg, '*');
    if (window.parent !== window) {
      window.parent.postMessage(msg, '*');
    }
  }, []);

  const runTest = useCallback(() => {
    setTestStatus('testing');
    
    // Open ChatGPT in a new tab
    window.open('https://chatgpt.com', '_blank');
    
    // Send test query via userscript
    broadcastMessage({ 
      type: 'TRIGGER_CHATGPT_QUERY', 
      prompt: 'Respond with exactly "TEST_OK" and nothing else.',
      queryId: 'test-connection'
    });

    // Timeout after 20 seconds
    setTimeout(() => {
      setTestStatus(prev => prev === 'testing' ? 'error' : prev);
    }, 20000);
  }, [broadcastMessage]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'EXT_STATUS_RESPONSE') {
        setIsActive(event.data.active && !isDisabled);
        setIsWorking(event.data.isWorking);
        setCurrentTask(event.data.currentTask || 'Idle');
      }

      if (event.data.type === 'CHATGPT_IMPORT_RESULT' && event.data.queryId === 'test-connection') {
        try {
          const result = decodeURIComponent(escape(atob(event.data.result)));
          if (result.includes('TEST_OK')) {
            setTestStatus('success');
          } else {
            setTestStatus('error');
          }
        } catch (e) {
          setTestStatus('error');
        }
      }
    };

    window.addEventListener('message', handleMessage);
    
    // Heartbeat to detect extension
    const interval = setInterval(() => {
      broadcastMessage({ type: 'REQUEST_EXT_STATUS' });
    }, 2000);

    return () => {
      window.removeEventListener('message', handleMessage);
      clearInterval(interval);
    };
  }, [isDisabled, broadcastMessage]);

  // Remove the null guard to ensure the header is always visible
  // if (!isActive && !isDisabled) return null;

  return (
    <>
      <div className="flex items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            className={`relative p-2 rounded-full transition-all duration-500 outline-none ${
              isWorking ? 'bg-emerald-100 animate-pulse' : 'bg-zinc-100 hover:bg-zinc-200'
            }`}
            title={isActive ? `ChatGPT Connection: ${currentTask}` : 'ChatGPT Extension Disconnected'}
          >
            <svg 
              viewBox="0 0 24 24" 
              className={`w-5 h-5 transition-colors ${isActive ? (isWorking ? 'text-emerald-600' : 'text-zinc-600') : 'text-zinc-400'}`}
              fill="currentColor"
            >
              <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5153-4.9066 6.0462 6.0462 0 0 0-3.9471-3.1358 6.0417 6.0417 0 0 0-5.1923.8356A6.0494 6.0494 0 0 0 7.4428.8356a6.0417 6.0417 0 0 0-5.1923-.8356A6.0462 6.0462 0 0 0 .5153 4.9066a5.9847 5.9847 0 0 0-.5153 4.9066 6.0462 6.0462 0 0 0 3.9471 3.1358 6.0417 6.0417 0 0 0 5.1923-.8356 6.0494 6.0494 0 0 0 5.1831 1.7789 6.0417 6.0417 0 0 0 5.1923.8356 6.0462 6.0462 0 0 0 3.9471-3.1358 5.9847 5.9847 0 0 0 .5153-4.9066zm-14.2343 9.3925a4.3563 4.3563 0 0 1-2.1728-.5739l.1246-.0728 3.3856-1.9373a.5665.5665 0 0 0 .2856-.4945v-4.7405l1.7141.9874a.0412.0412 0 0 1 .0206.0343v3.9834l3.458 1.997a.0441.0441 0 0 1 .0206.0385v.0001l-.0001.0001a4.3563 4.3563 0 0 1-6.8358.7787zm-4.6398-4.6732a4.3563 4.3563 0 0 1-.0206-2.2482l.1246.0728 3.3856 1.9373a.5665.5665 0 0 0 .5712 0l4.1012-2.3416v1.9748a.0412.0412 0 0 1-.0206.0343l-3.458 1.997a.0441.0441 0 0 1-.0412 0l-3.458-1.997a.0441.0441 0 0 1-.0206-.0385v-.0001l-.0001-.0001a4.3563 4.3563 0 0 1-1.1841-1.3914zm1.4975-9.1148a4.3563 4.3563 0 0 1 2.1522-1.6743l.1246.0728 3.3856 1.9373a.5665.5665 0 0 0 .2856.4945v4.7405l-1.7141-.9874a.0412.0412 0 0 1-.0206-.0343V6.0156l-3.458-1.997a.0441.0441 0 0 1-.0206-.0385v-.0001l-.0001-.0001a4.3563 4.3563 0 0 1-.7266-1.5451zm12.6435 2.5421l-3.3856-1.9373a.5665.5665 0 0 0-.5712 0L8.8899 8.2239V6.2491a.0412.0412 0 0 1 .0206-.0343l3.458-1.997a.0441.0441 0 0 1 .0412 0l3.458 1.997a.0441.0441 0 0 1 .0206.0385v.0001l.0001.0001a4.3563 4.3563 0 0 1 2.2514 2.2181l-.1246-.0728zm1.7141 11.0213a4.3563 4.3563 0 0 1-2.1522 1.6743l-.1246-.0728-3.3856-1.9373a.5665.5665 0 0 0-.2856-.4945v-4.7405l1.7141.9874a.0412.0412 0 0 1 .0206.0343v3.9834l3.458 1.997a.0441.0441 0 0 1 .0206.0385v.0001l.0001.0001a4.3563 4.3563 0 0 1 .7266 1.5451zm-1.025-12.9902a4.3563 4.3563 0 0 1 .0206 2.2482l-.1246-.0728-3.3856-1.9373a.5665.5665 0 0 0-.5712 0L7.8801 12.258V10.2832a.0412.0412 0 0 1 .0206-.0343l3.458-1.997a.0441.0441 0 0 1 .0412 0l3.458 1.997a.0441.0441 0 0 1 .0206.0385v.0001l.0001.0001a4.3563 4.3563 0 0 1 1.1841 1.3914z"/>
            </svg>
            {isWorking && (
              <span className="absolute top-0 right-0 w-2 h-2 bg-emerald-500 rounded-full border-2 border-white" />
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex flex-col">
                <span>ChatGPT Connection</span>
                <span className={`text-[10px] font-normal uppercase tracking-wider ${isActive ? 'text-emerald-600' : 'text-zinc-500'}`}>
                  {isActive ? (isWorking ? 'Active: ' + currentTask : 'Idle') : 'Disconnected'}
                </span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onOpenHistory} className="gap-2">
              <History className="w-4 h-4" />
              View Session History
            </DropdownMenuItem>
            <DropdownMenuItem onClick={runTest} className="gap-2">
              {testStatus === 'testing' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : testStatus === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : testStatus === 'error' ? (
                <XCircle className="w-4 h-4 text-red-500" />
              ) : (
                <ExternalLink className="w-4 h-4" />
              )}
              {testStatus === 'testing' ? 'Testing Connection...' : 
               testStatus === 'success' ? 'Connection Verified' :
               testStatus === 'error' ? 'Connection Failed' : 'Test ChatGPT Connect'}
            </DropdownMenuItem>
            <DropdownMenuItem className="gap-2">
              <Info className="w-4 h-4" />
              Connection Details
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem 
              onClick={() => setShowDebugger(true)}
              className="gap-2 text-emerald-600 focus:text-emerald-600 focus:bg-emerald-50"
            >
              <Terminal className="w-4 h-4" />
              Remote Debugger
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem 
              onClick={() => setShowConfirmDisable(true)}
              className="gap-2 text-red-600 focus:text-red-600 focus:bg-red-50"
            >
              <Power className="w-4 h-4" />
              Turn Off Background Activity
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {showDebugger && <ChatGPTDebugger onClose={() => setShowDebugger(false)} />}

      <AlertDialog open={showConfirmDisable} onOpenChange={setShowConfirmDisable}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Disable ChatGPT Context?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Turning off background activity will prevent the AI Mediator from consulting your ChatGPT history for deep context. This may result in less accurate and less empathetic mediation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                setIsDisabled(true);
                setIsActive(false);
                setShowConfirmDisable(false);
              }}
              className="bg-red-600 hover:bg-red-700"
            >
              Yes, Turn Off
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
