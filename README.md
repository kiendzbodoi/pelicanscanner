# pelicanscanner

> Tampermonkey userscript for scanning Edunext chat questions and sending answers through the Gemini API.

![Tampermonkey](https://img.shields.io/badge/Tampermonkey-Required-00485B?style=flat-square&logo=tampermonkey&logoColor=white)
![Gemini API](https://img.shields.io/badge/Powered%20by-Gemini%20API-4285F4?style=flat-square&logo=googlegemini&logoColor=white)
![Version](https://img.shields.io/badge/Version-1.1.0-success?style=flat-square)

---

## Features

* Scans Edunext chat questions from text, KaTeX, and Canvas-backed messages.
* Supports a pool of up to 12 Gemini API keys and rotates to another enabled key after authentication or quota errors.
* Can verify and revise an answer after Edunext responds with the known Canvas-plus-hint pattern.
* Includes a Debug Dashboard for checking question scanning, KaTeX extraction, Canvas access, ready controls, keys, and rebuttal detection. Enable **Settings → Debug mode** to show it.
* Customizes the EduNext page and PelicanScanner panel independently.
* Offers EduNext default, Dark Mode, and Custom themes with live color previews for page surfaces, sidebars, chat, inputs, buttons, and borders.
* Supports local or HTTPS background images, adjustable overlay and blur, and saved theme profiles with import/export.

## Appearance

Open **Settings → Theme Editor → EduNext Page** to switch themes or edit individual color groups. Custom themes also support background images and surface opacity. The popup scanner theme remains independently configurable under **Popup Scanner**. Resetting the page theme leaves the scanner settings intact.

Theme profiles are available from both appearance tabs. Saved profiles include the Popup Scanner and EduNext page settings. When exporting or importing from one tab, the editor asks whether to include the other part when that configuration is available. Older profile JSON files remain supported.

## Requirements

1. A Chromium-based browser such as Chrome or Edge, with the [Tampermonkey extension](https://www.tampermonkey.net/) installed.
2. At least one Gemini API key from [Google AI Studio](https://aistudio.google.com/). Additional keys are optional.
3. Access to an Edunext page on a supported domain, including `fsc-edunext.fpt.edu.vn`.

## Installation

1. Download [pelicanscanner.user.js](https://raw.githubusercontent.com/kiendzbodoi/pelicanscanner/main/pelicanscanner.user.js). (If you already install Tampermonkey properly, it should be installed itself and you can skip step 2)
2. Open the Tampermonkey Dashboard and install the downloaded userscript (or paste its contents into a new userscript).
3. Open the Edunext page, open PelicanScanner’s **Gemini API** panel, and add at least one key.
4. To use diagnostics, open **Settings → Debug mode**, enable it, and save. The **Debug** button will appear on the main panel.

## Credits

* **Original Creator:** [ndglol](https://github.com/ndglol) — initial source code and core concept.
* **Current Maintainer:** [kiendzbodoi](https://github.com/kiendzbodoi) — ongoing fixes and maintenance.
