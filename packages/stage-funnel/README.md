# Accessible stage funnel

A framework-free custom element for a group moving through ordered stages, where each stage is part of the one before. It states the losses between stages in plain words, so a reader who doesn't work with data can answer "how many didn't continue, and where?" without reading the bars. Load the stylesheet and register the element:

```js
import '@mzebley-aem/stage-funnel/styles.css';
import '@mzebley-aem/stage-funnel/define';

const chart = document.querySelector('a11y-stage-funnel');
chart.chartTitle = 'From Part C to Part B';
chart.unitLabel = { one: 'child', other: 'children' };
chart.data = [
  { id: 'exiting', label: 'Exiting Part C', value: 298 },
  { id: 'referred', label: 'Referred to Part B', value: 261, lossLabel: 'Not referred',
    reasons: [{ id: 'moved', label: 'Moved out of state', value: 12 }] },
  { id: 'eligible', label: 'Found eligible', value: 259 },
  { id: 'participant', label: 'Part B participants', value: 126 }
];
```

The summary reads: "Exiting Part C: 298 children at the start. Part B participants: 126 children, 42% of the 298 at the start. Biggest loss: 133 children between Found eligible and Part B participants, 51% of the 259 at Found eligible."

For unbundled use, load `styles.css` and the standalone `chart.js`. The package root exports the element and the registration function without registering automatically; `/define` registers the same constructor. `/core` supplies the DOM-free model (`buildStageFunnelModel`), the data table (`buildStageFunnelTable`), CSV export (`buildStageFunnelCsv`), validation, and `ENGLISH_STAGE_FUNNEL_MESSAGES`.

## Data

- `data`: at least two stages in order. Each has an `id` (unique across stages and reasons), a `label` shown exactly as written, and a `value` that is a nonnegative count or `null` when not reported. Optional: `lossLabel` names the loss into this stage; `definition` is safe rich text for the glossary; `reasons` lists `{ id, label, value, definition? }` for the people lost before this stage.
- A reported stage larger than an earlier reported stage is an error. Reasons on the first stage, and reasons that add up to more than their loss, are errors. Reasons that add up to less give "Reasons recorded for 30 of 37"; the chart never invents a remainder.
- `unitLabel`: the counting noun by plural category. `other` is required; supply every category your locale's plural rules use.
- `selectedStageId` (attribute `selected-stage`): the selected stage, or `null`.
- `groups` and `allLabel`: for comparison mode, each group is `{ id, label, values }` with a value for every stage ID.

## Config

| Key | Default | Meaning |
| --- | --- | --- |
| `mode` | `'single'` | `'comparison'` compares `groups` with the whole population. |
| `selectable` | `false` | Puts the stages in a native radio group labelled "Choose a stage", with "No stage selected" first. |
| `showReasons` | `true` | Shows the **Reasons** disclosure on each loss that has reasons. The data view keeps reasons either way. |
| `minimumGroupSize` | none | Groups starting below it are marked "Small group" and left out of highest and lowest. |
| `percentageDecimals` | `0` | Shares that round to the ends read "less than 1%" and "more than 99%". |

The shared settings work as in the other charts: `dataView` and the `data-view` attribute (which wins when valid), `locale`, `headingLevel`, `percentScale`, `announceChanges`, and the `show*` flags. So do `context`, `explanation`, `dataNote`, `messages`, `theme`, and `formatValue`.

## Reading and interaction

- Reading order: title, summary, the selected-stage sentence (when a stage is selected), the stages, then **Explain**, **Glossary**, and **View complete data**.
- The stages are an ordered list. Each item leads with the stage and its count and share of the start, and closes with the loss to the next stage. The biggest loss starts with the words "Biggest loss". Its heavier border and ▼ glyph only repeat what the words say.
- Bars are hidden from assistive technology; every number they show is in the text.
- Reasons open inline under their loss with a native button. There are no hover cards.
- With `selectable`, choosing a stage marks it **Selected**, adds a "Selected stage" sentence under the summary, announces that sentence politely, reflects `selectedStageId`, and fires `a11y-stage-funnel-stage-change` with `{ stageId, stage }`. Setting `selectedStageId` from code doesn't fire the event.
- In comparison mode, the groups form a table when the chart is at least 36rem wide and stack as blocks when it's narrower. Only one layout is ever exposed.

## Suppression

The host decides what is protected and sends `0` with the `suppressed` attribute or property; `null` means not reported. The chart makes sure nothing it works out reveals a suppressed value: losses next to a suppressed stage, shares with a suppressed count or base, the "Reasons recorded" total when any reason is suppressed, and rankings that would order a suppressed value. The host remains responsible for two things: a small loss is the difference of two shown counts, so protect it by suppressing a stage; and in comparison mode, make sure "All" isn't a plain sum that would reveal a suppressed group.

## Events

`a11y-stage-funnel-ready`, `-data-change`, `-error`, `-data-view-change`, `-disclosure-change`, and `-stage-change`. Payloads are copies, and suppressed zeros come back as `null`.

## Theme

`theme` keys become `--a11y-stage-funnel-*` custom properties: `color`, `track`, `highlight`, `text`, `muted`, `border`, `focus`, `surface`, `barHeight`, `borderRadius`, `space`, and the font tokens. In forced colors, bars use system colors and the biggest loss and selected stage are marked by border style and text.

## Messages

Every sentence comes from a message template, so translations control grammar. Override any key with `messages`. Keys: `title`, `subtitle`, `filtered`, `suppressed`, `missingValue`, `suppressedValue`, `unavailable`, `suppressionNote`, `roundingNote`, `countWithUnit`, `lessThan`, `moreThan`, `stageStart`, `stageShare`, `stageCount`, `stageMissing`, `stageSuppressed`, `startingGroup`, `shareOfStartPhrase`, `shareOfStartShort`, `lossDefaultLabel`, `lossShare`, `lossShareDefault`, `lossCount`, `lossMissing`, `lossSuppressed`, `biggestLossPrefix`, `biggestLossBadge`, `reasonShare`, `reasonCount`, `reasonMissing`, `reasonSuppressed`, `reasonsRecorded`, `reasonsSuppressed`, `reasonsIncomplete`, `reasonsToggle`, `summaryStart`, `summaryEnd`, `summaryEndCountOnly`, `summaryEndUnavailable`, `summaryBiggestLoss`, `summaryBiggestLossCountOnly`, `summaryBiggestLossTied`, `summaryBetween`, `summaryNoLoss`, `summaryLeftOutSuppressed`, `summaryLeftOutMissing`, `selectedStage`, `noStageSelected`, `chooseStage`, `selected`, `allLabel`, `smallGroup`, `groupReached`, `groupReachedUnavailable`, `comparisonLowest`, `comparisonHighest`, `comparisonGroup`, `comparisonAll`, `comparisonSame`, `comparisonSmallLeftOut`, `comparisonUnavailableLeftOut`, `comparisonTooFew`, `csvStageHeader`, `csvCountHeader`, `csvShareOfStartHeader`, `csvShareOfStartHeaderUnavailable`, `csvLossHeader`, `csvShareOfPreviousHeader`, `csvShareOfLossHeader`, `csvReasonLabel`, `csvGroupHeader`, `csvGroupStageCountHeader`, `csvGroupStageShareHeader`, `csvNoteHeader`, `csvContextLabel`, `csvDataNoteLabel`, `explanationLabel`, `contextLabel`, `dataNoteLabel`, `showData`, `close`, `explain`, `hideExplanation`, `glossary`, `hideGlossary`, `plainLanguageSummary`, `dataDialogTitle`, `dataTableCaption`, `dataInlineSummary`, `exportCsv`, `invalidMessages`, `announcementDataUpdated`, `dialogUnsupported`, `dialogUnavailable`, `overflow`, `zeroStart`, `validationInvalidData`, `validationInvalidRecord`, `validationTooFewStages`, `validationEmptyId`, `validationDuplicateId`, `validationInvalidLabel`, `validationInvalidValue`, `validationStageIncrease`, `validationReasonsOnFirstStage`, `validationReasonsExceedLoss`, `validationInvalidSelection`, `validationInvalidGroups`, `validationGroupStageIncrease`, `comparisonRequiresGroups`.

Interactive examples are in the docs site at `/examples/stage-funnels/`.
