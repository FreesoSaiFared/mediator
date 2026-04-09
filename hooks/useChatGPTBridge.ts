import { useState, useEffect, useCallback } from 'react';

export function useChatGPTBridge(onResult?: (queryId: string, result: string) => void) {
  const [isExtActive, setIsExtActive] = useState(false);
  const [isConsulting, setIsConsulting] = useState(false);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'EXT_STATUS_RESPONSE') {
        setIsExtActive(event.data.active);
      }
      if ((event.data.type === 'IMPORT_RESULT' || event.data.type === 'QUERY_RESULT') && event.data.queryId) {
        setIsConsulting(false);
        if (onResult) onResult(event.data.queryId, event.data.result);
      }
    };
    window.addEventListener('message', handleMessage);
    
    // Initial check
    window.postMessage({ type: 'REQUEST_EXT_STATUS' }, '*');

    return () => window.removeEventListener('message', handleMessage);
  }, [onResult]);

  const consult = useCallback((disputeTitle: string) => {
    if (!isExtActive) return;
    setIsConsulting(true);
    
    const queryId = Math.random().toString(36).substring(7);
    const prompt = `
      I am currently in a mediation about "${disputeTitle}". 
      Based on our long-term history and my personality, please give me your "brutally honest" perspective on this conflict. 
      What am I likely missing? What are my blind spots here? 
      Be direct and don't hold back.
    `;

    window.postMessage({ 
      type: 'TRIGGER_CHATGPT_QUERY', 
      prompt,
      queryId
    }, '*');

    // We don't handle the result here because the API route will pick up the logs
    // Wait, the userscript writes to Firestore, and then the API route reads from Firestore.
    // So the client just triggers it.
    // But how does the AI Mediator know when to respond?
    // In the previous version, handleChatGPTQueryResult triggered triggerAIResponse.
    // Now, maybe the client should wait for the log to appear and then call /api/mediate again?
    // Or the userscript can call the API route directly?
    // Let's stick to the current flow: Client triggers -> Userscript writes to Firestore -> Client detects new log -> Client calls /api/mediate.
    
    return queryId;
  }, [isExtActive]);

  return {
    isExtActive,
    isConsulting,
    setIsConsulting,
    consult
  };
}
