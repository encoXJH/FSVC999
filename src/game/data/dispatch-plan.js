// 03-DATA §14 的参考用工，不参与生产或招募规则。
export const DISPATCH_MILESTONES = Object.freeze({
  earth: { id: 'earth-start', trade: 'earth', target: 4 },
  structure: [
    { id: 'structure-start', trade: 'structure', day: 0, target: 6 },
    { id: 'structure-200', trade: 'structure', day: 200, target: 8 },
    { id: 'structure-330', trade: 'structure', day: 330, target: 10 },
  ],
  crane: { id: 'crane-start', trade: 'crane', target: 10 },
  finish: { id: 'finish-330', trade: 'finish', day: 330, target: 8 },
});
