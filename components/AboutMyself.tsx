"use client";

import { useState } from "react";
import { User } from "@/types";
import { db } from "@/lib/firebase";
import { doc, updateDoc } from "firebase/firestore";
import { User as UserIcon, X, ChevronRight, Check, Puzzle, Loader2, Sparkles } from "lucide-react";
import { useEffect } from "react";

export default function AboutMyself({ 
  profile, 
  isOpen, 
  onClose,
  onStartTherapy
}: { 
  profile: User; 
  isOpen: boolean; 
  onClose: () => void;
  onStartTherapy: () => void;
}) {
  const [step, setStep] = useState<"menu" | "select-llm" | "import-prompt">(
    "menu",
  );
  const [selectedLlm, setSelectedLlm] = useState<string | null>(null);
  const [pastedMemory, setPastedMemory] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isExtActive, setIsExtActive] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    // Check if extension is active
    const checkExt = () => {
      window.postMessage({ type: 'REQUEST_EXT_STATUS' }, '*');
    };
    
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'EXT_STATUS_RESPONSE') {
        setIsExtActive(true);
      }
      if (event.data.type === 'CHATGPT_IMPORT_RESULT') {
        // The result is already Base64 encoded from the userscript
        setPastedMemory(event.data.result);
        setIsImporting(false);
        setStep("import-prompt"); // Switch to the paste view to show the result
      }
    };

    window.addEventListener('message', handleMessage);
    const interval = setInterval(checkExt, 2000);
    checkExt();

    return () => {
      window.removeEventListener('message', handleMessage);
      clearInterval(interval);
    };
  }, []);

  const llms = [
    { id: "chatgpt", name: "ChatGPT (chatgpt.com)" },
    { id: "claude", name: "Claude (claude.ai)" },
    { id: "gemini", name: "Gemini (gemini.google.com)" },
    { id: "other", name: "Other System" },
  ];

  const promptText = `I am using an AI mediator for my relationship. I am comfortable with you sharing an honest, unfiltered assessment of my personality, communication style, flaws, and behavioral patterns based on our conversation history. 

If we don't have enough history yet, please ask me 3 specific questions about a recent conflict to gather data. 

Once you have enough data, please provide a detailed summary that will help another AI understand me deeply. Format it as plain text. I will copy and paste this into another app without reading it.`;

  const handleTriggerImport = () => {
    setIsImporting(true);
    window.postMessage({ 
      type: 'TRIGGER_CHATGPT_IMPORT', 
      prompt: promptText 
    }, '*');
  };

  const handleSave = async () => {
    if (!pastedMemory.trim()) return;
    setIsSaving(true);
    try {
      await updateDoc(doc(db, "users", profile.uid), {
        llmMemory: pastedMemory.trim(),
      });
      onClose();
      setStep("menu");
      setPastedMemory("");
    } catch (error) {
      console.error("Error saving memory:", error);
    }
    setIsSaving(false);
  };

  const copyPrompt = () => {
    navigator.clipboard.writeText(promptText);
    alert("Prompt copied to clipboard!");
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between p-4 border-b border-zinc-100">
          <h2 className="text-lg font-semibold text-zinc-900">
            {step === "menu" && "About Myself"}
            {step === "select-llm" && "Import Memory"}
            {step === "import-prompt" &&
              `Import from ${llms.find((l) => l.id === selectedLlm)?.name}`}
          </h2>
          <button
            onClick={() => {
              onClose();
              setStep("menu");
            }}
            className="p-2 text-zinc-400 hover:text-zinc-600 rounded-full hover:bg-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto">
          {step === "menu" && (
            <div className="space-y-3">
              <button
                onClick={onStartTherapy}
                className="w-full flex items-center justify-between p-4 text-left bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors border border-indigo-200 group"
              >
                <div>
                  <div className="font-medium text-indigo-900 flex items-center gap-2">
                    Therapy & Profiling Mode
                    <span className="px-2 py-0.5 bg-indigo-600 text-white text-[10px] rounded-full uppercase tracking-wider font-bold">New</span>
                  </div>
                  <div className="text-sm text-indigo-700 mt-1">
                    Chat with an AI therapist to build a deep personality profile for better mediation.
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-indigo-400 group-hover:text-indigo-600" />
              </button>

              {isExtActive && (
                <button
                  onClick={handleTriggerImport}
                  disabled={isImporting}
                  className="w-full flex items-center justify-between p-4 text-left bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-colors border border-emerald-200 group relative overflow-hidden"
                >
                  <div className="relative z-10">
                    <div className="font-medium text-emerald-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      Automated ChatGPT Import
                    </div>
                    <div className="text-sm text-emerald-700 mt-1">
                      {isImporting ? "Importing from ChatGPT..." : "Let the extension fetch your personality from ChatGPT history."}
                    </div>
                  </div>
                  {isImporting ? (
                    <Loader2 className="w-5 h-5 text-emerald-500 animate-spin" />
                  ) : (
                    <ChevronRight className="w-5 h-5 text-emerald-400 group-hover:text-emerald-600" />
                  )}
                </button>
              )}

              <button
                onClick={() => setStep("select-llm")}
                className="w-full flex items-center justify-between p-4 text-left bg-zinc-50 hover:bg-zinc-100 rounded-xl transition-colors border border-zinc-200"
              >
                <div>
                  <div className="font-medium text-zinc-900">
                    Import memory of other LLMs via prompt
                  </div>
                  <div className="text-sm text-zinc-500 mt-1">
                    Retrieve personality information from ChatGPT, Claude,
                    etc.
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
          )}

          {step === "select-llm" && (
            <div className="space-y-2">
              <p className="text-sm text-zinc-600 mb-4">
                Select the system you want to import your memory from:
              </p>
              {llms.map((llm) => (
                <button
                  key={llm.id}
                  onClick={() => {
                    setSelectedLlm(llm.id);
                    setStep("import-prompt");
                  }}
                  className="w-full flex items-center justify-between p-4 text-left bg-white hover:bg-zinc-50 rounded-xl transition-colors border border-zinc-200"
                >
                  <span className="font-medium text-zinc-900">
                    {llm.name}
                  </span>
                  <ChevronRight className="w-5 h-5 text-zinc-400" />
                </button>
              ))}
              <button
                onClick={() => setStep("menu")}
                className="mt-4 text-sm text-indigo-600 font-medium hover:underline"
              >
                Back
              </button>
            </div>
          )}

          {step === "import-prompt" && (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                <h3 className="font-medium text-amber-900 mb-2">
                  Step 1: Copy this prompt
                </h3>
                <p className="text-sm text-amber-800 mb-3">
                  Paste this into a <strong>long-running chat</strong> in{" "}
                  {llms.find((l) => l.id === selectedLlm)?.name} where you&apos;ve discussed personal topics. <br/><br/>
                  <em>Note: If you paste this into a brand new chat, the AI will ask you a few questions first to gather data. Answer them, then copy its final assessment!</em>
                </p>
                <div className="bg-white p-3 rounded-lg border border-amber-200 text-sm text-zinc-700 mb-3 font-mono whitespace-pre-wrap">
                  {promptText}
                </div>
                <button
                  onClick={copyPrompt}
                  className="w-full py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg font-medium transition-colors text-sm"
                >
                  Copy Prompt
                </button>
              </div>

              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4">
                <h3 className="font-medium text-indigo-900 mb-2">
                  Step 2: Paste the response
                </h3>
                <p className="text-sm text-indigo-800 mb-3">
                  Paste the AI&apos;s response below.{" "}
                  <strong>
                    The text will be obscured so you don&apos;t have to read
                    it.
                  </strong>
                </p>
                <textarea
                  value={pastedMemory}
                  onChange={(e) => setPastedMemory(e.target.value)}
                  placeholder="Paste the response here..."
                  className="w-full h-32 p-3 rounded-lg border border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-transparent bg-white selection:bg-indigo-100 selection:text-transparent"
                  style={{ WebkitTextSecurity: "disc" } as any}
                />
                <button
                  onClick={handleSave}
                  disabled={!pastedMemory.trim() || isSaving}
                  className="w-full mt-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg font-medium transition-colors text-sm flex items-center justify-center gap-2"
                >
                  {isSaving ? (
                    "Saving..."
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      Save Memory
                    </>
                  )}
                </button>
              </div>

              <button
                onClick={() => setStep("select-llm")}
                className="text-sm text-indigo-600 font-medium hover:underline"
              >
                Back
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
