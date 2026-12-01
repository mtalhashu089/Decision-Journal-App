// Guided reflection prompts (FR-17). Educational aids only - NOT psychological diagnoses (NFR-20).
module.exports = {
  disclaimer: 'These questions are learning aids to help you think. They are not a psychological test or diagnosis.',
  prompts: [
    { key: 'ignoring_info', stage: 'decision', title: 'Missing information', question: 'Am I ignoring any important information? What would I want to know but do not?' },
    { key: 'optimism', stage: 'decision', title: 'Optimism', question: 'Am I being overly optimistic? What would a sceptical friend say about my expectations?' },
    { key: 'perspectives', stage: 'decision', title: 'Other perspectives', question: 'Am I considering alternative perspectives? How would someone who disagrees see this?' },
    // older prompts: kept so answers saved before the redesign still show their titles
    { key: 'overconfidence', stage: 'legacy', title: 'Overconfidence', question: 'If you had to bet on being right, how sure would you really be? What could make you wrong?' },
    { key: 'confirmation', stage: 'legacy', title: 'Confirmation bias', question: 'Which facts did you look for that agree with you? Which facts might disagree that you have not looked at?' },
    { key: 'missing_evidence', stage: 'legacy', title: 'Assumptions & missing evidence', question: 'What are you assuming is true without proof? What information would you want but do not have?' },
    { key: 'hindsight', stage: 'review', title: 'Hindsight bias', question: 'Did you really know this would happen at the time, or does it only seem obvious now?' },
    { key: 'alternative_explanations', stage: 'review', title: 'Alternative explanations', question: 'Could the result be explained by something other than your decision?' },
    { key: 'external_factors', stage: 'review', title: 'External factors', question: 'Which things outside your control (timing, other people, luck) changed the result?' },
  ],
  // cognitive biases a user can tick when reviewing (used for the "Bias patterns" chart)
  biases: [
    { key: 'confirmation', title: 'Confirmation bias', hint: 'I looked mainly for facts that agreed with me.' },
    { key: 'overconfidence', title: 'Overconfidence', hint: 'I was more sure than the evidence allowed.' },
    { key: 'optimism', title: 'Optimism bias', hint: 'I expected things to go better than they usually do.' },
    { key: 'anchoring', title: 'Anchoring', hint: 'The first number or idea I saw stuck too strongly.' },
    { key: 'sunk_cost', title: 'Sunk cost', hint: 'I continued because of what I had already invested.' },
    { key: 'availability', title: 'Availability', hint: 'A recent or vivid example swayed me too much.' },
    { key: 'social_proof', title: 'Social pressure', hint: 'I followed what others did or expected.' },
    { key: 'status_quo', title: 'Status quo bias', hint: 'I preferred keeping things as they were.' },
    { key: 'planning', title: 'Planning fallacy', hint: 'I underestimated the time, cost or effort.' },
  ],
};
