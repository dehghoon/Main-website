export type ReviewEvidence = {
  protected: boolean; complete: boolean; ahead: number; behind: number;
  headSha: string; baseSha: string; mergedHead: boolean; openPulls: number;
  draft?: boolean; mergeable?: boolean; mergeState?: string;
  checksPassed?: boolean; checksCount?: number; sameRepository?: boolean;
};
export function allowedActions(e: ReviewEvidence) {
  const canDelete = e.complete && !e.protected && e.openPulls === 0 && (e.ahead === 0 || e.mergedHead);
  // Old green CI is insufficient: the current default branch must be an ancestor,
  // GitHub must confirm a clean merge and current-head CI must have finished.
  const canMerge = e.complete && e.sameRepository === true && !e.draft && e.ahead > 0 && e.behind === 0
    && e.mergeable === true && e.mergeState === 'clean' && e.checksPassed === true && (e.checksCount ?? 0) > 0;
  return { canDelete, canMerge };
}
export function recommendation(e: ReviewEvidence) {
  if (allowedActions(e).canDelete) return 'merged-delete-candidate';
  if (e.ahead === 0 && e.openPulls > 0) return 'no-unique-commits-review-close';
  if (e.behind > 0) return 'behind-default-review-required';
  if (e.mergeable === false || e.mergeState === 'dirty') return 'conflict-review-required';
  return 'review-current-diff';
}
