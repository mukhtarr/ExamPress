import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Minus,
  Plus,
  Shuffle,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  PaperTemplate,
  Question,
  SetGenerationConfig,
  SetNamingStyle,
} from '../types/exam';
import {
  analyzeTemplateFeasibility,
  getSetCodeAndLabel,
  getTemplateTotalMarks,
} from '../utils/generator';

interface SetGeneratorViewProps {
  bank: Question[];
  template: PaperTemplate;
  config: SetGenerationConfig;
  existingSetsCount: number;
  onChangeConfig: (next: SetGenerationConfig) => void;
  onGenerate: () => void;
  onGoToEditor: () => void;
}

export const SetGeneratorView: React.FC<SetGeneratorViewProps> = ({
  bank,
  template,
  config,
  existingSetsCount,
  onChangeConfig,
  onGenerate,
  onGoToEditor,
}) => {
  const feasibility = useMemo(
    () => analyzeTemplateFeasibility(bank, template, config.numberOfSets),
    [bank, template, config.numberOfSets]
  );

  const totalMarks = useMemo(() => getTemplateTotalMarks(template), [template]);
  const totalQuestions = useMemo(
    () => template.sections.reduce((sum, s) => sum + s.questionCount, 0),
    [template]
  );

  const hasBlocker = feasibility.some((f) => f.status === 'insufficient');
  const hasOverlap = feasibility.some((f) => f.status === 'overlap');

  const previewSetLabels = useMemo(() => {
    const count = Math.min(8, config.numberOfSets);
    const labels = Array.from({ length: count }, (_, i) =>
      getSetCodeAndLabel(i, config.namingStyle, config.customPrefix).setLabel
    );
    if (config.numberOfSets > 8) {
      labels.push(`… ${getSetCodeAndLabel(config.numberOfSets - 1, config.namingStyle, config.customPrefix).setLabel}`);
    }
    return labels;
  }, [config.numberOfSets, config.namingStyle, config.customPrefix]);

  const setCount = (val: number) => {
    const clamped = Math.min(26, Math.max(1, Math.floor(val) || 1));
    onChangeConfig({ ...config, numberOfSets: clamped });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            03. Multi-Set Paper Generator
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Specify how many question paper sets to produce, set naming format, and randomization rules before opening the interactive editor.
          </p>
        </div>

        {existingSetsCount > 0 && (
          <button
            type="button"
            onClick={onGoToEditor}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Resume Editing Existing {existingSetsCount} Set{existingSetsCount > 1 ? 's' : ''} →
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Number of Sets & Randomization Controls */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <label
              htmlFor="num-sets-input"
              className="block text-sm font-semibold text-slate-900"
            >
              Number of Question Paper Sets
            </label>
            <p className="mt-0.5 text-xs text-slate-500">
              Choose between 1 and 26 distinct sets (e.g., Set A, Set B, Set C).
            </p>

            <div className="mt-3 flex items-center gap-3">
              <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() => setCount(config.numberOfSets - 1)}
                  disabled={config.numberOfSets <= 1}
                  aria-label="Decrease number of sets"
                  className="px-3 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  id="num-sets-input"
                  type="number"
                  min={1}
                  max={26}
                  value={config.numberOfSets}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-16 border-x border-slate-200 py-2 text-center font-mono text-base font-semibold text-slate-900 tabular-nums focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCount(config.numberOfSets + 1)}
                  disabled={config.numberOfSets >= 26}
                  aria-label="Increase number of sets"
                  className="px-3 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 6].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCount(preset)}
                    className={`rounded-md px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                      config.numberOfSets === preset
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-3">
            <span className="block text-sm font-semibold text-slate-900">Set Naming Format</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'alphabet', label: 'Set A, B, C' },
                  { id: 'numeric', label: 'Set 1, 2, 3' },
                  { id: 'custom', label: 'Custom Prefix' },
                ] as { id: SetNamingStyle; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, namingStyle: opt.id })}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    config.namingStyle === opt.id
                      ? 'border-blue-700 bg-blue-50 text-blue-800 font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {config.namingStyle === 'custom' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Prefix Label
                </label>
                <input
                  type="text"
                  value={config.customPrefix}
                  onChange={(e) => onChangeConfig({ ...config, customPrefix: e.target.value })}
                  placeholder="e.g. Form or Paper"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}

            <p className="text-xs text-slate-500">
              Preview: <span className="font-medium text-slate-800">{previewSetLabels.join(' · ')}</span>
            </p>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-3">
            <span className="block text-sm font-semibold text-slate-900">
              Distribution & Shuffling Rules
            </span>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.avoidOverlap}
                onChange={(e) => onChangeConfig({ ...config, avoidOverlap: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <div>
                <span className="block text-sm font-medium text-slate-800">
                  Minimize Question Overlap Across Sets
                </span>
                <span className="block text-xs text-slate-500">
                  Deals distinct questions round-robin across sets so Set A, B, and C contain unique items whenever bank capacity allows.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.shuffleQuestions}
                onChange={(e) => onChangeConfig({ ...config, shuffleQuestions: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <div>
                <span className="block text-sm font-medium text-slate-800">
                  Shuffle Question Order per Set
                </span>
                <span className="block text-xs text-slate-500">
                  Randomizes question sequence inside each section independently for every set.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.shuffleMcqOptions}
                onChange={(e) =>
                  onChangeConfig({ ...config, shuffleMcqOptions: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <div>
                <span className="block text-sm font-medium text-slate-800">
                  Shuffle MCQ Options per Set
                </span>
                <span className="block text-xs text-slate-500">
                  Permutes (a)–(d) options per set and automatically updates the set’s Answer Key.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.includeAnswerKey}
                onChange={(e) => onChangeConfig({ ...config, includeAnswerKey: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <div>
                <span className="block text-sm font-medium text-slate-800">
                  Include Answer Key Page on Export
                </span>
                <span className="block text-xs text-slate-500">
                  Appends a separate Answer Key & Marking Scheme page to PDF/DOCX exports.
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Right: Blueprint Readiness Table & Primary Generate Action */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Blueprint Coverage & Overlap Forecast
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {template.courseCode} · {totalQuestions} questions / set · {totalMarks} marks / set
                </p>
              </div>
              <div className="text-xs font-medium">
                {hasBlocker ? (
                  <span className="inline-flex items-center gap-1.5 text-red-700">
                    <XCircle className="h-4 w-4" /> Insufficient Bank Questions
                  </span>
                ) : hasOverlap ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-700">
                    <AlertTriangle className="h-4 w-4" /> Partial Reuse Expected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" /> Zero-Overlap Ready
                  </span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 pl-6 pr-3">Section</th>
                    <th className="py-3 px-3 text-right">Slots / Set</th>
                    <th className="py-3 px-3 text-right">Zero-Overlap Need</th>
                    <th className="py-3 px-3 text-right">Bank Available</th>
                    <th className="py-3 pl-3 pr-6">Coverage Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {feasibility.map((row) => (
                    <tr key={row.sectionId}>
                      <td className="py-3.5 pl-6 pr-3 font-medium text-slate-900">
                        {row.sectionTitle}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {row.requiredWithChoices}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {row.requiredForDisjointSets}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {row.availableCount}
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-xs">
                        {row.status === 'ok' && (
                          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            Disjoint Sets
                          </span>
                        )}
                        {row.status === 'overlap' && (
                          <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Shared Pool
                          </span>
                        )}
                        {row.status === 'insufficient' && (
                          <span className="inline-flex items-center gap-1.5 font-medium text-red-700">
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                            Missing {row.requiredPerSet - row.availableCount}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(hasBlocker || hasOverlap) && (
              <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 text-xs text-slate-600 space-y-1">
                {feasibility
                  .filter((f) => f.status !== 'ok')
                  .map((f) => (
                    <p key={f.sectionId}>
                      <span className="font-semibold text-slate-800">{f.sectionTitle}:</span>{' '}
                      {f.message}
                    </p>
                  ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Ready to Assemble {config.numberOfSets} Question Paper Set
                {config.numberOfSets > 1 ? 's' : ''}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                After generation, you can edit any question, swap items from the bank, or reorder before downloading PDF/DOCX.
              </p>
            </div>

            <button
              type="button"
              disabled={hasBlocker || template.sections.length === 0}
              onClick={onGenerate}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {existingSetsCount > 0 ? (
                <Shuffle className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {existingSetsCount > 0
                ? `Regenerate ${config.numberOfSets} Set${config.numberOfSets > 1 ? 's' : ''}`
                : `Generate ${config.numberOfSets} Set${config.numberOfSets > 1 ? 's' : ''}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
