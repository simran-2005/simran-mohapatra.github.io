# Artifact Archives

Interactive replays of real cloud incidents, told through architecture diagrams.

**Case 01: 200 Tickets, One Unhealthy Node** is an Azure production incident from my time at DXC Technology. Dozens of VMs crashed in waves and generated 200+ tickets. The cause was a cluster node in a restart loop, and months later a top-of-rack switch beneath it.

The architecture is a simplified reconstruction. Resource names are fictional, times are relative, and ticket and log lines are illustrative.

## Preview locally

The site is plain HTML, CSS, JavaScript and SVG. It has no build step and no dependencies.

```bash
cd case-studies/replay
python -m http.server 8080
# open http://localhost:8080
```

You can also open `index.html` directly in a browser. Case data is loaded as a script, not fetched, so `file://` works too.

## Where things live

| Path | What it is |
|---|---|
| `cases/*.js` | **All case content**, one file per case: map layout, chapters, events, evidence text, “What I’d change” |
| `assets/js/engine.js` | Replay engine (state, stepping, motion, evidence panel). Contains no incident-specific content |
| `assets/js/icons.js` | Original isometric SVG icons |
| `assets/css/styles.css` | Visual identity and responsive layout |
| `staticwebapp.config.json` | Azure Static Web Apps headers and caching |

## How a case works

- **Effects are cumulative.** The state at event N is `initialState` with the effects of events 1–N applied. Jumping forward or backward renders that exact state before the event's animation plays.
- **Motion steps** run in order: `edge` (marker along a connection), `fan` (node → VMs), `gather` (VMs → node), `layout` (tiles re-arrange), `pulse`.
- `revealFirst: true` draws a newly revealed component before its motion plays.
- Nodes listed in an event's `nodes` replay that event's path when they are clicked.

## Adding another case (e.g. CrowdStrike)

1. Copy `cases/azure-unhealthy-node.js` to `cases/crowdstrike-<name>.js` and change `id`, the map and the events.
2. Add `<script src="cases/crowdstrike-<name>.js" defer></script>` to `index.html` after the existing case script.
3. Link to it as `case-studies/replay/?case=<id>`. Without `?case=`, the first registered case loads.

## Deploying (later)

The folder is ready for Azure Static Web Apps as-is. Set the app location to `/` (or this folder), leave the API location empty, and set no build command. `staticwebapp.config.json` sets security headers, including a CSP that allows Google Fonts.

## Accessibility

- Every control, chapter, event and map component can be reached and used with the keyboard. Use ←/→ for the previous and next event.
- Status is shown with a glyph and a text label (✓ ! ↻ ×) as well as color.
- With the OS *Reduce motion* setting, paths and arrowheads appear immediately with no moving markers.
