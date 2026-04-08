'use client';

import { useState, useEffect } from 'react';
import { Terminal, Play, Loader2, X } from 'lucide-react';

export default function ChatGPTDebugger({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState(`// Find the input box
const input = document.querySelector('#prompt-textarea') || document.querySelector('div[contenteditable="true"]');
return {
  found: !!input,
  tagName: input?.tagName,
  id: input?.id,
  className: input?.className
};`);
  const [result, setResult] = useState<string>('');
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'CHATGPT_EVAL_RESULT') {
        setIsRunning(false);
        if (event.data.success) {
          setResult(event.data.result);
        } else {
          setResult(`Error: ${event.data.error}\n\nStack:\n${event.data.errorStack}`);
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const runCode = () => {
    setIsRunning(true);
    setResult('Running in ChatGPT tab...');
    const msg = {
      type: 'TRIGGER_CHATGPT_EVAL',
      code,
      queryId: 'debug-' + Date.now()
    };
    window.postMessage(msg, '*');
    if (window.parent !== window) {
      window.parent.postMessage(msg, '*');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col h-[80vh] border border-zinc-700">
        <div className="flex items-center justify-between p-4 border-b border-zinc-800 bg-zinc-950">
          <h2 className="text-lg font-mono text-emerald-400 flex items-center gap-2">
            <Terminal className="w-5 h-5" />
            ChatGPT Remote Debugger
          </h2>
          <button onClick={onClose} className="p-2 text-zinc-400 hover:text-white rounded-full hover:bg-zinc-800">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="flex-1 flex flex-col p-4 gap-4 overflow-hidden">
          <div className="flex flex-col gap-2 h-1/2">
            <label className="text-xs font-mono text-zinc-400 uppercase tracking-wider">JavaScript to inject (runs in ChatGPT tab)</label>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="flex-1 bg-zinc-950 text-zinc-100 font-mono text-sm p-4 rounded-xl border border-zinc-800 focus:outline-none focus:border-emerald-500 resize-none"
              spellCheck={false}
            />
            <div className="flex justify-end">
              <button
                onClick={runCode}
                disabled={isRunning}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-medium transition-colors text-sm"
              >
                {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Execute Remote Code
              </button>
            </div>
          </div>
          
          <div className="flex flex-col gap-2 h-1/2">
            <label className="text-xs font-mono text-zinc-400 uppercase tracking-wider">Evaluation Result</label>
            <div className="flex-1 bg-black text-emerald-400 font-mono text-sm p-4 rounded-xl border border-zinc-800 overflow-auto whitespace-pre-wrap">
              {result || '// No output yet'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
