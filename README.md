# pelicanscanner

> A lightweight, AI-powered browser assistant that solves on-screen questions in seconds through a clean chatbox interface—powered by the Gemini API and Tampermonkey.

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-Required-00485B?style=flat-square&logo=tampermonkey&logoColor=white)
![Gemini API](https://img.shields.io/badge/Powered%20by-Gemini%20API-4285F4?style=flat-square&logo=googlegemini&logoColor=white)
![Version](https://img.shields.io/badge/Version-1.2.0-success?style=flat-square)

---

## Features

* **Dual Gemini API Architecture:** Uses two separate Gemini API keys for faster and more reliable results—one dedicated to **image scanning and OCR**, and the other focused on **generating and double-checking answers**.
* **Instant Canvas OCR & Auto-Solve:** Automatically captures on-screen images via HTML5 Canvas, extracts text using Gemini OCR, and delivers accurate answers as soon as you click ready.
* **Customizable Chatbox UI:** Personalize your workspace by changing the interface theme colors or uploading your own custom background image.

---

## Prerequisites

Before installing, make sure you have:
1. A Chromium-based browser (Chrome, Edge, Brave, etc.) with the **[Tampermonkey](https://www.tampermonkey.net/)** extension installed.
2. **Two valid Google Gemini API keys** (available via [Google AI Studio](https://aistudio.google.com/)).

---

## Installation

1. **Download the Script:** Open `pelicanscanner-v1.2.0.txt` from the `main` branch of this repository and copy its contents (or download the raw file).
2. **Open Tampermonkey:** Click the Tampermonkey icon in your browser toolbar and open the **Dashboard**.
3. **Import the Script:** Go to the **Utilities** tab, import/upload the `.txt` file (or paste the code into a new userscript), and click **Save**.
4. **Configure Your API Keys:** Open your target web page, launch the PelicanScanner chatbox, and enter your two Gemini API keys when prompted.

---

## Credits

* **Original Creator:** [ndglol](https://github.com/ndglol) — for developing the initial source code and core concept.
* **Current Maintainer:** [kiendzbodoi](https://github.com/kiendzbodoi) — for ongoing fixes, updates, and maintenance.
