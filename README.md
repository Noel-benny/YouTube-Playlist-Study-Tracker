# YouTube Playlist Study Tracker

A gamified, local-first learning dashboard that transforms any YouTube playlist into a daily Study Quest.

## The Magic: Playlist to Course in Seconds
The core feature of this project is instant course generation:
1. **Paste a YouTube Playlist URL** into the dashboard.
2. **Set your pace** (default is 2 videos per day, but you can choose any number).
3. **Boom!** The app automatically fetches the playlist, calculates exactly how many days it will take to complete, and builds a structured, day-by-day Study Quest.

## Additional Features
- **Deep Focus Timer:** Clean, minimalist Pomodoro timer to track your sessions.
- **Ambient Environments:** High-performance canvas motion graphics paired with beautiful static artwork (Lofi Cozy, Synth Cyber Grid, Cinematic Space, and Deep Rain).
- **Curated Focus Radio:** Pre-configured with zero-distraction, vocal-free ambient streams (SomaFM, Nightwave Plaza, I Love Chillhop).
- **YouTube Study Quests:** Import any public YouTube playlist directly as a structured Study Quest to track your video-by-video progress.
- **Local Privacy:** All data (streaks, xp, session logs) is saved directly in your browser's local storage. No accounts, no backend databases, no tracking.

## Getting Started
1. Clone or download this repository to your computer.
2. Double-click `index.html` to open it in any modern web browser.
3. *That's it.* There are no installs, no build steps, and no servers required.

---

## Setting Up the YouTube Importer (API Key)

To use the magical YouTube playlist importer, you need to provide your own YouTube Data API v3 key. Because this is a local-only app, your key is saved securely in your browser and is never sent to any third-party server.

### How to get a free YouTube API Key:
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (e.g., "Study Tracker").
3. Navigate to **APIs & Services > Library** in the left sidebar.
4. Search for **"YouTube Data API v3"** and click **Enable**.
5. Go to **APIs & Services > Credentials**.
6. Click **Create Credentials > API Key**.
7. Copy your new API key.

### How to add it to the Dashboard:
1. Open `index.html`.
2. Click the **Settings (Gear Icon)** in the top right corner.
3. Scroll down to the **"YouTube API Setup"** section.
4. Paste your API key into the input field and click **Save Key**.
5. You can now use the "Add Custom Course" section to paste any public YouTube Playlist URL and instantly generate your course!

## Privacy & Data Management
Your progress is saved automatically to your browser. You can manually backup your data or transfer it to another computer by using the Export/Import feature in the Settings panel.

---

## License & Copyright
**© 2026. All Rights Reserved.**

This project is licensed strictly for **Personal and Non-Commercial Use Only**. 
You may not use, distribute, or modify this software for any business operations, commercial products, or revenue-generating activities. Please see the [LICENSE.md](LICENSE.md) file for full legal details.
