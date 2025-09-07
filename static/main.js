document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements (Unchanged)
    const clearChatBtn = document.getElementById('clear-chat-btn');
    const messagesArea = document.getElementById('messages-area');
    const messageInput = document.getElementById('message-input');
    const sendBtn = document.getElementById('send-btn');
    const fileLoader = document.getElementById('file-loader');
    const loadSessionBtn = document.getElementById('load-session-btn');
    const saveSessionBtn = document.getElementById('save-session-btn');
    const connectionModal = document.getElementById('connection-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const createOfferBtn = document.getElementById('create-offer-btn');
    const sdpExchangeBox = document.getElementById('sdp-exchange-box');
    const processSdpBtn = document.getElementById('process-sdp-btn');
    const connectionStatus = document.getElementById('connection-status');
    const connectBtn = document.getElementById('connect-btn');

    // State (Unchanged)
    let peerConnection;
    let dataChannel;
    const iceServers = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
    let chatSession = {
        chatHistory: [],
        crypto: { ownKeyPair: null, peerPublicKey: null, sharedSecret: null }
    };

    // --- Utility Functions (Unchanged) ---
    function arrayBufferToBase64(buffer) { let binary = ''; const bytes = new Uint8Array(buffer); const len = bytes.byteLength; for (let i = 0; i < len; i++) { binary += String.fromCharCode(bytes[i]); } return window.btoa(binary); }
    function base64ToArrayBuffer(base64) { const binary_string = window.atob(base64); const len = binary_string.length; const bytes = new Uint8Array(len); for (let i = 0; i < len; i++) { bytes[i] = binary_string.charCodeAt(i); } return bytes.buffer; }
    
    // --- Cryptography Logic (Unchanged) ---
    async function deriveKeyFromPassword(password, salt) { const iterations = 100000; const keyMaterial = await window.crypto.subtle.importKey("raw", new TextEncoder().encode(password), { name: "PBKDF2" }, false, ["deriveKey"]); return await window.crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: iterations, hash: "SHA-256", }, keyMaterial, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]); }
    async function generateCryptoKeys() { return await window.crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]); }
    async function deriveSharedSecret(privateKey, peerPublicKey) { return await window.crypto.subtle.deriveKey({ name: "ECDH", public: peerPublicKey }, privateKey, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]); }
    async function encryptMessage(plaintext) { if (!chatSession.crypto.sharedSecret) { alert('Cannot send message: Secure connection not established.'); return null; } const iv = window.crypto.getRandomValues(new Uint8Array(12)); const encodedText = new TextEncoder().encode(plaintext); const ciphertext = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, chatSession.crypto.sharedSecret, encodedText); const buffer = new Uint8Array(iv.length + ciphertext.byteLength); buffer.set(iv, 0); buffer.set(new Uint8Array(ciphertext), iv.length); return btoa(String.fromCharCode.apply(null, buffer)); }
    async function decryptMessage(payloadB64) { if (!chatSession.crypto.sharedSecret) { console.error('Cannot decrypt: Shared secret is missing.'); return '<< DECRYPTION FAILED >>'; } try { const buffer = Uint8Array.from(atob(payloadB64), c => c.charCodeAt(0)); const iv = buffer.slice(0, 12); const ciphertext = buffer.slice(12); const decrypted = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, chatSession.crypto.sharedSecret, ciphertext); return new TextDecoder().decode(decrypted); } catch (error) { console.error('Decryption failed:', error); return '<< DECRYPTION FAILED >>'; } }

    // --- WebRTC Logic (Unchanged) ---
    function waitForIceGathering(pc) { return new Promise(resolve => { if (pc.iceGatheringState === 'complete') { resolve(); } else { const checkState = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', checkState); resolve(); } }; pc.addEventListener('icegatheringstatechange', checkState); } }); }
    function createPeerConnection() { peerConnection = new RTCPeerConnection(iceServers); peerConnection.onicecandidate = event => { if (!event.candidate) { console.log('All ICE candidates have been gathered.'); } }; peerConnection.ondatachannel = event => { dataChannel = event.channel; setupDataChannelEvents(); }; peerConnection.onconnectionstatechange = () => { console.log('Connection state change:', peerConnection.connectionState); updateConnectionStatus(peerConnection.connectionState); if (peerConnection.connectionState === 'connected') { connectionModal.style.display = 'none'; } }; }
    function setupDataChannelEvents() { dataChannel.onopen = () => console.log("Data channel OPEN"); dataChannel.onclose = () => console.log("Data channel CLOSED"); dataChannel.onmessage = async (event) => { const decryptedText = await decryptMessage(event.data); displayMessage(decryptedText, 'received'); }; }
    async function createOffer() {
        createPeerConnection();
        dataChannel = peerConnection.createDataChannel("chat");
        setupDataChannelEvents();
        sdpExchangeBox.value = '... generating offer, please wait ...';
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);
        await waitForIceGathering(peerConnection);
        
        const offerPayload = peerConnection.localDescription.toJSON();
        offerPayload.publicKey = await window.crypto.subtle.exportKey("jwk", chatSession.crypto.ownKeyPair.publicKey);
        const offerString = JSON.stringify(offerPayload);
        sdpExchangeBox.value = offerString;
        
        // **NEW: Auto-copy to clipboard**
        try {
            await navigator.clipboard.writeText(offerString);
            alert("Offer generated and copied to clipboard!");
        } catch (err) {
            console.error('Failed to copy offer to clipboard: ', err);
            alert("Offer generated. Please copy it manually from the text box.");
        }
    }
    async function handleOfferAndCreateAnswer(offerPayload) {
        createPeerConnection();
        const peerPublicKey = await window.crypto.subtle.importKey("jwk", offerPayload.publicKey, { name: "ECDH", namedCurve: "P-256" }, true, []);
        chatSession.crypto.peerPublicKey = peerPublicKey;
        chatSession.crypto.sharedSecret = await deriveSharedSecret(chatSession.crypto.ownKeyPair.privateKey, peerPublicKey);
        console.log("Shared secret derived from offer!");

        await peerConnection.setRemoteDescription(new RTCSessionDescription(offerPayload));
        sdpExchangeBox.value = '... generating answer, please wait ...';
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        await waitForIceGathering(peerConnection);

        const answerPayload = peerConnection.localDescription.toJSON();
        answerPayload.publicKey = await window.crypto.subtle.exportKey("jwk", chatSession.crypto.ownKeyPair.publicKey);
        const answerString = JSON.stringify(answerPayload);
        sdpExchangeBox.value = answerString;

        // **NEW: Auto-copy to clipboard**
        try {
            await navigator.clipboard.writeText(answerString);
            alert("Answer generated and copied to clipboard!");
        } catch (err) {
            console.error('Failed to copy answer to clipboard: ', err);
            alert("Answer generated. Please copy it manually from the text box.");
        }
    }
    async function handleAnswer(answerPayload) { if (!peerConnection) { console.error("PeerConnection doesn't exist."); return; } const peerPublicKey = await window.crypto.subtle.importKey("jwk", answerPayload.publicKey, { name: "ECDH", namedCurve: "P-256" }, true, []); chatSession.crypto.peerPublicKey = peerPublicKey; chatSession.crypto.sharedSecret = await deriveSharedSecret(chatSession.crypto.ownKeyPair.privateKey, peerPublicKey); console.log("Shared secret derived from answer!"); await peerConnection.setRemoteDescription(new RTCSessionDescription(answerPayload)); console.log('Remote description (answer) set successfully.'); }

    // --- UI & Session Management (saveSession function is fixed) ---
    function updateConnectionStatus(status) { connectionStatus.textContent = `Status: ${status}`; connectionStatus.className = `status-${status}`; }
    function displayMessage(text, type, timestamp = new Date().toLocaleTimeString()) { const messageDiv = document.createElement('div'); messageDiv.classList.add('message', type); const bubble = document.createElement('div'); bubble.classList.add('bubble'); bubble.textContent = text; const meta = document.createElement('div'); meta.classList.add('meta'); meta.textContent = timestamp; messageDiv.appendChild(bubble); messageDiv.appendChild(meta); messagesArea.appendChild(messageDiv); messagesArea.scrollTop = messagesArea.scrollHeight; }
    function displaySystemMessage(text) { const messageDiv = document.createElement('div'); messageDiv.classList.add('message', 'received'); const bubble = document.createElement('div'); bubble.classList.add('bubble'); bubble.style.backgroundColor = 'var(--background-tertiary)'; bubble.style.fontStyle = 'italic'; bubble.textContent = text; const meta = document.createElement('div'); meta.classList.add('meta'); meta.textContent = 'System'; messageDiv.appendChild(bubble); messageDiv.appendChild(meta); messagesArea.appendChild(messageDiv); messagesArea.scrollTop = messagesArea.scrollHeight; }
    // NEW: Function to clear the chat history locally
    function clearChatHistory() {
        if (confirm(translations.confirm_clear_chat)) {
            messagesArea.innerHTML = ''; // Clear the UI
            chatSession.chatHistory = []; // Clear the state
            displaySystemMessage(translations.chat_cleared);
        }
    }
    async function sendMessage() { const messageText = messageInput.value.trim(); if (messageText === '' || !dataChannel || dataChannel.readyState !== 'open') return; displayMessage(messageText, 'sent'); const encryptedPayload = await encryptMessage(messageText); if (encryptedPayload) { dataChannel.send(encryptedPayload); } messageInput.value = ''; messageInput.focus(); }
    async function loadSession(event) { const file = event.target.files[0]; if (!file) return; const reader = new FileReader(); reader.onload = async (e) => { const password = prompt("Enter the password for this session file:"); if (!password) { alert("Password is required to decrypt the session."); return; } try { const encryptedFile = JSON.parse(e.target.result); const salt = base64ToArrayBuffer(encryptedFile.salt); const iv = base64ToArrayBuffer(encryptedFile.iv); const ciphertext = base64ToArrayBuffer(encryptedFile.ciphertext); const key = await deriveKeyFromPassword(password, salt); const decryptedContent = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, ciphertext); const sessionData = JSON.parse(new TextDecoder().decode(decryptedContent)); const ownPrivateKey = await window.crypto.subtle.importKey("jwk", sessionData.crypto.ownKeyPair.privateKey, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]); const ownPublicKey = await window.crypto.subtle.importKey("jwk", sessionData.crypto.ownKeyPair.publicKey, { name: "ECDH", namedCurve: "P-256" }, true, []); chatSession.crypto.ownKeyPair = { privateKey: ownPrivateKey, publicKey: ownPublicKey }; chatSession.chatHistory = sessionData.chatHistory; messagesArea.innerHTML = ''; chatSession.chatHistory.forEach(msg => displayMessage(msg.text, msg.type, msg.timestamp)); if (sessionData.crypto.peerPublicKey) { const peerPublicKey = await window.crypto.subtle.importKey("jwk", sessionData.crypto.peerPublicKey, { name: "ECDH", namedCurve: "P-256" }, true, []); chatSession.crypto.peerPublicKey = peerPublicKey; chatSession.crypto.sharedSecret = await deriveSharedSecret(ownPrivateKey, peerPublicKey); console.log("Shared secret re-established from session file."); displaySystemMessage("Session loaded. Secure context restored. Click the 'Connect' icon to re-establish the P2P link with your peer."); } else { displaySystemMessage("Session loaded. This is a solo session. Click 'Connect' to invite a peer."); } } catch (error) { console.error("Failed to load or decrypt session file:", error); alert('Error: Decryption failed. The password may be incorrect or the file is corrupted.'); } }; reader.readAsText(file); fileLoader.value = ''; }

    async function saveSession() {
        if (!chatSession.crypto.ownKeyPair) { alert('Cannot save: Please start a session first.'); return; }
        const password = prompt("Enter a password to encrypt your session file:", "my-secret-password");
        if (!password) { alert("Save cancelled. A password is required."); return; }

        try {
            // **CRITICAL FIX: Changed from an invalid CSS selector to a valid JavaScript filter**
            chatSession.chatHistory = Array.from(messagesArea.querySelectorAll('.message'))
                .filter(msgEl => {
                    const meta = msgEl.querySelector('.meta');
                    return meta && meta.textContent !== 'System';
                })
                .map(msgEl => ({
                    text: msgEl.querySelector('.bubble').textContent,
                    type: msgEl.classList.contains('sent') ? 'sent' : 'received',
                    timestamp: msgEl.querySelector('.meta').textContent,
                }));

            const exportedPrivateKey = await window.crypto.subtle.exportKey("jwk", chatSession.crypto.ownKeyPair.privateKey);
            const exportedPublicKey = await window.crypto.subtle.exportKey("jwk", chatSession.crypto.ownKeyPair.publicKey);
            
            const sessionData = {
                chatHistory: chatSession.chatHistory,
                crypto: { ownKeyPair: { privateKey: exportedPrivateKey, publicKey: exportedPublicKey } }
            };

            if (chatSession.crypto.peerPublicKey) {
                const exportedPeerKey = await window.crypto.subtle.exportKey("jwk", chatSession.crypto.peerPublicKey);
                sessionData.crypto.peerPublicKey = exportedPeerKey;
            }

            const plaintext = JSON.stringify(sessionData);
            const salt = window.crypto.getRandomValues(new Uint8Array(16));
            const key = await deriveKeyFromPassword(password, salt);
            const iv = window.crypto.getRandomValues(new Uint8Array(12));
            const ciphertext = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, new TextEncoder().encode(plaintext));
            const dataToSave = { salt: arrayBufferToBase64(salt), iv: arrayBufferToBase64(iv), ciphertext: arrayBufferToBase64(ciphertext) };

            const sessionBlob = new Blob([JSON.stringify(dataToSave, null, 2)], { type: 'application/json' });
            const downloadUrl = URL.createObjectURL(sessionBlob);
            const a = document.createElement('a'); a.href = downloadUrl; a.download = `secure-chat-session-${new Date().toISOString().slice(0,10)}.json`;
            document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(downloadUrl);

        } catch (error) {
            console.error("Failed to encrypt and save session:", error);
            alert("An unexpected error occurred while saving the session.");
        }
    }

    
    
    // --- Event Listeners (Unchanged) ---
    // Add the new event listener for the clear button
    clearChatBtn.addEventListener('click', clearChatHistory);
    sendBtn.addEventListener('click', sendMessage);
    messageInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
    loadSessionBtn.addEventListener('click', () => fileLoader.click());
    fileLoader.addEventListener('change', loadSession);
    saveSessionBtn.addEventListener('click', saveSession);
    connectBtn.addEventListener('click', async () => { if (!chatSession.crypto.ownKeyPair) { chatSession.crypto.ownKeyPair = await generateCryptoKeys(); displaySystemMessage('New cryptographic identity generated. Click the "Connect" icon again to start an invitation.'); } else { connectionModal.style.display = 'block'; } });
    closeModalBtn.addEventListener('click', () => connectionModal.style.display = 'none');
    createOfferBtn.addEventListener('click', createOffer);
    processSdpBtn.addEventListener('click', async () => { try { const payload = JSON.parse(sdpExchangeBox.value); if (payload.type === 'offer') { await handleOfferAndCreateAnswer(payload); } else if (payload.type === 'answer') { await handleAnswer(payload); } else { alert('Invalid data format in text box.'); } } catch (e) { alert('Could not parse the data. Is it valid JSON?'); console.error('SDP Processing Error:', e); } });
});