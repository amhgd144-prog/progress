# Development handoff

## Next discussion — muscle artwork

The 2.0.2 baseline is a working offline app. The next requested design direction is better anterior and posterior artwork with the same 30 muscle groups. Start with visual prototypes for review. Wait for approval before replacing the shared artwork. A handoff alone does not authorize implementation.

- Compare natural proportions, bilateral symmetry, positioning and clear boundaries at phone size in light and dark themes. Show neutral, heatmap and assignment colors. Keep paths scalable and locally bundled.
- Preserve the two chest IDs, `upper` and `chest`. Extra visible contours are illustration detail. No new chest subdivisions, scoring changes, personal data edits or schema changes are planned.
- [MuscleMap](https://github.com/Jsplice/MuscleMap) is a visual reference. Its front chest paths distinguish sides but lack the upper chest split. Its [MIT license](https://github.com/Jsplice/MuscleMap/blob/main/LICENSE) requires preserving the notice if reused.
- [OpenStax, Tomáš Kebert and umimeto.org](https://commons.wikimedia.org/wiki/File:Muscles_front_and_back.svg) provide a detailed SVG reference under CC BY-SA 4.0. Adapting it requires attribution, a license link, change notices and compatible ShareAlike distribution of the adaptation. No external artwork has been selected. Verify the exact asset and license before reuse.

## Deferred

Desktop hover labels, mobile hold-and-slide identification, expanded view, zoom and pan belong to a later interaction pass. Keep automatic assignment, bulk editing and alias suggestions out of the artwork task.

Ideas pending a separate request include copying the last current-session set, optional RIR, and set-to-set performance comparisons. A comparison needs rules for different loads, rest, warm-ups, drops and timed entries before it is meaningful.

Leave out bulk changes to remaining sets, automatic equipment memory, mandatory effort prompts, server sync and extra translations. Keep the shared phone usable offline.
