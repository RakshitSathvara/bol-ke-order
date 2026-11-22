export type Assignment = { name: string; value: string };
export type AddedLine = { file: string; line: number; text: string };
export type Finding = { file: string; line: number; what: string };

export function isEnvFile(path: string): boolean;
export function readAssignments(text: string): Assignment[];
export function filledSecrets(envExample: string): string[];
export function secretsIn(envFile: string): Assignment[];
export function addedLines(diff: string): AddedLine[];
export function findSecrets(lines: AddedLine[], localSecrets?: Assignment[]): Finding[];
