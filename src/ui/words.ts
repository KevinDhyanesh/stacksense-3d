/** What a replan did to the boxes still to come, in a few words. */
export const movedText = (moved: number) =>
  moved === 0 ? 'No other box had to move.' : `${moved} ${moved === 1 ? 'box' : 'boxes'} moved in the plan.`

export type BillStage = 'reading' | 'matching' | 'built'

/** The status beside "Bill". A plan is only called ready when it is valid and holds every box. */
export function billStatus(stage: BillStage | null, planIsGood: boolean): { text: string; state: 'busy' | 'ready' | 'problem' } | null {
  if (stage === 'reading') return { text: 'Reading bill…', state: 'busy' }
  if (stage === 'matching') return { text: 'Matching items…', state: 'busy' }
  if (stage === 'built') return planIsGood ? { text: 'Plan ready', state: 'ready' } : { text: 'Check the plan', state: 'problem' }
  return null
}
