import { encodeCsvCell, fractionToWholePercent, resolvePercentScale } from '../../chart-core/src/csv.js';
import { createFixedDecimalFormatter } from '../../chart-core/src/format.js';
import { createPluralSelector, formatTemplate } from '../../chart-core/src/messages.js';
import { safeHtmlToText } from '../../chart-core/src/content.js';
import { canonicalLocaleOrDefault } from '../../chart-core/src/validation.js';

/** Why some people at the stage before did not reach this one. */
export interface A11yStageFunnelReason {
  id: string;
  label: string;
  /** null = not reported. A zero is suppressed only when the chart-wide `suppressed` flag is on. */
  value: number | null;
  definition?: string;
}

/** One stage. Each stage is part of the stage before it. */
export interface A11yStageFunnelStage {
  id: string;
  /** Shown exactly as written. Short, noun-like labels read best: "Found eligible". */
  label: string;
  /** null = not reported. A zero is suppressed only when the chart-wide `suppressed` flag is on. */
  value: number | null;
  /** Names the loss into this stage, such as "Not referred". Shown exactly as written. */
  lossLabel?: string;
  /** Safe rich text shown in the glossary. */
  definition?: string;
  /** Reasons for the loss into this stage. Not allowed on the first stage. */
  reasons?: A11yStageFunnelReason[];
}

/** One subgroup in comparison mode: a value for every stage id. */
export interface A11yStageFunnelGroup {
  id: string;
  label: string;
  values: Record<string, number | null>;
}

/** Counting noun by plural category, such as `{ one: 'child', other: 'children' }`. */
export type A11yStageFunnelUnitLabel = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

export interface A11yStageFunnelConfig {
  mode?: 'single' | 'comparison';
  /** Lets people choose a stage with native radio buttons. Default false. */
  selectable?: boolean;
  /** Groups whose starting count is below this are marked "Small group" and left out of highest and lowest. */
  minimumGroupSize?: number;
  /** Show the reasons disclosure on losses that have reasons. Default true. */
  showReasons?: boolean;
  /** 'dialog' opens the complete data in a modal, 'inline' expands it under the chart, 'none' removes data access and exports. */
  dataView?: 'dialog' | 'inline' | 'none';
  showSummary?: boolean;
  showContext?: boolean;
  showActions?: boolean;
  showExplanation?: boolean;
  showGlossary?: boolean;
  showExport?: boolean;
  explanationExpanded?: boolean;
  glossaryExpanded?: boolean;
  locale?: string;
  countDecimals?: number;
  /** Default 0: whole-number percentages read most easily. */
  percentageDecimals?: number;
  /** Scale of the percentage passed to formatValue: 'whole' (45.5) or 'fraction' (0.455). */
  percentScale?: 'whole' | 'fraction';
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  announceChanges?: boolean;
}

export interface A11yStageFunnelValueFormatContext {
  value: number;
  series: 'count' | 'percentage';
  locale: string;
  id?: string;
  label?: string;
}
export type A11yStageFunnelValueFormatter = (context: A11yStageFunnelValueFormatContext) => string;

export type ValueStatus = 'reported' | 'missing' | 'suppressed';

export interface StageFunnelReasonRow {
  id: string;
  label: string;
  definition: string;
  value: number | null;
  status: ValueStatus;
  valueText: string;
  countText: string;
  shareOfLoss: number | null;
  shareOfLossText: string;
  sentence: string;
}

export interface StageFunnelLoss {
  fromId: string;
  toId: string;
  /** The author's loss label, or the default "Did not continue after {label}". */
  label: string;
  count: number | null;
  status: ValueStatus;
  /** The count alone, or its status word. */
  valueText: string;
  /** The count with its counting noun. */
  countText: string;
  shareOfPrevious: number | null;
  shareOfPreviousText: string;
  isBiggest: boolean;
  sentence: string;
  reasons: StageFunnelReasonRow[];
  /** Sum of the reported reasons, or null when any reason is missing or suppressed. */
  reasonsRecorded: number | null;
  /** "Reasons recorded for 30 of 37." when reasons cover part of the loss; otherwise empty or a suppression note. */
  reasonsNote: string;
}

export interface StageFunnelStageRow {
  id: string;
  label: string;
  definition: string;
  value: number | null;
  status: ValueStatus;
  valueText: string;
  /** The count with its counting noun, such as "298 children". */
  countText: string;
  shareOfStart: number | null;
  shareOfStartText: string;
  /** The share of the start as a bare formatted percentage for table cells: the start itself reads as 100% in the locale's format. */
  shareOfStartValueText: string;
  /** Bar length, 0 to 1. Zero for values that are not reported or suppressed. */
  ratio: number;
  isStart: boolean;
  sentence: string;
  /** The loss from this stage to the next one; null on the last stage. */
  lossToNext: StageFunnelLoss | null;
}

export interface StageFunnelGroupRow {
  id: string;
  label: string;
  isAll: boolean;
  stages: StageFunnelStageRow[];
  /** End count as a share of the group's own start. */
  overall: number | null;
  overallText: string;
  isSmall: boolean;
  sentence: string;
}

export interface StageFunnelComparison {
  groups: StageFunnelGroupRow[];
  summary: string;
}

export interface StageFunnelModel {
  stages: StageFunnelStageRow[];
  overall: { share: number; shareText: string } | null;
  selected: { id: string; sentence: string } | null;
  comparison: StageFunnelComparison | null;
  summary: string;
  warning: string | null;
  error: string | null;
  errorCode: MessageKey | null;
}

export interface StageFunnelOptions {
  suppressed?: boolean;
  filtered?: boolean;
  unitLabel?: A11yStageFunnelUnitLabel;
  selectedStageId?: string | null;
  groups?: A11yStageFunnelGroup[];
  /** Name of the whole population in comparison mode. Default "All". */
  allLabel?: string;
  config?: A11yStageFunnelConfig;
  messages?: MessageDictionary;
  formatValue?: A11yStageFunnelValueFormatter;
}

export const ENGLISH_MESSAGES = {
  title: 'Chart', subtitle: '', filtered: 'Filtered', suppressed: 'Suppressed',
  missingValue: 'Not reported', suppressedValue: 'Suppressed', unavailable: 'Not available',
  suppressionNote: 'Some values are suppressed to protect privacy.',
  roundingNote: 'Percentages are rounded, so they may not add up exactly.',
  countWithUnit: '{count} {unit}',
  lessThan: 'less than {value}', moreThan: 'more than {value}',
  stageStart: '{label}: {count} at the start.',
  stageShare: '{label}: {count}, {share} of the {start} at the start.',
  stageCount: '{label}: {count}.',
  stageMissing: '{label}: not reported.',
  stageSuppressed: '{label}: suppressed.',
  startingGroup: 'Starting group',
  shareOfStartPhrase: '{share} of the {start} at the start',
  shareOfStartShort: '{share} of {start}',
  lossDefaultLabel: 'Did not continue after {label}',
  lossShare: '{label}: {count}, {share} of the {previous} at {previousLabel}.',
  lossShareDefault: '{label}: {count}, {share} of the {previous} at that stage.',
  lossCount: '{label}: {count}.',
  lossMissing: '{label}: not available, because a count is not reported.',
  lossSuppressed: '{label}: suppressed, because a count next to it is suppressed.',
  biggestLossPrefix: 'Biggest loss. {sentence}',
  biggestLossBadge: 'Biggest loss',
  reasonShare: '{label}: {count}, {share} of these {loss}.',
  reasonCount: '{label}: {count}.',
  reasonMissing: '{label}: not reported.',
  reasonSuppressed: '{label}: suppressed.',
  reasonsRecorded: 'Reasons recorded for {recorded} of {loss}.',
  reasonsSuppressed: 'Some reasons are suppressed, so the number with a recorded reason is not shown.',
  reasonsIncomplete: 'Some reasons are not reported, so the number with a recorded reason is not shown.',
  reasonsToggle: 'Reasons: {label}',
  summaryStart: '{label}: {count} at the start.',
  summaryEnd: '{label}: {count}, {share} of the {start} at the start.',
  summaryEndCountOnly: '{label}: {count}.',
  summaryEndUnavailable: 'The share reaching {label} is not available.',
  summaryBiggestLoss: 'Biggest loss: {count} between {fromLabel} and {toLabel}, {share} of the {previous} at {fromLabel}.',
  summaryBiggestLossCountOnly: 'Biggest loss: {count} between {fromLabel} and {toLabel}.',
  summaryBiggestLossTied: 'Biggest loss, a tie at {count} each: {pairs}.',
  summaryBetween: 'between {fromLabel} and {toLabel}',
  summaryNoLoss: 'Every stage has the same count.',
  summaryLeftOutSuppressed: 'Losses next to suppressed values are left out.',
  summaryLeftOutMissing: 'Losses next to values that are not reported are left out.',
  selectedStage: 'Selected stage. {sentence}',
  noStageSelected: 'No stage selected',
  chooseStage: 'Choose a stage',
  selected: 'Selected',
  allLabel: 'All',
  smallGroup: 'Small group',
  groupReached: '{label}: {count} of {start} reached {endLabel} ({share}).',
  groupReachedUnavailable: '{label}: the share reaching {endLabel} is not available.',
  comparisonLowest: 'Lowest share reaching {endLabel}: {groups}.',
  comparisonHighest: 'Highest: {groups}.',
  comparisonGroup: '{label}, {count} of {start} ({share})',
  comparisonAll: '{label}: {share}.',
  comparisonSame: 'Every group has the same share reaching {endLabel}: {share}.',
  comparisonSmallLeftOut: 'Small groups, under {minimum} at the start, are left out: {labels}.',
  comparisonUnavailableLeftOut: 'Groups with suppressed or unreported values are left out: {labels}.',
  comparisonTooFew: 'There are not enough groups to compare.',
  csvStageHeader: 'Stage', csvCountHeader: 'Count',
  csvShareOfStartHeader: 'Percent of the {start} at the start', csvShareOfStartHeaderUnavailable: 'Percent of the start',
  csvLossHeader: 'Did not continue from the stage before', csvShareOfPreviousHeader: 'Percent of the stage before',
  csvShareOfLossHeader: 'Percent of those who did not continue',
  csvReasonLabel: 'Reason for {loss}: {label}',
  csvGroupHeader: 'Group', csvGroupStageCountHeader: '{label}: count', csvGroupStageShareHeader: '{label}: percent of the group at the start',
  csvNoteHeader: 'Note',
  csvContextLabel: 'Context', csvDataNoteLabel: 'Data note', explanationLabel: 'Explanation',
  contextLabel: 'Context', dataNoteLabel: 'Data note',
  showData: 'View complete data', close: 'Close', explain: 'Explain', hideExplanation: 'Hide explanation',
  glossary: 'Glossary', hideGlossary: 'Hide glossary', plainLanguageSummary: 'Plain language summary',
  dataDialogTitle: '{title}: complete data', dataTableCaption: '{title}: complete data', dataInlineSummary: 'View complete data',
  exportCsv: 'Download CSV',
  invalidMessages: 'The messages setting is not valid JSON. Correct it and try again.',
  announcementDataUpdated: 'Chart data updated.',
  dialogUnsupported: 'This browser cannot open the data dialog. Use the inline data view.',
  dialogUnavailable: 'The data dialog could not open. Try again or use the inline data view.',
  overflow: 'The values exceed the supported numeric range.',
  zeroStart: 'The first stage has a count of zero, so shares are not available.',
  validationInvalidData: 'Supply an array of stages.',
  validationInvalidRecord: 'Stage {position} is invalid. Supply an ID, label, and nonnegative value or null.',
  validationTooFewStages: 'Supply at least two stages.',
  validationEmptyId: 'Each stage and reason needs a nonempty ID.',
  validationDuplicateId: 'The ID {id} is repeated. Use unique IDs.',
  validationInvalidLabel: 'Item {id} needs a text label.',
  validationInvalidValue: 'Item {id} needs a finite nonnegative value or null.',
  validationStageIncrease: '{label} is larger than {previousLabel}. Each stage must be part of the stage before it.',
  validationReasonsOnFirstStage: 'The first stage cannot have reasons, because nothing was lost before it.',
  validationReasonsExceedLoss: 'The reasons for {label} add up to more than the number who did not continue.',
  validationInvalidSelection: 'The selected stage does not exist. Choose a supplied stage ID.',
  validationInvalidGroups: 'Supply an array of groups, each with an ID, label, and a value for every stage.',
  validationGroupStageIncrease: 'In {group}, {label} is larger than {previousLabel}. Each stage must be part of the stage before it.',
  comparisonRequiresGroups: 'Comparison mode needs at least one group.'
};
/** Explicit catalog name for the English stage-funnel message dictionary. */
export const ENGLISH_STAGE_FUNNEL_MESSAGES = ENGLISH_MESSAGES;
export type MessageKey = keyof typeof ENGLISH_MESSAGES;
export type MessageDictionary = Partial<Record<MessageKey, string>>;

export function formatMessage(key: MessageKey, messages?: MessageDictionary, values: Record<string, unknown> = {}): string {
  const override = messages?.[key];
  return formatTemplate(typeof override === 'string' ? override : ENGLISH_MESSAGES[key], values);
}

const booleanDefaults = {
  selectable: false, showReasons: true, showSummary: true, showContext: true, showActions: true,
  showExplanation: true, showGlossary: true, showExport: true,
  explanationExpanded: false, glossaryExpanded: false, announceChanges: true
};
function decimals(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 20 ? value : fallback;
}
export function resolveConfig(input?: A11yStageFunnelConfig | null) {
  const c = input && typeof input === 'object' ? input : {};
  const flags = { ...booleanDefaults };
  for (const key of Object.keys(flags) as Array<keyof typeof flags>) {
    if (typeof c[key] === 'boolean') flags[key] = c[key];
  }
  return {
    ...flags,
    mode: c.mode === 'comparison' ? 'comparison' as const : 'single' as const,
    ...(typeof c.minimumGroupSize === 'number' && Number.isFinite(c.minimumGroupSize) && c.minimumGroupSize > 0
      ? { minimumGroupSize: c.minimumGroupSize } : {}),
    dataView: c.dataView === 'inline' || c.dataView === 'none' ? c.dataView : 'dialog' as const,
    locale: canonicalLocaleOrDefault(c.locale, 'en-US'),
    countDecimals: decimals(c.countDecimals, 0),
    percentageDecimals: decimals(c.percentageDecimals, 0),
    percentScale: resolvePercentScale(c.percentScale, 'whole'),
    headingLevel: (Number.isInteger(c.headingLevel) && c.headingLevel! >= 1 && c.headingLevel! <= 6 ? c.headingLevel! : 2) as 1 | 2 | 3 | 4 | 5 | 6
  };
}
export type ResolvedA11yStageFunnelConfig = ReturnType<typeof resolveConfig>;

export interface StageFunnelValidationFailure { valid: false; code: MessageKey; params?: Record<string, string | number> }
export type StageFunnelValidationResult = { valid: true; data: A11yStageFunnelStage[] } | StageFunnelValidationFailure;

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const validValue = (value: unknown) => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);

/** Validates shape only. Ordering rules need the suppression flag, so they run in the model. */
export function validateStageFunnelData(input: unknown): StageFunnelValidationResult {
  const fail = (code: MessageKey, params?: Record<string, string | number>): StageFunnelValidationFailure =>
    ({ valid: false, code, ...(params ? { params } : {}) });
  if (!Array.isArray(input)) return fail('validationInvalidData');
  const ids = new Set<string>();
  const data: A11yStageFunnelStage[] = [];
  for (const [index, item] of input.entries()) {
    if (!isRecord(item)) return fail('validationInvalidRecord', { position: index + 1 });
    if (typeof item.id !== 'string' || !item.id.trim()) return fail('validationEmptyId');
    if (ids.has(item.id)) return fail('validationDuplicateId', { id: item.id });
    if (typeof item.label !== 'string' || !item.label.trim()) return fail('validationInvalidLabel', { id: item.id });
    if (!validValue(item.value)) return fail('validationInvalidValue', { id: item.id });
    for (const key of ['lossLabel', 'definition'] as const) {
      if (item[key] !== undefined && typeof item[key] !== 'string') return fail('validationInvalidRecord', { position: index + 1 });
    }
    ids.add(item.id);
    let reasons: A11yStageFunnelReason[] | undefined;
    if (item.reasons !== undefined) {
      if (!Array.isArray(item.reasons)) return fail('validationInvalidRecord', { position: index + 1 });
      if (index === 0 && item.reasons.length) return fail('validationReasonsOnFirstStage');
      reasons = [];
      for (const reason of item.reasons as unknown[]) {
        if (!isRecord(reason)) return fail('validationInvalidRecord', { position: index + 1 });
        if (typeof reason.id !== 'string' || !reason.id.trim()) return fail('validationEmptyId');
        if (ids.has(reason.id)) return fail('validationDuplicateId', { id: reason.id });
        if (typeof reason.label !== 'string' || !reason.label.trim()) return fail('validationInvalidLabel', { id: reason.id });
        if (!validValue(reason.value)) return fail('validationInvalidValue', { id: reason.id });
        if (reason.definition !== undefined && typeof reason.definition !== 'string') return fail('validationInvalidRecord', { position: index + 1 });
        ids.add(reason.id);
        reasons.push({ id: reason.id, label: reason.label, value: reason.value as number | null,
          ...(typeof reason.definition === 'string' ? { definition: reason.definition } : {}) });
      }
    }
    data.push({ id: item.id, label: item.label, value: item.value as number | null,
      ...(typeof item.lossLabel === 'string' && item.lossLabel.trim() ? { lossLabel: item.lossLabel } : {}),
      ...(typeof item.definition === 'string' ? { definition: item.definition } : {}),
      ...(reasons ? { reasons } : {}) });
  }
  if (data.length < 2) return fail('validationTooFewStages');
  return { valid: true, data };
}

function validateGroups(input: unknown, stages: A11yStageFunnelStage[]): A11yStageFunnelGroup[] | null {
  if (!Array.isArray(input)) return null;
  const ids = new Set<string>();
  const stageIds = new Set(stages.map(stage => stage.id));
  const groups: A11yStageFunnelGroup[] = [];
  for (const item of input) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id) ||
        typeof item.label !== 'string' || !item.label.trim() || !isRecord(item.values)) return null;
    const keys = Object.keys(item.values);
    if (keys.length !== stageIds.size || keys.some(key => !stageIds.has(key))) return null;
    // A null prototype keeps every accepted stage ID, including __proto__, an ordinary data key.
    const values: Record<string, number | null> = Object.create(null);
    for (const stage of stages) {
      const value = item.values[stage.id];
      if (!validValue(value)) return null;
      values[stage.id] = value as number | null;
    }
    ids.add(item.id);
    groups.push({ id: item.id, label: item.label, values });
  }
  return groups;
}

interface Tools {
  msg: (key: MessageKey, values?: Record<string, unknown>) => string;
  count: (value: number, id?: string, label?: string) => string;
  withUnit: (value: number, text: string) => string;
  share: (ratio: number, id?: string, label?: string) => string;
  list: (items: string[]) => string;
  suppressed: boolean;
}

function createTools(options: StageFunnelOptions, c: ResolvedA11yStageFunnelConfig): Tools {
  const msg = (key: MessageKey, values: Record<string, unknown> = {}) => formatMessage(key, options.messages, values);
  const countFormat = createFixedDecimalFormatter(c.locale);
  const percentFormat = createFixedDecimalFormatter(c.locale, 'percent');
  const plural = createPluralSelector(c.locale);
  const listFormat = new Intl.ListFormat(c.locale, { style: 'long', type: 'conjunction' });
  const custom = (value: number, series: 'count' | 'percentage', id?: string, label?: string): string | null => {
    if (typeof options.formatValue !== 'function') return null;
    const scaled = series === 'percentage' && c.percentScale === 'whole' ? fractionToWholePercent(value) : value;
    try {
      const formatted = options.formatValue({ value: scaled, series, locale: c.locale, ...(id ? { id } : {}), ...(label ? { label } : {}) });
      return typeof formatted === 'string' && formatted.trim() ? formatted : null;
    } catch { return null; }
  };
  const count = (value: number, id?: string, label?: string) => custom(value, 'count', id, label) ?? countFormat(value, c.countDecimals);
  const unit = options.unitLabel && typeof options.unitLabel === 'object' ? options.unitLabel : null;
  const withUnit = (value: number, text: string) => {
    const noun = unit ? (unit[plural(value)] ?? unit.other) : '';
    return typeof noun === 'string' && noun.trim() ? msg('countWithUnit', { count: text, unit: noun }) : text;
  };
  // Never round a nonzero share to 0% or a partial share to 100%: both would misstate what happened.
  const share = (ratio: number, id?: string, label?: string) => {
    const authored = custom(ratio, 'percentage', id, label);
    if (authored) return authored;
    // Compare what readers would see, not floating-point arithmetic, which can disagree with the formatter.
    const step = 1 / 10 ** (c.percentageDecimals + 2);
    const formatted = percentFormat(ratio, c.percentageDecimals);
    if (ratio > 0 && formatted === percentFormat(0, c.percentageDecimals)) return msg('lessThan', { value: percentFormat(step, c.percentageDecimals) });
    if (ratio < 1 && formatted === percentFormat(1, c.percentageDecimals)) return msg('moreThan', { value: percentFormat(1 - step, c.percentageDecimals) });
    return formatted;
  };
  return { msg, count, withUnit, share, list: items => listFormat.format(items), suppressed: options.suppressed === true };
}

// Losses and shares come from floating-point arithmetic, so fractional counts pick up rounding error
// (0.7 - 0.4 is 0.29999999999999993). Allow a few units in the last place of the numbers the values
// were computed from (`scale`), and nothing more, so real differences between large counts survive.
const ULPS = 16;
const tolerance = (a: number, b: number, scale = 0) => ULPS * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b), Math.abs(scale));
const exceeds = (a: number, b: number, scale = 0) => a - b > tolerance(a, b, scale);
const nearlyEqual = (a: number, b: number, scale = 0) => Math.abs(a - b) <= tolerance(a, b, scale);

interface StagesResult {
  stages: StageFunnelStageRow[];
  overall: { share: number; shareText: string } | null;
  biggest: StageFunnelLoss[];
  leftOut: { suppressed: boolean; missing: boolean };
  errorCode: MessageKey | null;
  errorParams: Record<string, string | number>;
  warning: MessageKey | null;
}

const statusOf = (value: number | null, suppressed: boolean): ValueStatus =>
  value === null ? 'missing' : suppressed && value === 0 ? 'suppressed' : 'reported';

/** Builds stage rows and losses for one population (the whole data set, or one group). */
function buildStages(stages: A11yStageFunnelStage[], values: (stage: A11yStageFunnelStage) => number | null,
  t: Tools, withReasons: boolean): StagesResult {
  const { msg } = t;
  const statuses = stages.map(stage => statusOf(values(stage), t.suppressed));
  const reported = stages.map((stage, index) => statuses[index] === 'reported' ? values(stage) : null);
  let errorCode: MessageKey | null = null;
  let errorParams: Record<string, string | number> = {};
  // Nesting is checked only between reported values, so a suppressed zero never reads as growth.
  for (let index = 1; index < stages.length && !errorCode; index += 1) {
    const value = reported[index];
    if (value === null || value === undefined) continue;
    for (let earlier = 0; earlier < index; earlier += 1) {
      const previous = reported[earlier];
      if (previous !== null && previous !== undefined && value > previous) {
        errorCode = 'validationStageIncrease';
        errorParams = { label: stages[index]!.label, previousLabel: stages[earlier]!.label };
        break;
      }
    }
  }
  const start = reported[0] ?? null;
  const startUsable = start !== null && start > 0;
  // Without a usable start, bars scale to the largest reported value so they reveal nothing about a protected start.
  const scale = startUsable ? start : Math.max(0, ...reported.map(value => value ?? 0));
  const startText = start !== null ? t.count(start, stages[0]!.id, stages[0]!.label) : '';
  let warning: MessageKey | null = start === 0 ? 'zeroStart' : null;
  const rows: StageFunnelStageRow[] = stages.map((stage, index) => {
    const status = statuses[index]!;
    const value = reported[index] ?? null;
    const valueText = value !== null ? t.count(value, stage.id, stage.label)
      : msg(status === 'suppressed' ? 'suppressedValue' : 'missingValue');
    const countText = value !== null ? t.withUnit(value, valueText) : valueText;
    const shareOfStart = value !== null && startUsable && index > 0 ? value / start : null;
    const shareOfStartText = index === 0 && value !== null ? msg('startingGroup')
      : shareOfStart !== null ? t.share(shareOfStart, stage.id, stage.label)
      : msg(status === 'suppressed' ? 'suppressedValue' : 'unavailable');
    const sentence = status === 'missing' ? msg('stageMissing', { label: stage.label })
      : status === 'suppressed' ? msg('stageSuppressed', { label: stage.label })
      : index === 0 ? msg('stageStart', { label: stage.label, count: countText })
      : shareOfStart !== null ? msg('stageShare', { label: stage.label, count: countText, share: shareOfStartText, start: startText })
      : msg('stageCount', { label: stage.label, count: countText });
    const ratio = value !== null && scale > 0 ? Math.min(1, value / scale) : 0;
    return { id: stage.id, label: stage.label, definition: stage.definition ?? '', value, status, valueText, countText,
      shareOfStart, shareOfStartText,
      shareOfStartValueText: index === 0 && value !== null && startUsable ? t.share(1, stage.id, stage.label) : shareOfStartText,
      ratio, isStart: index === 0, sentence, lossToNext: null };
  });
  const leftOut = { suppressed: false, missing: false };
  for (let index = 1; index < stages.length; index += 1) {
    const before = rows[index - 1]!;
    const stage = stages[index]!;
    const row = rows[index]!;
    const named = typeof stage.lossLabel === 'string' && stage.lossLabel.trim() !== '';
    const label = named ? stage.lossLabel! : msg('lossDefaultLabel', { label: before.label });
    // A loss is the difference of its two neighbours, so it is protected whenever either neighbour is.
    const status: ValueStatus = before.status === 'suppressed' || row.status === 'suppressed' ? 'suppressed'
      : before.status === 'missing' || row.status === 'missing' ? 'missing' : 'reported';
    if (status === 'suppressed') leftOut.suppressed = true;
    if (status === 'missing') leftOut.missing = true;
    const count = status === 'reported' ? before.value! - row.value! : null;
    const countValueText = count !== null ? t.count(count) : msg(status === 'suppressed' ? 'suppressedValue' : 'unavailable');
    const countText = count !== null ? t.withUnit(count, countValueText) : countValueText;
    const shareOfPrevious = count !== null && before.value! > 0 ? count / before.value! : null;
    const shareOfPreviousText = shareOfPrevious !== null ? t.share(shareOfPrevious)
      : msg(status === 'suppressed' ? 'suppressedValue' : 'unavailable');
    const sentence = status === 'suppressed' ? msg('lossSuppressed', { label })
      : status === 'missing' ? msg('lossMissing', { label })
      : shareOfPrevious !== null
        ? msg(named ? 'lossShare' : 'lossShareDefault', { label, count: countText, share: shareOfPreviousText, previous: before.valueText, previousLabel: before.label })
        : msg('lossCount', { label, count: countText });
    const reasonsInput = withReasons ? stage.reasons ?? [] : [];
    const reasons: StageFunnelReasonRow[] = reasonsInput.map(reason => {
      const reasonStatus = statusOf(reason.value, t.suppressed);
      const value = reasonStatus === 'reported' ? reason.value : null;
      const valueText = value !== null ? t.count(value, reason.id, reason.label)
        : msg(reasonStatus === 'suppressed' ? 'suppressedValue' : 'missingValue');
      const reasonCount = value !== null ? t.withUnit(value, valueText) : valueText;
      const shareOfLoss = value !== null && count !== null && count > 0 ? value / count : null;
      const shareOfLossText = shareOfLoss !== null ? t.share(shareOfLoss, reason.id, reason.label)
        : msg(reasonStatus === 'suppressed' ? 'suppressedValue' : 'unavailable');
      const reasonSentence = reasonStatus === 'suppressed' ? msg('reasonSuppressed', { label: reason.label })
        : reasonStatus === 'missing' ? msg('reasonMissing', { label: reason.label })
        : shareOfLoss !== null ? msg('reasonShare', { label: reason.label, count: reasonCount, share: shareOfLossText, loss: countValueText })
        : msg('reasonCount', { label: reason.label, count: reasonCount });
      return { id: reason.id, label: reason.label, definition: reason.definition ?? '', value, status: reasonStatus,
        valueText, countText: reasonCount, shareOfLoss, shareOfLossText, sentence: reasonSentence };
    });
    const reportedReasons = reasons.filter(reason => reason.status === 'reported');
    const reportedSum = reportedReasons.reduce((sum, reason) => sum + reason.value!, 0);
    if (!errorCode && count !== null && exceeds(reportedSum, count, before.value ?? 0)) {
      errorCode = 'validationReasonsExceedLoss';
      errorParams = { label };
    }
    // A recorded total next to a suppressed reason would let it be subtracted out.
    const anySuppressed = reasons.some(reason => reason.status === 'suppressed');
    const anyMissing = reasons.some(reason => reason.status === 'missing');
    const reasonsRecorded = reasons.length && !anySuppressed && !anyMissing ? reportedSum : null;
    const reasonsNote = !reasons.length ? ''
      : anySuppressed ? msg('reasonsSuppressed')
      : anyMissing ? msg('reasonsIncomplete')
      : count !== null && reasonsRecorded !== null && exceeds(count, reasonsRecorded, before.value ?? 0)
        ? msg('reasonsRecorded', { recorded: t.count(reasonsRecorded), loss: countValueText }) : '';
    before.lossToNext = { fromId: before.id, toId: row.id, label, count, status, valueText: countValueText, countText, shareOfPrevious, shareOfPreviousText,
      isBiggest: false, sentence, reasons, reasonsRecorded, reasonsNote };
  }
  const losses = rows.flatMap(row => row.lossToNext ? [row.lossToNext] : []);
  const largest = Math.max(0, ...losses.map(loss => loss.count ?? 0));
  const lossScale = Math.max(0, ...rows.map(row => row.value ?? 0));
  const biggest = largest > 0 ? losses.filter(loss => loss.count !== null && nearlyEqual(loss.count, largest, lossScale)) : [];
  for (const loss of biggest) {
    loss.isBiggest = true;
    loss.sentence = msg('biggestLossPrefix', { sentence: loss.sentence });
  }
  const end = rows[rows.length - 1]!;
  const overall = startUsable && end.value !== null ? { share: end.value / start, shareText: end.shareOfStartText } : null;
  if (!Number.isFinite(start ?? 0) || rows.some(row => row.value !== null && !Number.isFinite(row.ratio))) warning = 'overflow';
  return { stages: rows, overall, biggest, leftOut, errorCode, errorParams, warning };
}

/** The start and end sentences: the end-to-end share when it can be shown, or what can be said without it. */
function endpointSentences(result: StagesResult, t: Tools, includeStart: boolean): string[] {
  const { msg } = t;
  const first = result.stages[0]!;
  const end = result.stages[result.stages.length - 1]!;
  const parts = includeStart || !result.overall
    ? [first.status === 'reported' ? msg('summaryStart', { label: first.label, count: first.countText }) : first.sentence] : [];
  if (end.status !== 'reported') parts.push(end.sentence);
  if (result.overall) parts.push(msg('summaryEnd', { label: end.label, count: end.countText, share: result.overall.shareText, start: first.valueText }));
  else {
    if (end.status === 'reported') parts.push(msg('summaryEndCountOnly', { label: end.label, count: end.countText }));
    if (first.status !== 'reported' || end.status !== 'reported' || (first.value ?? 0) === 0) parts.push(msg('summaryEndUnavailable', { label: end.label }));
  }
  return parts;
}

function summarize(result: StagesResult, t: Tools): string {
  const { msg } = t;
  const parts = endpointSentences(result, t, true);
  const between = (loss: StageFunnelLoss) => {
    const from = result.stages.find(stage => stage.id === loss.fromId)!;
    const to = result.stages.find(stage => stage.id === loss.toId)!;
    return { from, to };
  };
  if (result.biggest.length === 1) {
    const loss = result.biggest[0]!;
    const { from, to } = between(loss);
    parts.push(loss.shareOfPrevious !== null
      ? msg('summaryBiggestLoss', { count: loss.countText, fromLabel: from.label, toLabel: to.label, share: loss.shareOfPreviousText, previous: from.valueText })
      : msg('summaryBiggestLossCountOnly', { count: loss.countText, fromLabel: from.label, toLabel: to.label }));
  } else if (result.biggest.length > 1) {
    parts.push(msg('summaryBiggestLossTied', { count: result.biggest[0]!.countText,
      pairs: t.list(result.biggest.map(loss => { const { from, to } = between(loss); return msg('summaryBetween', { fromLabel: from.label, toLabel: to.label }); })) }));
  } else if (result.stages.every(stage => stage.lossToNext === null || stage.lossToNext.status === 'reported')) {
    parts.push(msg('summaryNoLoss'));
  }
  if (result.leftOut.suppressed) parts.push(msg('summaryLeftOutSuppressed'));
  if (result.leftOut.missing) parts.push(msg('summaryLeftOutMissing'));
  return parts.join(' ');
}

/** Row id for the whole population in comparison mode. */
export const ALL_GROUP_ID = 'a11y-stage-funnel-all';

function buildComparison(stages: A11yStageFunnelStage[], groups: A11yStageFunnelGroup[], all: StagesResult,
  options: StageFunnelOptions, c: ResolvedA11yStageFunnelConfig, t: Tools): { comparison: StageFunnelComparison; errorCode: MessageKey | null; errorParams: Record<string, string | number> } {
  const { msg } = t;
  const endLabel = stages[stages.length - 1]!.label;
  const allLabel = typeof options.allLabel === 'string' && options.allLabel.trim() ? options.allLabel : msg('allLabel');
  let errorCode: MessageKey | null = null;
  let errorParams: Record<string, string | number> = {};
  const toRow = (id: string, label: string, isAll: boolean, result: StagesResult): StageFunnelGroupRow => {
    const first = result.stages[0]!;
    const end = result.stages[result.stages.length - 1]!;
    const isSmall = !isAll && c.minimumGroupSize !== undefined && first.value !== null && first.value < c.minimumGroupSize;
    const sentence = result.overall
      ? msg('groupReached', { label, count: end.valueText, start: t.withUnit(first.value!, first.valueText), endLabel, share: result.overall.shareText })
      : msg('groupReachedUnavailable', { label, endLabel });
    return { id, label, isAll, stages: result.stages, overall: result.overall?.share ?? null,
      overallText: result.overall?.shareText ?? msg(first.status === 'suppressed' || end.status === 'suppressed' ? 'suppressedValue' : 'unavailable'),
      isSmall, sentence };
  };
  const rows = [toRow(ALL_GROUP_ID, allLabel, true, all)];
  for (const group of groups) {
    const result = buildStages(stages, stage => group.values[stage.id] ?? null, t, false);
    if (result.errorCode && !errorCode) {
      errorCode = 'validationGroupStageIncrease';
      errorParams = { group: group.label, ...result.errorParams };
    }
    rows.push(toRow(group.id, group.label, false, result));
  }
  const candidates = rows.filter(row => !row.isAll && !row.isSmall && row.overall !== null);
  const parts: string[] = [];
  const describe = (row: StageFunnelGroupRow) => {
    const first = row.stages[0]!;
    const end = row.stages[row.stages.length - 1]!;
    return msg('comparisonGroup', { label: row.label, count: end.valueText, start: t.withUnit(first.value!, first.valueText), share: row.overallText });
  };
  if (candidates.length >= 2) {
    const shares = candidates.map(row => row.overall!);
    const low = Math.min(...shares);
    const high = Math.max(...shares);
    if (nearlyEqual(low, high)) parts.push(msg('comparisonSame', { endLabel, share: candidates[0]!.overallText }));
    else {
      parts.push(msg('comparisonLowest', { endLabel, groups: t.list(candidates.filter(row => nearlyEqual(row.overall!, low)).map(describe)) }));
      if (rows[0]!.overall !== null) parts.push(msg('comparisonAll', { label: allLabel, share: rows[0]!.overallText }));
      parts.push(msg('comparisonHighest', { groups: t.list(candidates.filter(row => nearlyEqual(row.overall!, high)).map(describe)) }));
    }
  } else parts.push(msg('comparisonTooFew'));
  const small = rows.filter(row => row.isSmall);
  if (small.length) parts.push(msg('comparisonSmallLeftOut', { minimum: t.count(c.minimumGroupSize!), labels: t.list(small.map(row => row.label)) }));
  const unavailable = rows.filter(row => !row.isAll && !row.isSmall && row.overall === null);
  if (unavailable.length) parts.push(msg('comparisonUnavailableLeftOut', { labels: t.list(unavailable.map(row => row.label)) }));
  return { comparison: { groups: rows, summary: parts.join(' ') }, errorCode, errorParams };
}

export function buildStageFunnelModel(input: A11yStageFunnelStage[], options: StageFunnelOptions = {}): StageFunnelModel {
  const c = resolveConfig(options.config);
  const t = createTools(options, c);
  const failure = (code: MessageKey, params?: Record<string, string | number>): StageFunnelModel => {
    const error = t.msg(code, params);
    return { stages: [], overall: null, selected: null, comparison: null, summary: error, warning: null, error, errorCode: code };
  };
  const validation = validateStageFunnelData(input);
  if (!validation.valid) return failure(validation.code, validation.params);
  const stages = validation.data;
  const result = buildStages(stages, stage => stage.value, t, true);
  if (result.errorCode) return failure(result.errorCode, result.errorParams);
  const selectedId = typeof options.selectedStageId === 'string' && options.selectedStageId ? options.selectedStageId : null;
  const selectedRow = selectedId ? result.stages.find(stage => stage.id === selectedId) : null;
  if (selectedId && !selectedRow) return failure('validationInvalidSelection');
  let comparison: StageFunnelComparison | null = null;
  let summary = summarize(result, t);
  if (c.mode === 'comparison') {
    const groups = validateGroups(options.groups, stages);
    if (!groups) return failure(options.groups === undefined ? 'comparisonRequiresGroups' : 'validationInvalidGroups');
    if (!groups.length) return failure('comparisonRequiresGroups');
    const built = buildComparison(stages, groups, result, options, c, t);
    if (built.errorCode) return failure(built.errorCode, built.errorParams);
    comparison = built.comparison;
    // The whole population's endpoints lead; when its share can't be shown, say what can be and why.
    summary = [...endpointSentences(result, t, false), comparison.summary].join(' ');
  }
  return {
    stages: result.stages,
    overall: result.overall,
    selected: selectedRow ? { id: selectedRow.id, sentence: t.msg('selectedStage', { sentence: selectedRow.sentence }) } : null,
    comparison,
    summary,
    warning: result.warning ? t.msg(result.warning) : null,
    error: null,
    errorCode: null
  };
}

export interface StageFunnelExportOptions {
  chartTitle?: string;
  messages?: MessageDictionary;
  context?: string;
  dataNote?: string;
  contextText?: string;
  explanationText?: string;
  dataNoteText?: string;
}
function metadataText(options: StageFunnelExportOptions, name: 'context' | 'dataNote'): string {
  const plain = options[`${name}Text`];
  return typeof plain === 'string' ? plain : options[name] ? safeHtmlToText(options[name]!) : '';
}

/** Rows shared by the data table and the CSV, so both always say the same thing. */
export interface StageFunnelTable {
  headers: string[];
  /** The first cell of each row is its row header. `kind` marks reason rows, which sit under their loss. */
  rows: { kind: 'stage' | 'reason' | 'group'; id: string; cells: string[] }[];
}

export function buildStageFunnelTable(model: StageFunnelModel, messages?: MessageDictionary): StageFunnelTable {
  const msg = (key: MessageKey, values: Record<string, unknown> = {}) => formatMessage(key, messages, values);
  if (model.comparison) {
    return {
      headers: [msg('csvGroupHeader'), ...model.stages.flatMap(stage => [
        msg('csvGroupStageCountHeader', { label: stage.label }), msg('csvGroupStageShareHeader', { label: stage.label })]), msg('csvNoteHeader')],
      rows: model.comparison.groups.map(group => ({ kind: 'group' as const, id: group.id,
        cells: [group.label, ...group.stages.flatMap(stage => [stage.valueText, stage.shareOfStartValueText]), group.isSmall ? msg('smallGroup') : ''] }))
    };
  }
  const first = model.stages[0];
  const rows: StageFunnelTable['rows'] = [];
  model.stages.forEach((stage, index) => {
    const loss = index > 0 ? model.stages[index - 1]!.lossToNext : null;
    rows.push({ kind: 'stage', id: stage.id, cells: [stage.label, stage.valueText, stage.shareOfStartValueText,
      loss ? loss.valueText : '', loss ? loss.shareOfPreviousText : '', ''] });
    if (loss) for (const reason of loss.reasons) {
      rows.push({ kind: 'reason', id: reason.id, cells: [msg('csvReasonLabel', { loss: loss.label, label: reason.label }), reason.valueText, '', '', '',
        reason.status === 'reported' && reason.shareOfLoss === null ? '' : reason.shareOfLossText] });
    }
  });
  return {
    headers: [msg('csvStageHeader'), msg('csvCountHeader'),
      first && first.value !== null ? msg('csvShareOfStartHeader', { start: first.valueText }) : msg('csvShareOfStartHeaderUnavailable'),
      msg('csvLossHeader'), msg('csvShareOfPreviousHeader'), msg('csvShareOfLossHeader')],
    rows
  };
}

/** Plain CSV for the model. Elements prepend a byte-order mark when downloading. */
export function buildStageFunnelCsv(model: StageFunnelModel, options: StageFunnelExportOptions = {}): string {
  const msg = (key: MessageKey) => formatMessage(key, options.messages);
  const rows: string[][] = [];
  for (const [label, value] of [
    [msg('title'), options.chartTitle], [msg('csvContextLabel'), metadataText(options, 'context')],
    [msg('explanationLabel'), options.explanationText], [msg('csvDataNoteLabel'), metadataText(options, 'dataNote')]
  ]) if (value?.trim()) rows.push([label!, value.trim()]);
  const table = buildStageFunnelTable(model, options.messages);
  rows.push(table.headers, ...table.rows.map(row => row.cells));
  return rows.map(row => row.map(value => encodeCsvCell(value)).join(',')).join('\r\n');
}
