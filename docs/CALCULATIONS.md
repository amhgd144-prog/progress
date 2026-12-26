# How totals work

core/muscles.js receives one profile’s finished workouts. Include entries by session start in the selected local calendar period, from midnight on the first day through now. Weekly bars use six consecutive seven-day windows ending today, independently of the summary period.

Each saved non-warm-up row counts once per assigned muscle. Drop sets and timed rows count individually. Direct = primary. Indirect = secondary. Weighted = direct + factor × indirect. Factor defaults to 0.5 and is adjustable for the current view from zero to one in quarters. Stabilizer counts are available separately. Example: four bench sets plus two pushdowns yield two direct and four indirect triceps sets, or four weighted. Colors are relative to the highest count in the selected view. Adding muscle totals double-counts multi-muscle exercises.

The table in core/targets.js is a curated starting estimate for common variations. The factor is a display convention. Neither measures fatigue, recovery or growth. Adjust for technique in Exercises. Stretching, Yoga and Warm Up have no specified target. Unassigned movements are listed when logged in range. Custom exercises require your selection.

core/progress.js groups exercise values by workout, preserving same-day sessions. Average uses eligible rows, volume sums setVolume, maxima take the highest eligible value. core/calc.js defines volume and estimated 1RM. Weight + Time has no estimated 1RM or rep volume. Active progress counts checked rows divided by all planned rows for that participant, including warm-ups.
