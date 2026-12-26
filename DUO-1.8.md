# Setlog Duo 1.8.0

The working web app is in setlog/. Serve that directory on HTTPS or localhost. Run npm test from the repository root with Node 20 or later. The original README describes upstream Setlog.

## Existing installations

Export the JSON backup in Profile → Settings before updating. Finish any active session first. Keep your existing site address and browser profile. For a GitHub Pages site served from the repository root, upload the contents of the separate Pages archive directly to that root. For a deployment workflow that publishes setlog/, update that folder instead. Wait for deployment, open the app online, tap Update when offered, then reopen it in airplane mode. Never upload your personal backup.

## Using the update

- Open Progress, tap the exercise name to search and choose a movement. Choose a person or Both. Tap points or use the arrows for overlapping sets. Tap the details to open the workout. The summary uses the selected time range and metric. Warm-ups are excluded by default.
- In Exercises, edit an exercise and select Weight + Time under What you log. Enter 105 for 1 minute and 5 seconds. Existing exercises keep their original default until changed. Old logged entries retain their previous format.
- Use History → select a profile → Log past workout for retrospective entry. Enter each person's past workout separately. Select an existing workout and tap Edit workout to change it. Start and end are local dates and times. Changing the start shifts the end by the same amount. Linked Duo sessions have an optional checkbox to apply timing to both people. Sets and notes stay separate.
- Use JSON for complete backups. CSV uses local YYYY-MM-DD HH:mm:ss timestamps. Combined CSV imports match the selected profile by display name. Use distinct profile names and repeat the import for the second profile.
- Discard requires explicit confirmation. Keep workout, backdrop dismissal and Back cancel the prompt. Confirming discard permanently removes the active session.

## Testing

The 35 Node tests include legacy backup formats, category changes, CSV precision, two-profile isolation and progress metrics. The browser checks used Chromium with sample data, including a v1.7.0 to v1.8.0 update and offline reload. New controls are in English.
