export type ChurchResource = { file:string; title:{sw:string;en:string}; description:{sw:string;en:string}; category:{sw:string;en:string}; language:"sw"|"en"|"unknown"; };
// Public downloads are disabled until each item has documented authorship or
// written permission for online distribution. Original files are preserved
// outside the repository in the local rights-review quarantine.
export const churchResourceCatalog: ChurchResource[] = [];
