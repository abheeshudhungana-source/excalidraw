# Undo and redo timestamps

The December 2 dogfood test compared two saves of the same rectangle. The files were written at 1:28:52 p.m. and 1:56:53 p.m. ET, while the rectangle's `updated` value stayed at 1:28:27 p.m. ET. Edit time describes the element, save time describes the file, and sync time describes when another viewer receives a change. The test verified the first two. It did not measure live collaboration.

## Current behavior

The editor in `packages/excalidraw/components/App.tsx` passes durable Store increments to `History.record()`. On this upstream revision, history lives in `packages/history/src/history.ts` (previously `packages/excalidraw/history.ts`). `record()` ignores empty deltas and deltas produced by history replay. It inverts accepted deltas onto the undo stack and clears redo when the entry changes elements.

`undo()` and `redo()` pop from their respective stacks, apply the delta to the current scene and app state, and push its inverse onto the opposite stack. Replay can adjust the delta to reflect the changes actually applied, and one invocation can process multiple entries before it finds a visible change. The stacks hold `HistoryDelta` values without a recording time. Element-level `updated` is excluded from element patches and cannot serve as a timestamp for a history entry.

## Proposal

Wrap each stack item in a local `HistoryEntry` with a `delta: HistoryDelta` and a readonly `recordedAt: number`. Set `recordedAt` once from an injectable wall clock defaulting to `Date.now()`, after `record()` accepts the durable increment. Define it as Unix epoch milliseconds at local durable capture. A batched entry represents the capture time of the batch.

Preserve the original timestamp when replay adjusts or inverts the delta and moves the entry between stacks. If a single undo skips entries with no visible effect, preserve each entry's own timestamp. Keep the timestamp on the wrapper and pass the underlying `HistoryDelta` to Store capture so replay detection and scene synchronization retain their existing behavior. Keep the first change internal to history. Discuss any user-facing display separately.

## Validation

- Use a controlled clock to record two accepted increments at distinct times. Assert the expected times, and verify that empty and replay deltas create no entries.
- Advance the clock and undo then redo. Assert that each transferred entry keeps its original time and that the scene still restores correctly. Include replay that adjusts the delta and skips entries with no visible effect.
- Verify that a new element edit after undo still clears redo and that saving or exporting creates no new entry. Check that recordedAt stays out of serialized scene data and collaboration payloads.
- Run the existing history suite alongside the new assertions.

## Limits and maintainer discussion

The editing device supplies the wall clock. Clock corrections can move the timestamp backward, and different devices can disagree. Keep stack order authoritative. History is local to the editor session, and collaborators receive resulting scene changes. The recorded time cannot show when someone received an edit or establish a shared audit trail.

Open a maintainer issue before implementation. Share the dogfood result and confirm whether a local history timestamp solves a user need, how to define capture time for grouped changes, and whether maintainers want the timestamp exposed anywhere. Agreeing on those semantics first keeps the implementation and tests focused.
