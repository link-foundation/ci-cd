export type Language =
  | 'js'
  | 'rust'
  | 'python'
  | 'java'
  | 'kotlin'
  | 'go'
  | 'cpp'
  | 'csharp'
  | 'php'
  | 'swift';
export type Stage =
  | 'install'
  | 'format'
  | 'lint'
  | 'secrets'
  | 'audit'
  | 'docs'
  | 'test'
  | 'build'
  | 'package'
  | 'preflight'
  | 'publish'
  | 'deploy';
export type Steps = Partial<Record<Stage, string[][]>>;
export interface Project {
  language: Language;
  path: string;
  inherit?: boolean;
  steps?: Steps;
}
export interface Config {
  projects: Project[];
}
export interface Options {
  config?: Config;
  project?: string;
  changed?: string[];
}
export interface Command {
  project: string;
  path: string;
  stage: Stage;
  argv: string[];
}
export interface Report {
  projects: Array<Project & { id: string; template: string; stages: Stage[] }>;
  checks: Record<string, string[]>;
  missing: string[];
  errors: string[];
}
export const stages: Stage[];
export const profiles: Record<Language, Steps & { markers: string[] }>;
export function discover(root?: string): Project[];
export function configure(
  root?: string,
  config?: Config
): Array<(Project & { steps: Steps }) & { id: string }>;
export function plan(root?: string, options?: Options): Command[];
export function diagnose(root?: string): Report;
export function links(report: Report): string;
export function checklist(report: Report): string;
export function renderWorkflow(ref: string): string;
export function migrate(
  root: string,
  options: { ref: string; apply?: boolean }
): Array<{ action: 'create' | 'update'; path: string; content: string }>;
export function run(root?: string, options?: Options): number;
export function deliver(root?: string): number;
export function deliveryPlan(
  root: string,
  env?: Record<string, string | undefined>
): Record<'preflight' | 'checks' | 'writes', Command[]>;
export function pipelineStatus(
  failed: number,
  pending: number,
  passed: number
): number;
export function changeScope(
  shared: number,
  local: number,
  docs: number
): number;
export function releaseDecision(
  trusted: number,
  changes: number,
  status: number
): number;
export function versionBump(
  major: number,
  minor: number,
  patch: number
): number;

export interface Template {
  language: Language;
  revision: string;
  sha256: string;
  count: number;
  tasks: Record<string, string[]>;
  workflows: Record<string, string[]>;
  files: string[];
}
export interface TemplateOptions {
  group?: 'all' | 'scripts' | 'checks' | 'actions' | 'workflows';
}
export interface TemplateComparison {
  path: string;
  status: 'matched' | 'different' | 'missing';
}
export function template(language: Language): Template;
export function templateFile(language: Language, path: string): string;
export function templateJob(
  language: Language,
  workflow: string,
  job: string
): Record<string, unknown>;
export function compareTemplate(
  root: string,
  language: Language,
  options?: TemplateOptions
): TemplateComparison[];
export function installTemplate(
  root: string,
  language: Language,
  options?: TemplateOptions
): TemplateComparison[];
export function taskCommand(
  language: Language,
  name: string,
  args?: string[]
): string[];
export function runTask(
  root: string,
  language: Language,
  name: string,
  args?: string[]
): number;
export function checkJobs(
  needs: Record<string, { result: string }>,
  required?: string[]
): { passed: string[]; skipped: string[]; failed: string[]; ok: boolean };
export function nextVersion(
  current: string,
  bumps: Array<'patch' | 'minor' | 'major'>
): string;
