import { NextResponse } from 'next/server';

export async function GET() {
  const script = `// ==UserScript==
// @name         AI Mediator Bridge
// @namespace    http://tampermonkey.net/
// @version      0.2
// @description  Bridges the AI Mediator app with ChatGPT for deep personality analysis
// @author       AI Mediator
// @match        https://ais-dev-k24ldgdehaqoko3or33knj-261113001405.europe-west2.run.app/*
// @match        https://ais-pre-k24ldgdehaqoko3or33knj-261113001405.europe-west2.run.app/*
// @match        https://chatgpt.com/*
// @grant        GM_openInTab
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        GM_deleteValue
// @grant        window.close
// @grant        window.focus
// @run-at       document-idle
// ==/UserScript==

(function() {
    'use strict';

    const APP_DOMAINS = [
        'ais-dev-k24ldgdehaqoko3or33knj-261113001405.europe-west2.run.app',
        'ais-pre-k24ldgdehaqoko3or33knj-261113001405.europe-west2.run.app'
    ];

    console.log('[Mediator Bridge] Active on:', window.location.hostname);

    if (APP_DOMAINS.includes(window.location.hostname)) {
        // APP SIDE LOGIC
        let heartbeatInterval;
        
        const sendHeartbeat = () => {
            window.postMessage({ 
                type: 'EXT_STATUS_RESPONSE', 
                active: true,
                isWorking: GM_getValue('mediator_is_working', false),
                currentTask: GM_getValue('mediator_current_task', 'Idle')
            }, '*');
        };

        window.addEventListener('message', (event) => {
            if (event.data.type === 'REQUEST_EXT_STATUS') {
                sendHeartbeat();
            }
            
            if (event.data.type === 'TRIGGER_CHATGPT_IMPORT') {
                console.log('[Mediator Bridge] Triggering ChatGPT Import...');
                GM_setValue('mediator_prompt', event.data.prompt);
                GM_setValue('mediator_status', 'pending');
                GM_setValue('mediator_is_working', true);
                GM_setValue('mediator_current_task', 'Importing Personality Profile');
                GM_openInTab('https://chatgpt.com/?mediator_mode=true', { active: true, insert: true, setParent: true });
            }

            if (event.data.type === 'TRIGGER_CHATGPT_QUERY') {
                console.log('[Mediator Bridge] Triggering ChatGPT Query...');
                GM_setValue('mediator_prompt', event.data.prompt);
                GM_setValue('mediator_query_id', event.data.queryId);
                GM_setValue('mediator_is_working', true);
                GM_setValue('mediator_current_task', 'Consulting ChatGPT Context');
                GM_openInTab('https://chatgpt.com/?mediator_mode=true&query_id=' + event.data.queryId, { active: false, insert: true, setParent: true });
            }
        });

        GM_addValueChangeListener('mediator_result', (key, oldVal, newVal) => {
            if (newVal) {
                console.log('[Mediator Bridge] Received result from ChatGPT');
                window.postMessage({ 
                    type: 'CHATGPT_IMPORT_RESULT', 
                    result: newVal,
                    queryId: GM_getValue('mediator_query_id', null)
                }, '*');
                GM_deleteValue('mediator_result');
                GM_deleteValue('mediator_query_id');
                GM_setValue('mediator_is_working', false);
                GM_setValue('mediator_current_task', 'Idle');
            }
        });

        heartbeatInterval = setInterval(sendHeartbeat, 2000);
    } else if (window.location.hostname === 'chatgpt.com') {
        // CHATGPT SIDE LOGIC
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('mediator_mode') === 'true') {
            console.log('[Mediator Bridge] Running in Mediator Mode...');
            GM_setValue('mediator_is_working', true);
            
            const runFlow = async () => {
                const prompt = GM_getValue('mediator_prompt');
                if (!prompt) return;

                // Wait for input field
                let input;
                for(let i=0; i<20; i++) {
                    input = document.querySelector('#prompt-textarea');
                    if (input) break;
                    await new Promise(r => setTimeout(r, 500));
                }

                if (input) {
                    console.log('[Mediator Bridge] Injecting prompt...');
                    input.innerHTML = '<p>' + prompt + '</p>';
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                    
                    await new Promise(r => setTimeout(r, 500));
                    const sendBtn = document.querySelector('[data-testid="send-button"]');
                    if (sendBtn) sendBtn.click();

                    // Wait for response
                    console.log('[Mediator Bridge] Waiting for response...');
                    let lastText = "";
                    let stableCount = 0;
                    
                    const checkFinished = setInterval(() => {
                        const articles = document.querySelectorAll('article');
                        const lastArticle = articles[articles.length - 1];
                        if (!lastArticle) return;
                        
                        const currentText = lastArticle.innerText;
                        const isGenerating = !!document.querySelector('button[aria-label="Stop generating"]');
                        
                        if (!isGenerating && currentText === lastText && currentText.length > 10) {
                            stableCount++;
                            if (stableCount > 3) {
                                clearInterval(checkFinished);
                                console.log('[Mediator Bridge] Response complete. Encoding and Scraping...');
                                // Use btoa with encodeURIComponent to handle UTF-8 characters safely
                                const encodedResult = btoa(unescape(encodeURIComponent(currentText)));
                                GM_setValue('mediator_result', encodedResult);
                                GM_deleteValue('mediator_prompt');
                                GM_setValue('mediator_is_working', false);
                                setTimeout(() => window.close(), 2000);
                            }
                        } else {
                            lastText = currentText;
                            stableCount = 0;
                        }
                    }, 2000);
                }
            };

            runFlow();
        }
    }
})();`;

  return new NextResponse(script, {
    headers: {
      'Content-Type': 'application/javascript',
      'Content-Disposition': 'inline; filename="mediator-bridge.user.js"',
    },
  });
}
