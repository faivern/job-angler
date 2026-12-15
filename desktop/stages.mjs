// Preparing is tracked in Applications but still needs to be submitted.
export const pendingStages = ["Not applied", "Preparing"];
export const stages = [
  ...pendingStages,
  "Applied",
  "Interview",
  "Offer",
  "Rejected",
  "Withdrawn",
];
export const isPending = (job) =>
  pendingStages.includes(job.stage ?? stages[0]);
export const isTracked = (job) => !!job.stage && job.stage !== stages[0];
