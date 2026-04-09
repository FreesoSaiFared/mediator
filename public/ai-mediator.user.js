// ==UserScript==
// @name         AI Mediator - ChatGPT Bridge (Robust + Debugger)
// @namespace    http://tampermonkey.net/
// @version      1.3
// @description  Bridges AI Mediator app with ChatGPT for deep context, includes remote eval debugger
// @author       AI Studio
// @match        https://chatgpt.com/*
// @match        https://*.run.app/*
// @match        http://localhost:3000/*
// @match        https://aistudio.google.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    const HOST = window.location.hostname;
    const IS_CHATGPT = HOST === 'chatgpt.com';
    const IS_AISTUDIO = HOST === 'aistudio.google.com';

    console.log(`[AI Mediator Bridge] Initialized on ${HOST} (Mode: ${IS_CHATGPT ? 'ChatGPT' : IS_AISTUDIO ? 'AI Studio Bridge' : 'App'})`);

    if (IS_CHATGPT) {
        // --- ChatGPT Side Logic ---
        
        setInterval(() => {
            const isWorking = !!document.querySelector('.result-streaming');
            GM_setValue('chatgpt_status', {
                active: true,
                isWorking,
                currentTask: isWorking ? 'Thinking...' : 'Idle',
                timestamp: Date.now()
            });
        }, 2000);

        GM_addValueChangeListener('chatgpt_command', async (name, old_value, new_value, remote) => {
            if (!remote || !new_value) return;
            const { type, prompt, queryId, timestamp } = new_value;
            if (Date.now() - timestamp > 30000) return;

            if (type === 'IMPORT' || type === 'QUERY') {
                try {
                    const result = await executeChatGPTTask(prompt);
                    GM_setValue('chatgpt_response', {
                        type: type === 'IMPORT' ? 'IMPORT_RESULT' : 'QUERY_RESULT',
                        result: btoa(unescape(encodeURIComponent(result))),
                        queryId,
                        timestamp: Date.now()
                    });
                } catch (err) {
                    console.error('[AI Mediator Bridge] Task failed:', err);
                    GM_setValue('chatgpt_response', {
                        type: 'ERROR',
                        error: err.toString(),
                        queryId,
                        timestamp: Date.now()
                    });
                }
            }
        });

        // Remote Eval Debugger
        GM_addValueChangeListener('chatgpt_eval', async (name, old_value, new_value, remote) => {
            if (!remote || !new_value) return;
            const { code, queryId, timestamp } = new_value;
            if (Date.now() - timestamp > 30000) return;
            
            console.log('[AI Mediator Bridge] Evaluating remote code:', code);
            try {
                const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
                const fn = new AsyncFunction(code);
                const result = await fn();
                
                let safeResult;
                try {
                    safeResult = JSON.stringify(result, null, 2);
                } catch (e) {
                    safeResult = String(result);
                }

                GM_setValue('chatgpt_eval_result', {
                    success: true,
                    result: safeResult,
                    queryId,
                    timestamp: Date.now()
                });
            } catch (err) {
                GM_setValue('chatgpt_eval_result', {
                    success: false,
                    error: err.toString(),
                    errorStack: err.stack,
                    queryId,
                    timestamp: Date.now()
                });
            }
        });

        async function executeChatGPTTask(prompt) {
            // More robust selectors
            let textarea = document.querySelector('#prompt-textarea') || 
                           document.querySelector('div[contenteditable="true"]') ||
                           document.querySelector('textarea');
                           
            if (!textarea) throw new Error('ChatGPT input not found');

            if (textarea.tagName.toLowerCase() === 'textarea') {
                textarea.value = prompt;
            } else {
                textarea.innerHTML = `<p>${prompt}</p>`;
            }
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
            
            let sendButton = document.querySelector('button[data-testid="send-button"]') ||
                             document.querySelector('button[aria-label="Send message"]');
                             
            if (sendButton) {
                setTimeout(() => sendButton.click(), 100);
            } else {
                textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            }

            return new Promise((resolve, reject) => {
                let attempts = 0;
                const checkResponse = () => {
                    attempts++;
                    const lastResponse = document.querySelector('.markdown.prose:last-child');
                    const isStreaming = document.querySelector('.result-streaming');
                    
                    if (lastResponse && !isStreaming) {
                        resolve(lastResponse.innerText);
                    } else if (attempts > 60) {
                        reject(new Error('ChatGPT response timeout'));
                    } else {
                        setTimeout(checkResponse, 1000);
                    }
                };
                setTimeout(checkResponse, 2000);
            });
        }

    } else if (IS_AISTUDIO) {
        // --- AI Studio Bridge Logic ---
        window.addEventListener('message', (event) => {
            if (!event.data || typeof event.data !== 'object') return;
            const { type } = event.data;
            if (['REQUEST_EXT_STATUS', 'TRIGGER_CHATGPT_IMPORT', 'TRIGGER_CHATGPT_QUERY', 'TRIGGER_CHATGPT_EVAL'].includes(type)) {
                handleAppMessage(event.data, (response) => {
                    if (event.source) event.source.postMessage(response, '*');
                });
            }
        });

        GM_addValueChangeListener('chatgpt_response', (name, old_value, new_value, remote) => {
            if (!remote || !new_value) return;
            document.querySelectorAll('iframe').forEach(iframe => iframe.contentWindow?.postMessage(new_value, '*'));
        });
        
        GM_addValueChangeListener('chatgpt_eval_result', (name, old_value, new_value, remote) => {
            if (!remote || !new_value) return;
            document.querySelectorAll('iframe').forEach(iframe => iframe.contentWindow?.postMessage({
                type: 'CHATGPT_EVAL_RESULT',
                ...new_value
            }, '*'));
        });

    } else {
        // --- App Side Logic ---
        window.addEventListener('message', (event) => {
            if (!event.data || typeof event.data !== 'object') return;
            if (event.source !== window) return;
            
            const { type } = event.data;
            if (['REQUEST_EXT_STATUS', 'TRIGGER_CHATGPT_IMPORT', 'TRIGGER_CHATGPT_QUERY', 'TRIGGER_CHATGPT_EVAL'].includes(type)) {
                handleAppMessage(event.data, (response) => {
                    window.postMessage(response, '*');
                });
            }
        });

        GM_addValueChangeListener('chatgpt_response', (name, old_value, new_value, remote) => {
            if (!remote || !new_value) return;
            window.postMessage(new_value, '*');
        });
        
        GM_addValueChangeListener('chatgpt_eval_result', (name, old_value, new_value, remote) => {
            if (!remote || !new_value) return;
            window.postMessage({
                type: 'CHATGPT_EVAL_RESULT',
                ...new_value
            }, '*');
        });
    }

    function handleAppMessage(data, sendResponse) {
        const { type, prompt, queryId, code } = data;

        if (type === 'REQUEST_EXT_STATUS') {
            const status = GM_getValue('chatgpt_status');
            if (status && (Date.now() - status.timestamp < 10000)) {
                sendResponse({
                    type: 'EXT_STATUS_RESPONSE',
                    active: status.active,
                    isWorking: status.isWorking,
                    currentTask: status.currentTask
                });
            }
        }

        if (type === 'TRIGGER_CHATGPT_IMPORT') {
            GM_setValue('chatgpt_command', { type: 'IMPORT', prompt, timestamp: Date.now() });
        }

        if (type === 'TRIGGER_CHATGPT_QUERY') {
            GM_setValue('chatgpt_command', { type: 'QUERY', prompt, queryId, timestamp: Date.now() });
        }
        
        if (type === 'TRIGGER_CHATGPT_EVAL') {
            GM_setValue('chatgpt_eval', { code, queryId, timestamp: Date.now() });
        }
    }
})();
