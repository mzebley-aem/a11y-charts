import type {
  A11yTargetLineChartDatum,
  A11yTargetLineChartTarget,
} from '@mzebley-aem/target-line-chart';
export type Age = '3' | '4' | '5';
/** Null when the state set no target. */
export type Target = A11yTargetLineChartTarget | null;
/** One rate measured against one target. */
export interface Result {
  /** Set only when the state sets a separate target for each age. */
  age?: Age;
  actual: number;
  target: Target;
  previous: number;
  count: number;
  total: number;
  /** Null when the state set no baseline. */
  baseline: { year: number; value: number } | null;
  history: A11yTargetLineChartDatum[];
  slippage: boolean;
  /** The state's own explanation, when slippage was reported. */
  slippageExplanation?: string;
}
export interface Measure {
  id: string;
  /** The name readers choose and see, without the measure letter. */
  name: string;
  /** How the percentage is calculated. */
  definition: string;
  /** Completes "23.11% of children …", in the past tense. */
  phrase: string;
  /** Applies to single-value targets; a range is met from its low to its high end. */
  direction: 'above' | 'below';
  /** One result for an inclusive target, or one for each age. */
  results: Result[];
}
/** A state's reported data, and the way it chose to set its targets. */
export interface Setup {
  id: string;
  state: string;
  year: number;
  note?: string;
  total: number;
  measures: Measure[];
  categories: [string, number][];
  /** Category counts and totals for single ages, where reported. */
  byAge?: Record<Age, { total: number; counts: number[] }>;
  notes: string[];
}
export interface Indicator {
  id: string;
  title: string;
  population: string;
  description: string;
  measurement: string;
  /**
   * More than one only where states can choose how to set targets. The first is
   * shown; the others open only from a link with `?setup=`.
   */
  setups: Setup[];
}
/** Fiscal year, reported rate (null for planned years), and target. */
type Row = [year: number, actual: number | null, target: Target];
/** The baseline is the first year in the rows, unless the state set none. */
function result(
  year: number,
  count: number,
  total: number,
  rows: Row[],
  { noBaseline, ...extra }: Pick<Result, 'age' | 'slippageExplanation'> & {
    noBaseline?: boolean;
  } = {},
): Result {
  const current = rows.find((row) => row[0] === year)!;
  const previous = rows.find((row) => row[0] === year - 1)!;
  return {
    ...extra,
    actual: current[1]!,
    target: current[2],
    previous: previous[1]!,
    count,
    total,
    baseline: noBaseline ? null : { year: rows[0][0], value: rows[0][1]! },
    history: rows.map(([x, actual, target]) => ({
      x: String(x),
      actual,
      target,
    })),
    slippage: extra.slippageExplanation !== undefined,
  };
}

/** The same result measured against another target in every year. */
const withTarget = (r: Result, target: Target): Result => ({
  ...r,
  target,
  history: r.history.map((row) => ({ ...row, target })),
  slippage: false,
  slippageExplanation: undefined,
});

const preschoolMeasures = {
  A: {
    id: '6A',
    name: 'Regular early childhood program',
    definition:
      'Children ages 3, 4, and 5 with IEPs attending a regular early childhood program and receiving the majority of special education and related services there, divided by all children ages 3, 4, and 5 with IEPs, times 100.',
    phrase:
      'attended a regular early childhood program and received the majority of their services there',
    direction: 'above',
  },
  B: {
    id: '6B',
    name: 'Separate class, school or residential facility',
    definition:
      'Children ages 3, 4, and 5 with IEPs attending a separate special education class, separate school, or residential facility, divided by all children ages 3, 4, and 5 with IEPs, times 100.',
    phrase:
      'attended a separate special education class, separate school, or residential facility',
    direction: 'below',
  },
  C: {
    id: '6C',
    name: 'Home',
    definition:
      'Children ages 3, 4, and 5 with IEPs receiving special education and related services in the home, divided by all children ages 3, 4, and 5 with IEPs, times 100.',
    phrase: 'received special education and related services in the home',
    direction: 'below',
  },
} as const;
const preschoolCategories = (counts: number[]): [string, number][] => [
  ['Regular early childhood program, with most services there', counts[0]],
  ['Separate special education class', counts[1]],
  ['Separate school', counts[2]],
  ['Residential facility', counts[3]],
  ['Services in the home', counts[4]],
];
const examplePreschool = {
  state: 'Example State',
  year: 2023,
  total: 10244,
  categories: preschoolCategories([2367, 87, 2790, 4, 15]),
  byAge: {
    '3': { total: 2814, counts: [550, 22, 1052, 1, 5] },
    '4': { total: 5182, counts: [1254, 41, 1208, 2, 10] },
    '5': { total: 2248, counts: [563, 24, 530, 1, 0] },
  },
};
const example6A: Measure = {
  ...preschoolMeasures.A,
  results: [
    result(2023, 2367, 10244, [
      [2019, 20.74, 20.74],
      [2020, 18.77, 21.44],
      [2021, 18.57, 22.13],
      [2022, 17.89, 22.83],
      [2023, 23.11, 23.53],
      [2024, null, 24.22],
      [2025, null, 24.92],
    ]),
  ],
};
const example6B: Measure = {
  ...preschoolMeasures.B,
  results: [
    result(2023, 2881, 10244, [
      [2019, 20.21, 20.21],
      [2020, 21.71, 19.73],
      [2021, 21.67, 19.25],
      [2022, 27.58, 18.77],
      [2023, 28.12, 18.29],
      [2024, null, 17.81],
      [2025, null, 17.31],
    ]),
  ],
};
const exampleNotes = [
  'The listed categories account for 5,263 of 10,244 children. The remaining 4,981 children are in environments outside these categories.',
  'The 6A and 6B baseline year is 2019. The 6C baseline year is 2020, so its trend starts one year later.',
];
/** Illustrative 6C ranges by age: above the range, within it, and within it. */
const illustrativeRanges: Record<Age, Target> = {
  '3': { min: 5, max: 7 },
  '4': { min: 1.5, max: 2 },
  '5': { min: 0.5, max: 1.5 },
};
const minnesota: Setup = {
  id: 'by-age',
  state: 'Minnesota',
  year: 2024,
  note: 'Minnesota sets a separate baseline and target for each age. Choose an age to see its results.',
  total: 14527,
  categories: preschoolCategories([7882, 3069, 31, 1, 528]),
  byAge: {
    '3': { total: 4416, counts: [1866, 1398, 13, 0, 353] },
    '4': { total: 7093, counts: [4138, 1308, 14, 1, 139] },
    '5': { total: 3018, counts: [1878, 363, 4, 0, 36] },
  },
  measures: [
    {
      ...preschoolMeasures.A,
      results: [
        result(2024, 1866, 4416, [
          [2020, 42.03, 45.3],
          [2021, 42.68, 46.5],
          [2022, 44.37, 47.7],
          [2023, 42.86, 48.9],
          [2024, 42.26, 50.1],
          [2025, null, 51.3],
        ], {
          age: '3',
        }),
        result(2024, 4138, 7093, [
          [2020, 58.42, 59],
          [2021, 58.35, 60.3],
          [2022, 58.74, 61.6],
          [2023, 59.25, 62.9],
          [2024, 58.34, 64.2],
          [2025, null, 65.5],
        ], {
          age: '4',
        }),
        result(2024, 1878, 3018, [
          [2020, 64.33, 64.25],
          [2021, 63.24, 64.75],
          [2022, 62.37, 65.25],
          [2023, 65.53, 65.75],
          [2024, 62.23, 66.25],
          [2025, null, 66.75],
        ], {
          age: '5',
          slippageExplanation:
            'The percentage of students receiving services in a regular early childhood program decreased by 1.19% from last year. In addition, there was an increase in the percentage of 5-year-olds receiving services in a restrictive setting. This is likely due to limitations in serving 5-year-olds in state-funded preschool programs in Minnesota. When children are age 5 by September 1st, their access to preschool environments with typically developing peers often significantly decreases because our state-funded preschool programs cannot serve children that are otherwise eligible for kindergarten. We have seen an increase in the number of children not advancing to kindergarten when age-eligible and is the likely source of the slippage.',
        }),
      ],
    },
    {
      ...preschoolMeasures.B,
      results: [
        result(2024, 1411, 4416, [
          [2020, 29.25, 30],
          [2021, 29.83, 29.7],
          [2022, 29.29, 29.4],
          [2023, 29.17, 29.1],
          [2024, 31.95, 28.8],
          [2025, null, 28.5],
        ], {
          age: '3',
          slippageExplanation:
            'The December 1 enrollment count for children age 3 served in separate settings increased by 103 students total. There were 119 more students being served in a separate class but a decrease of 41 students being serviced in separate schools or service provider location. Overall, there was an increase of 3 year old children of 79 students so a greater portion of the increase was in the restrictive settings and a significant decrease of students in programming of greater than 10 hours per week in which special education services were provided in a different location. The slippage is attributed to this imbalance.',
        }),
        result(2024, 1323, 7093, [
          [2020, 17.99, 18],
          [2021, 18.04, 17.4],
          [2022, 18.3, 16.8],
          [2023, 17.91, 16.2],
          [2024, 18.65, 15.6],
          [2025, null, 15],
        ], {
          age: '4',
        }),
        result(2024, 367, 3018, [
          [2020, 10.74, 10.7],
          [2021, 11.07, 10.6],
          [2022, 12.52, 10.5],
          [2023, 12.03, 10.4],
          [2024, 12.16, 10.3],
          [2025, null, 10.2],
        ], {
          age: '5',
        }),
      ],
    },
    {
      ...preschoolMeasures.C,
      results: [
        result(2024, 353, 4416, [
          [2020, 12.69, 6.7],
          [2021, 9.52, 6.65],
          [2022, 7.86, 6.6],
          [2023, 8.51, 6.55],
          [2024, 7.99, 6.5],
          [2025, null, 6.45],
        ], {
          age: '3',
        }),
        result(2024, 139, 7093, [
          [2020, 3.47, 1.95],
          [2021, 2.94, 1.9],
          [2022, 2.51, 1.85],
          [2023, 1.93, 1.8],
          [2024, 1.96, 1.75],
          [2025, null, 1.7],
        ], {
          age: '4',
        }),
        result(2024, 36, 3018, [
          [2020, 3.02, 0.95],
          [2021, 2.3, 0.94],
          [2022, 1.19, 0.93],
          [2023, 0.96, 0.92],
          [2024, 1.19, 0.91],
          [2025, null, 0.9],
        ], {
          age: '5',
          slippageExplanation:
            'The C3 data for FFY2022, FFY2023, and FFY2024 show three possible explanations for the slippage observed from FFY2023 to FFY2024. FFY2024 had a 10 student increase in the number of 5-year-olds with an IEP served at home compared to FFY2023. With the volatility that often occurs with small sample sizes, slippage could have occurred due to small number volatility. It is also possible that the FFY2023 C3 rate is anomalous and that the FFY2022 and FFY2024 data are more reflective of what is happening in Minnesota. Last, slippage may simply have occurred because there were more 5-year-old students that could be best served in their homes than in FFY2023.',
        }),
      ],
    },
  ],
  notes: [
    'Slippage explanations are the state’s wording. Where Minnesota writes “C3”, it means measure 6C for age 5.',
    'Minnesota’s 6A explanation for age 5 describes a 1.19% decrease. The reported rates, 65.53% and 62.23%, differ by 3.30 percentage points.',
  ],
};
export const indicators: Indicator[] = [
  {
    id: '2',
    title: 'Drop Out',
    population: 'Youth with IEPs, ages 14–21, who exited special education',
    description:
      'How many youth with disabilities leave school by dropping out?',
    measurement:
      'The drop out rate is the number of youth with IEPs ages 14–21 who exited special education by dropping out, divided by all youth with IEPs in this age group who exited for any reported reason, multiplied by 100.',
    setups: [
      {
        id: 'example',
        state: 'Example State',
        year: 2023,
        total: 4130,
        measures: [
          {
            id: '2',
            name: 'Drop out rate',
            definition: '',
            phrase: 'did so by dropping out',
            direction: 'below',
            results: [
              result(2023, 319, 4130, [
                [2018, 8.9, 9],
                [2019, 8.4, 8.8],
                [2020, 7.1, 8.6],
                [2021, 8, 8.4],
                [2022, 7.95, 8.2],
                [2023, 7.72, 8],
                [2024, null, 7.8],
                [2025, null, 7.6],
              ]),
            ],
          },
        ],
        categories: [
          ['Regular high school diploma', 3715],
          ['State-defined alternate diploma', 21],
          ['Certificate', 61],
          ['Reached maximum age', 14],
          ['Dropped out', 319],
        ],
        notes: [
          'Rates are reported to two decimal places, so a rate calculated from the counts may differ slightly.',
        ],
      },
    ],
  },
  {
    id: '5',
    title: 'Education Environments',
    population: 'Children with IEPs, age 5 in kindergarten through age 21',
    description:
      'Where do school-age children with disabilities receive special education and related services?',
    measurement:
      'These three measures do not include every educational environment.',
    setups: [
      {
        id: 'example',
        state: 'Example State',
        year: 2023,
        total: 71532,
        measures: [
          {
            id: '5A',
            name: 'Children inside the regular class 80% or more of the day',
            definition:
              'Children with IEPs, age 5 in kindergarten through age 21, served inside the regular class 80% or more of the day, divided by all children with IEPs in this age group, times 100.',
            phrase: 'were served inside the regular class 80% or more of the day',
            direction: 'above',
            results: [
              result(2023, 51017, 71532, [
                [2019, 56.94, 56.94],
                [2020, 58.83, 57.32],
                [2021, 59.81, 57.7],
                [2022, 65.54, 58.07],
                [2023, 71.32, 58.45],
                [2024, null, 58.82],
                [2025, null, 59.2],
              ]),
            ],
          },
          {
            id: '5B',
            name: 'Children inside the regular class less than 40% of the day',
            definition:
              'Children with IEPs, age 5 in kindergarten through age 21, served inside the regular class less than 40% of the day, divided by all children with IEPs in this age group, times 100.',
            phrase: 'were served inside the regular class less than 40% of the day',
            direction: 'below',
            results: [
              result(2023, 7269, 71532, [
                [2019, 12.18, 12.18],
                [2020, 11.66, 12.08],
                [2021, 11.56, 11.98],
                [2022, 10.74, 11.88],
                [2023, 10.16, 11.78],
                [2024, null, 11.68],
                [2025, null, 11.58],
              ]),
            ],
          },
          {
            id: '5C',
            name: 'Children in separate schools, residential facilities, or homebound/hospital placements',
            definition:
              'Children with IEPs, age 5 in kindergarten through age 21, served in separate schools, residential facilities, or homebound/hospital placements, divided by all children with IEPs in this age group, times 100.',
            phrase:
              'were served in separate schools, residential facilities, or homebound/hospital placements',
            direction: 'below',
            results: [
              result(2023, 1180, 71532, [
                [2019, 2.01, 2.01],
                [2020, 1.92, 1.99],
                [2021, 1.78, 1.99],
                [2022, 1.79, 1.99],
                [2023, 1.65, 1.99],
                [2024, null, 1.99],
                [2025, null, 1.99],
              ]),
            ],
          },
        ],
        categories: [
          ['Regular class 80% or more of the day', 51017],
          ['Regular class less than 40% of the day', 7269],
          ['Separate schools', 325],
          ['Residential facilities', 582],
          ['Homebound/hospital placements', 273],
        ],
        notes: [
          'The listed categories account for 59,466 of 71,532 children. The remaining 12,066 children are in environments outside these categories.',
        ],
      },
    ],
  },
  {
    id: '6',
    title: 'Preschool Environments',
    population: 'Preschool children with IEPs ages 3–5',
    description:
      'Where do preschool children with disabilities receive special education and related services?',
    measurement:
      'When a state sets targets by age, each percentage uses only children of that age.',
    setups: [
      {
        ...examplePreschool,
        id: 'inclusive',
        note: 'Example State sets one baseline and one target for ages 3–5 together.',
        measures: [
          example6A,
          example6B,
          {
            ...preschoolMeasures.C,
            results: [
              result(2023, 15, 10244, [
                [2020, 1.08, 1.08],
                [2021, 0.37, 1.04],
                [2022, 0.23, 1],
                [2023, 0.15, 0.96],
                [2024, null, 0.92],
                [2025, null, 0.88],
              ]),
            ],
          },
        ],
        notes: exampleNotes,
      },
      minnesota,
      {
        ...examplePreschool,
        id: 'range',
        note: 'The 6C target is set as a range. A result within the range meets the target.',
        measures: [
          example6A,
          example6B,
          {
            ...preschoolMeasures.C,
            results: [
              result(2023, 15, 10244, [
                [2020, 1.08, { min: 0.5, max: 1.1 }],
                [2021, 0.37, { min: 0.4, max: 1 }],
                [2022, 0.23, { min: 0.3, max: 0.9 }],
                [2023, 0.15, { min: 0.1, max: 0.5 }],
                [2024, null, { min: 0.1, max: 0.5 }],
                [2025, null, { min: 0.1, max: 0.45 }],
              ]),
            ],
          },
        ],
        notes: [...exampleNotes, 'The 6C target ranges are illustrative, not a state’s own targets.'],
      },
      {
        ...minnesota,
        id: 'range-by-age',
        measures: minnesota.measures.map((m) =>
          m.id === '6C'
            ? {
                ...m,
                results: m.results.map((r) =>
                  withTarget(r, illustrativeRanges[r.age!]),
                ),
              }
            : m,
        ),
        notes: [
          ...minnesota.notes,
          'The 6C target ranges are illustrative, not Minnesota’s own targets.',
        ],
      },
      {
        // States need no 6C baseline or target while fewer than 10 children
        // receive services in the home.
        ...examplePreschool,
        id: 'no-target',
        categories: preschoolCategories([2367, 87, 2790, 4, 8]),
        byAge: {
          ...examplePreschool.byAge,
          '3': { total: 2814, counts: [550, 22, 1052, 1, 3] },
          '4': { total: 5182, counts: [1254, 41, 1208, 2, 5] },
        },
        note: 'Example State sets baselines and targets for ages 3–5 together. It has not set them for children served in the home.',
        measures: [
          example6A,
          example6B,
          {
            ...preschoolMeasures.C,
            results: [
              result(
                2023,
                8,
                10244,
                [
                  [2020, 0.06, null],
                  [2021, 0.07, null],
                  [2022, 0.07, null],
                  [2023, 0.08, null],
                ],
                { noBaseline: true },
              ),
            ],
          },
        ],
        notes: [
          'A state does not have to set a 6C baseline or target while fewer than 10 children receive services in the home.',
          'The 6C counts and rates here are illustrative.',
        ],
      },
    ],
  },
];
