# Secure P2P Web Chat

> A fully serverless, end-to-end encrypted, local-first web chat application.

*(Replace this with a screenshot of your running application)*

This application provides a secure and private text communication channel directly between two browsers, with no server or intermediary involved in the message exchange. All session data, including cryptographic keys and chat history, is stored in a password-encrypted file on the user's local machine.

## Table of Contents

- [📜 Overview](#-overview)
- [✨ Core Features](#-core-features)
- [🚀 Tech Stack](#-tech-stack)
- [🛠️ Setup and Installation](#️-setup-and-installation)
- [📖 How to Use](#-how-to-use)
  - [Starting a New Chat](#starting-a-new-chat-first-time)
  - [Saving a Secure Session](#saving-a-secure-session)
  - [Loading and Reconnecting](#loading-and-reconnecting)
- [🔐 Security Model](#-security-model)
- [🏛️ Architecture Overview](#️-architecture-overview)
- [🔮 Future Improvements](#-future-improvements)
- [📄 License](#-license)

## 📜 Overview

The philosophy of this project is to create a communication tool that maximizes user privacy and control. By eliminating the central server, we eliminate the single point of failure and data collection. Every piece of information belongs to and is managed by the user.

- **Serverless:** The Flask backend only serves the initial HTML, CSS, and JavaScript files. It has no knowledge of users, sessions, or messages. All communication is peer-to-peer (P2P).
- **Local-First:** The entire application state is loaded from and saved to a local file on your computer. There is no cloud storage. If you lose the file, the session is gone.
- **End-to-End Encrypted:** Messages are encrypted in the sender's browser and decrypted only in the recipient's browser using a shared secret derived from an Elliptic-Curve Diffie-Hellman (ECDH) key exchange.

## ✨ Core Features

- **Peer-to-Peer Communication:** Utilizes the **WebRTC** API to create a direct data channel between two users, bypassing the need for a server to relay messages.
- **End-to-End Encryption (E2EE):** All messages sent over the data channel are encrypted using **AES-GCM** via the browser's native **Web Crypto API**.
- **Secure Session Persistence:** The entire session, including private keys and chat history, is encrypted with a user-provided password (**PBKDF2 + AES-GCM**) before being saved to a local file.
- **Reconnect Capability:** Sessions can be loaded and reconnected, restoring the secure context without needing to re-establish trust.
- **Dark/Light Mode:** A sleek, modern UI with a persistent theme toggle.
- **Internationalization (i18n):** The entire UI is translated and supports multiple languages (English and Spanish included).
- **Local Chat Clearing:** Users can clear their local copy of the chat history at any time without affecting their peer.

## 🚀 Tech Stack

- **Backend:**
  - **Flask:** A lightweight Python web framework used only to serve the static frontend.
  - **Flask-Babel:** Handles the internationalization (i18n) of the UI text.
- **Frontend:**
  - **Vanilla JavaScript (ES6+):** All client-side logic is written in modern, dependency-free JavaScript.
  - **WebRTC API:** For establishing the peer-to-peer data connection.
  - **Web Crypto API:** For all cryptographic operations, including key generation, key derivation, and message encryption/decryption.
  - **HTML5 & CSS3:** For the structure and design of the user interface.
- **Tooling:**
  - **PyBabel:** For extracting and compiling translation strings.

## 🛠️ Setup and Installation

1.  **Clone the Repository**
    ```bash
    git clone <your-repo-url>
    cd flask-secure-chat
    ```

2.  **Create a Virtual Environment** (Recommended)
    ```bash
    python -m venv venv
    source venv/bin/activate  # On Windows, use `venv\Scripts\activate`
    ```

3.  **Install Dependencies**
    ```bash
    pip install -r requirements.txt
    ```

4.  **Set Up Translations**
    This step is only necessary if you modify or add translatable text in the templates.
    ```bash
    # 1. Extract new text into a template file
    pybabel extract -F babel.cfg -o messages.pot .

    # 2. Update the language files with the new text
    pybabel update -i messages.pot -d translations -l en
    pybabel update -i messages.pot -d translations -l es

    # 3. Edit the .po files in translations/*/LC_MESSAGES/ to add translations

    # 4. Compile the translations for the app to use
    pybabel compile -d translations
    ```

5.  **Run the Application**
    ```bash
    flask run
    ```
    The application will be available at `http://127.0.0.1:5000`.

## 📖 How to Use

To test locally, open the application in two separate browser windows (e.g., a normal window and an incognito window).

### Starting a New Chat (First Time)

This process involves a manual exchange of connection information, known as "signaling."

1.  **User A (Initiator):**
    - Clicks the "Connect" icon (🔗).
    - Clicks the **"Generate & Copy Offer"** button. An alert confirms the offer text has been copied to the clipboard.
    - Sends this text to User B through a secure external channel (e.g., Signal, another E2EE messenger).

2.  **User B (Receiver):**
    - Clicks the "Connect" icon.
    - Pastes the offer text from User A into the large text box.
    - Clicks the **"Process Offer / Answer"** button. An alert confirms the answer has been generated and copied.
    - Sends this new text back to User A.

3.  **User A (Finalizing):**
    - Pastes the answer text from User B into the same text box.
    - Clicks the **"Process Offer / Answer"** button.

The connection will be established, the modal will close, and the status indicator will turn `connected`. You can now chat securely.

### Saving a Secure Session

1.  Click the "Save Session" icon (💾).
2.  You will be prompted to enter a **password**. This password encrypts your session file.
3.  The browser will save a `.json` file. This file is fully encrypted and safe to store.

### Loading and Reconnecting

1.  Click the "Load Session" icon (⬆️) and select your saved session file.
2.  You will be prompted for the password you used to encrypt it.
3.  If the password is correct, your chat history will be restored, and the secure context (shared secret) with your peer will be re-established.
4.  To reconnect the P2P link, simply perform the "Starting a New Chat" steps again. The process is much faster as it reuses your existing cryptographic identity.

## 🔐 Security Model

-   **Data in Transit:** All communication over the WebRTC data channel is encrypted by default using **DTLS** (Datagram Transport Layer Security), which is similar to the TLS that powers HTTPS. The certificate fingerprints exchanged during the signaling phase prevent Man-in-the-Middle (MITM) attacks.
-   **Data at Rest:** The session file is encrypted using **AES-256-GCM**. The encryption key is derived from your password using **PBKDF2** with a random salt, making it highly resistant to brute-force attacks.
-   **The Weakest Link:** The security of the initial connection depends on the security of the channel used to exchange the offer/answer. **It is critical to use a trusted, secure channel for this initial signaling process.**

## 🏛️ Architecture Overview

-   **Flask Backend:** Acts as a simple static file server. It has no application logic related to the chat itself.
-   **Client-Side Application (`main.js`):** This is the heart of the application. It manages:
    - UI state and DOM manipulation.
    - WebRTC connection setup and data channel management.
    - All cryptographic operations via the Web Crypto API.
    - Session saving/loading and file encryption/decryption.
-   **Session File:** The encrypted JSON file contains the `salt`, `iv` (Initialization Vector), and `ciphertext`. The decrypted content includes the chat history, the user's private key, and the peer's public key.

## 🔮 Future Improvements

-   **Automated Signaling:** Implement an optional, minimal WebSocket server that can act as a signaling server. This would automate the offer/answer exchange, allowing users to connect via a "room code" instead of manual copy-pasting.
-   **Double Ratchet Algorithm:** For perfect forward secrecy, replace the session-based encryption with an implementation of the Signal Protocol's Double Ratchet algorithm.
-   **Contact Management:** A way to securely save and manage trusted peers' public keys.
-   **File Transfers:** Extend the WebRTC data channel to support secure, peer-to-peer file transfers.

## 📄 License

This project is licensed under the MIT License. See the `LICENSE` file for details.