# Muscle map prototype

Open [interactive.html](interactive.html) directly in a browser. Keep [muscle-map.js](muscle-map.js) beside it. The prototype runs offline and uses sample values. Reloading resets all edits.

## Embed the component

Load the classic script once. Mount into an empty container on creation. The SVG fills that container with a 1120 × 1254 viewBox. The preview caps the paired figures at 540px high and the single figure at 78% of viewport height or 820px, whichever is smaller. The example uses the app's group names and a color lookup supplied by the host.

```js
const map = window.SetlogMuscleMap.mount(container, {
  names: groups,
  select: key => onSelect(key)
})
map.paint({ color: key => colorForGroup(key), selected: selectedKey })
```

Use `map.show("front")`, `map.show("back")` or `map.show("both")` to change the view without resetting selection. Call `paint` again when the values or selected key change. In a Preact wrapper, mount once using a ref and forward selection to the current callback. The host owns role toggling, scores, the accessible group list and state. Removing the SVG releases its click listener. No field in the workout data model changes.

All 30 IDs match `setlog/js/core/muscles.js`. Each interactive path has a title, `data-muscle` and `data-view`. Mirrored paths share the same key. Grip uses the hands and QL is an approximate projection. The cuff is simplified into one selectable area with two contours. Front forearm flexors and posterior extensors have separate IDs.

## Themes

Choose **Edit themes** to edit either palette. **Save both themes as CSS** writes variables scoped to containers with `data-theme="light"` or `data-theme="dark"`. Change the selectors to match the host if needed.

- Set `--map-surface`, `--map-ink`, `--map-body` and `--map-rest` for background and seams, selection, anatomy landmarks and unused muscle regions.
- Return `var(--map-heat1)` through `var(--map-heat5)` or an empty value from the color callback for the heatmap.
- Return `var(--map-primary)`, `var(--map-secondary)`, `var(--map-stabilizer)` or an empty value for assignment.

SVG downloads are static 2240 × 2508 snapshots of both figures with editable paths and embedded palette variables. Use the script for live interactions. No files in the app's runtime or offline cache have been replaced.
